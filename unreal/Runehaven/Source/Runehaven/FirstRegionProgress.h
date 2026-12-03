#pragma once

#include "CoreMinimal.h"

struct FFirstRegionCombatModifiers
{
    int32 LevelStatBonus = 0;
    int32 GearStatBonus = 0;
};

struct FFirstRegionCharacter
{
    int64 Experience = 0;
    int32 Victories = 0;
    int32 GearRank = 0;
    bool bGearEquipped = false;

    int32 Level() const;
    int32 NextEncounterSequence() const;
    FFirstRegionCombatModifiers CombatModifiers() const;
};

enum class EFirstRegionReward { Failed, Applied, Duplicate, Conflict };

// One local slot per job. Access on the game thread; independently opened stores
// compare their last read against the save on disk before replacing it.
class FFirstRegionProgress final
{
public:
    static FString DefaultPath();
    static TUniquePtr<FFirstRegionProgress> Open(const FString& Path, FString& Error);

    // Reacquire this pointer after a successful mutation.
    const FFirstRegionCharacter* Character(const FString& Job) const;
    bool Create(const FString& Job, FString& Error);
    EFirstRegionReward Reward(const FString& Job, int32 EncounterSequence, FString& Error);
    bool Equip(const FString& Job, FString& Error);
    bool Upgrade(const FString& Job, FString& Error);

private:
    FFirstRegionProgress() = default;
    bool Commit(TMap<FString, FFirstRegionCharacter> Candidate, FString& Error, bool* bConflict = nullptr);

    FString SavePath;
    TArray<uint8> LastDocument;
    TMap<FString, FFirstRegionCharacter> Characters;
};
