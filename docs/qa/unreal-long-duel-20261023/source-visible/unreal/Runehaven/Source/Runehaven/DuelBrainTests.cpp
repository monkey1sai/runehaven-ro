#include "DuelBrain.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Dom/JsonObject.h"
#include "Misc/AutomationTest.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"
namespace BrainTests
{
FString Data(){FString S;FFileHelper::LoadFileToString(S,*(FPaths::ProjectDir()/TEXT("SourceData/tactics-v1.json")));return S;}
TSharedPtr<const FDuelTactics> Config(){FString Error;return FDuelTactics::Load(Data(),Error);}
FDuelObservation View(){FDuelObservation O;O.Auto=true;O.Enemy=FDuelPublicEnemy();O.Enemy->Position={0,200};return O;}
void Ready(FDuelObservation& O,const TCHAR* Key,double Range=3000){O.Skills.Add(Key,{true,Range});}
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FBrainContracts,"Runehaven.AI.Contracts",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FBrainContracts::RunTest(const FString&)
{
    using namespace BrainTests;FString Error;const auto C=Config();if(!TestTrue(TEXT("Versioned tactics"),bool(C)))return false;
    auto Bad=Data().Replace(TEXT("\"memoryMs\": 1000"),TEXT("\"memoryMs\": 1001"));TestFalse(TEXT("Reject unversioned memory policy"),bool(FDuelTactics::Load(Bad,Error)));
    Bad=Data().Replace(TEXT("RH-UE-TACTICS-v1"),TEXT("RH-UE-TACTICS-v0"));TestFalse(TEXT("Reject unknown version"),bool(FDuelTactics::Load(Bad,Error)));
    for(const auto S:{EDuelStyle::Aggressive,EDuelStyle::Defensive,EDuelStyle::Deceptive})
    {
        FDuelBrain B(S,C);auto O=View();Ready(O,TEXT("interrupt"));O.Enemy->Cast=FDuelObservedCast{TEXT("frost"),0,1500,true};
        TestFalse(TEXT("First observation cannot execute immediately"),B.Tick(O).IsSet());const auto D=B.Pending();if(!TestTrue(TEXT("Interrupt scheduled"),D.IsSet()))return false;
        TestEqual(TEXT("Exact declared reaction"),D->Due,C->Reaction(S));
        O.Enemy->Cast.Reset();O.HealthRatio=.1;Ready(O,TEXT("guard"));O.Now=C->Reaction(S)-100;TestFalse(TEXT("No early reaction"),B.Tick(O).IsSet());
        O.Now=C->Reaction(S);const auto Done=B.Tick(O);if(!TestTrue(TEXT("Committed action delivered"),Done.IsSet()))return false;
        TestEqual(TEXT("Cancelled enemy cast does not reselect a guard"),Done->Action.Key,FString(TEXT("interrupt")));TestEqual(TEXT("Decision retains perception time"),Done->PerceivedAt,int64(0));
        TestFalse(TEXT("Same time does not think twice"),B.Tick(O).IsSet());
        O.Now+=100;B.Tick(O);TestTrue(TEXT("Subsequent defensive choice"),B.Pending().IsSet());B.Reset();TestFalse(TEXT("End/reset clears pending"),B.Pending().IsSet());TestFalse(TEXT("End/reset clears memory"),B.Remembered().IsSet());
    }
    FDuelBrain Invalid(EDuelStyle::Aggressive,C);auto O=View();O.Now=99;Invalid.Tick(O);TestFalse(TEXT("Invalid observation faults"),Invalid.Fault().IsEmpty());
    return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FBrainMemory,"Runehaven.AI.Memory",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FBrainMemory::RunTest(const FString&)
{
    using namespace BrainTests;const auto C=Config();FDuelBrain B(EDuelStyle::Aggressive,C);auto O=View();B.Tick(O);O.Enemy.Reset();O.Now=1000;B.Tick(O);
    TestTrue(TEXT("Last visible position retained through 1000ms"),B.Remembered().IsSet());const auto P=B.Pending();if(!TestTrue(TEXT("Last position movement planned"),P.IsSet()))return false;
    TestTrue(TEXT("Plan is frozen copied position"),P->Action.Destination->Equals({0,200}));O.Now=1100;B.Tick(O);TestFalse(TEXT("Memory expires after 1000ms"),B.Remembered().IsSet());
    O.Now=1300;const auto Done=B.Tick(O);TestTrue(TEXT("Prior legitimate plan stays committed"),Done&&Done->Action.Destination->Equals({0,200}));
    O.Now=1400;B.Tick(O);TestEqual(TEXT("New decision uses known patrol after expiration"),B.Pending()->Reason,FString(TEXT("known-patrol")));
    FDuelBrain Copy(EDuelStyle::Aggressive,C);O=View();O.Enemy->Position={2800,500};Copy.Tick(O);const auto First=Copy.Pending();O.Enemy->Position={-1200,-1000};O.Now=100;Copy.Tick(O);TestTrue(TEXT("New observation cannot retarget queued movement"),Copy.Pending()->Action.Destination->Equals(*First->Action.Destination));
    return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FBrainTactics,"Runehaven.AI.Tactics",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FBrainTactics::RunTest(const FString&)
{
    using namespace BrainTests;const auto C=Config();
    {FDuelBrain B(EDuelStyle::Aggressive,C);auto O=View();O.Controlled=true;Ready(O,TEXT("release"));B.Tick(O);TestEqual(TEXT("Controlled chooses release"),B.Pending()->Action.Key,FString(TEXT("release")));}
    {FDuelBrain B(EDuelStyle::Defensive,C);auto O=View();O.HealthRatio=.8;Ready(O,TEXT("guard"));B.Tick(O);TestEqual(TEXT("Defensive exchanges guard early"),B.Pending()->Action.Key,FString(TEXT("guard")));}
    {FDuelBrain B(EDuelStyle::Aggressive,C);auto O=View();O.ResourceRatio=.2;Ready(O,TEXT("recover"));B.Tick(O);TestEqual(TEXT("Recovery uses own resources"),B.Pending()->Action.Key,FString(TEXT("recover")));}
    {FDuelBrain B(EDuelStyle::Aggressive,C);auto O=View();Ready(O,TEXT("control"));Ready(O,TEXT("burst"));Ready(O,TEXT("frost"));B.Tick(O);TestEqual(TEXT("Control before burst/damage"),B.Pending()->Action.Key,FString(TEXT("control")));}
    {FDuelBrain B(EDuelStyle::Defensive,C);auto O=View();O.HealthRatio=.2;B.Tick(O);TestEqual(TEXT("Low health uses known cover"),B.Pending()->Reason,FString(TEXT("retreat-cover")));TestTrue(TEXT("Cover is declared point"),C->Points(TEXT("cover")).Contains(*B.Pending()->Action.Destination));}
    {FDuelBrain B(EDuelStyle::Defensive,C);auto O=View();B.Tick(O);TestEqual(TEXT("Defensive mage kites"),B.Pending()->Reason,FString(TEXT("kite-visible-enemy")));TestTrue(TEXT("Kite is away"),B.Pending()->Action.Direction.Y<0);}
    {FDuelBrain B(EDuelStyle::Deceptive,C);auto O=View();O.Sword=true;O.Enemy->Position={200,200};Ready(O,TEXT("shift"));B.Tick(O);TestEqual(TEXT("Sword bait has no enemy intent input"),B.Pending()->Reason,FString(TEXT("bait-retreat")));TestTrue(TEXT("Diagonal retreat normalized"),FMath::IsNearlyEqual(B.Pending()->Action.Direction.Size(),1.0,.00001));O.Now=400;B.Tick(O);O.Now=1500;TestFalse(TEXT("Bait holds its declared time"),B.Tick(O).IsSet());O.Now=1600;B.Tick(O);TestEqual(TEXT("Sword counters after retreat"),B.Pending()->Reason,FString(TEXT("bait-countercharge")));}
    return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FBrainFakeCast,"Runehaven.AI.FakeCast",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FBrainFakeCast::RunTest(const FString&)
{
    using namespace BrainTests;const auto C=Config();FDuelBrain B(EDuelStyle::Deceptive,C);auto O=View();O.Cast=FDuelObservedCast{TEXT("frost"),0,1500,true};B.Tick(O);
    O.Now=500;B.Tick(O);TestFalse(TEXT("No cancellation before declared fake time"),B.Pending().IsSet());O.Now=600;B.Tick(O);TestEqual(TEXT("Fake retains reaction delay"),B.Pending()->Due,int64(1000));
    O.Now=1000;auto D=B.Tick(O);TestTrue(TEXT("Fake cancel committed"),D&&D->Action.Type==TEXT("cancel"));O.Cast.Reset();Ready(O,TEXT("frost"));Ready(O,TEXT("fire"));O.Now=1100;B.Tick(O);TestEqual(TEXT("After fake switch school"),B.Pending()->Action.Key,FString(TEXT("fire")));
    O.Now=1500;B.Tick(O);O.Cast=FDuelObservedCast{TEXT("fire"),1500,3500,true};O.Now=1600;B.Tick(O);O.Now=2200;B.Tick(O);TestFalse(TEXT("Second damage cast is real"),B.Pending().IsSet());
    O.Cast.Reset();O.Now=3600;B.Tick(O);TestEqual(TEXT("Following damage changes school again"),B.Pending()->Action.Key,FString(TEXT("frost")));
    return true;
}
#endif
