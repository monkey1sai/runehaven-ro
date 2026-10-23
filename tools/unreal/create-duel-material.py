"""Create only the scene training tint material; leave forest source materials intact."""
import unreal as ue
from pathlib import Path

project = Path(__file__).resolve().parents[2] / "unreal" / "Runehaven"
assert Path(ue.Paths.project_dir()).resolve() == project.resolve(), "Wrong project"

path = "/Game/Rules/M_DuelPulse"
assets = ue.AssetToolsHelpers.get_asset_tools()
edit = ue.MaterialEditingLibrary
material = ue.load_asset(path) if ue.EditorAssetLibrary.does_asset_exist(path) else assets.create_asset("M_DuelPulse", "/Game/Rules", ue.Material, ue.MaterialFactoryNew())
assert isinstance(material, ue.Material), "Unexpected existing asset type"
edit.delete_all_material_expressions(material)
color = edit.create_material_expression(material, ue.MaterialExpressionVectorParameter)
color.set_editor_property("parameter_name", "BaseColor")
color.set_editor_property("default_value", ue.LinearColor(.12, .45, .55, 1))
edit.connect_material_property(color, "RGB", ue.MaterialProperty.MP_BASE_COLOR)
rough = edit.create_material_expression(material, ue.MaterialExpressionConstant)
rough.set_editor_property("r", .75)
edit.connect_material_property(rough, "", ue.MaterialProperty.MP_ROUGHNESS)
edit.recompile_material(material)
assert ue.EditorAssetLibrary.save_loaded_asset(material)
ue.log("DUEL_MATERIAL_PASS " + material.get_path_name())
ue.SystemLibrary.quit_editor()
