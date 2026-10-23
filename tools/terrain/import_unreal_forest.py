"""Run with UnrealEditor -ExecutePythonScript after full editor initialization.

The FBX axis mapping is measured, not assumed. A fresh project's Content/Forest
is owned by this importer. It never edits the original FBX/atlas/placement data.
"""
import itertools
import json
import math
import struct
import wave
from pathlib import Path

import unreal as ue

ROOT = Path(__file__).resolve().parents[2]
PROJECT = ROOT / "unreal/Runehaven"
SOURCE = ROOT / "assets_raw/terrain-study/forest-edge-20261022"
QA = ROOT / "docs/qa/unreal-forest-foundation-20261022"
assert Path(ue.Paths.project_dir()).resolve() == PROJECT.resolve(), "Wrong project: refusing writes"
QA.mkdir(parents=True, exist_ok=True)
placement = json.loads((SOURCE / "generated/placement.json").read_text())
geometry = json.loads((SOURCE / "generated/geometry-checks.json").read_text())
assets = ue.AssetToolsHelpers.get_asset_tools()
materials = ue.MaterialEditingLibrary
actor_system = ue.get_editor_subsystem(ue.EditorActorSubsystem)
level_system = ue.get_editor_subsystem(ue.LevelEditorSubsystem)
mesh_system = ue.get_editor_subsystem(ue.StaticMeshEditorSubsystem)
assert actor_system and level_system and mesh_system, "Full editor subsystems required; do not use -run=pythonscript"
report = {"status": "RUNNING", "source": str(SOURCE), "modules": {}, "manual_input": "NOT_RUN"}


def save_report():
    (QA / "import-verification.json").write_text(json.dumps(report, indent=2), encoding="utf-8")


def import_asset(source, destination, options=None):
    task = ue.AssetImportTask()
    task.filename = str(source)
    task.destination_path = destination
    task.automated = True
    task.replace_existing = True
    task.save = True
    if options:
        task.options = options
    assets.import_asset_tasks([task])
    loaded = [ue.load_asset(path) for path in task.imported_object_paths]
    assert loaded, f"Import returned no assets: {source}"
    return loaded


def expr(material, kind, **properties):
    node = materials.create_material_expression(material, kind)
    for key, value in properties.items():
        node.set_editor_property(key, value)
    return node


def new_material(name):
    path = f"/Game/Forest/Materials/{name}"
    material = ue.load_asset(path) if ue.EditorAssetLibrary.does_asset_exist(path) else assets.create_asset(name, "/Game/Forest/Materials", ue.Material, ue.MaterialFactoryNew())
    materials.delete_all_material_expressions(material)
    return material


def finish(material):
    materials.recompile_material(material)
    ue.EditorAssetLibrary.save_loaded_asset(material)
    return material


def flat(name, color, texture=None, foliage=False):
    material = new_material(name)
    material.set_editor_property("two_sided", True)
    if texture:
        tex = expr(material, ue.MaterialExpressionTextureSample, texture=texture)
        tint = expr(material, ue.MaterialExpressionConstant3Vector, constant=ue.LinearColor(*color))
        base = expr(material, ue.MaterialExpressionLinearInterpolate, const_alpha=.18)
        materials.connect_material_expressions(tint, "", base, "A")
        materials.connect_material_expressions(tex, "RGB", base, "B")
        output = ""
    else:
        base = expr(material, ue.MaterialExpressionConstant3Vector, constant=ue.LinearColor(*color))
        output = ""
    materials.connect_material_property(base, output, ue.MaterialProperty.MP_BASE_COLOR)
    rough = expr(material, ue.MaterialExpressionConstant, r=.88)
    materials.connect_material_property(rough, "", ue.MaterialProperty.MP_ROUGHNESS)
    if foliage:
        material.set_editor_property("blend_mode", ue.BlendMode.BLEND_TRANSLUCENT)
        material.set_editor_property("translucency_lighting_mode", ue.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING)
        opacity = expr(material, ue.MaterialExpressionScalarParameter, parameter_name="LeafOpacity", default_value=1.)
        materials.connect_material_property(opacity, "", ue.MaterialProperty.MP_OPACITY)
    return finish(material)


