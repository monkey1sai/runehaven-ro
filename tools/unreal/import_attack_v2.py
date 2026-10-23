"""Create the original v2 policy Data Asset in the selected Runehaven worktree only."""
import json
from pathlib import Path
import unreal as ue
root = Path(__file__).resolve().parents[2]
project = root / 'unreal/Runehaven'
assert Path(ue.Paths.project_dir()).resolve() == project.resolve(), 'Wrong project'
source = (project / 'SourceData/attack-v2.json').read_text(encoding='utf-8')
assert json.loads(source)['version'] == 'RH-UE-ATTACK-v2'
path = '/Game/Rules/DA_DuelAttackV2'
asset = ue.EditorAssetLibrary.load_asset(path) if ue.EditorAssetLibrary.does_asset_exist(path) else None
if asset is None:
    factory = ue.DataAssetFactory()
    factory.set_editor_property('data_asset_class', ue.DuelAttackDataAsset)
    asset = ue.AssetToolsHelpers.get_asset_tools().create_asset('DA_DuelAttackV2', '/Game/Rules', ue.DuelAttackDataAsset, factory)
assert isinstance(asset, ue.DuelAttackDataAsset), 'Unexpected existing asset type'
asset.set_editor_property('attack_json', source)
assert ue.EditorAssetLibrary.save_loaded_asset(asset, only_if_is_dirty=False)
assert asset.get_editor_property('attack_json') == source
ue.log('Runehaven attack v2 Data Asset imported; runtime verification is separate')
