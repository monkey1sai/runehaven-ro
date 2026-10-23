"""Import only the generated rule Data Asset in this worktree's Unreal project."""
import json
from pathlib import Path
import unreal as ue

root=Path(__file__).resolve().parents[2]
project=root/'unreal/Runehaven'
assert Path(ue.Paths.project_dir()).resolve()==project.resolve(), 'Wrong project'
source=(project/'SourceData/catalog.json').read_text(encoding='utf-8')
assert json.loads(source)['version']=='RH-UE-RULES-2A-v1'
path='/Game/Rules/DA_DuelRules2A'
asset=ue.EditorAssetLibrary.load_asset(path) if ue.EditorAssetLibrary.does_asset_exist(path) else None
if asset is None:
    factory=ue.DataAssetFactory()
    factory.set_editor_property('data_asset_class',ue.DuelRulesDataAsset)
    asset=ue.AssetToolsHelpers.get_asset_tools().create_asset('DA_DuelRules2A','/Game/Rules',ue.DuelRulesDataAsset,factory)
assert isinstance(asset,ue.DuelRulesDataAsset), 'Unexpected existing asset type'
asset.set_editor_property('catalog_json',source)
assert ue.EditorAssetLibrary.save_loaded_asset(asset,only_if_is_dirty=False), 'Data Asset save failed'
assert asset.get_editor_property('catalog_json')==source
ue.log('Runehaven rules 2A Data Asset import PASS; C++ validation/parity is separate')
