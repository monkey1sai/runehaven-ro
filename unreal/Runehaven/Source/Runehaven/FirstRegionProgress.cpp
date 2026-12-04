#include "FirstRegionProgress.h"

#include "DuelClassesNative.h"
#include "Containers/StringConv.h"
#include "Dom/JsonObject.h"
#include "GenericPlatform/GenericPlatformFile.h"
#include "HAL/CriticalSection.h"
#include "HAL/PlatformFileManager.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"

#if PLATFORM_WINDOWS
#include "Windows/WindowsHWrapper.h"
#elif PLATFORM_UNIX || PLATFORM_MAC
#include <cstdio>
#include <unistd.h>
#endif

namespace
{
constexpr int32 ProgressSaveVersion = 1;
constexpr int32 ProgressMaxSaveBytes = 16 * 1024;
constexpr int32 ProgressExperiencePerVictory = 100;
constexpr int32 ProgressLevelTwoExperience = 100;
constexpr int32 ProgressLevelThreeExperience = 300;
constexpr int32 ProgressUpgradeVictories = 3;
constexpr int32 ProgressMaxGearRank = 2;

bool IsProgressJob(const FString& Job)
{
    return DuelClassesV1::Jobs().ContainsByPredicate([&Job](const FString& Known)
    {
        return Known.Equals(Job, ESearchCase::CaseSensitive);
    });
}

bool ReadProgressDocument(const FString& Path, TArray<uint8>& Document, FString& Error)
{
    IPlatformFile& Files = FPlatformFileManager::Get().GetPlatformPhysical();
    TUniquePtr<IFileHandle> File(Files.OpenRead(*Path));
    if (!File && !Files.FileExists(*Path) && !Files.DirectoryExists(*Path))
    {
        Document.Reset();
        return true;
    }
    const int64 Size = File ? File->Size() : 0;
    if (Size > 0 && Size <= ProgressMaxSaveBytes)
    {
        Document.SetNumUninitialized(static_cast<int32>(Size));
        if (File->Read(Document.GetData(), Size)) return true;
    }
    Error = TEXT("Unable to read the first-region save.");
    return false;
}

bool ReadProgressInteger(const FJsonObject& Object, const TCHAR* Key, int32 Max, int32& Out)
{
    const TSharedPtr<FJsonValue> Field = Object.TryGetField(Key);
    if (!Field || Field->Type != EJson::Number) return false;
    const double Number = Field->AsNumber();
    if (!FMath::IsFinite(Number) || Number < 0 || Number > Max || FMath::FloorToDouble(Number) != Number)
        return false;
    Out = static_cast<int32>(Number);
    return true;
}

bool DecodeProgressDocument(const FString& Document, TMap<FString, FFirstRegionCharacter>& Characters)
{
    TSharedPtr<FJsonObject> Root;
    const TSharedPtr<FJsonObject>* Slots = nullptr;
    int32 Version = 0;
    if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Document), Root) || !Root ||
        Root->Values.Num() != 2 || !ReadProgressInteger(*Root, TEXT("version"), MAX_int32, Version) ||
        Version != ProgressSaveVersion || !Root->TryGetObjectField(TEXT("characters"), Slots))
        return false;

    for (const FString& Job : DuelClassesV1::Jobs())
    {
        const TSharedPtr<FJsonValue> SlotField = (*Slots)->TryGetField(Job);
        if (!SlotField) continue;
        if (SlotField->Type != EJson::Object) return false;
        const TSharedPtr<FJsonObject> Slot = SlotField->AsObject();
        FFirstRegionCharacter Character;
        const TSharedPtr<FJsonValue> Equipped = Slot->TryGetField(TEXT("equipped"));
        if (Slot->Values.Num() != 3 ||
            !ReadProgressInteger(*Slot, TEXT("victories"), MAX_int32, Character.Victories) ||
            !ReadProgressInteger(*Slot, TEXT("gearRank"), ProgressMaxGearRank, Character.GearRank) ||
            !Equipped || Equipped->Type != EJson::Boolean)
            return false;

        Character.Experience = int64(Character.Victories) * ProgressExperiencePerVictory;
        Character.bGearEquipped = Equipped->AsBool();
        if ((Character.GearRank == 0) != (Character.Victories == 0) ||
            (Character.GearRank == 0 && Character.bGearEquipped) ||
            (Character.GearRank == ProgressMaxGearRank && Character.Victories < ProgressUpgradeVictories))
            return false;
        Characters.Add(Job, Character);
    }
    return Characters.Num() == (*Slots)->Values.Num();
}

