"""Add owned navigation to the existing forest. Run with full UE Editor Python.

Run this after import_unreal_forest.py when regenerating the original forest.
Does not rerun the original importer or overwrite its historical QA reports.
"""
import json
import time
from pathlib import Path
import unreal as ue

ROOT = Path(__file__).resolve().parents[2]
PROJECT = ROOT / "unreal/Runehaven"
QA = ROOT / "docs/qa/unreal-controls-20261022"
QA.mkdir(parents=True, exist_ok=True)
MAP = "/Game/Forest/Maps/ForestEdge"
assert Path(ue.Paths.project_dir()).resolve() == PROJECT.resolve()
owner = json.loads((ROOT / "docs/qa/unreal-forest-foundation-20261022/map-owner.json").read_text(encoding="utf-8"))
assert Path(owner["project"]).resolve() == PROJECT.resolve() and owner["map"] == MAP
levels = ue.get_editor_subsystem(ue.LevelEditorSubsystem)
actors = ue.get_editor_subsystem(ue.EditorActorSubsystem)
assert levels.load_level(MAP), "Map load failed"
world = ue.get_editor_subsystem(ue.UnrealEditorSubsystem).get_editor_world()
assert world and world.get_path_name().split(".")[0] == MAP, "Wrong active map"
owned = [a for a in actors.get_all_level_actors() if a.actor_has_tag("ForestControlsNavigation")]
assert len(owned) <= 1, "Ambiguous navigation ownership"
volume = owned[0] if owned else actors.spawn_actor_from_class(ue.NavMeshBoundsVolume, ue.Vector(0, 0, 100))
assert volume
volume.tags = ["ForestControlsNavigation"]
volume.set_actor_label("ForestControlsNavigation")
# ActorFactoryVolume supplies a 200 cm box; measure rather than assume its size.
volume.set_actor_scale3d(ue.Vector(1, 1, 1))
center, extent = volume.get_actor_bounds(False)
assert min(extent.x, extent.y, extent.z) > 0, "Navigation volume has no brush"
volume.set_actor_scale3d(ue.Vector(1700 / extent.x, 1700 / extent.y, 500 / extent.z))
center, extent = volume.get_actor_bounds(False)
assert abs(extent.x-1700) < .1 and abs(extent.y-1700) < .1
# RuntimeGeneration=Dynamic builds from current collision, including all UCX obstacles.
# SupportedAgents is authoritative. Do not mutate an actor's radius/height separately
# from its internal NavDataConfig (UE explicitly rejects that mismatch on registration).
report = {"status": "RUNNING", "map": MAP, "bounds_center_cm": [center.x, center.y, center.z],
          "bounds_extent_cm": [extent.x, extent.y, extent.z], "agent_radius_cm": 40,
          "agent_height_cm": 180, "runtime_generation": "Dynamic",
          "editor_build_and_center_projection": "NOT_RUN", "runtime_path_verification": "NOT_RUN"}

def save_report():
    (QA / "navigation-setup.json").write_text(json.dumps(report, indent=2), encoding="utf-8")

save_report()
started = time.monotonic()
ue.EditorPythonScripting.set_keep_python_script_alive(True)
in_progress = False
finished = False

def finish_when_loaded(_delta):
    global in_progress, finished, callback
    if in_progress or finished:
        return
    # UE holds AsyncLoadLock for at least 16 ticks after map/assets finish loading.
    # Let the normal editor ticker release it; do not bypass the load lock.
    try:
        assert time.monotonic()-started < 30, "Navigation remained locked for 30 seconds"
        if ue.NavigationSystemV1.is_navigation_being_built_or_locked(world):
            return
        # Build/save can pump Slate. Disarm BEFORE either operation to prevent re-entry.
        in_progress = True
        ue.unregister_slate_post_tick_callback(callback)
        callback = None
        assert ue.ForestEditorLibrary.build_forest_navigation(world), "Navigation build or center projection failed"
        assert levels.save_current_level(), "Map save failed"
        report.update(status="PASS", editor_build_and_center_projection="PASS")
        ue.log("Runehaven controls navigation setup PASS; runtime paths require separate tests")
    except Exception as error:
        in_progress = True
        report.update(status="FAIL", error=repr(error))
        ue.log_error(str(error))
    finally:
        if in_progress:
            finished = True
            try:
                save_report()
            finally:
                try:
                    if callback is not None:
                        ue.unregister_slate_post_tick_callback(callback)
                        callback = None
                finally:
                    ue.EditorPythonScripting.set_keep_python_script_alive(False)

callback = ue.register_slate_post_tick_callback(finish_when_loaded)
