"""Regression for Slate pumping during navigation build/save, without an Editor."""
import ast
from pathlib import Path
from types import SimpleNamespace as NS
import unittest

class CallbackTest(unittest.TestCase):
    def setup_callback(self, *, locked=False, query_error=False, save_error=False, report_error=False):
        source = ast.parse(Path(__file__).with_name("configure_unreal_controls.py").read_text(encoding="utf-8"))
        function = next(n for n in source.body if isinstance(n, ast.FunctionDef) and n.name == "finish_when_loaded")
        calls = {"build": 0, "save": 0, "unregister": 0, "keep": True}
        env = {"in_progress": False, "finished": False, "callback": 123, "started": 0,
               "time": NS(monotonic=lambda: 1), "world": object(), "report": {"status": "RUNNING"}}
        def query(_):
            if query_error: raise RuntimeError("query failed")
            return locked
        def build(_):
            calls["build"] += 1
            env["finish_when_loaded"](0)  # Engine build may pump a nested Slate tick.
            return True
        def save():
            calls["save"] += 1
            env["finish_when_loaded"](0)  # Save dialogs may pump another nested tick.
            return not save_error
        def report():
            if report_error: raise OSError("report unavailable")
        def unregister(_): calls["unregister"] += 1
        def keep(value): calls["keep"] = value
        env.update(ue=NS(NavigationSystemV1=NS(is_navigation_being_built_or_locked=query),
                         ForestEditorLibrary=NS(build_forest_navigation=build),
                         EditorPythonScripting=NS(set_keep_python_script_alive=keep),
                         unregister_slate_post_tick_callback=unregister, log=lambda _: None, log_error=lambda _: None),
                   levels=NS(save_current_level=save), save_report=report)
        exec(compile(ast.Module(body=[function], type_ignores=[]), str(__file__), "exec"), env)
        return env, calls

    def test_build_and_save_cannot_reenter(self):
        env,calls=self.setup_callback(); env["finish_when_loaded"](0); env["finish_when_loaded"](0)
        self.assertEqual(calls,{"build":1,"save":1,"unregister":1,"keep":False})
        self.assertEqual(env["report"]["status"],"PASS")
        self.assertNotIn("error",env["report"])

    def test_locked_wait_preserves_callback(self):
        env,calls=self.setup_callback(locked=True); env["finish_when_loaded"](0)
        self.assertEqual(calls,{"build":0,"save":0,"unregister":0,"keep":True})

    def test_failure_never_becomes_pass(self):
        for options in ({"query_error":True},{"save_error":True}):
            env,calls=self.setup_callback(**options); env["finish_when_loaded"](0); env["finish_when_loaded"](0)
            self.assertEqual(env["report"]["status"],"FAIL")
            self.assertFalse(calls["keep"])
            self.assertEqual(calls["unregister"],1)

    def test_report_failure_still_releases_keepalive(self):
        env,calls=self.setup_callback(report_error=True)
        with self.assertRaises(OSError): env["finish_when_loaded"](0)
        self.assertFalse(calls["keep"])

if __name__ == "__main__": unittest.main()