bool InstallProgressFile(const FString& Temporary, const FString& Destination, bool bReplace)
{
#if PLATFORM_WINDOWS
    const DWORD Flags = MOVEFILE_WRITE_THROUGH | (bReplace ? MOVEFILE_REPLACE_EXISTING : 0);
    return ::MoveFileExW(*Temporary, *Destination, Flags) != 0;
#elif PLATFORM_UNIX || PLATFORM_MAC
    const FTCHARToUTF8 Source(*Temporary);
    const FTCHARToUTF8 Target(*Destination);
    return bReplace ? ::rename(Source.Get(), Target.Get()) == 0 : ::link(Source.Get(), Target.Get()) == 0;
#else
    return false;
#endif
}

bool WriteProgressDocument(const FString& Path, const TArray<uint8>& Document, bool bReplace)
{
    IPlatformFile& Files = FPlatformFileManager::Get().GetPlatformPhysical();
    const FString Directory = FPaths::GetPath(Path);
    if (!Files.DirectoryExists(*Directory) && !Files.CreateDirectoryTree(*Directory)) return false;

    const FString Temporary = Path + TEXT(".") + FGuid::NewGuid().ToString(EGuidFormats::Digits) + TEXT(".tmp");
    TUniquePtr<IFileHandle> File(Files.OpenWrite(*Temporary));
    const bool bFlushed = File && File->Write(Document.GetData(), Document.Num()) &&
        File->Flush(true);
    File.Reset();

    const bool bInstalled = bFlushed && InstallProgressFile(Temporary, Path, bReplace);
    if (Files.FileExists(*Temporary)) Files.DeleteFile(*Temporary);
    return bInstalled;
}
}

int32 FFirstRegionCharacter::Level() const
{
    if (Experience >= ProgressLevelThreeExperience) return 3;
    return Experience >= ProgressLevelTwoExperience ? 2 : 1;
}

int32 FFirstRegionCharacter::NextEncounterSequence() const
{
    return Victories < MAX_int32 ? Victories + 1 : 0;
}

FFirstRegionCombatModifiers FFirstRegionCharacter::CombatModifiers() const
{
    return {Level() - 1, bGearEquipped ? GearRank : 0};
}

FString FFirstRegionProgress::DefaultPath()
{
    return FPaths::ProjectSavedDir() / TEXT("SaveGames/FirstRegionProgress.json");
}

TUniquePtr<FFirstRegionProgress> FFirstRegionProgress::Open(const FString& Path, FString& Error)
{
    Error.Reset();
    if (Path.IsEmpty())
    {
        Error = TEXT("Missing first-region save path.");
        return nullptr;
    }

    TUniquePtr<FFirstRegionProgress> Store(new FFirstRegionProgress());
    Store->SavePath = FPaths::ConvertRelativePathToFull(Path);
    if (!ReadProgressDocument(Store->SavePath, Store->LastDocument, Error)) return nullptr;
    if (Store->LastDocument.IsEmpty()) return Store;

    FString Document;
    FFileHelper::BufferToString(Document, Store->LastDocument.GetData(), Store->LastDocument.Num());
    if (!DecodeProgressDocument(Document, Store->Characters))
    {
        Error = TEXT("Invalid or unsupported first-region save.");
        return nullptr;
    }
    return Store;
}

const FFirstRegionCharacter* FFirstRegionProgress::Character(const FString& Job) const
{
    return IsProgressJob(Job) ? Characters.Find(Job) : nullptr;
}

bool FFirstRegionProgress::Create(const FString& Job, FString& Error)
{
    Error.Reset();
    if (!IsProgressJob(Job) || Characters.Contains(Job))
    {
        Error = TEXT("Cannot create that first-region character.");
        return false;
    }
    auto Candidate = Characters;
    Candidate.Add(Job, FFirstRegionCharacter{});
    return Commit(MoveTemp(Candidate), Error);
}

