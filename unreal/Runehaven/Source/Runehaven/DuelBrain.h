#pragma once
#include "CoreMinimal.h"
#include "Engine/DataAsset.h"
#include "DuelBrain.generated.h"

UCLASS(BlueprintType)
class UDuelTacticsDataAsset : public UDataAsset
{
    GENERATED_BODY()
public:
    UPROPERTY(EditAnywhere,Category="Generated Rules") FString TacticsJson;
};

enum class EDuelStyle:uint8 {Aggressive,Defensive,Deceptive};
namespace DuelGeometry {bool SegmentBox(FVector2D A,FVector2D B,FVector2D Center,double Half,double& Enter);}
struct FDuelObservation;
class FDuelTactics final
{
public:
    static TSharedPtr<const FDuelTactics> Load(const FString& Json,FString& Error);
    double Number(const TCHAR* Key) const{return Numbers.FindChecked(Key);}
    const TArray<FVector2D>& Points(const TCHAR* Key) const{return Locations.FindChecked(Key);}
    int64 Reaction(EDuelStyle Style) const;
    static FString Name(EDuelStyle Style);
    bool PressurePolicy() const{return bPressure;}
    bool CoverPolicy() const{return PolicyVersion>=3;}
    bool EscapePolicy() const{return PolicyVersion==4;}
    bool EscapeWorthwhile(const FDuelObservation& O) const;
    FString Version() const{return FString::Printf(TEXT("RH-UE-TACTICS-v%d"),PolicyVersion);}
    bool CoverOccludes(FVector2D Enemy,FVector2D Goal) const;
private:
    bool bPressure=false;
    int32 PolicyVersion=1;
    TMap<FString,double> Numbers;
    TMap<FString,TArray<FVector2D>> Locations;
};
struct FDuelObservedCast {FString Key;int64 StartedAt=0,EndsAt=0;bool Interruptible=false;};
struct FDuelPublicEnemy
{
    FVector2D Position=FVector2D::ZeroVector;
    double HealthRatio=1;
    bool Controlled=false,Burst=false,Guard=false;
    TOptional<FDuelObservedCast> Cast;
};
struct FDuelOwnSkill {bool Ready=false;double RangeCm=0,Cost=0;int64 CastMs=0,EffectMs=0;};
// Detached values only. Deliberately no enemy resources/cooldowns, world or RNG.
struct FDuelObservation
{
    int64 Now=0;
    bool Sword=false,Controlled=false,Auto=false;
    double HealthRatio=1,ResourceRatio=1;
    double Resource=0;
    FString MageStrategy;
    int64 BurstUntil=0;
    bool PressurePolicy=false;
    FString PolicyVersion;
    TOptional<FVector2D> EscapeDestination;
    FVector2D Position=FVector2D::ZeroVector,Direction=FVector2D::ZeroVector;
    TOptional<FDuelObservedCast> Cast;
    TMap<FString,FDuelOwnSkill> Skills;
    TOptional<FDuelPublicEnemy> Enemy;
};
struct FDuelAIAction
{
    FString Type=TEXT("cast"),Key;
    FVector2D Direction=FVector2D::ZeroVector;
    TOptional<FVector2D> Destination;
    bool Enabled=false;
    int64 MoveUntil=0;
};
struct FDuelDecision {FDuelAIAction Action;FString Reason;int64 PerceivedAt=0,Due=0;TOptional<FDuelObservedCast> ExpectedCast;int64 FollowupDelay=0;};
class FDuelMageStrategy;
class FDuelBrain final
{
public:
    FDuelBrain(EDuelStyle InStyle,TSharedPtr<const FDuelTactics> InConfig,TSharedPtr<const FDuelMageStrategy> InStrategy=nullptr);
    TOptional<FDuelDecision> Tick(const FDuelObservation& Observation);
    TOptional<FDuelDecision> Pending() const{return PendingDecision;}
    TOptional<FVector2D> Remembered() const{return LastSeen;}
    FString Fault() const{return Error;}
    void Reset();
private:
    TOptional<FDuelDecision> Choose(const FDuelObservation& O);
    TOptional<FDuelDecision> ChooseMagePressure(const FDuelObservation& O);
    EDuelStyle Style;
    TSharedPtr<const FDuelTactics> Config;
    TSharedPtr<const FDuelMageStrategy> Strategy;
    TOptional<FDuelDecision> PendingDecision;
    TOptional<FVector2D> LastSeen,CoverDestination;
    TOptional<FVector2D> RecoveryGoal,KiteGoal;
    int64 RecoveryUntil=0,KiteUntil=0,NextKiteAt=0;
    int64 LastSeenAt=0,LastNow=-1,CastSeen=-1,BaitUntil=0,NextBaitAt=0;
    int32 DamageCasts=0;
    bool Fake=false;
    FString NextSchool=TEXT("frost"),Error;
};
