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
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FMagePressure,"Runehaven.AI.MagePressure",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FMagePressure::RunTest(const FString&)
{
    using namespace BrainTests;FString Text,Error;FFileHelper::LoadFileToString(Text,*(FPaths::ProjectDir()/TEXT("SourceData/tactics-v2.json")));
    const auto C=FDuelTactics::Load(Text,Error);if(!TestTrue(TEXT("Pressure version accepted"),C&&C->PressurePolicy()))return false;
    TestFalse(TEXT("Unknown pressure timing rejected"),bool(FDuelTactics::Load(Text.Replace(TEXT("\"pressureKiteMs\": 1800"),TEXT("\"pressureKiteMs\": 1801")),Error)));
    auto O=View();O.Resource=250;O.ResourceRatio=.8;O.Enemy->Position={0,1000};O.Skills={{TEXT("frost"),{true,3000,150}},{TEXT("fire"),{true,3000,200}},{TEXT("control"),{true,3000,150}},{TEXT("burst"),{true,0,150}}};
    {FDuelBrain B(EDuelStyle::Aggressive,C);B.Tick(O);TestEqual(TEXT("Reserve damage instead of empty control/burst"),B.Pending()->Action.Key,FString(TEXT("frost")));}
    {FDuelBrain B(EDuelStyle::Aggressive,C);O.Resource=300;B.Tick(O);TestEqual(TEXT("Exact control plus frost budget"),B.Pending()->Action.Key,FString(TEXT("control")));}
    {FDuelBrain B(EDuelStyle::Aggressive,C);O.Enemy->Controlled=true;B.Tick(O);TestEqual(TEXT("Control window prioritizes follow-up"),B.Pending()->Reason,FString(TEXT("pressure-counter-damage")));O.Enemy->Controlled=false;}
    {FDuelBrain B(EDuelStyle::Aggressive,C);O.Enemy->Controlled=true;O.Resource=150;O.ResourceRatio=.15;O.Skills.Add(TEXT("recover"),{true,0,0});B.Tick(O);TestEqual(TEXT("Affordable counter damage precedes low-ratio recovery"),B.Pending()->Action.Key,FString(TEXT("frost")));O.Enemy->Controlled=false;O.ResourceRatio=.8;O.Skills.Remove(TEXT("recover"));}
    O.Resource=250;O.Skills.Remove(TEXT("control"));O.Skills.Remove(TEXT("burst"));O.Enemy->Position={0,200};
    {FDuelBrain B(EDuelStyle::Aggressive,C);B.Tick(O);TestEqual(TEXT("Near pressure retreats"),B.Pending()->Reason,FString(TEXT("pressure-kite")));TestEqual(TEXT("Move carries exact precommitted cutoff"),B.Pending()->Action.MoveUntil,int64(2100));const auto Goal=B.Pending()->Action.Destination;
        O.Now=300;B.Tick(O);O.Now=400;O.Direction={0,-1};B.Tick(O);TestTrue(TEXT("Kite goal frozen, deadline not extended by new observation"),B.Pending()->Action.Destination->Equals(*Goal));
        O.Now=700;B.Tick(O);O.Now=1800;B.Tick(O);TestEqual(TEXT("Move due at cutoff becomes stop"),B.Pending()->Reason,FString(TEXT("pressure-kite-complete")));TestTrue(TEXT("Stop has no destination"),!B.Pending()->Action.Destination);
        O.Now=2100;B.Tick(O);O.Now=2200;O.Direction={0,0};B.Tick(O);TestEqual(TEXT("No immediate repeated kite"),B.Pending()->Action.Key,FString(TEXT("frost")));}
    O.Now=0;O.Direction={0,0};O.Position={0,-1500};O.Enemy->Position={0,-1300};
    {FDuelBrain B(EDuelStyle::Defensive,C);B.Tick(O);TestTrue(TEXT("Boundary has a nonzero side route"),B.Pending()&&B.Pending()->Action.Destination&&FVector2D::Distance(*B.Pending()->Action.Destination,O.Position)>15);TestTrue(TEXT("Boundary goal remains inside"),FMath::Abs(B.Pending()->Action.Destination->Y)<=1500);}
    O=View();O.Resource=40;O.ResourceRatio=.04;O.Skills={{TEXT("recover"),{true,0,0}},{TEXT("frost"),{false,3000,150}}};
    {FDuelBrain B(EDuelStyle::Aggressive,C);B.Tick(O);TestEqual(TEXT("Low mana chooses known cover"),B.Pending()->Reason,FString(TEXT("pressure-recovery-cover")));TestEqual(TEXT("Cover carries exact precommitted cutoff"),B.Pending()->Action.MoveUntil,int64(2800));
        O.Now=300;B.Tick(O);O.Now=2600;O.Direction={1,0};B.Tick(O);TestEqual(TEXT("Unreachable cover times out into stop"),B.Pending()->Reason,FString(TEXT("pressure-stop-recovery")));
        O.Now=2900;B.Tick(O);O.Now=3000;O.Direction={0,0};B.Tick(O);TestEqual(TEXT("Timeout finishes recovery instead of restarting cover"),B.Pending()->Action.Key,FString(TEXT("recover")));}
    {FDuelBrain B(EDuelStyle::Aggressive,C);O.Now=0;O.Enemy.Reset();B.Tick(O);TestEqual(TEXT("Hidden opponent permits own recovery, no hidden pursuit"),B.Pending()->Action.Key,FString(TEXT("recover")));}
    {FDuelBrain B(EDuelStyle::Aggressive,C);O.Now=0;O.Enemy=FDuelPublicEnemy();O.Enemy->Position={0,200};B.Tick(O);O.Now=300;B.Tick(O);
        O.Now=400;O.Resource=150;O.ResourceRatio=.15;O.Enemy->Controlled=true;O.Skills[TEXT("frost")].Ready=true;O.Direction={1,0};B.Tick(O);TestEqual(TEXT("Counter cancels existing recovery travel"),B.Pending()->Reason,FString(TEXT("pressure-stop-counter")));
        O.Now=700;B.Tick(O);O.Now=800;O.Direction={0,0};B.Tick(O);TestEqual(TEXT("Existing recovery does not restart over counter"),B.Pending()->Action.Key,FString(TEXT("frost")));}
    {FDuelBrain B(EDuelStyle::Deceptive,C);O=View();O.Resource=250;O.Skills={{TEXT("frost"),{false,3000,150}},{TEXT("fire"),{false,3000,200}}};O.Cast=FDuelObservedCast{TEXT("frost"),0,2000,true};B.Tick(O);O.Now=600;B.Tick(O);TestFalse(TEXT("Low resource / close pressure does not fake"),B.Pending().IsSet());}
    return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FMageCover,"Runehaven.AI.MageCover",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FMageCover::RunTest(const FString&)
{
    using namespace BrainTests;FString Text,Error;FFileHelper::LoadFileToString(Text,*(FPaths::ProjectDir()/TEXT("SourceData/tactics-v3.json")));
    const auto C=FDuelTactics::Load(Text,Error);if(!TestTrue(TEXT("Cover version accepted"),C&&C->CoverPolicy()&&C->Version()==TEXT("RH-UE-TACTICS-v3")))return false;
    TestFalse(TEXT("Inset drift rejected"),bool(FDuelTactics::Load(Text.Replace(TEXT("\"coverInsetCm\": 1"),TEXT("\"coverInsetCm\": 2")),Error)));
    TestFalse(TEXT("Historical false cover rejected"),C->CoverOccludes({0,-657},{600,100}));
    TestTrue(TEXT("Known upper cover crosses pillar"),C->CoverOccludes({0,-657},{350,350}));
    TestTrue(TEXT("Horizontal slab blocks"),C->CoverOccludes({100,100},{600,100}));
    TestTrue(TEXT("Vertical slab blocks"),C->CoverOccludes({350,-150},{350,350}));
    TestFalse(TEXT("Parallel outside is clear"),C->CoverOccludes({100,181},{600,181}));
    TestFalse(TEXT("Original edge tangent is not safe"),C->CoverOccludes({100,180},{600,180}));
    TestFalse(TEXT("Original corner tangent is not safe"),C->CoverOccludes({190,100},{350,260}));
    TestFalse(TEXT("Zero length is clear"),C->CoverOccludes({600,100},{600,100}));
    TestFalse(TEXT("Inside-pillar goal rejected"),C->CoverOccludes({0,100},{350,100}));
    auto O=View();O.Resource=40;O.ResourceRatio=.04;O.Position={500,100};O.Enemy->Position={0,-657};O.Skills={{TEXT("recover"),{true,0,0}},{TEXT("frost"),{false,3000,150}}};
    FString Old;FFileHelper::LoadFileToString(Old,*(FPaths::ProjectDir()/TEXT("SourceData/tactics-v2.json")));
    {FDuelBrain B(EDuelStyle::Aggressive,FDuelTactics::Load(Old,Error));B.Tick(O);TestTrue(TEXT("Reproduce preserved v2 wrong-side baseline"),B.Pending()->Action.Destination&&B.Pending()->Action.Destination->Equals({600,100}));}
    {FDuelBrain B(EDuelStyle::Aggressive,C);B.Tick(O);TestTrue(TEXT("Select actual predicted occlusion"),B.Pending()->Action.Destination&&B.Pending()->Action.Destination->Equals({350,350}));TestEqual(TEXT("Unchanged absolute cutoff"),B.Pending()->Action.MoveUntil,int64(2800));
        O.Now=100;O.Enemy->Position={600,350};B.Tick(O);TestTrue(TEXT("Pending stays frozen despite new enemy position"),B.Pending()->Action.Destination->Equals({350,350}));
        O.Now=300;B.Tick(O);O.Now=400;O.Direction={-1,1};B.Tick(O);TestEqual(TEXT("New public exposure schedules delayed stop"),B.Pending()->Reason,FString(TEXT("pressure-stop-recovery")));TestEqual(TEXT("Stop keeps reaction delay"),B.Pending()->Due,int64(700));
        O.Now=700;B.Tick(O);O.Now=800;O.Direction={0,0};B.Tick(O);TestEqual(TEXT("Canceled cover does not reselect before recovery"),B.Pending()->Action.Key,FString(TEXT("recover")));}
    O.Now=0;O.Enemy->Position={0,-657};
    {FDuelBrain B(EDuelStyle::Aggressive,C);B.Tick(O);O.Now=300;B.Tick(O);O.Now=400;O.Direction={-1,1};O.Enemy.Reset();B.Tick(O);
        TestEqual(TEXT("Loss of sight commits delayed recovery stop"),B.Pending()->Reason,FString(TEXT("pressure-stop-recovery")));
        O.Now=700;B.Tick(O);O.Now=800;O.Direction={0,0};O.Enemy=FDuelPublicEnemy();O.Enemy->Position={0,-657};B.Tick(O);
        TestEqual(TEXT("Reappearing enemy cannot restart canceled cover"),B.Pending()->Action.Key,FString(TEXT("recover")));}
    O.Now=0;O.Enemy.Reset();
    {FDuelBrain B(EDuelStyle::Aggressive,C);B.Tick(O);TestEqual(TEXT("Hidden enemy uses own legal recovery"),B.Pending()->Action.Key,FString(TEXT("recover")));}
    O.Enemy=FDuelPublicEnemy();O.Enemy->Position={600,300};
    const auto Empty=FDuelTactics::Load(Text.Replace(TEXT("[[600,100],[100,100],[350,-150],[350,350]]"),TEXT("[[600,100],[600,100],[600,100],[600,100]]")),Error);
    if(!TestTrue(TEXT("No-cover fixture valid"),bool(Empty)))return false;
    {FDuelBrain B(EDuelStyle::Aggressive,Empty);B.Tick(O);TestEqual(TEXT("No eligible candidate avoids travel"),B.Pending()->Action.Key,FString(TEXT("recover")));}
    // Both candidates block the horizontal ray and are equidistant from the actor.
    const auto Tie=FDuelTactics::Load(Text.Replace(TEXT("[[600,100],[100,100],[350,-150],[350,350]]"),TEXT("[[600,110],[600,90],[100,100],[100,100]]")),Error);
    O.Position={600,0};O.Enemy->Position={0,100};
    if(!TestTrue(TEXT("Tie fixture valid"),bool(Tie)))return false;
    O.Position={700,100};{FDuelBrain B(EDuelStyle::Aggressive,Tie);B.Tick(O);TestTrue(TEXT("Equal distance respects data order"),B.Pending()->Action.Destination&&B.Pending()->Action.Destination->Equals({600,110}));}
    return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FMageEscape,"Runehaven.AI.MageEscape",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FMageEscape::RunTest(const FString&)
{
    using namespace BrainTests;FString Text,Error;FFileHelper::LoadFileToString(Text,*(FPaths::ProjectDir()/TEXT("SourceData/tactics-v4.json")));
    const auto C=FDuelTactics::Load(Text,Error);if(!TestTrue(TEXT("Escape version and inherited cover"),C&&C->EscapePolicy()&&C->CoverPolicy()))return false;
    TestFalse(TEXT("Unversioned escape threshold rejected"),bool(FDuelTactics::Load(Text.Replace(TEXT("\"escapeMinGainCm\": 200"),TEXT("\"escapeMinGainCm\": 199")),Error)));
    auto O=View();O.Resource=300;O.ResourceRatio=.8;O.Skills={{TEXT("frost"),{true,3000,150}},{TEXT("fire"),{true,3000,200}},{TEXT("shift"),{true,0,150}}};O.EscapeDestination=FVector2D(0,-200);
    TestTrue(TEXT("Exact 200cm and exact retained spell budget admitted"),C->EscapeWorthwhile(O));
    O.Resource=299;TestFalse(TEXT("One less resource rejected"),C->EscapeWorthwhile(O));O.Resource=300;
    O.EscapeDestination=FVector2D(0,-199);TestFalse(TEXT("Short gain rejected"),C->EscapeWorthwhile(O));O.EscapeDestination=FVector2D(0,400);TestFalse(TEXT("Travel without gain rejected"),C->EscapeWorthwhile(O));
    O.EscapeDestination.Reset();TestFalse(TEXT("Missing legal preview rejected"),C->EscapeWorthwhile(O));O.EscapeDestination=FVector2D(0,-400);
    O.Enemy.Reset();TestFalse(TEXT("No hidden enemy inference"),C->EscapeWorthwhile(O));O.Enemy=FDuelPublicEnemy();O.Enemy->Position={0,200};
    O.Skills[TEXT("shift")].Ready=false;TestFalse(TEXT("CD/control/GCD admission required"),C->EscapeWorthwhile(O));O.Skills[TEXT("shift")].Ready=true;
    FString Old;FFileHelper::LoadFileToString(Old,*(FPaths::ProjectDir()/TEXT("SourceData/tactics-v3.json")));
    for(bool New:{false,true}){FDuelBrain B(EDuelStyle::Aggressive,New?C:FDuelTactics::Load(Old,Error));O.Now=0;O.Direction={0,0};O.Resource=250;B.Tick(O);O.Now=300;B.Tick(O);O.Now=400;O.Direction={0,-1};B.Tick(O);
        TestEqual(TEXT("v3 expensive blink retained; v4 keeps walking"),B.Pending()->Action.Key,New?FString():FString(TEXT("shift")));}
    O.Now=0;O.Direction={0,0};O.Resource=300;FDuelBrain B(EDuelStyle::Aggressive,C);B.Tick(O);O.Now=300;B.Tick(O);O.Now=400;O.Direction={0,-1};B.Tick(O);
    TestEqual(TEXT("Worthwhile escape scheduled after normal reaction"),B.Pending()->Due,int64(700));TestEqual(TEXT("Worthwhile escape key"),B.Pending()->Action.Key,FString(TEXT("shift")));
    O.Now=500;O.Enemy.Reset();B.Tick(O);TestEqual(TEXT("Pending action does not instantly change on loss of sight"),B.Pending()->Action.Key,FString(TEXT("shift")));return true;
}
#endif
