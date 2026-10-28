#pragma once
#include "CoreMinimal.h"

class FDuelProfile;

struct FDuelDamageResult
{
    double Amount=0;
    FString Outcome=TEXT("hit");
};
using FDuelEligibility=TFunction<FString(const FString&,const FString&,const FString&,int64)>;
using FDuelDamagePolicy=TFunction<FDuelDamageResult(const FString&,const FString&,const FString&,double)>;
using FDuelPeriodicDamagePolicy=TFunction<double(const FString&,const FString&,const FString&,double)>;
using FDuelCastStarted=TFunction<void(const FString&,const FString&,bool)>;
enum class EDuelDamageMode { V1, AttackV2 };
struct FDuelDefenseState { bool Valid=false,Alive=false,Controlled=false,Casting=false; };

// v1 pure rules. Neither rendering nor animation advances this clock.
class FDuelCombat final
{
public:
    ~FDuelCombat();
    static TUniquePtr<FDuelCombat> Create(const FString& ConfigJson,FString& Error,
        FDuelEligibility Eligibility={},FDuelDamagePolicy DamagePolicy={},EDuelDamageMode Mode=EDuelDamageMode::V1,FDuelPeriodicDamagePolicy PeriodicPolicy={});
    FString Execute(const FString& CommandJson);
    bool AdvanceTo(double TimeMs,FString& Error,bool IncludeEnd=true);
    FString Snapshot(bool IncludeEvents=true) const;
    FString EventsSince(double Cursor,FString& Error) const;
    FString EligibilityTrace() const;
    int64 Time() const;
    int32 EventCount() const;
    const FString& Fault() const;
    FDuelDefenseState DefenseState(const FString& Actor) const;
    // Own state only: no movement, target, range, LOS query or trace side effect.
    bool OwnReady(const FString& Actor,const FString& Skill) const;
    FString OwnBlockReason(const FString& Actor,const FString& Skill) const;
    int64 NextDeadline() const;
    void SetClassTarget(const FString& Actor,const FString& Target);
    void EndClassPets();
    bool Visible(const FString& Actor) const;
    double MovementMultiplier(const FString& Actor) const;
    void ObserveCastStarts(FDuelCastStarted Observer);
    void ObserveEvents(TFunction<void(int32,const FString&,const FString&)> Observer);
private:
    struct FState;
    explicit FDuelCombat(TUniquePtr<FState> InState);
    TUniquePtr<FState> State;
};

// Scoped counterpart of DuelWorld's two-actor owner/whitelist adapter, without arena/AI.
// Profile IDs must have been issued as player and enemy by the 2A factory.
class FDuelV1Session final
{
public:
    ~FDuelV1Session();
    static TUniquePtr<FDuelV1Session> Create(const FString& CatalogJson,
        TSharedPtr<const FDuelProfile> Player,TSharedPtr<const FDuelProfile> Enemy,
        FString& Error,FDuelEligibility SpatialQuery={});
    FDuelCombat& Core() { return *Combat; }
    FString RngSnapshot() const;
private:
    FDuelV1Session();
    struct FPolicy;
    TSharedPtr<FPolicy> Policy;
    TUniquePtr<FDuelCombat> Combat;
};
