#include "DuelMageStrategy.h"
#include "DuelTraining.h"
#include "DuelRules.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Dom/JsonObject.h"
#include "Misc/AutomationTest.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"
namespace MageStrategyTest
{
FString Load(const TCHAR* N){FString S;FFileHelper::LoadFileToString(S,*(FPaths::ProjectDir()/TEXT("SourceData")/N));return S;}
TSharedPtr<FJsonObject> Parse(const FString& S){TSharedPtr<FJsonObject> O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
FDuelObservation Observation()
{
    FDuelObservation O;O.Now=1000;O.Auto=true;O.Resource=500;O.Enemy=FDuelPublicEnemy{};O.Enemy->Position={0,200};
    O.Skills={{TEXT("interrupt"),{true,500,100}},{TEXT("frost"),{true,500,150,1500}},{TEXT("fire"),{true,500,150,1500}},{TEXT("burst"),{true,0,100,0,5000}},{TEXT("recover"),{true,0,0}},{TEXT("guard"),{true,0,100}}};return O;
}
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FMageStrategyContracts,"Runehaven.Balance.MageStrategyContracts",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FMageStrategyContracts::RunTest(const FString&)
{
    using namespace MageStrategyTest;FString Error;const auto Data=Load(TEXT("mage-strategy-v1.json"));const auto T=FDuelTactics::Load(Load(TEXT("tactics-v1.json")),Error);
    const auto Reserve=FDuelMageStrategy::Load(Data,TEXT("reserve"),Error),Recovery=FDuelMageStrategy::Load(Data,TEXT("recovery"),Error),Followup=FDuelMageStrategy::Load(Data,TEXT("followup"),Error),Both=FDuelMageStrategy::Load(Data,TEXT("combined"),Error);
    if(!TestTrue(TEXT("All isolated factors load"),T&&Reserve&&Recovery&&Followup&&Both))return false;
    TestFalse(TEXT("Control must use null strategy"),FDuelMageStrategy::Load(Data,TEXT("control"),Error).IsValid());TestFalse(TEXT("Unknown member rejected"),FDuelMageStrategy::Load(Data.Replace(TEXT("\"version\""),TEXT("\"extra\":0,\"version\"")),TEXT("reserve"),Error).IsValid());TestFalse(TEXT("Threshold drift rejected"),FDuelMageStrategy::Load(Data.Replace(TEXT(": 2"),TEXT(": 3")),TEXT("recovery"),Error).IsValid());
    auto O=Observation();O.Resource=250;TestTrue(TEXT("250 admits150 with100 reserve"),Reserve->Allows(O,TEXT("frost")));O.Resource=249;TestFalse(TEXT("249 rejects150"),Reserve->Allows(O,TEXT("frost")));TestTrue(TEXT("Guard survival exempt"),Reserve->Allows(O,TEXT("guard")));TestTrue(TEXT("Release survival exempt"),Reserve->Allows(O,TEXT("release")));TestTrue(TEXT("Isolated followup does not reserve"),Followup->Allows(O,TEXT("frost")));
    O=Observation();O.Enemy->Cast=FDuelObservedCast{TEXT("fire"),900,1300,true};TestFalse(TEXT("Reaction equal deadline rejected"),Reserve->InterruptFits(O,300));O.Enemy->Cast->EndsAt=1301;TestTrue(TEXT("One ms spare permits plan"),Reserve->InterruptFits(O,300));FDuelDecision D;D.Action.Key=TEXT("interrupt");D.ExpectedCast=O.Enemy->Cast;TestTrue(TEXT("Same visible cast permits due"),Reserve->Reject(O,D).IsEmpty());O.Enemy->Cast->StartedAt=901;TestFalse(TEXT("Changed cast rejects due"),Reserve->Reject(O,D).IsEmpty());O.Enemy.Reset();TestFalse(TEXT("Hidden cast rejects due"),Reserve->Reject(O,D).IsEmpty());
    O=Observation();O.Resource=400;TestFalse(TEXT("Recovery threshold exact excludes"),Recovery->RecoverNow(O));O.Resource=399;TestTrue(TEXT("Proactive recovery below threshold"),Recovery->RecoverNow(O));O.Enemy->Burst=true;TestFalse(TEXT("Visible burst defers proactive recovery"),Recovery->RecoverNow(O));O.Enemy->Burst=false;O.Enemy->Controlled=true;TestFalse(TEXT("Control opportunity defers recovery"),Recovery->RecoverNow(O));O.Enemy->Controlled=false;O.BurstUntil=1001;TestFalse(TEXT("Own burst defers recovery"),Recovery->RecoverNow(O));O.BurstUntil=0;O.Enemy.Reset();TestFalse(TEXT("Hidden is not known safe"),Recovery->RecoverNow(O));
    O=Observation();O.Resource=399;O.Direction={1,0};FDuelBrain Moving(EDuelStyle::Aggressive,T,Recovery);Moving.Tick(O);TestEqual(TEXT("Moving plans stop before proactive recovery"),Moving.Pending()->Reason,FString(TEXT("strategy-stop-recovery")));D=*Moving.Pending();O.Now=1300;O.Enemy->Burst=true;TestFalse(TEXT("Threat invalidates pending recovery stop"),Recovery->Reject(O,D).IsEmpty());O.Enemy.Reset();TestFalse(TEXT("Hidden invalidates pending recovery stop"),Recovery->Reject(O,D).IsEmpty());O=Observation();O.Resource=400;TestFalse(TEXT("Resource rise invalidates pending recovery stop"),Recovery->Reject(O,D).IsEmpty());
    O=Observation();O.Resource=250;TestTrue(TEXT("Burst plus spell exact affordability"),Followup->BurstFits(O,400));TestFalse(TEXT("Combined also retains interrupt"),Both->BurstFits(O,400));O.Resource=350;TestTrue(TEXT("Combined350 admits100+150+100"),Both->BurstFits(O,400));O.Skills[TEXT("frost")].CastMs=O.Skills[TEXT("fire")].CastMs=4600;TestFalse(TEXT("Burst same-ms expiry excluded"),Followup->BurstFits(O,400));O.Skills[TEXT("frost")].CastMs=4599;TestTrue(TEXT("Burst before expiry fits"),Followup->BurstFits(O,400));
    O=Observation();O.BurstUntil=2800;TestFalse(TEXT("Active buff exact expiry excluded"),Followup->FollowupFits(O,TEXT("frost"),300));O.BurstUntil=2801;TestTrue(TEXT("Active buff one ms before expiry"),Followup->FollowupFits(O,TEXT("frost"),300));
    FDuelBrain B(EDuelStyle::Aggressive,T,Followup);B.Tick(O);TestEqual(TEXT("Burst followup prioritizes main damage"),B.Pending()->Reason,FString(TEXT("strategy-followup")));D=*B.Pending();O.Now=1300;O.BurstUntil=2800;TestFalse(TEXT("Due expiry drift rejected"),Followup->Reject(O,D).IsEmpty());
    O=Observation();O.Resource=250;FDuelDecision Spend;Spend.Action.Key=TEXT("frost");TestTrue(TEXT("Admission initially fits"),Reserve->Reject(O,Spend).IsEmpty());O.Resource=249;TestFalse(TEXT("Resource drift at due rejected"),Reserve->Reject(O,Spend).IsEmpty());
    FDuelBrain Invalid(EDuelStyle::Defensive,T,Both);TestFalse(TEXT("Strategy refuses unsupported style"),Invalid.Fault().IsEmpty());FDuelBrain V4(EDuelStyle::Aggressive,FDuelTactics::Load(Load(TEXT("tactics-v4.json")),Error),Both);TestFalse(TEXT("Strategy refuses pressure policy"),V4.Fault().IsEmpty());
    return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FMageStrategyTraining,"Runehaven.Balance.MageStrategyTraining",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FMageStrategyTraining::RunTest(const FString&)
{
    using namespace MageStrategyTest;FString Error;const auto Catalog=Load(TEXT("catalog.json")),Attack=Load(TEXT("attack-v2.json"));auto Book=FDuelRuleBook::Load(Catalog,Error);const FString Input=TEXT("{\"job\":\"magician\",\"stats\":{\"str\":1,\"agi\":1,\"vit\":15,\"int\":24,\"dex\":18,\"luk\":1}}");auto P=Book->CreateProfile(Input,TEXT("player"),Error),E=Book->CreateProfile(Input,TEXT("enemy"),Error);
    FDuelArena A;A.Position=[](const FString& Id){return Id==TEXT("player")?FVector2D(0,0):FVector2D(0,200);};A.Move=[](const FString&,FVector2D D,bool)->TOptional<FVector2D>{return D;};A.LineOfSight=[](const FString&,const FString&){return true;};A.Route=[](const FString&,FVector2D G){return TArray<FVector2D>{G};};
    auto S=FDuelTraining::Create(Catalog,Attack,P,E,A,Error,7);if(!TestTrue(TEXT("Real issued Training"),bool(S)))return false;auto T=FDuelTactics::Load(Load(TEXT("tactics-v1.json")),Error);auto Strategy=FDuelMageStrategy::Load(Load(TEXT("mage-strategy-v1.json")),TEXT("combined"),Error);TestTrue(TEXT("Optional strategy enabled"),S->SetAI(TEXT("player"),EDuelStyle::Aggressive,T,true,Strategy));
    const auto O=S->Observation(TEXT("player"),*T);TestEqual(TEXT("Issued frost duration in observation"),O.Skills[TEXT("frost")].CastMs,int64(S->Skill(TEXT("player"),TEXT("frost"))->GetNumberField(TEXT("castMs"))));TestEqual(TEXT("Actual burst effect metadata"),O.Skills[TEXT("burst")].EffectMs,int64(5000));
    TestTrue(TEXT("Real AI advance"),S->AdvanceTo(20000,Error));TestTrue(TEXT("No Training fault"),S->Fault().IsEmpty());const auto Core=Parse(S->Core().Snapshot());int32 Damage=0,Burst=0;for(const auto& V:Core->GetArrayField(TEXT("events"))){auto R=V->AsObject();if(R->GetStringField(TEXT("actorId"))!=TEXT("player"))continue;const auto Type=R->GetStringField(TEXT("type"));if(Type==TEXT("damage"))++Damage;if(Type==TEXT("cast-launched")&&R->GetStringField(TEXT("skillId"))==S->Skill(TEXT("player"),TEXT("burst"))->GetStringField(TEXT("id")))++Burst;}TestTrue(TEXT("Legal burst launched"),Burst>0);TestTrue(TEXT("Actual damage after strategy commands"),Damage>0);
    TestTrue(TEXT("Strategy removal"),S->SetAI(TEXT("player"),EDuelStyle::Aggressive,T,false));TestTrue(TEXT("No strategy metadata after removal"),S->Observation(TEXT("player"),*T).MageStrategy.IsEmpty());
    // Core pays on launch. Reserve is an admission policy, never a resource lock.
    auto Paid=FDuelTraining::Create(Catalog,Attack,P,E,A,Error,7);Paid->SetTarget(TEXT("player"),TEXT("enemy"));
    auto Cast=[&](const TCHAR* K){FDuelAction Action;Action.Key=K;return Parse(Paid->Execute(TEXT("player"),Action))->GetBoolField(TEXT("ok"));};
    TestTrue(TEXT("Legal utility drain burst"),Cast(TEXT("burst")));TestTrue(TEXT("Legal utility drain guard"),Cast(TEXT("guard")));TestTrue(TEXT("Legal first fire"),Cast(TEXT("fire")));TestTrue(TEXT("Advance fire"),Paid->AdvanceTo(2000,Error));TestTrue(TEXT("Legal first frost"),Cast(TEXT("frost")));TestTrue(TEXT("Advance frost"),Paid->AdvanceTo(4000,Error));TestTrue(TEXT("Legal control drain"),Cast(TEXT("control")));TestTrue(TEXT("Advance control"),Paid->AdvanceTo(6000,Error));
    const auto Admission=Paid->Observation(TEXT("player"),*T);TestTrue(TEXT("Remaining261 admits150 with100 reserve"),Strategy->Allows(Admission,TEXT("frost")));TestTrue(TEXT("Legal pending frost"),Cast(TEXT("frost")));TestTrue(TEXT("Legal interrupt during own read bar"),Cast(TEXT("interrupt")));TestTrue(TEXT("Advance pending frost"),Paid->AdvanceTo(8000,Error));TestEqual(TEXT("Legal utility can reduce later launch balance below100"),Paid->Actor(TEXT("player"))->GetNumberField(TEXT("resource")),11.);return true;
}
#endif
