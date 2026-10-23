"""Read-only Unreal map/settings diagnosis; writes only its own QA JSON."""
import json
from pathlib import Path
import unreal as ue
root = Path(__file__).resolve().parents[2]
assert Path(ue.Paths.project_dir()).resolve() == (root / "unreal/Runehaven").resolve()
assert ue.get_editor_subsystem(ue.LevelEditorSubsystem).load_level("/Game/Forest/Maps/ForestEdge")
world = ue.get_editor_subsystem(ue.UnrealEditorSubsystem).get_editor_world()
nav = ue.NavigationSystemV1.get_navigation_system(world)
report = {"defaults": str(ue.get_default_object(ue.NavigationSystemV1).get_editor_property("supported_agents")),
          "world_agents": str(nav.get_editor_property("supported_agents")), "actors": []}
for actor in ue.get_editor_subsystem(ue.EditorActorSubsystem).get_all_level_actors():
    if isinstance(actor, (ue.RecastNavMesh, ue.NavMeshBoundsVolume)):
        report["actors"].append({"name": actor.get_name(), "class": actor.get_class().get_name(),
                                 "properties": str(actor.get_editor_property("supported_agents")) if isinstance(actor, ue.NavMeshBoundsVolume) else {
                                     "radius": actor.get_editor_property("agent_radius"),
                                     "height": actor.get_editor_property("agent_height"),
                                     "runtime_generation": str(actor.get_editor_property("runtime_generation"))}})
(root / "docs/qa/unreal-controls-20261022/navigation-diagnostic.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
