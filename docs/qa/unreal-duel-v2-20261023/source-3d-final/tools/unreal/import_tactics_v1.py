"""Import the reviewed original tactical configuration into this worktree's project."""
import json
from pathlib import Path
import unreal as ue
root = Path(__file__).resolve().parents[2]
project = root / 'unreal/Runehaven'
assert Path(ue.Paths.project_dir()).resolve() == project.resolve(), 'Wrong project'
source = (project / 'SourceData/tactics-v1.json').read_text(encoding='utf-8')
assert json.loads(source)['version'] == 'RH-UE-TACTICS-v1'
path = '/Game/Rules/DA_DuelTacticsV1'
asset = ue.EditorAssetLibrary.load_asset(path) if ue.EditorAssetLibrary.does_asset_exist(path) else None
if asset is None:
    factory = ue.DataAssetFactory()
    factory.set_editor_property('data_asset_class', ue.DuelTacticsDataAsset)
    asset = ue.AssetToolsHelpers.get_asset_tools().create_asset('DA_DuelTacticsV1', '/Game/Rules', ue.DuelTacticsDataAsset, factory)
assert isinstance(asset, ue.DuelTacticsDataAsset), 'Unexpected existing asset type'
asset.set_editor_property('tactics_json', source)
assert ue.EditorAssetLibrary.save_loaded_asset(asset, only_if_is_dirty=False)
assert asset.get_editor_property('tactics_json') == source
ue.log('Runehaven tactics v1 imported and read back; live acceptance is separate')
