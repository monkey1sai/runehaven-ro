#include "DuelBrain.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonSerializer.h"

TSharedPtr<const FDuelTactics> FDuelTactics::Load(const FString& Json,FString& Error)
{
    Error.Reset();TSharedPtr<FJsonObject> O;
    auto Fail=[&]()->TSharedPtr<const FDuelTactics>{Error=TEXT("Invalid RH-UE-TACTICS-v1 data");return {};};
    if(!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Json),O)||!O||O->Values.Num()!=4)return Fail();
    FString Version,Arena;const TSharedPtr<FJsonObject>* N=nullptr;const TSharedPtr<FJsonObject>* P=nullptr;
    if(!O->TryGetStringField(TEXT("version"),Version)||Version!=TEXT("RH-UE-TACTICS-v1")||!O->TryGetStringField(TEXT("arenaVersion"),Arena)||Arena!=TEXT("forest-training-v1")||!O->TryGetObjectField(TEXT("numbers"),N)||!O->TryGetObjectField(TEXT("points"),P))return Fail();
    const TArray<FString> Keys={TEXT("observeMs"),TEXT("memoryMs"),TEXT("aggressiveMs"),TEXT("defensiveMs"),TEXT("deceptiveMs"),TEXT("fakeAfterMs"),TEXT("baitHoldMs"),TEXT("baitCooldownMs"),TEXT("patrolPeriodMs"),TEXT("guardDefaultBp"),TEXT("guardDefensiveBp"),TEXT("recoverDefaultBp"),TEXT("recoverDefensiveBp"),TEXT("retreatHpBp"),TEXT("swordEngageCm"),TEXT("mageEngageCm"),TEXT("defensiveKiteCm"),TEXT("blinkNearCm"),TEXT("baitNearCm"),TEXT("shiftRangeCm"),TEXT("retreatDistanceCm"),TEXT("arrivalCm"),TEXT("visionCm"),TEXT("boundaryCm"),TEXT("pillarHalfCm")};
    if((*N)->Values.Num()!=Keys.Num()||(*P)->Values.Num()!=5)return Fail();auto C=MakeShared<FDuelTactics>();
    for(const auto& Key:Keys){double V=0;if(!(*N)->TryGetNumberField(Key,V)||!FMath::IsFinite(V)||V<=0||V>10000||V!=FMath::FloorToDouble(V))return Fail();C->Numbers.Add(Key,V);}
    if(C->Number(TEXT("observeMs"))!=100||C->Number(TEXT("memoryMs"))!=1000||C->Number(TEXT("aggressiveMs"))!=300||C->Number(TEXT("defensiveMs"))!=500||C->Number(TEXT("deceptiveMs"))!=400||C->Number(TEXT("visionCm"))!=3000)return Fail();
    const TMap<FString,int32> Counts={{TEXT("playerSpawn"),1},{TEXT("enemySpawn"),1},{TEXT("pillar"),1},{TEXT("patrol"),2},{TEXT("cover"),4}};
    for(const auto& Pair:Counts)
    {
        const TArray<TSharedPtr<FJsonValue>>* List=nullptr;if(!(*P)->TryGetArrayField(Pair.Key,List)||List->Num()!=Pair.Value)return Fail();TArray<FVector2D> Points;
        for(const auto& V:*List){const TArray<TSharedPtr<FJsonValue>>* XY=nullptr;double X=0,Y=0;if(!V->TryGetArray(XY)||XY->Num()!=2||!(*XY)[0]->TryGetNumber(X)||!(*XY)[1]->TryGetNumber(Y)||!FMath::IsFinite(X)||!FMath::IsFinite(Y)||FMath::Abs(X)>C->Number(TEXT("boundaryCm"))||FMath::Abs(Y)>C->Number(TEXT("boundaryCm")))return Fail();Points.Add({X,Y});}C->Locations.Add(Pair.Key,MoveTemp(Points));
    }
    return C;
}
int64 FDuelTactics::Reaction(EDuelStyle S) const{return int64(Number(S==EDuelStyle::Aggressive?TEXT("aggressiveMs"):S==EDuelStyle::Defensive?TEXT("defensiveMs"):TEXT("deceptiveMs")));}
FString FDuelTactics::Name(EDuelStyle S){return S==EDuelStyle::Aggressive?TEXT("aggressive"):S==EDuelStyle::Defensive?TEXT("defensive"):TEXT("deceptive");}
FDuelBrain::FDuelBrain(EDuelStyle S,TSharedPtr<const FDuelTactics> C):Style(S),Config(MoveTemp(C))
{if(!Config||(S!=EDuelStyle::Aggressive&&S!=EDuelStyle::Defensive&&S!=EDuelStyle::Deceptive))Error=TEXT("Invalid AI configuration");}
void FDuelBrain::Reset(){PendingDecision.Reset();LastSeen.Reset();CoverDestination.Reset();LastSeenAt=0;LastNow=CastSeen=-1;BaitUntil=NextBaitAt=0;DamageCasts=0;Fake=false;NextSchool=TEXT("frost");}
TOptional<FDuelDecision> FDuelBrain::Tick(const FDuelObservation& O)
{
    if(!Error.IsEmpty())return {};
    if(O.Now<LastNow||O.Now<0||O.Now%100||O.Position.ContainsNaN()||O.Direction.ContainsNaN()||!FMath::IsFinite(O.HealthRatio)||!FMath::IsFinite(O.ResourceRatio)||O.HealthRatio<0||O.HealthRatio>1||O.ResourceRatio<0||O.ResourceRatio>1||(O.Enemy&&O.Enemy->Position.ContainsNaN())){Error=TEXT("Invalid AI observation");return {};}
    if(O.Now==LastNow)return {};LastNow=O.Now;
    if(O.Enemy){LastSeen=O.Enemy->Position;LastSeenAt=O.Now;}else if(LastSeen&&O.Now-LastSeenAt>Config->Number(TEXT("memoryMs")))LastSeen.Reset();
    if(PendingDecision){if(O.Now<PendingDecision->Due)return {};const auto Done=PendingDecision;PendingDecision.Reset();return Done;}
    auto Choice=Choose(O);if(Choice){Choice->PerceivedAt=O.Now;Choice->Due=O.Now+Config->Reaction(Style);PendingDecision=Choice;}return {};
}
TOptional<FDuelDecision> FDuelBrain::Choose(const FDuelObservation& O)
{
    auto Can=[&](const TCHAR* Key){const auto* S=O.Skills.Find(Key);return S&&S->Ready;};
    auto Range=[&](const TCHAR* Key){const auto* S=O.Skills.Find(Key);return S?S->RangeCm:0;};
    auto Cast=[](const TCHAR* Key,const TCHAR* Reason){FDuelDecision D;D.Action.Key=Key;D.Reason=Reason;return D;};
    auto Stop=[](const TCHAR* Reason){FDuelDecision D;D.Action.Type=TEXT("move");D.Reason=Reason;return D;};
    auto Move=[&](FVector2D Goal,const TCHAR* Reason){auto D=Stop(Reason);const double Limit=Config->Number(TEXT("boundaryCm"));Goal.X=FMath::Clamp(Goal.X,-Limit,Limit);Goal.Y=FMath::Clamp(Goal.Y,-Limit,Limit);D.Action.Direction=(Goal-O.Position).GetSafeNormal();D.Action.Destination=Goal;return D;};
    const bool Defensive=Style==EDuelStyle::Defensive;const bool Moving=!O.Direction.IsNearlyZero();const auto& E=O.Enemy;
    const double Distance=E?FVector2D::Distance(O.Position,E->Position):MAX_dbl;
    if(O.Controlled)return Can(TEXT("release"))?TOptional<FDuelDecision>(Cast(TEXT("release"),TEXT("release-control"))):TOptional<FDuelDecision>();
    if(Style==EDuelStyle::Deceptive&&O.Cast)
    {
        const auto& C=O.Cast.GetValue();if((C.Key==TEXT("frost")||C.Key==TEXT("fire"))&&C.StartedAt!=CastSeen){CastSeen=C.StartedAt;Fake=(++DamageCasts%2)==1;NextSchool=C.Key==TEXT("frost")?TEXT("fire"):TEXT("frost");}
        if(Fake&&O.Now-C.StartedAt>=Config->Number(TEXT("fakeAfterMs"))){auto D=Stop(TEXT("fake-cast-switch-school"));D.Action.Type=TEXT("cancel");return D;}
    }
    if(E&&E->Cast&&E->Cast->Interruptible&&Can(TEXT("interrupt"))&&Distance<=Range(TEXT("interrupt")))return Cast(TEXT("interrupt"),TEXT("observed-cast-interrupt"));
    if(Can(TEXT("guard"))&&(O.HealthRatio*10000<Config->Number(Defensive?TEXT("guardDefensiveBp"):TEXT("guardDefaultBp"))||(E&&E->Burst)))return Cast(TEXT("guard"),TEXT("defensive-exchange"));
    if(O.Cast)return {};
    if(O.ResourceRatio*10000<Config->Number(Defensive?TEXT("recoverDefensiveBp"):TEXT("recoverDefaultBp"))&&Can(TEXT("recover")))return Moving?Stop(TEXT("stop-for-recovery")):Cast(TEXT("recover"),TEXT("recover-resource"));
    if(!O.Auto){auto D=Stop(TEXT("enable-basic"));D.Action.Type=TEXT("auto");D.Action.Enabled=true;return D;}
    if(Defensive&&O.HealthRatio*10000<Config->Number(TEXT("retreatHpBp")))
    {
        if(!CoverDestination)
        {double Best=-1;for(const auto& Point:Config->Points(TEXT("cover"))){const double Score=E?FVector2D::Distance(Point,E->Position):-FVector2D::Distance(Point,O.Position);if(!CoverDestination||Score>Best){Best=Score;CoverDestination=Point;}}}
        if(FVector2D::Distance(O.Position,*CoverDestination)>Config->Number(TEXT("arrivalCm")))return Move(*CoverDestination,TEXT("retreat-cover"));
        if(Moving)return Stop(TEXT("hold-cover"));if(!E)return {};
    }
    if(!E)
    {
        const auto& Patrol=Config->Points(TEXT("patrol"));const auto Goal=LastSeen?*LastSeen:Patrol[(O.Now/int64(Config->Number(TEXT("patrolPeriodMs"))))%Patrol.Num()];
        if(FVector2D::Distance(O.Position,Goal)<=Config->Number(TEXT("arrivalCm")))return Moving?TOptional<FDuelDecision>(Stop(TEXT("hold-known-position"))):TOptional<FDuelDecision>();
        return Move(Goal,LastSeen?TEXT("last-visible-position"):TEXT("known-patrol"));
    }
    if(Style==EDuelStyle::Deceptive&&O.Sword)
    {
        if(O.Now>=NextBaitAt&&Distance<=Config->Number(TEXT("baitNearCm"))){BaitUntil=O.Now+Config->Reaction(Style)+int64(Config->Number(TEXT("baitHoldMs")));NextBaitAt=O.Now+int64(Config->Number(TEXT("baitCooldownMs")));return Move(O.Position+(O.Position-E->Position).GetSafeNormal()*Config->Number(TEXT("retreatDistanceCm")),TEXT("bait-retreat"));}
        if(O.Now<BaitUntil)return {};if(BaitUntil){BaitUntil=0;if(Distance<=Config->Number(TEXT("shiftRangeCm"))&&Can(TEXT("shift")))return Cast(TEXT("shift"),TEXT("bait-countercharge"));}
    }
    if(Defensive&&!O.Sword&&Distance<Config->Number(TEXT("defensiveKiteCm")))
    {const auto Away=(O.Position-E->Position).GetSafeNormal();if(!O.Direction.GetSafeNormal().Equals(Away,.01))return Move(O.Position+Away*Config->Number(TEXT("retreatDistanceCm")),TEXT("kite-visible-enemy"));if(Distance<Config->Number(TEXT("blinkNearCm"))&&Can(TEXT("shift")))return Cast(TEXT("shift"),TEXT("retreat-blink"));}
    else if(Distance>Config->Number(O.Sword?TEXT("swordEngageCm"):TEXT("mageEngageCm")))
    {if(O.Sword&&Distance<=Config->Number(TEXT("shiftRangeCm"))&&Can(TEXT("shift")))return Cast(TEXT("shift"),TEXT("close-with-charge"));return Move(E->Position-(E->Position-O.Position).GetSafeNormal()*Config->Number(O.Sword?TEXT("swordEngageCm"):TEXT("mageEngageCm"))*.9,TEXT("approach-visible-enemy"));}
    if(Moving)return Stop(TEXT("stop-for-combat"));
    if(Can(TEXT("control"))&&!E->Controlled&&Distance<=Range(TEXT("control")))return Cast(TEXT("control"),TEXT("control-window"));
    if(Can(TEXT("burst"))&&!(Defensive&&E->Guard))return Cast(TEXT("burst"),TEXT("burst-window"));
    const TArray<FString> Keys=O.Sword?TArray<FString>{TEXT("break")}:NextSchool==TEXT("fire")?TArray<FString>{TEXT("fire"),TEXT("frost")}:TArray<FString>{TEXT("frost"),TEXT("fire")};
    for(const auto& Key:Keys)if(Can(*Key)&&Distance<=Range(*Key))return Cast(*Key,TEXT("legal-damage"));return {};
}
