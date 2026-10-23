"""Exercise destructive material setup preconditions without loading Unreal."""
from pathlib import Path
import runpy
import sys
import types
import unittest


SCRIPT = Path(__file__).with_name("create-duel-material.py")
PROJECT = SCRIPT.resolve().parents[2] / "unreal" / "Runehaven"


class MaterialPreconditions(unittest.TestCase):
    def execute(self, module):
        previous = sys.modules.get("unreal")
        sys.modules["unreal"] = module
        try:
            runpy.run_path(str(SCRIPT), run_name="__main__")
        finally:
            if previous is None:
                del sys.modules["unreal"]
            else:
                sys.modules["unreal"] = previous

    def test_wrong_project_rejected_before_asset_access(self):
        module = types.SimpleNamespace(Paths=types.SimpleNamespace(project_dir=lambda: str(PROJECT / "other")))
        with self.assertRaisesRegex(AssertionError, "Wrong project"):
            self.execute(module)

    def test_wrong_asset_type_rejected_before_graph_mutation(self):
        class Material:
            pass

        module = types.SimpleNamespace(
            Paths=types.SimpleNamespace(project_dir=lambda: str(PROJECT)),
            AssetToolsHelpers=types.SimpleNamespace(get_asset_tools=lambda: object()),
            MaterialEditingLibrary=object(),
            EditorAssetLibrary=types.SimpleNamespace(does_asset_exist=lambda path: True),
            load_asset=lambda path: object(), Material=Material,
        )
        with self.assertRaisesRegex(AssertionError, "Unexpected existing asset type"):
            self.execute(module)


if __name__ == "__main__":
    unittest.main()
