#include "DuelTraining.h"
#include "DuelRules.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Dom/JsonObject.h"
#include "Misc/AutomationTest.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"

namespace AdapterTests
{
using Obj=TSharedPtr<FJsonObject>;
Obj Parse(const FString& S){Obj O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
FString Load(const TCHAR* N){FString S;FFileHelper::LoadFileToString(S,*(FPaths::ProjectDir()/TEXT("SourceData")/N));return S;}
struct FArena
{
    TMap<FString,FVector2D> P={{TEXT("player"),{0,0}},{TEXT("enemy"),{0,200}}};bool Visible=true,RouteAllowed=true;TArray<FVector2D> Goals;
    FDuelArena Geometry(){FDuelArena A;A.Position=[this](const FString& Id){return P[Id];};A.Move=[this](const FString& Id,FVector2D D,bool Commit)->TOptional<FVector2D>{const auto End=P[Id]+D;if(Commit)P[Id]=End;return End;};A.LineOfSight=[this](const FString&,const FString&){return Visible;};A.Route=[this](const FString&,FVector2D Goal){Goals.Add(Goal);return RouteAllowed?TArray<FVector2D>{Goal}:TArray<FVector2D>();};return A;}
};
TUniquePtr<FDuelTraining> Make(FArena& Arena,FString& Error,const TCHAR* Player=TEXT("swordsman"),const TCHAR* Enemy=TEXT("magician"))
{const auto C=Load(TEXT("catalog.json"));auto B=FDuelRuleBook::Load(C,Error);auto P=[](const TCHAR* Job){return FString::Printf(TEXT("{\"job\":\"%s\",\"stats\":{\"str\":1,\"agi\":40,\"vit\":1,\"int\":1,\"dex\":1,\"luk\":1}}"),Job);};return FDuelTraining::Create(C,Load(TEXT("attack-v2.json")),B->CreateProfile(P(Player),TEXT("player"),Error),B->CreateProfile(P(Enemy),TEXT("enemy"),Error),Arena.Geometry(),Error);}
FDuelAction Cast(const TCHAR* Key,const TCHAR* Target){FDuelAction A;A.Key=Key;A.Target=Target;return A;}
bool HasEvent(FDuelTraining& S,const TCHAR* Type)
{const auto Snapshot=Parse(S.Core().Snapshot());for(const auto& V:Snapshot->GetArrayField(TEXT("events")))if(V->AsObject()->GetStringField(TEXT("type"))==Type)return true;return false;}
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FTrainingAIObservation,"Runehaven.AI.Adapter.Observation",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FTrainingAIObservation::RunTest(const FString&)
{
    using namespace AdapterTests;FString Error;FArena A;auto S=Make(A,Error,TEXT("magician"));auto Config=FDuelTactics::Load(Load(TEXT("tactics-v1.json")),Error);if(!TestTrue(TEXT("Factory"),S&&Config))return false;
    TestTrue(TEXT("Visible enemy exposed"),S->Observation(TEXT("player"),*Config).Enemy.IsSet());A.Visible=false;TestFalse(TEXT("LOS hides enemy DTO"),S->Observation(TEXT("player"),*Config).Enemy.IsSet());A.Visible=true;A.P[TEXT("enemy")]={0,3001};TestFalse(TEXT("Vision range independent of LOS"),S->Observation(TEXT("player"),*Config).Enemy.IsSet());A.P[TEXT("enemy")]={0,200};
    S->Execute(TEXT("player"),Cast(TEXT("frost"),TEXT("enemy")));S->AdvanceTo(2000,Error);FDuelAction Move;Move.Type=TEXT("move");Move.Direction={1,0};S->Execute(TEXT("player"),Move);
    const auto O=S->Observation(TEXT("player"),*Config);TestTrue(TEXT("Own resource spent"),O.ResourceRatio<1);TestTrue(TEXT("Moving recover remains own-ready"),O.Skills[TEXT("recover")].Ready);
    TestEqual(TEXT("Final command still enforces movement"),Parse(S->Execute(TEXT("player"),Cast(TEXT("recover"),TEXT("player"))))->GetStringField(TEXT("reason")),FString(TEXT("moving")));
    A.Visible=false;TestTrue(TEXT("Enable hidden opponent AI"),S->SetAI(TEXT("enemy"),EDuelStyle::Aggressive,Config,true));S->AdvanceTo(2100,Error);
    TArray<TSharedPtr<FJsonValue>> Trace;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S->Trace()),Trace);
    for(const auto& V:Trace)if(V->AsObject()->GetStringField(TEXT("kind"))==TEXT("ai-observe"))TestTrue(TEXT("Recorded observation carries null enemy"),V->AsObject()->GetObjectField(TEXT("observation"))->TryGetField(TEXT("enemy"))->IsNull());
    return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FTrainingAIExchange,"Runehaven.AI.Adapter.Exchange",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FTrainingAIExchange::RunTest(const FString&)
{
    using namespace AdapterTests;FString Error;FArena A;auto S=Make(A,Error);auto C=FDuelTactics::Load(Load(TEXT("tactics-v1.json")),Error);if(!TestTrue(TEXT("Factory"),S&&C))return false;
    S->SetAI(TEXT("enemy"),EDuelStyle::Deceptive,C,true);TestTrue(TEXT("Real frost starts"),Parse(S->Execute(TEXT("enemy"),Cast(TEXT("frost"),TEXT("player"))))->GetBoolField(TEXT("ok")));
    S->AdvanceTo(800,Error);TestTrue(TEXT("Fake cancel is pending"),S->PendingAI(TEXT("enemy")).IsSet());const auto Pending=*S->PendingAI(TEXT("enemy"));S->StopMovement();S->ClearPlayerInput();
    TestEqual(TEXT("Pause does not reset pending due time"),S->PendingAI(TEXT("enemy"))->Due,Pending.Due);TestEqual(TEXT("Pause freezes clock"),S->Time(),int64(800));
    S->SetAI(TEXT("player"),EDuelStyle::Aggressive,C,true);S->AdvanceTo(1200,Error);
    TestTrue(TEXT("Actual fake cast cancelled"),HasEvent(*S,TEXT("cast-cancelled")));TestTrue(TEXT("Committed interrupt hits empty window"),HasEvent(*S,TEXT("interrupt-missed")));
    TestTrue(TEXT("Interrupt consumed cooldown"),S->Actor(TEXT("player"))->GetObjectField(TEXT("cooldowns"))->GetNumberField(TEXT("rh:duel/v1/player/interrupt"))>1200);
    TestEqual(TEXT("No damage RNG consumed by fake or empty interrupt"),Parse(S->RngSnapshot())->GetNumberField(TEXT("combatCounter")),0.0);
    S->End();TestFalse(TEXT("End discards brain"),S->AIEnabled(TEXT("enemy")));TestFalse(TEXT("End discards pending"),S->PendingAI(TEXT("player")).IsSet());TestTrue(TEXT("Ended direction zero"),S->Direction(TEXT("enemy")).IsNearlyZero());return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FTrainingAIClock,"Runehaven.AI.Adapter.ClockAndRoute",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FTrainingAIClock::RunTest(const FString&)
{
    using namespace AdapterTests;FString Error;auto C=FDuelTactics::Load(Load(TEXT("tactics-v1.json")),Error);
    for(const auto Style:{EDuelStyle::Aggressive,EDuelStyle::Defensive,EDuelStyle::Deceptive})
    {
        FArena A,B;auto X=Make(A,Error),Y=Make(B,Error);for(auto* S:{X.Get(),Y.Get()}){S->SetAI(TEXT("player"),EDuelStyle::Aggressive,C,true);S->SetAI(TEXT("enemy"),Style,C,true);}
        TestTrue(TEXT("Large chunk AI"),X->AdvanceTo(10000,Error));for(int64 T=17;T<10000;T+=17)if(!Y->AdvanceTo(T,Error)){AddError(Error);break;}Y->AdvanceTo(10000,Error);
        TestEqual(TEXT("AI core deterministic"),X->Core().Snapshot(),Y->Core().Snapshot());TestEqual(TEXT("Full observations / committed actions / geometry deterministic"),X->Trace(),Y->Trace());TestEqual(TEXT("RNG deterministic"),X->RngSnapshot(),Y->RngSnapshot());
    }
    FArena A;auto S=Make(A,Error);FDuelAction M;M.Type=TEXT("move");M.Direction={1,0};M.Destination=FVector2D(25,0);S->Execute(TEXT("enemy"),M);A.P[TEXT("player")]={-900,700};S->AdvanceTo(1000,Error);TestTrue(TEXT("Waypoint clamps last step and stops at frozen point"),A.P[TEXT("enemy")].Equals({25,0},.01));TestEqual(TEXT("One path request, no actor tracking"),A.Goals.Num(),1);
    A.RouteAllowed=false;M.Destination=FVector2D(800,0);const auto Before=S->Core().Snapshot(),Rng=S->RngSnapshot();TestFalse(TEXT("Unreachable route rejected"),Parse(S->Execute(TEXT("enemy"),M))->GetBoolField(TEXT("ok")));TestEqual(TEXT("Unreachable route has no resource cost"),S->Core().Snapshot(),Before);TestEqual(TEXT("Unreachable route has no RNG"),S->RngSnapshot(),Rng);return true;
}
#endif