EFirstRegionReward FFirstRegionProgress::Reward(const FString& Job, int32 EncounterSequence, FString& Error)
{
    Error.Reset();
    const FFirstRegionCharacter* Current = Character(Job);
    if (!Current || EncounterSequence <= 0 || EncounterSequence > int64(Current->Victories) + 1)
    {
        Error = TEXT("Invalid first-region encounter sequence.");
        return EFirstRegionReward::Failed;
    }
    if (EncounterSequence <= Current->Victories) return EFirstRegionReward::Duplicate;

    auto Candidate = Characters;
    auto& Updated = Candidate.FindChecked(Job);
    ++Updated.Victories;
    Updated.Experience += ProgressExperiencePerVictory;
    if (Updated.GearRank == 0) Updated.GearRank = 1;
    bool bConflict = false;
    if (Commit(MoveTemp(Candidate), Error, &bConflict)) return EFirstRegionReward::Applied;
    return bConflict ? EFirstRegionReward::Conflict : EFirstRegionReward::Failed;
}

bool FFirstRegionProgress::Equip(const FString& Job, FString& Error)
{
    Error.Reset();
    const FFirstRegionCharacter* Current = Character(Job);
    if (!Current || Current->GearRank == 0)
    {
        Error = TEXT("Win an encounter to earn first-region equipment.");
        return false;
    }
    if (Current->bGearEquipped) return true;
    auto Candidate = Characters;
    Candidate.FindChecked(Job).bGearEquipped = true;
    return Commit(MoveTemp(Candidate), Error);
}

bool FFirstRegionProgress::Upgrade(const FString& Job, FString& Error)
{
    Error.Reset();
    const FFirstRegionCharacter* Current = Character(Job);
    if (!Current || Current->Victories < ProgressUpgradeVictories)
    {
        Error = TEXT("Win three encounters to upgrade first-region equipment.");
        return false;
    }
    if (Current->GearRank == ProgressMaxGearRank) return true;
    auto Candidate = Characters;
    Candidate.FindChecked(Job).GearRank = ProgressMaxGearRank;
    return Commit(MoveTemp(Candidate), Error);
}

bool FFirstRegionProgress::Commit(TMap<FString, FFirstRegionCharacter> Candidate, FString& Error, bool* bConflict)
{
#if PLATFORM_WINDOWS || PLATFORM_UNIX || PLATFORM_MAC
    UE::FPlatformSystemWideMutex Lock(TEXT("RunehavenFirstRegionProgress"), FTimespan::FromSeconds(1));
    if (!Lock.IsValid())
    {
        Error = TEXT("First-region save is busy. Try again.");
        return false;
    }
#endif
    TArray<uint8> CurrentDocument;
    if (!ReadProgressDocument(SavePath, CurrentDocument, Error)) return false;
    if (CurrentDocument != LastDocument)
    {
        if (bConflict) *bConflict = true;
        Error = TEXT("First-region save changed elsewhere. Reopen the save.");
        return false;
    }

    auto Root = MakeShared<FJsonObject>();
    auto Slots = MakeShared<FJsonObject>();
    for (const FString& Job : DuelClassesV1::Jobs())
    {
        const FFirstRegionCharacter* Slot = Candidate.Find(Job);
        if (!Slot) continue;
        auto Object = MakeShared<FJsonObject>();
        Object->SetNumberField(TEXT("victories"), Slot->Victories);
        Object->SetNumberField(TEXT("gearRank"), Slot->GearRank);
        Object->SetBoolField(TEXT("equipped"), Slot->bGearEquipped);
        Slots->SetObjectField(Job, Object);
    }
    Root->SetNumberField(TEXT("version"), ProgressSaveVersion);
    Root->SetObjectField(TEXT("characters"), Slots);
    FString Document;
    if (!FJsonSerializer::Serialize(Root, TJsonWriterFactory<>::Create(&Document)))
    {
        Error = TEXT("Unable to encode the first-region save.");
        return false;
    }
    const FTCHARToUTF8 Bytes(*Document);
    TArray<uint8> Encoded;
    Encoded.Append(reinterpret_cast<const uint8*>(Bytes.Get()), Bytes.Length());
    if (!WriteProgressDocument(SavePath, Encoded, !LastDocument.IsEmpty()))
    {
        Error = TEXT("Unable to commit the first-region save. Try again.");
        return false;
    }
    Characters = MoveTemp(Candidate);
    LastDocument = MoveTemp(Encoded);
    return true;
}
