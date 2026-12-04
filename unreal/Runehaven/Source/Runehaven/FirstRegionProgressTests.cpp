#include "FirstRegionProgress.h"

#if WITH_DEV_AUTOMATION_TESTS
#include "DuelClassesNative.h"
#include "HAL/FileManager.h"
#include "Misc/AutomationTest.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Misc/ScopeExit.h"
#if PLATFORM_WINDOWS
#include "Windows/WindowsHWrapper.h"
#endif

namespace
{
FString UniqueFirstRegionTestPath()
{
    return FPaths::ProjectSavedDir() / TEXT("Automation") / (FGuid::NewGuid().ToString() + TEXT(".json"));
}
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FFirstRegionProgressRoundTrip, "Runehaven.FirstRegion.Progress.RoundTrip",
    EAutomationTestFlags_ApplicationContextMask | EAutomationTestFlags::EngineFilter)

bool FFirstRegionProgressRoundTrip::RunTest(const FString&)
{
    const FString Path = UniqueFirstRegionTestPath();
    ON_SCOPE_EXIT { IFileManager::Get().Delete(*Path, false, true, true); };
    FString Error;
    auto Store = FFirstRegionProgress::Open(Path, Error);
    if (!TestTrue(TEXT("Missing save opens empty"), Store.IsValid())) return false;

    for (const FString& Job : DuelClassesV1::Jobs())
    {
        TestTrue(Job + TEXT(" starts uncreated"), Store->Character(Job) == nullptr);
        if (!TestTrue(Job + TEXT(" can be created"), Store->Create(Job, Error))) return false;
        const auto* Slot = Store->Character(Job);
        if (!TestNotNull(Job + TEXT(" has a character"), Slot)) return false;
        TestEqual(Job + TEXT(" begins at level one"), Slot->Level(), 1);
        TestEqual(Job + TEXT(" begins at encounter one"), Slot->NextEncounterSequence(), 1);
        TestEqual(Job + TEXT(" begins with zero level stat bonus"), Slot->CombatModifiers().LevelStatBonus, 0);
        TestEqual(Job + TEXT(" begins with zero gear stat bonus"), Slot->CombatModifiers().GearStatBonus, 0);
    }

    const FString Job = DuelClassesV1::Jobs()[0];
    const FString OtherJob = DuelClassesV1::Jobs()[1];
    TestFalse(TEXT("Duplicate creation rejected"), Store->Create(Job, Error));
    TestFalse(TEXT("Unknown creation rejected"), Store->Create(TEXT("unknown"), Error));
    TestFalse(TEXT("Cannot equip before drop"), Store->Equip(Job, Error));
    TestTrue(TEXT("Encounter outside sequence rejected"), Store->Reward(Job, 2, Error) == EFirstRegionReward::Failed);
    TestTrue(TEXT("First encounter rewarded"), Store->Reward(Job, 1, Error) == EFirstRegionReward::Applied);
    TestTrue(TEXT("Repeated encounter is idempotent"), Store->Reward(Job, 1, Error) == EFirstRegionReward::Duplicate);
    TestEqual(TEXT("First victory advances to level two"), Store->Character(Job)->Level(), 2);
    TestEqual(TEXT("First victory gives one level stat point"), Store->Character(Job)->CombatModifiers().LevelStatBonus, 1);
    TestEqual(TEXT("Unequipped drop grants no stat bonus"), Store->Character(Job)->CombatModifiers().GearStatBonus, 0);
    TestFalse(TEXT("Upgrade requires three victories"), Store->Upgrade(Job, Error));
    TestTrue(TEXT("Reward item can be equipped"), Store->Equip(Job, Error));
    TestEqual(TEXT("Equipped drop grants one rank of stat bonus"), Store->Character(Job)->CombatModifiers().GearStatBonus, 1);

    Store = FFirstRegionProgress::Open(Path, Error);
    if (!TestTrue(TEXT("Save reopens"), Store.IsValid())) return false;
    TestTrue(TEXT("Duplicate suppression survives reopen"), Store->Reward(Job, 1, Error) == EFirstRegionReward::Duplicate);
    TestEqual(TEXT("Duplicate preserves precise XP"), Store->Character(Job)->Experience, int64(100));
    TestEqual(TEXT("Equipped rank restored"), Store->Character(Job)->CombatModifiers().GearStatBonus, 1);
    TestEqual(TEXT("Other class victories independent"), Store->Character(OtherJob)->Victories, 0);
    TestTrue(TEXT("Second encounter rewarded"), Store->Reward(Job, 2, Error) == EFirstRegionReward::Applied);
    TestTrue(TEXT("Third encounter rewarded"), Store->Reward(Job, 3, Error) == EFirstRegionReward::Applied);
    TestEqual(TEXT("Third victory advances to level three"), Store->Character(Job)->Level(), 3);
    TestTrue(TEXT("Rank upgrade available"), Store->Upgrade(Job, Error));
    TestTrue(TEXT("Repeating upgrade is idempotent"), Store->Upgrade(Job, Error));
    TestTrue(TEXT("Can continue after hitting level cap"), Store->Reward(Job, 4, Error) == EFirstRegionReward::Applied);

    Store = FFirstRegionProgress::Open(Path, Error);
    if (!TestTrue(TEXT("Upgraded save reopens"), Store.IsValid())) return false;
    const auto* Slot = Store->Character(Job);
    if (!TestNotNull(TEXT("Original character restored"), Slot)) return false;
    TestEqual(TEXT("XP keeps accruing after cap"), Slot->Experience, int64(400));
    TestEqual(TEXT("Level remains capped"), Slot->Level(), 3);
    TestEqual(TEXT("Two earned level stat points restored"), Slot->CombatModifiers().LevelStatBonus, 2);
    TestEqual(TEXT("Two equipped gear ranks restored"), Slot->CombatModifiers().GearStatBonus, 2);
    TestEqual(TEXT("Next sequence restored"), Slot->NextEncounterSequence(), 5);
    return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FFirstRegionProgressConflict, "Runehaven.FirstRegion.Progress.SaveConflict",
    EAutomationTestFlags_ApplicationContextMask | EAutomationTestFlags::EngineFilter)

