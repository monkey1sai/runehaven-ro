using UnrealBuildTool;
public class RunehavenEditorTarget : TargetRules
{
    public RunehavenEditorTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Editor;
        DefaultBuildSettings = BuildSettingsVersion.V7;
        IncludeOrderVersion = EngineIncludeOrderVersion.Unreal5_8;
        ExtraModuleNames.Add("Runehaven");
    }
}
