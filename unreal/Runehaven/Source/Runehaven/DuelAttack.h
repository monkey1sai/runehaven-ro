#pragma once
#include "CoreMinimal.h"
#include "DuelCombat.h"
#include "Engine/DataAsset.h"
#include "DuelAttack.generated.h"

class FDuelProfile;
UCLASS(BlueprintType)
class UDuelAttackDataAsset : public UDataAsset
{
    GENERATED_BODY()
public:
    UPROPERTY(EditAnywhere) FString AttackJson;
};

// Original versioned mapping. Values are loaded from one reviewed data source.
struct FDuelAttackRules
{
    double HitBase=0,HitPerPoint=0,HitMin=0,HitMax=0,CritMax=0,CritMultiplier=0,LukSuppression=0;
    double ParryBase=0,ParryScale=0,ParryDivisor=0,ParryMax=0,AvoidMax=0;
    static bool Load(const FString& Json,FDuelAttackRules& Out,FString& Error);
};
struct FDuelAttackInput
{
    double Amount=0,Hit=0,Flee=0,Dex=0,Cri=0,Luk=0,ReductionBp=0;
    bool Physical=false,Basic=false,Controlled=false,Casting=false,Sword=false,Front=false;
};
struct FDuelAttackTable { double Dodge=0,Parry=0,Crit=0; };
namespace DuelAttack
{
    bool Table(const FDuelAttackInput& In,const FDuelAttackRules& Rules,FDuelAttackTable& Out);
    FDuelDamageResult Resolve(const FDuelAttackInput& In,const FDuelAttackRules& Rules,int32 First,int32 Second);
    bool InFront(FVector2D Facing,FVector2D Attacker,FVector2D Defender);
}
using FDuelFacingQuery=TFunction<TOptional<bool>(const FString&,const FString&)>;

class FDuelV2Session final
{
public:
    ~FDuelV2Session();
    static TUniquePtr<FDuelV2Session> Create(const FString& Catalog,const FString& AttackJson,
        TSharedPtr<const FDuelProfile> Player,TSharedPtr<const FDuelProfile> Enemy,FString& Error,
        FDuelEligibility SpatialQuery,FDuelFacingQuery FacingQuery,uint32 Seed=1,const FString& EnemyCatalog=FString());
    FDuelCombat& Core(){return *Combat;}
    FString RngSnapshot() const;
    FString AttackTrace() const;
private:
    FDuelV2Session();
    struct FPolicy;
    TSharedPtr<FPolicy> Policy;
    TUniquePtr<FDuelCombat> Combat;
};
