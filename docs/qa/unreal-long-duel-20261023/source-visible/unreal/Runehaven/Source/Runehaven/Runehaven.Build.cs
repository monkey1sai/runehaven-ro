using UnrealBuildTool;
public class Runehaven : ModuleRules
{
    public Runehaven(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PublicDependencyModuleNames.AddRange(new[] { "Core", "CoreUObject", "Engine", "InputCore", "Json", "SlateCore", "Slate", "NavigationSystem" });
        if (Target.Platform == UnrealTargetPlatform.Win64) PublicSystemLibraries.Add("bcrypt.lib"); // QA evidence SHA256; no credentials.
    }
}
