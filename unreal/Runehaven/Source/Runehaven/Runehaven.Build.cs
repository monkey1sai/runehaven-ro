using UnrealBuildTool;
public class Runehaven : ModuleRules
{
    public Runehaven(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PublicDependencyModuleNames.AddRange(new[] { "Core", "CoreUObject", "Engine", "InputCore", "Json", "SlateCore", "Slate", "NavigationSystem" });
        // The formal Forest entrance reads these two catalogs through FFileHelper.
        RuntimeDependencies.Add("$(ProjectDir)/SourceData/classes-catalog.json", StagedFileType.NonUFS);
        RuntimeDependencies.Add("$(ProjectDir)/SourceData/growth-catalog.json", StagedFileType.NonUFS);
        if (Target.Platform == UnrealTargetPlatform.Win64) PublicSystemLibraries.Add("bcrypt.lib"); // QA evidence SHA256; no credentials.
    }
}
