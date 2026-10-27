#include "DuelMageStrategy.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonSerializer.h"

namespace MageStrategy
{
bool Damage(const FString& K){return K==TEXT("frost")||K==TEXT("fire");}
double Cost(const FDuelObservation& O,const TCHAR* K){const auto* S=O.Skills.Find(K);return S?S->Cost:MAX_dbl;}
bool Ready(const FDuelObservation& O,const FString& K){const auto* S=O.Skills.Find(K);return S&&S->Ready;}
bool InRange(const FDuelObservation& O,const FString& K){const auto* S=O.Skills.Find(K);return S&&O.Enemy&&FVector2D::Distance(O.Position,O.Enemy->Position)<=S->RangeCm;}
}
TSharedPtr<const FDuelMageStrategy> FDuelMageStrategy::Load(const FString& Json,const FString& Variant,FString& Error)
{
    Error.Reset();TSharedPtr<FJsonObject> O;FString Version;double Count=0;const TArray<TSharedPtr<FJsonValue>>* Names=nullptr;
    auto Fail=[&]()->TSharedPtr<const FDuelMageStrategy>{Error=TEXT("Invalid RH-UE-MAGE-STRATEGY-v1 configuration");return {};};
    const TArray<FString> Expected={TEXT("reserve"),TEXT("recovery"),TEXT("followup"),TEXT("combined")};
    if(!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Json),O)||!O||O->Values.Num()!=3||!O->TryGetStringField(TEXT("version"),Version)||Version!=TEXT("RH-UE-MAGE-STRATEGY-v1")||!O->TryGetNumberField(TEXT("recoveryDamageCasts"),Count)||Count!=2||!O->TryGetArrayField(TEXT("variants"),Names)||Names->Num()!=4||!Expected.Contains(Variant))return Fail();
    for(int32 I=0;I<4;++I){FString N;if(!(*Names)[I]->TryGetString(N)||N!=Expected[I])return Fail();}
    auto S=MakeShared<FDuelMageStrategy>();S->Variant=Variant;S->RecoveryCasts=int32(Count);S->bReserve=Variant==TEXT("reserve")||Variant==TEXT("combined");S->bRecovery=Variant==TEXT("recovery")||Variant==TEXT("combined");S->bFollowup=Variant==TEXT("followup")||Variant==TEXT("combined");return S;
}
bool FDuelMageStrategy::Allows(const FDuelObservation& O,const FString& K) const
{
    if(!bReserve||!(MageStrategy::Damage(K)||K==TEXT("control")||K==TEXT("burst")))return true;
    const auto* S=O.Skills.Find(K);return S&&FMath::IsFinite(O.Resource)&&O.Resource-S->Cost>=MageStrategy::Cost(O,TEXT("interrupt"));
}
bool FDuelMageStrategy::InterruptFits(const FDuelObservation& O,int64 Delay) const
{return O.Enemy&&O.Enemy->Cast&&O.Enemy->Cast->Interruptible&&O.Enemy->Cast->StartedAt<=O.Now&&O.Enemy->Cast->EndsAt>O.Now+Delay&&MageStrategy::InRange(O,TEXT("interrupt"));}
bool FDuelMageStrategy::RecoverNow(const FDuelObservation& O) const
{
    const double Cost=FMath::Min(MageStrategy::Cost(O,TEXT("frost")),MageStrategy::Cost(O,TEXT("fire")));
    return bRecovery&&O.Resource<MageStrategy::Cost(O,TEXT("interrupt"))+RecoveryCasts*Cost&&O.BurstUntil<=O.Now&&O.Enemy&&!O.Enemy->Cast&&!O.Enemy->Burst&&!O.Enemy->Controlled;
}
bool FDuelMageStrategy::BurstFits(const FDuelObservation& O,int64 Delay) const
{
    if(!bFollowup)return true;const auto* B=O.Skills.Find(TEXT("burst"));if(!B||!O.Direction.IsNearlyZero())return false;
    for(const FString K:{TEXT("frost"),TEXT("fire")}){const auto* S=O.Skills.Find(K);if(S&&S->Ready&&MageStrategy::InRange(O,K)&&O.Resource-B->Cost-S->Cost>=(bReserve?MageStrategy::Cost(O,TEXT("interrupt")):0)&&Delay+S->CastMs<B->EffectMs)return true;}return false;
}
bool FDuelMageStrategy::FollowupFits(const FDuelObservation& O,const FString& K,int64 Delay) const
{const auto* S=O.Skills.Find(K);return bFollowup&&MageStrategy::Damage(K)&&S&&S->Ready&&MageStrategy::InRange(O,K)&&Allows(O,K)&&O.BurstUntil>O.Now+Delay+S->CastMs;}
FString FDuelMageStrategy::Reject(const FDuelObservation& O,const FDuelDecision& D) const
{
    if(D.Reason==TEXT("strategy-stop-recovery")&&!RecoverNow(O))return TEXT("recovery-window-changed");
    if(D.Action.Type!=TEXT("cast"))return {};
    if(!Allows(O,D.Action.Key))return TEXT("interrupt-reserve-changed");
    if(bReserve&&D.Action.Key==TEXT("interrupt")&&(!InterruptFits(O,0)||!D.ExpectedCast||O.Enemy->Cast->Key!=D.ExpectedCast->Key||O.Enemy->Cast->StartedAt!=D.ExpectedCast->StartedAt))return TEXT("visible-cast-changed");
    if(D.Reason==TEXT("strategy-recover")&&!RecoverNow(O))return TEXT("recovery-window-changed");
    // The next decision needs another observe tick plus reaction, even at burst admission.
    if(bFollowup&&D.Action.Key==TEXT("burst")&&!BurstFits(O,D.FollowupDelay))return TEXT("burst-followup-changed");
    if(D.Reason==TEXT("strategy-followup")&&!FollowupFits(O,D.Action.Key,0))return TEXT("burst-expired-or-spell-changed");
    return {};
}
