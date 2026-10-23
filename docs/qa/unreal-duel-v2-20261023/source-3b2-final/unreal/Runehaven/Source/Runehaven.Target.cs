using UnrealBuildTool;
public class RunehavenTarget : TargetRules
{
    public RunehavenTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Game;
        DefaultBuildSettings = BuildSettingsVersion.V7;
        IncludeOrderVersion = EngineIncludeOrderVersion.Unreal5_8;
        ExtraModuleNames.Add("Runehaven");
    }
}