bool FFirstRegionProgressConflict::RunTest(const FString&)
{
    const FString Path = UniqueFirstRegionTestPath();
    ON_SCOPE_EXIT { IFileManager::Get().Delete(*Path, false, true, true); };
    FString Error;
    const FString Job = DuelClassesV1::Jobs()[0];
    const FString OtherJob = DuelClassesV1::Jobs()[1];
    auto Primary = FFirstRegionProgress::Open(Path, Error);
    auto Stale = FFirstRegionProgress::Open(Path, Error);
    if (!TestTrue(TEXT("Both stores open before first write"), Primary.IsValid() && Stale.IsValid())) return false;
    if (!TestTrue(TEXT("Initial save committed"), Primary->Create(Job, Error))) return false;
    TestFalse(TEXT("Stale writer cannot replace newer save"), Stale->Create(OtherJob, Error));
    TestTrue(TEXT("Failed mutation does not update memory"), Stale->Character(OtherJob) == nullptr);

    TArray<uint8> GoodDocument;
    if (!TestTrue(TEXT("Read committed document"), FFileHelper::LoadFileToArray(GoodDocument, *Path))) return false;
    const FString BadDocument = TEXT("{\"version\":99,\"characters\":{}}");
    if (!TestTrue(TEXT("Simulate unknown save version"), FFileHelper::SaveStringToFile(BadDocument, *Path))) return false;
    TArray<uint8> BadBytes;
    if (!TestTrue(TEXT("Read unsupported save bytes"), FFileHelper::LoadFileToArray(BadBytes, *Path))) return false;
    TestFalse(TEXT("Unknown version does not open"), FFirstRegionProgress::Open(Path, Error).IsValid());
    TestTrue(TEXT("Unexpected save change reports a conflict"), Primary->Reward(Job, 1, Error) == EFirstRegionReward::Conflict);
    TestEqual(TEXT("Failed reward leaves sequence available"), Primary->Character(Job)->NextEncounterSequence(), 1);
    TArray<uint8> AfterFailure;
    TestTrue(TEXT("Read preserved document"), FFileHelper::LoadFileToArray(AfterFailure, *Path));
    TestTrue(TEXT("Invalid save preserved byte-for-byte"), AfterFailure == BadBytes);

    if (!TestTrue(TEXT("Restore original test document"), FFileHelper::SaveArrayToFile(GoodDocument, *Path))) return false;
    TestTrue(TEXT("Retry after recovery grants once"), Primary->Reward(Job, 1, Error) == EFirstRegionReward::Applied);
    TestTrue(TEXT("Retry remains idempotent"), Primary->Reward(Job, 1, Error) == EFirstRegionReward::Duplicate);
    TestEqual(TEXT("Reward amount unchanged by retries"), Primary->Character(Job)->Experience, int64(100));

    auto OtherWriter = FFirstRegionProgress::Open(Path, Error);
    if (!TestTrue(TEXT("Second writer creates an independent slot"), OtherWriter && OtherWriter->Create(OtherJob, Error))) return false;
    TestTrue(TEXT("New win detects the other writer"), Primary->Reward(Job, 2, Error) == EFirstRegionReward::Conflict);
    Primary = FFirstRegionProgress::Open(Path, Error);
    if (!TestTrue(TEXT("Reload retains independent slot"), Primary && Primary->Character(OtherJob))) return false;
    TestEqual(TEXT("Pending encounter remains eligible"), Primary->Character(Job)->NextEncounterSequence(), 2);
    TestTrue(TEXT("Retry pays pending encounter exactly once"), Primary->Reward(Job, 2, Error) == EFirstRegionReward::Applied);
    TestTrue(TEXT("Superseded writer cannot pay same sequence again"), OtherWriter->Reward(Job, 2, Error) == EFirstRegionReward::Conflict);
    OtherWriter = FFirstRegionProgress::Open(Path, Error);
    if (!TestTrue(TEXT("Can reopen winning writer's state"), OtherWriter.IsValid())) return false;
    TestTrue(TEXT("Superseded win is ineligible after reopen"), OtherWriter->Character(Job)->NextEncounterSequence()!=2);
#if PLATFORM_WINDOWS
    // Keep the old file readable but deny atomic replacement until the handle closes.
    const FString AbsolutePath = FPaths::ConvertRelativePathToFull(Path);
    HANDLE Reader = ::CreateFileW(*AbsolutePath, GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, nullptr);
    if (!TestTrue(TEXT("Acquired non-delete-sharing read handle"), Reader != INVALID_HANDLE_VALUE)) return false;
    const auto Blocked = Primary->Reward(Job, 3, Error);
    ::CloseHandle(Reader);
    TestTrue(TEXT("Replacement failure is retryable I/O"), Blocked == EFirstRegionReward::Failed);
    TestEqual(TEXT("Replacement failure preserves memory"), Primary->Character(Job)->Victories, 2);
    const auto Unchanged = FFirstRegionProgress::Open(Path, Error);
    if (!TestTrue(TEXT("Original file survives failed replacement"), Unchanged && Unchanged->Character(Job))) return false;
    TestEqual(TEXT("Original save retains two wins"), Unchanged->Character(Job)->Victories, 2);
    TestTrue(TEXT("Same win commits after releasing handle"), Primary->Reward(Job, 3, Error) == EFirstRegionReward::Applied);
#endif
    return true;
}
#endif