def make_flow():
    material = new_material("M_Flow")
    material.set_editor_property("two_sided", True)
    material.set_editor_property("blend_mode", ue.BlendMode.BLEND_TRANSLUCENT)
    material.set_editor_property("shading_model", ue.MaterialShadingModel.MSM_UNLIT)
    color = expr(material, ue.MaterialExpressionConstant3Vector, constant=ue.LinearColor(.13,.65,.53,1))
    materials.connect_material_property(color, "", ue.MaterialProperty.MP_EMISSIVE_COLOR)
    uv = expr(material, ue.MaterialExpressionTextureCoordinate)
    pan = expr(material, ue.MaterialExpressionPanner, speed_x=.07, speed_y=0.)
    assert materials.connect_material_expressions(uv, "", pan, "Coordinate")
    mask = expr(material, ue.MaterialExpressionComponentMask, r=True, g=False, b=False, a=False)
    assert materials.connect_material_expressions(pan, "", mask, "")
    sine = expr(material, ue.MaterialExpressionSine, period=1.)
    assert materials.connect_material_expressions(mask, "", sine, "")
    strength = expr(material, ue.MaterialExpressionMultiply, const_b=.12)
    assert materials.connect_material_expressions(sine, "", strength, "A")
    floor = expr(material, ue.MaterialExpressionAdd, const_b=.2)
    assert materials.connect_material_expressions(strength, "", floor, "A")
    assert materials.connect_material_property(floor, "", ue.MaterialProperty.MP_OPACITY)
    return finish(material)


def bounds(mesh):
    box = mesh.get_bounding_box()
    return [[getattr(box.min, axis), getattr(box.max, axis)] for axis in "xyz"]


def transform_bounds(box, matrix):
    points = [convert(point, matrix) for point in itertools.product(*box)]
    return [[min(p[i] for p in points), max(p[i] for p in points)] for i in range(3)]


def convert(point, matrix):
    x, y, z = point
    return [100*(matrix[0][0]*x+matrix[0][1]*y), 100*(matrix[1][0]*x+matrix[1][1]*y), 100*z]


def spawn(mesh, label, location, rotation=0., scale=(1,1,1), block=True, tags=()):
    actor = actor_system.spawn_actor_from_class(ue.StaticMeshActor, ue.Vector(*location), ue.Rotator(yaw=rotation))
    actor.set_actor_label(label)
    actor.tags = [ue.Name(tag) for tag in tags]
    component = actor.static_mesh_component
    component.set_static_mesh(mesh)
    if mesh.get_name().startswith("SM_Oak"):
        component.set_editor_property("sort_triangles",True)
    component.set_mobility(ue.ComponentMobility.STATIC)
    component.set_collision_profile_name("BlockAll" if block else "NoCollision")
    actor.set_actor_scale3d(ue.Vector(*scale))
    return actor


