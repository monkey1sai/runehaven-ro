#pragma once
#include "CoreMinimal.h"
#include "DuelAttack.h"
#include "DuelBrain.h"

class FDuelProfile;
class FJsonObject;
class FJsonValue;
// Units: cm, simulation time: integer ms. Geometry implementation owns collision.
struct FDuelArena
{
    TFunction<FVector2D(const FString&)> Position;
    TFunction<TOptional<FVector2D>(const FString&,FVector2D,bool)> Move; // delta, commit
    TFunction<bool(const FString&,const FString&)> LineOfSight;
    TFunction<TArray<FVector2D>(const FString&,FVector2D)> Route; // frozen point, never target actor
};
struct FDuelAction
{
    FString Type=TEXT("cast"),Key,Target;
    FVector2D Direction=FVector2D::ZeroVector;
    TOptional<FVector2D> Destination;
    bool Enabled=false;
    int64 MoveUntil=0;
};
struct FDuelQueuedAction {int64 At=0,Sequence=0;FString Actor;FDuelAction Action;int64 TargetGeneration=-1;};

// Same clock, command ordering and facing owner for live UE and offline comparisons.
class FDuelTraining final
{
public:
    ~FDuelTraining();
    static TUniquePtr<FDuelTraining> Create(const FString& Catalog,const FString& Attack,
        TSharedPtr<const FDuelProfile> Player,TSharedPtr<const FDuelProfile> Enemy,FDuelArena Arena,FString& Error,uint32 Seed=1,const FString& EnemyCatalog=FString());
    FDuelCombat& Core(){return Session->Core();}
    int64 Time() const;
    bool AdvanceTo(int64 Target,FString& Error);
    bool Queue(int64 At,const FString& Actor,const FDuelAction& Action);
    FString Execute(const FString& Actor,const FDuelAction& Action);
    void SetTarget(const FString& Actor,const FString& Target);
    bool AutoEnabled(const FString& Actor) const;
    void StopMovement();
    void ClearPlayerInput();
    void End();
    bool Ended() const;
    FString Fault() const;
    FVector2D Facing(const FString& Actor) const;
    FVector2D Direction(const FString& Actor) const;
    FVector2D LastMove(const FString& Actor) const;
    FString RngSnapshot() const;
    FString Trace() const;
    FString AttackTrace() const;
    TSharedPtr<FJsonObject> Profile(const FString& Actor) const;
    TSharedPtr<FJsonObject> Actor(const FString& Id) const;
    TSharedPtr<FJsonObject> Skill(const FString& Actor,const FString& Key) const;
    // Empty means a cast is legal now. No trace, RNG, resource or shift-plan writes.
    FString CastBlockReason(const FString& Actor,const FString& Key,const FString& Target=TEXT("")) const;
    bool SetAI(const FString& Actor,EDuelStyle Style,TSharedPtr<const FDuelTactics> Config,bool Enabled,TSharedPtr<const FDuelMageStrategy> Strategy=nullptr);
    bool AIEnabled(const FString& Actor) const;
    FDuelObservation Observation(const FString& Actor,const FDuelTactics& Config) const;
    TOptional<FDuelDecision> PendingAI(const FString& Actor) const;
    int32 TraceCount() const { return Records.Num(); } // number of existing records, not last index
    // Optional diagnostic sink: after ai-observe Record, before Brain.Tick. No commands/reentry.
    // The const public observation is valid only for this synchronous call.
    TFunction<void(const FString&,const FDuelObservation&)> AIProbe;
    // Called only at movement boundaries; adapts current local input/path to a direction.
    TFunction<TOptional<FVector2D>(const FString&,int64)> MovementInput;
    // Reserved deterministic decision boundary for the next AI slice (no frame ticking).
    TFunction<void(int64)> ObserveAI;
    TFunction<void(const FString&,const FDuelAction&,const FString&)> CommandResult;
private:
    FDuelTraining();
    struct FSpatialEligibility {FString Reason;TOptional<FVector2D> Shift;};
    FSpatialEligibility SpatialEligibility(const FString& A,const FString& Skill,const FString& T) const;
    FString Eligibility(const FString& A,const FString& Skill,const FString& T,int64 At);
    bool OwnerCanSee(const FString& Owner,const FString& Target) const;
    void MoveStep(int64 At);
    void AIStep();
    void Record(const TSharedPtr<FJsonObject>& Item);
    FString Result(const FString& Actor,const FDuelAction& Action,const FString& Json);
    FDuelArena Arena;
    TUniquePtr<FDuelV2Session> Session;
    TMap<FString,TSharedPtr<FJsonObject>> Profiles,Skills;
    TMap<FString,FVector2D> Facings,Directions,LastMoves,ShiftPlans;
    TMap<FString,TArray<FVector2D>> Routes;
    TMap<FString,int64> MoveDeadlines;
    TMap<FString,TSharedPtr<FDuelBrain>> Brains;
    TMap<FString,TSharedPtr<const FDuelTactics>> Tactics;
    TMap<FString,TSharedPtr<const FDuelMageStrategy>> MageStrategies;
    TMap<FString,FString> Targets;
    struct FAuto {bool Enabled=false;int64 Next=MAX_int64;};TMap<FString,FAuto> Autos;
    TArray<FDuelQueuedAction> Commands;
    TArray<TSharedPtr<FJsonValue>> Records;
    int64 NextMove=20,NextAI=100,Serial=0;
    bool bEnded=false,bClasses=false;
    FString RuntimeFault;
};
