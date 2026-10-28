#include "DuelTraining.h"
#include "DuelMageStrategy.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonSerializer.h"

namespace TrainingAI
{
using Obj=TSharedPtr<FJsonObject>;
TArray<TSharedPtr<FJsonValue>> Point(FVector2D P){return {MakeShared<FJsonValueNumber>(P.X),MakeShared<FJsonValueNumber>(P.Y)};}
Obj Cast(const TOptional<FDuelObservedCast>& C)
{if(!C)return {};auto R=MakeShared<FJsonObject>();R->SetStringField(TEXT("key"),C->Key);R->SetNumberField(TEXT("startedAt"),C->StartedAt);R->SetNumberField(TEXT("endsAt"),C->EndsAt);R->SetBoolField(TEXT("interruptible"),C->Interruptible);return R;}
Obj Observe(const FDuelObservation& O)
{
    auto R=MakeShared<FJsonObject>();R->SetNumberField(TEXT("now"),O.Now);R->SetBoolField(TEXT("sword"),O.Sword);R->SetBoolField(TEXT("controlled"),O.Controlled);R->SetBoolField(TEXT("auto"),O.Auto);R->SetNumberField(TEXT("healthRatio"),O.HealthRatio);R->SetNumberField(TEXT("resourceRatio"),O.ResourceRatio);R->SetArrayField(TEXT("position"),Point(O.Position));R->SetArrayField(TEXT("direction"),Point(O.Direction));
    if(auto C=Cast(O.Cast))R->SetObjectField(TEXT("cast"),C);else R->SetField(TEXT("cast"),MakeShared<FJsonValueNull>());
    auto Skills=MakeShared<FJsonObject>();TArray<FString> Keys;O.Skills.GetKeys(Keys);Keys.Sort();
    for(const auto& K:Keys){const auto S=O.Skills[K];auto V=MakeShared<FJsonObject>();V->SetBoolField(TEXT("ready"),S.Ready);V->SetNumberField(TEXT("rangeCm"),S.RangeCm);if(O.PressurePolicy||!O.MageStrategy.IsEmpty())V->SetNumberField(TEXT("cost"),S.Cost);if(!O.MageStrategy.IsEmpty()){V->SetNumberField(TEXT("castMs"),S.CastMs);V->SetNumberField(TEXT("effectMs"),S.EffectMs);}Skills->SetObjectField(K,V);}R->SetObjectField(TEXT("skills"),Skills);
    if(O.PressurePolicy){R->SetStringField(TEXT("policy"),O.PolicyVersion);R->SetNumberField(TEXT("resource"),O.Resource);}
    if(!O.MageStrategy.IsEmpty()){R->SetStringField(TEXT("mageStrategy"),O.MageStrategy);R->SetNumberField(TEXT("resource"),O.Resource);R->SetNumberField(TEXT("burstUntil"),O.BurstUntil);}
    if(O.PolicyVersion==TEXT("RH-UE-TACTICS-v4")){if(O.EscapeDestination)R->SetArrayField(TEXT("escapeDestination"),Point(*O.EscapeDestination));else R->SetField(TEXT("escapeDestination"),MakeShared<FJsonValueNull>());}
    if(O.Enemy){const auto& E=*O.Enemy;auto V=MakeShared<FJsonObject>();V->SetArrayField(TEXT("position"),Point(E.Position));V->SetNumberField(TEXT("healthRatio"),E.HealthRatio);V->SetBoolField(TEXT("controlled"),E.Controlled);V->SetBoolField(TEXT("burst"),E.Burst);V->SetBoolField(TEXT("guard"),E.Guard);if(auto C=Cast(E.Cast))V->SetObjectField(TEXT("cast"),C);else V->SetField(TEXT("cast"),MakeShared<FJsonValueNull>());R->SetObjectField(TEXT("enemy"),V);}
    else R->SetField(TEXT("enemy"),MakeShared<FJsonValueNull>());return R;
}
Obj Decision(const FDuelDecision& D)
{auto R=MakeShared<FJsonObject>();R->SetStringField(TEXT("reason"),D.Reason);R->SetNumberField(TEXT("perceivedAt"),D.PerceivedAt);R->SetNumberField(TEXT("due"),D.Due);R->SetStringField(TEXT("type"),D.Action.Type);R->SetStringField(TEXT("key"),D.Action.Key);R->SetBoolField(TEXT("enabled"),D.Action.Enabled);R->SetArrayField(TEXT("direction"),Point(D.Action.Direction));if(D.Action.Destination)R->SetArrayField(TEXT("destination"),Point(*D.Action.Destination));if(D.Action.MoveUntil>0)R->SetNumberField(TEXT("moveUntil"),D.Action.MoveUntil);return R;}
}