try:
    # Explicit legacy FBX importer preserves embedded UCX convex collision.
    ue.SystemLibrary.execute_console_command(None, "Interchange.FeatureFlags.Import.FBX 0")
    texture = next(x for x in import_asset(SOURCE / "textures/T_ForestAtlas.png", "/Game/Forest/Textures") if isinstance(x, ue.Texture2D))
    atlas = flat("M_Atlas", (.20,.35,.07,1), texture)
    ground_material = flat("M_Ground", (.19,.34,.065,1), texture)
    path_material = flat("M_Path", (.58,.30,.10,1), texture)
    rock_material = flat("M_Rock", (.34,.38,.30,1), texture)
    foliage = flat("M_Foliage", (.18,.38,.055,1), texture, foliage=True)
    palette = {
        "M_Bark": (.18,.105,.045,1), "M_PathShoulder": (.24,.23,.10,1),
        "M_GrassBlade_Dark": (.12,.24,.07,1), "M_GrassBlade_Light": (.30,.39,.10,1),
        "M_ScaleReference": (.6,.15,.055,1), "M_Coat": (.58,.18,.035,1),
        "M_Skin": (.75,.46,.22,1), "M_Boot": (.065,.06,.04,1),
        "M_Boundary": (.30,.34,.20,1),
    }
    colored = {name: flat(name, color) for name, color in palette.items()}
    flow = make_flow()
    meshes = {}
    for name, data in geometry["modules"].items():
        options = ue.FbxImportUI()
        options.import_mesh = True
        options.import_as_skeletal = False
        options.import_materials = False
        options.import_textures = False
        options.automated_import_should_detect_type = False
        options.mesh_type_to_import = ue.FBXImportType.FBXIT_STATIC_MESH
        options.static_mesh_import_data.combine_meshes = True
        options.static_mesh_import_data.auto_generate_collision = False
        options.static_mesh_import_data.one_convex_hull_per_ucx = True
        options.static_mesh_import_data.convert_scene = True
        options.static_mesh_import_data.convert_scene_unit = True
        mesh = next(x for x in import_asset(SOURCE / f"generated/fbx/{name}.fbx", "/Game/Forest/Meshes", options) if isinstance(x, ue.StaticMesh))
        meshes[name] = mesh
        slots = []
        for index, slot in enumerate(mesh.static_materials):
            slot_name = str(slot.get_editor_property("imported_material_slot_name"))
            slots.append(slot_name)
            textured = foliage if name.startswith("SM_Oak") else (rock_material if name.startswith("SM_Rock") else {"SM_Ground":ground_material,"SM_DirtPath":path_material}.get(name,atlas))
            material = textured if "Atlas" in slot_name else colored.get(slot_name, atlas)
            mesh.set_material(index, material)
        convex = mesh_system.get_convex_collision_count(mesh)
        assert convex == len(data["collision"]), f"UCX mismatch: {name}: {convex}"
        report["modules"][name] = {"bounds_cm": bounds(mesh), "convex_collision_count": convex, "slots": slots}
        ue.EditorAssetLibrary.save_loaded_asset(mesh)

    # Resolve all eight planar signed-axis permutations using asymmetric source bounds.
    candidates = []
    for swap, sx, sy in itertools.product((False,True),(-1,1),(-1,1)):
        matrix = [[0,sx],[sy,0]] if swap else [[sx,0],[0,sy]]
        error = max(abs(actual-wanted)
                    for name, data in geometry["modules"].items()
                    for actual_pair, expected_pair in zip(report["modules"][name]["bounds_cm"], transform_bounds(data["bounds_m"],matrix))
                    for actual, wanted in zip(actual_pair,expected_pair))
        candidates.append({"matrix":matrix,"max_error_cm":error})
    candidates.sort(key=lambda item:item["max_error_cm"])
    report["axis_candidates"] = candidates
    save_report()
    assert candidates[0]["max_error_cm"] < .5 and candidates[1]["max_error_cm"] > 2, "Ambiguous or incorrect import axes"
    matrix = candidates[0]["matrix"]
    determinant = matrix[0][0]*matrix[1][1]-matrix[0][1]*matrix[1][0]
    report["axis_matrix"] = matrix
    cube = report["modules"]["SM_ScaleCube_1m"]["bounds_cm"]
    assert all(abs(hi-lo-100) < .1 for lo,hi in cube), "Scale cube must measure 100 cm"

    map_path = "/Game/Forest/Maps/ForestEdge"
    if ue.EditorAssetLibrary.does_asset_exist(map_path):
        owner_path = QA / "map-owner.json"
        assert owner_path.exists(), "Existing map not owned by this importer"
        owner = json.loads(owner_path.read_text(encoding="utf-8"))
        assert Path(owner["project"]).resolve() == PROJECT.resolve() and owner["map"] == map_path, "Map owner mismatch"
        assert level_system.load_level(map_path), "Target map failed to load; refusing edits"
        world = ue.get_editor_subsystem(ue.UnrealEditorSubsystem).get_editor_world()
        assert world and world.get_path_name().split(".")[0] == map_path, "Unexpected active map; refusing edits"
        for actor in actor_system.get_all_level_actors():
            if actor.actor_has_tag("ForestGenerated"):
                actor_system.destroy_actor(actor)
    else:
        assert level_system.new_level(map_path), "Could not create forest map"
    world = ue.get_editor_subsystem(ue.UnrealEditorSubsystem).get_editor_world()
    assert world and world.get_path_name().split(".")[0] == map_path, "Unexpected active map; refusing edits"
    (QA / "map-owner.json").write_text(json.dumps({"project":str(PROJECT),"map":map_path}),encoding="utf-8")
    report["instance_bounds_checks"] = []
    for instance in placement["instances"]:
        name = instance["module"]
        # The scale reference is imported and measured, but is not scenery.
        if name == "SM_ScaleCube_1m":
            continue
        tags = ["ForestGenerated"] + (["ForestTree"] if name.startswith("SM_Oak") else [])
        actor = spawn(meshes[name],instance["id"],convert(instance["position_m"],matrix),
                      determinant*math.degrees(instance["rotation_z_rad"]),
                      (instance["uniform_scale"],)*3, bool(geometry["modules"][name]["collision"]), tags)
        # Independently compare source-space world corners against the engine's actor bounds.
        if name.startswith(("SM_Oak", "SM_Rock")) and name not in {check["module"] for check in report["instance_bounds_checks"]}:
            angle, scale = instance["rotation_z_rad"], instance["uniform_scale"]
            tx, ty, tz = instance["position_m"]
            points = [convert((tx+scale*(math.cos(angle)*x-math.sin(angle)*y),
                               ty+scale*(math.sin(angle)*x+math.cos(angle)*y),tz+scale*z),matrix)
                      for x,y,z in itertools.product(*geometry["modules"][name]["bounds_m"])]
            center, extent = actor.get_actor_bounds(False)
            actual = [[getattr(center,a)-getattr(extent,a),getattr(center,a)+getattr(extent,a)] for a in "xyz"]
            expected = [[min(p[i] for p in points),max(p[i] for p in points)] for i in range(3)]
            error = max(abs(a-b) for actual_pair, expected_pair in zip(actual,expected) for a,b in zip(actual_pair,expected_pair))
            assert error < .5, f"World rotation/bounds mismatch: {instance['id']}: {error} cm"
            report["instance_bounds_checks"].append({"module":name,"id":instance["id"],"rotation_source_rad":angle,"max_error_cm":error})

    cube_mesh = ue.load_asset("/Engine/BasicShapes/Cube")
    plane = ue.load_asset("/Engine/BasicShapes/Plane")
    backdrop = spawn(plane,"ForestBackdrop",(0,0,-25),scale=(256,256,1),block=False,tags=["ForestGenerated"])
    backdrop.static_mesh_component.set_material(0,colored["M_GrassBlade_Light"])
    for index in range(40):
        angle = index*2*math.pi/40
        radius = (2400+180*math.sin(index*2.7))/max(abs(math.cos(angle)),abs(math.sin(angle)))
        backdrop_tree = spawn(meshes[f"SM_Oak_0{index%3+1}"],f"ForestBackdropTree_{index}",
                              (radius*math.cos(angle),radius*math.sin(angle),0),index*137.5,
                              (1.1,)*3,False,["ForestGenerated"])
    for index,(location,scale) in enumerate([((0,-1630,40),(34,.6,.8)),((0,1630,40),(34,.6,.8)),((-1630,0,40),(.6,32,.8)),((1630,0,40),(.6,32,.8))]):
        wall = spawn(cube_mesh,f"ForestBoundary_{index}",location,scale=scale,tags=["ForestGenerated"])
        wall.static_mesh_component.set_material(0,colored["M_Boundary"])
    # Decorative flow follows the two road shoulders, leaving the central route clear.
    for side in (-1,1):
        previous = None
        for index in range(65):
            y = -15 + index*30/64
            x = 2.25*math.sin(.16*y)-.8 + side*(2.45+.16*math.sin(y*.7))
            point = convert((x,y,.11+.025*math.sin(y)),matrix)
            if previous is not None:
                dx,dy = point[0]-previous[0],point[1]-previous[1]
                middle = [(a+b)/2 for a,b in zip(point,previous)]
                ribbon = spawn(plane,f"ForestFlow_{side}_{index}",middle,math.degrees(math.atan2(dy,dx)),
                               (math.hypot(dx,dy)/100,.065,1),False,["ForestGenerated","ForestFlow"])
                ribbon.static_mesh_component.set_material(0,flow)
                ribbon.static_mesh_component.set_cast_shadow(False)
            previous = point
    camera_data = placement["camera"]
    camera_position = convert(camera_data["position_m"],matrix)
    target = convert(camera_data["target_m"],matrix)
    yaw = math.degrees(math.atan2(target[1]-camera_position[1],target[0]-camera_position[0]))
    camera = actor_system.spawn_actor_from_class(ue.CameraActor,ue.Vector(*camera_position),ue.Rotator(pitch=-55,yaw=yaw))
    camera.set_actor_label("ForestCamera")
    camera.tags = ["ForestGenerated","ForestCamera"]
    camera.camera_component.set_editor_property("projection_mode",ue.CameraProjectionMode.ORTHOGRAPHIC)
    camera.camera_component.set_editor_property("ortho_width",3200.)
    camera.camera_component.set_editor_property("constrain_aspect_ratio",False)
    camera.camera_component.set_editor_property("override_aspect_ratio_axis_constraint",True)
    camera.camera_component.set_editor_property("aspect_ratio_axis_constraint",ue.AspectRatioAxisConstraint.ASPECT_RATIO_MAINTAIN_XFOV)
    camera.camera_component.set_editor_property("auto_calculate_ortho_planes",False)
    camera.camera_component.set_editor_property("ortho_near_clip_plane",1.)
    camera.camera_component.set_editor_property("ortho_far_clip_plane",20000.)
    start = actor_system.spawn_actor_from_class(ue.PlayerStart,ue.Vector(0,0,100),ue.Rotator())
    start.tags = ["ForestGenerated"]
    sunlight = actor_system.spawn_actor_from_class(ue.DirectionalLight,ue.Vector(0,0,1000),ue.Rotator(pitch=-50,yaw=-35))
    sunlight.tags = ["ForestGenerated"]
    sunlight.light_component.set_mobility(ue.ComponentMobility.MOVABLE)
    sunlight.light_component.set_editor_property("intensity",3.2)
    sunlight.light_component.set_editor_property("atmosphere_sun_light",True)
    sunlight.light_component.set_light_color(ue.LinearColor(1,.94,.82,1))
    sky = actor_system.spawn_actor_from_class(ue.SkyLight,ue.Vector(0,0,500))
    sky.tags = ["ForestGenerated"]
    sky.light_component.set_mobility(ue.ComponentMobility.MOVABLE)
    sky.light_component.set_editor_property("intensity",1.2)
    sky.light_component.set_editor_property("lower_hemisphere_is_black",False)
    atmosphere = actor_system.spawn_actor_from_class(ue.SkyAtmosphere,ue.Vector(0,0,-5000))
    atmosphere.tags = ["ForestGenerated"]
    report["camera"] = {"position_cm":camera_position,"yaw":yaw,"pitch":-55,"width_cm":3200}

    # Original short procedural footstep. No third-party sound or paid generation.
    audio_path = PROJECT / "Saved/Generated/S_Footstep.wav"
    audio_path.parent.mkdir(parents=True,exist_ok=True)
    samples = []
    for index in range(3307):
        t = index/22050
        noise = math.sin(index*12.9898)*math.sin(index*4.1414)
        sample = (math.sin(2*math.pi*130*t)*.5+noise*.15)*math.exp(-t*40)
        samples.append(struct.pack("<h",int(sample*12000)))
    with wave.open(str(audio_path),"wb") as audio:
        audio.setnchannels(1); audio.setsampwidth(2); audio.setframerate(22050)
        audio.writeframes(b"".join(samples))
    import_asset(audio_path,"/Game/Forest/Audio")
    assert level_system.save_current_level(), "Map save failed"
    ue.EditorAssetLibrary.save_directory("/Game/Forest",only_if_is_dirty=True,recursive=True)
    report["placed_instances"] = len(placement["instances"])
    report["status"] = "PASS"
    save_report()
except Exception as error:
    report["status"] = "FAIL"
    report["error"] = repr(error)
    save_report()
    raise