bool FDuelTraining::AIEnabled(const FString& A) const{return Brains.Contains(A);}
TOptional<FDuelDecision> FDuelTraining::PendingAI(const FString& A) const{const auto* B=Brains.Find(A);return B?(*B)->Pending():TOptional<FDuelDecision>();}
bool FDuelTraining::SetAI(const FString& A,EDuelStyle Style,TSharedPtr<const FDuelTactics> Config,bool Enabled,TSharedPtr<const FDuelMageStrategy> Strategy)
{
    if(Ended()||!Profiles.Contains(A)||!Config||!Arena.Route)return false;
    if(Strategy&&Profiles[A]->GetObjectField(TEXT("profile"))->GetStringField(TEXT("job"))!=TEXT("magician"))return false;
    auto Brain=MakeShared<FDuelBrain>(Style,Config,Strategy);if(!Brain->Fault().IsEmpty())return false;
    // Explicit practice-mode toggle: preserve resources / cooldowns, clear pending tactics.
    Directions[A]=FVector2D::ZeroVector;Routes.Remove(A);MoveDeadlines.Remove(A);Autos[A]={};Brains.Remove(A);Tactics.Remove(A);MageStrategies.Remove(A);
    if(Core().DefenseState(A).Casting){FDuelAction Cancel;Cancel.Type=TEXT("cancel");Execute(A,Cancel);}
    if(Enabled){Brains.Add(A,Brain);Tactics.Add(A,Config);if(Strategy)MageStrategies.Add(A,Strategy);SetTarget(A,A==TEXT("player")?TEXT("enemy"):TEXT("player"));}
    auto R=MakeShared<FJsonObject>();R->SetNumberField(TEXT("at"),Time());R->SetStringField(TEXT("kind"),TEXT("ai-toggle"));R->SetStringField(TEXT("actor"),A);R->SetBoolField(TEXT("enabled"),Enabled);R->SetStringField(TEXT("style"),FDuelTactics::Name(Style));if(Strategy)R->SetStringField(TEXT("mageStrategy"),Strategy->Name());Record(R);return true;
}
FDuelObservation FDuelTraining::Observation(const FString& A,const FDuelTactics& Config) const
{
    FDuelObservation O;O.Now=Time();const auto* P=Profiles.Find(A);if(!P)return O;
    const auto Self=Actor(A);O.Sword=(*P)->GetObjectField(TEXT("profile"))->GetStringField(TEXT("job"))==TEXT("swordsman");O.Position=Arena.Position(A);O.Direction=Direction(A);O.Auto=AutoEnabled(A);O.Controlled=Session->Core().DefenseState(A).Controlled;
    O.HealthRatio=Self->GetNumberField(TEXT("health"))/(*P)->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("quantities"))->GetNumberField(TEXT("health"));O.ResourceRatio=Self->GetNumberField(TEXT("resource"))/(*P)->GetNumberField(TEXT("resourceMax"));
    auto ReadCast=[this](const TSharedPtr<FJsonObject>& Actor)->TOptional<FDuelObservedCast>
    {const auto V=Actor->TryGetField(TEXT("cast"));if(!V||V->IsNull())return {};const auto C=V->AsObject();const auto* S=Skills.Find(C->GetStringField(TEXT("skillId")));if(!S)return {};return FDuelObservedCast{(*S)->GetStringField(TEXT("key")),int64(C->GetNumberField(TEXT("startedAt"))),int64(C->GetNumberField(TEXT("endsAt"))),(*S)->GetBoolField(TEXT("interruptible"))};};
    O.Cast=ReadCast(Self);
    O.PressurePolicy=Config.PressurePolicy();O.PolicyVersion=Config.Version();O.Resource=Self->GetNumberField(TEXT("resource"));
    for(const auto& V:(*P)->GetArrayField(TEXT("skills"))){const auto S=V->AsObject();O.Skills.Add(S->GetStringField(TEXT("key")),{Session->Core().OwnReady(A,S->GetStringField(TEXT("id"))),S->GetNumberField(TEXT("range"))*.1,S->GetNumberField(TEXT("cost"))});}
    if(const auto* Strategy=MageStrategies.Find(A))
    {
        O.MageStrategy=(*Strategy)->Name();
        for(const auto& V:(*P)->GetArrayField(TEXT("skills"))){const auto S=V->AsObject();auto& Own=O.Skills.FindChecked(S->GetStringField(TEXT("key")));Own.CastMs=int64(S->GetNumberField(TEXT("castMs")));for(const auto& E:S->GetArrayField(TEXT("effects"))){const auto Effect=E->AsObject();if(Effect->GetStringField(TEXT("type"))==TEXT("modifier")&&Effect->GetStringField(TEXT("kind"))==TEXT("attack"))Own.EffectMs=int64(Effect->GetNumberField(TEXT("durationMs")));}}
        auto Buffs=Self->GetArrayField(TEXT("auras"));const TArray<TSharedPtr<FJsonValue>>* ClassBuffs=nullptr;if(Self->TryGetArrayField(TEXT("classAuras"),ClassBuffs))Buffs.Append(*ClassBuffs);
        for(const auto& V:Buffs){const auto Aura=V->AsObject();if(Aura->GetStringField(TEXT("kind"))==TEXT("attack"))O.BurstUntil=FMath::Max(O.BurstUntil,int64(Aura->GetNumberField(TEXT("expiresAt"))));}
    }
    const FString Other=A==TEXT("player")?TEXT("enemy"):TEXT("player");const bool Visible=Session->Core().Visible(Other);const auto Position=Visible?Arena.Position(Other):FVector2D::ZeroVector;
    // No enemy rule-state is read before public visibility is established.
    if(Visible&&FVector2D::Distance(O.Position,Position)<=Config.Number(TEXT("visionCm"))&&Arena.LineOfSight(A,Other))
    {
        const auto Enemy=Actor(Other);if(Enemy->GetNumberField(TEXT("health"))>0)
        {FDuelPublicEnemy E;E.Position=Position;E.HealthRatio=Enemy->GetNumberField(TEXT("health"))/Profiles[Other]->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("quantities"))->GetNumberField(TEXT("health"));E.Cast=ReadCast(Enemy);auto Auras=Enemy->GetArrayField(TEXT("auras"));const TArray<TSharedPtr<FJsonValue>>* ClassAuras=nullptr;if(Enemy->TryGetArrayField(TEXT("classAuras"),ClassAuras))Auras.Append(*ClassAuras);for(const auto& V:Auras){const auto Kind=V->AsObject()->GetStringField(TEXT("kind"));E.Controlled|=Kind==TEXT("control");E.Burst|=Kind==TEXT("attack");E.Guard|=Kind==TEXT("defense");}O.Enemy=E;}
    }
    if(Config.EscapePolicy()&&!O.Sword&&O.Enemy&&O.Skills.Contains(TEXT("shift"))&&O.Skills[TEXT("shift")].Ready)
    {const auto Shift=Skill(A,TEXT("shift"));const auto Preview=SpatialEligibility(A,Shift->GetStringField(TEXT("id")),A);if(Preview.Reason.IsEmpty())O.EscapeDestination=Preview.Shift;}
    return O;
}
void FDuelTraining::AIStep()
{
    for(const FString A:{TEXT("player"),TEXT("enemy")})
    {
        if(Ended())break;const auto* Found=Brains.Find(A);if(!Found)continue;const auto Brain=*Found;
        const auto O=Observation(A,*Tactics[A]);auto R=MakeShared<FJsonObject>();R->SetNumberField(TEXT("at"),Time());R->SetStringField(TEXT("kind"),TEXT("ai-observe"));R->SetStringField(TEXT("actor"),A);R->SetObjectField(TEXT("observation"),TrainingAI::Observe(O));Record(R);
        if(AIProbe)AIProbe(A,O);
        const auto Before=Brain->Pending();const auto Due=Brain->Tick(O);
        if(!Brain->Fault().IsEmpty()){RuntimeFault=Brain->Fault();End();return;}
        const auto Planned=Brain->Pending();const auto Decision=Due?Due:!Before?Planned:TOptional<FDuelDecision>();
        const bool Escape=Due&&Tactics[A]->EscapePolicy()&&Due->Reason==TEXT("pressure-escape-shift");
        FString Rejection=Escape&&!Tactics[A]->EscapeWorthwhile(O)?TEXT("escape-value-changed"):TEXT("");if(Due)if(const auto* Strategy=MageStrategies.Find(A))Rejection=(*Strategy)->Reject(O,*Due);const bool Rejected=!Rejection.IsEmpty();
        if(Decision){auto E=TrainingAI::Decision(*Decision);E->SetNumberField(TEXT("at"),Time());E->SetStringField(TEXT("kind"),Due?(Rejected?TEXT("ai-reject"):TEXT("ai-execute")):TEXT("ai-plan"));E->SetStringField(TEXT("actor"),A);if(MageStrategies.Contains(A)){E->SetStringField(TEXT("mageStrategy"),MageStrategies[A]->Name());E->SetNumberField(TEXT("followupDelay"),Decision->FollowupDelay);if(Decision->ExpectedCast)E->SetObjectField(TEXT("expectedCast"),TrainingAI::Cast(Decision->ExpectedCast));}if(Rejected)E->SetStringField(TEXT("rejection"),Rejection);Record(E);}
        if(Due&&!Rejected){FDuelAction Action;Action.Type=Due->Action.Type;Action.Key=Due->Action.Key;Action.Direction=Due->Action.Direction;Action.Destination=Due->Action.Destination;Action.Enabled=Due->Action.Enabled;Action.MoveUntil=Due->Action.MoveUntil;Action.Target=A==TEXT("player")?TEXT("enemy"):TEXT("player");
            if(bClasses&&A==TEXT("enemy")&&O.Enemy&&((Time()/10000)%2)==1){const auto Pet=Actor(TEXT("player_pet"));if(Pet&&Pet->GetNumberField(TEXT("health"))>0&&Session->Core().Visible(TEXT("player_pet"))&&Arena.LineOfSight(A,TEXT("player_pet"))&&FVector2D::Distance(Arena.Position(A),Arena.Position(TEXT("player_pet")))<=Tactics[A]->Number(TEXT("visionCm")))Action.Target=TEXT("player_pet");}
            const auto Result=Execute(A,Action);
            if(Escape){auto Receipt=MakeShared<FJsonObject>();Receipt->SetNumberField(TEXT("at"),Time());Receipt->SetStringField(TEXT("kind"),TEXT("ai-escape-result"));Receipt->SetStringField(TEXT("actor"),A);Receipt->SetArrayField(TEXT("beforePosition"),TrainingAI::Point(O.Position));Receipt->SetArrayField(TEXT("afterPosition"),TrainingAI::Point(Arena.Position(A)));Receipt->SetArrayField(TEXT("enemyPosition"),TrainingAI::Point(O.Enemy->Position));Receipt->SetNumberField(TEXT("resourceBefore"),O.Resource);Receipt->SetNumberField(TEXT("resourceAfter"),Actor(A)->GetNumberField(TEXT("resource")));TSharedPtr<FJsonObject> Outcome;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Result),Outcome);Receipt->SetObjectField(TEXT("result"),Outcome);Record(Receipt);}}
    }
}
