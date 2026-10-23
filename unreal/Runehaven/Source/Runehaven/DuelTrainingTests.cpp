#include "DuelTraining.h"
#include "DuelRules.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Dom/JsonObject.h"
#include "Misc/AutomationTest.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"

namespace TrainingTests
{
using Obj=TSharedPtr<FJsonObject>;
Obj Parse(const FString& S){Obj O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
FString Load(const TCHAR* Name){FString S;FFileHelper::LoadFileToString(S,*(FPaths::ProjectDir()/TEXT("SourceData")/Name));return S;}
FString Input(const TCHAR* Job){return FString::Printf(TEXT("{\"job\":\"%s\",\"stats\":{\"str\":1,\"agi\":40,\"vit\":1,\"int\":1,\"dex\":1,\"luk\":1}}"),Job);}
struct FArena
{
    TMap<FString,FVector2D> Positions={{TEXT("player"),{0,0}},{TEXT("enemy"),{0,200}}};bool Blocked=false,Visible=true,Invalid=false,Mismatch=false;
    FDuelArena Geometry(){FDuelArena G;G.Position=[this](const FString& A){return Positions.FindRef(A);};G.Move=[this](const FString& A,FVector2D D,bool Commit)->TOptional<FVector2D>{if(Invalid)return {};const auto P=Positions[A]+(Blocked?FVector2D::ZeroVector:D)+(Mismatch&&Commit?FVector2D(1,0):FVector2D::ZeroVector);if(Commit)Positions[A]=P;return P;};G.LineOfSight=[this](const FString&,const FString&){return Visible;};return G;}
};
TUniquePtr<FDuelTraining> Make(FArena& A,FString& Error,const TCHAR* Job=TEXT("swordsman"))
{const auto Catalog=Load(TEXT("catalog.json"));const auto Book=FDuelRuleBook::Load(Catalog,Error);return FDuelTraining::Create(Catalog,Load(TEXT("attack-v2.json")),Book->CreateProfile(Input(Job),TEXT("player"),Error),Book->CreateProfile(Input(TEXT("swordsman")),TEXT("enemy"),Error),A.Geometry(),Error);}
FDuelAction Cast(const TCHAR* Key,const TCHAR* Target=TEXT("enemy")){FDuelAction A;A.Key=Key;A.Target=Target;return A;}
FDuelAction Move(FVector2D D){FDuelAction A;A.Type=TEXT("move");A.Direction=D;return A;}
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FTrainingScheduler,"Runehaven.Rules.TrainingScheduler",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FTrainingScheduler::RunTest(const FString&)
{
    using namespace TrainingTests;FString Error;FArena A,B;auto X=Make(A,Error),Y=Make(B,Error);if(!TestTrue(TEXT("Training factory: ")+Error,X&&Y))return false;
    for(auto* S:{X.Get(),Y.Get()})
    {
        S->SetTarget(TEXT("player"),TEXT("enemy"));FDuelAction Auto;Auto.Type=TEXT("auto");Auto.Enabled=true;
        S->Queue(0,TEXT("player"),Auto);S->Queue(20,TEXT("player"),Move({1,0}));S->Queue(40,TEXT("player"),Move({0,0}));
        S->Queue(100,TEXT("player"),Cast(TEXT("guard")));S->Queue(200,TEXT("player"),Cast(TEXT("missing")));
    }
    TestTrue(TEXT("Large advance"),X->AdvanceTo(5000,Error));
    for(int64 T=13;T<5000;T+=13)if(!Y->AdvanceTo(T,Error)){AddError(Error);break;}Y->AdvanceTo(5000,Error);
    TestEqual(TEXT("Identical snapshot across render chunks"),X->Core().Snapshot(),Y->Core().Snapshot());
    TestEqual(TEXT("Identical spatial and command trace"),X->Trace(),Y->Trace());TestEqual(TEXT("Identical eligibility trace"),X->Core().EligibilityTrace(),Y->Core().EligibilityTrace());
    TestEqual(TEXT("Identical RNG"),X->RngSnapshot(),Y->RngSnapshot());TestEqual(TEXT("Identical attack trace"),X->AttackTrace(),Y->AttackTrace());
    const int64 Interval=X->Profile(TEXT("player"))->GetObjectField(TEXT("traits"))->GetNumberField(TEXT("attackMs"));
    const auto Events=Parse(X->Core().Snapshot())->GetArrayField(TEXT("events"));TArray<int64> Times;
    for(const auto& V:Events){const auto E=V->AsObject();FString Skill;E->TryGetStringField(TEXT("skillId"),Skill);if(E->GetStringField(TEXT("type"))==TEXT("cast-launched")&&Skill.EndsWith(TEXT("/basic")))Times.Add(E->GetNumberField(TEXT("at")));}
    TestTrue(TEXT("Multiple exact basic deadlines"),Times.Num()>=2);if(Times.Num()>=2){TestEqual(TEXT("First basic waits exact interval"),Times[0],Interval);TestEqual(TEXT("No rounding to 20ms"),Times[1]-Times[0],Interval);}
    TestTrue(TEXT("Invalid command recorded"),X->Trace().Contains(TEXT("missing")));
    return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FTrainingFacing,"Runehaven.Rules.TrainingFacing",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FTrainingFacing::RunTest(const FString&)
{
    using namespace TrainingTests;FString Error;FArena A;auto S=Make(A,Error);if(!TestTrue(TEXT("Factory"),bool(S)))return false;
    const auto Initial=S->Facing(TEXT("player"));A.Positions[TEXT("enemy")]={200,0};S->SetTarget(TEXT("player"),TEXT("enemy"));TestTrue(TEXT("Selecting never turns"),S->Facing(TEXT("player")).Equals(Initial));
    TestTrue(TEXT("Instant attack accepted"),Parse(S->Execute(TEXT("player"),Cast(TEXT("break"))))->GetBoolField(TEXT("ok")));TestTrue(TEXT("Hostile cast turns before launch"),S->Facing(TEXT("player")).Equals({1,0}));
    A.Blocked=true;S->Queue(20,TEXT("player"),Move({0,-1}));S->AdvanceTo(20,Error);TestTrue(TEXT("Blocked movement still turns"),S->Facing(TEXT("player")).Equals({0,-1}));TestTrue(TEXT("Collision holds position"),A.Positions[TEXT("player")].Equals({0,0}));
    S->ClearPlayerInput();S->StopMovement();const auto Frozen=S->Core().Snapshot();const auto Facing=S->Facing(TEXT("player"));TestEqual(TEXT("Pause input clear preserves clock and core"),S->Core().Snapshot(),Frozen);TestTrue(TEXT("Pause preserves facing"),S->Facing(TEXT("player")).Equals(Facing));
    S->End();TestFalse(TEXT("Ended rejects new queue"),S->Queue(40,TEXT("player"),Move({1,0})));
    FArena M;auto Mage=Make(M,Error,TEXT("magician"));Mage->SetTarget(TEXT("player"),TEXT("enemy"));Mage->Execute(TEXT("player"),Cast(TEXT("frost")));
    const int64 Ends=Mage->Actor(TEXT("player"))->GetObjectField(TEXT("cast"))->GetNumberField(TEXT("endsAt"));
    // A movement command on the exact cast deadline precedes cast completion.
    Mage->Queue(Ends,TEXT("player"),Move({1,0}));Mage->AdvanceTo(Ends,Error);TestEqual(TEXT("Same-time movement cancels without RNG"),Parse(Mage->RngSnapshot())->GetNumberField(TEXT("combatCounter")),0.0);TestTrue(TEXT("Cast cleared"),Mage->Actor(TEXT("player"))->TryGetField(TEXT("cast"))->IsNull());
    Mage->Queue(Ends+20,TEXT("player"),Move({0,0}));Mage->AdvanceTo(Ends+20,Error);
    Mage->Execute(TEXT("player"),Cast(TEXT("frost")));FDuelAction Cancel;Cancel.Type=TEXT("cancel");Mage->Execute(TEXT("player"),Cancel);
    TestTrue(TEXT("Facing differs from last move after targeted cast"),!Mage->Facing(TEXT("player")).Equals(Mage->LastMove(TEXT("player"))));
    const auto Before=M.Positions[TEXT("player")];TestTrue(TEXT("Blink launch accepted"),Parse(Mage->Execute(TEXT("player"),Cast(TEXT("shift"))))->GetBoolField(TEXT("ok")));TestTrue(TEXT("Blink retains last move direction"),M.Positions[TEXT("player")].Equals(Before+FVector2D(400,0),.001));
    FArena Bad;auto Broken=Make(Bad,Error);Bad.Invalid=true;Broken->Queue(20,TEXT("player"),Move({1,0}));TestFalse(TEXT("Invalid geometry returns failure"),Broken->AdvanceTo(20,Error));TestEqual(TEXT("Geometry diagnostic"),Error,FString(TEXT("movement-geometry")));TestTrue(TEXT("Geometry fault ends"),Broken->Ended());
    FArena Shift;auto BrokenShift=Make(Shift,Error,TEXT("magician"));Shift.Mismatch=true;TestFalse(TEXT("Shift mismatch rejects"),Parse(BrokenShift->Execute(TEXT("player"),Cast(TEXT("shift"))))->GetBoolField(TEXT("ok")));TestFalse(TEXT("Shift fault propagates advance"),BrokenShift->AdvanceTo(20,Error));TestEqual(TEXT("Shift diagnostic"),Error,FString(TEXT("shift-contract")));
    return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FTrainingBoundaries,"Runehaven.Rules.TrainingBoundaries",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FTrainingBoundaries::RunTest(const FString&)
{
    using namespace TrainingTests;FString Error;
    FArena Arena;Arena.Blocked=true;auto S=Make(Arena,Error);if(!TestTrue(TEXT("Factory"),bool(S)))return false;
    S->Queue(0,TEXT("player"),Move({1,0}));for(int64 At=1000;At<=100000;At+=2000)S->Queue(At,TEXT("player"),Cast(TEXT("basic")));
    S->AdvanceTo(100000,Error);TestTrue(TEXT("Legal queued attacks reach terminal"),S->Ended());
    TArray<TSharedPtr<FJsonValue>> Records;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S->Trace()),Records);
    for(const auto& V:Records){const auto R=V->AsObject();if(R->GetStringField(TEXT("kind"))==TEXT("move"))TestTrue(TEXT("No movement at or after lethal command"),R->GetNumberField(TEXT("at"))<S->Time());}
    auto VisibilityRun=[&](int64 Chunk,bool StartsVisible)
    {
        FArena A;auto T=Make(A,Error);A.Blocked=true;A.Visible=StartsVisible;TArray<bool> Seen;
        T->Core().ObserveEvents([&](int32,const FString&,const FString&){Seen.Add(A.Visible);});
        T->MovementInput=[&](const FString&,int64 At)->TOptional<FVector2D>{if(At==20)A.Visible=!StartsVisible;return {};};
        T->Queue(10,TEXT("enemy"),Cast(TEXT("guard"),TEXT("enemy")));T->Queue(40,TEXT("enemy"),Cast(TEXT("burst"),TEXT("enemy")));
        for(int64 At=Chunk;At<60;At+=Chunk)T->AdvanceTo(At,Error);T->AdvanceTo(60,Error);
        TestTrue(TEXT("Event observer captures both sides of LOS transition"),Seen.Contains(true)&&Seen.Contains(false));
        TestEqual(TEXT("First event uses original visibility"),Seen[0],StartsVisible);TestEqual(TEXT("Last event uses current visibility"),Seen.Last(),!StartsVisible);return Seen;
    };
    TestTrue(TEXT("Hidden to visible independent of render chunk"),VisibilityRun(60,false)==VisibilityRun(7,false));
    TestTrue(TEXT("Visible to hidden independent of render chunk"),VisibilityRun(60,true)==VisibilityRun(7,true));
    return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FTrainingCastStatus,"Runehaven.Rules.CastStatus",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FTrainingCastStatus::RunTest(const FString&)
{
    using namespace TrainingTests;FString Error;FArena A,B;auto X=Make(A,Error,TEXT("magician")),Y=Make(B,Error,TEXT("magician"));if(!TestTrue(TEXT("Factories"),X&&Y))return false;
    auto Check=[&](const TCHAR* Key,const TCHAR* Expected)
    {
        const auto Core=X->Core().Snapshot(),Trace=X->Trace(),Rng=X->RngSnapshot(),Queries=X->Core().EligibilityTrace();const auto Positions=A.Positions;
        for(int I=0;I<3;++I)TestEqual(TEXT("Current qualification"),X->CastBlockReason(TEXT("player"),Key),FString(Expected));
        TestEqual(TEXT("Probe preserves core"),X->Core().Snapshot(),Core);TestEqual(TEXT("Probe preserves trace"),X->Trace(),Trace);TestEqual(TEXT("Probe preserves RNG"),X->RngSnapshot(),Rng);TestEqual(TEXT("Probe preserves queries"),X->Core().EligibilityTrace(),Queries);TestTrue(TEXT("Probe preserves positions"),A.Positions.OrderIndependentCompareEqual(Positions));
        FDuelAction Action;Action.Key=Key;const auto Actual=Parse(X->Execute(TEXT("player"),Action));FString Reason;Actual->TryGetStringField(TEXT("reason"),Reason);TestEqual(TEXT("Actual command agrees with preview"),Reason,FString(Expected));TestEqual(TEXT("Admission agrees"),Actual->GetBoolField(TEXT("ok")),FString(Expected).IsEmpty());
    };
    Check(TEXT("frost"),TEXT("target"));Check(TEXT("recover"),TEXT("resource-full"));X->SetTarget(TEXT("player"),TEXT("enemy"));
    A.Positions[TEXT("enemy")]={0,4000};Check(TEXT("frost"),TEXT("range"));A.Positions[TEXT("enemy")]={0,200};A.Visible=false;Check(TEXT("frost"),TEXT("line-of-sight"));A.Visible=true;
    X->Execute(TEXT("player"),Move({1,0}));Check(TEXT("frost"),TEXT("moving"));X->StopMovement();
    A.Blocked=true;Check(TEXT("shift"),TEXT("path-blocked"));A.Blocked=false;
    // Both worlds execute the same shift; only X receives extra speculative probes.
    Y->SetTarget(TEXT("player"),TEXT("enemy"));for(int I=0;I<10;++I)X->CastBlockReason(TEXT("player"),TEXT("shift"));
    X->Execute(TEXT("player"),Cast(TEXT("shift")));Y->Execute(TEXT("player"),Cast(TEXT("shift")));TestTrue(TEXT("No hidden shift-plan effect"),A.Positions.OrderIndependentCompareEqual(B.Positions));TestEqual(TEXT("Shift core unchanged by extra probes"),X->Core().Snapshot(),Y->Core().Snapshot());TestEqual(TEXT("Shift RNG unchanged"),X->RngSnapshot(),Y->RngSnapshot());
    Check(TEXT("shift"),TEXT("cooldown"));
    X->AdvanceTo(2000,Error);Check(TEXT("frost"),TEXT(""));Check(TEXT("fire"),TEXT("casting"));
    X->AdvanceTo(5000,Error);
    // Exhaust mana only through legal attacks and real deadlines; no state mutation.
    for(int I=0;I<10&&!X->Ended();++I){auto R=Parse(X->Execute(TEXT("player"),Cast(TEXT("fire"))));X->AdvanceTo(X->Time()+3000,Error);if(!R->GetBoolField(TEXT("ok")))break;}
    Check(TEXT("fire"),TEXT("resource"));X->End();Check(TEXT("frost"),TEXT("ended"));
    return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FTrainingMoveDeadline,"Runehaven.Rules.MovementDeadline",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FTrainingMoveDeadline::RunTest(const FString&)
{
    using namespace TrainingTests;FString Error;
    for(const int64 Duration:{1800,2500})
    {
        FArena A;A.Blocked=true;auto S=Make(A,Error,TEXT("magician"));S->SetTarget(TEXT("player"),TEXT("enemy"));
        S->AdvanceTo(400,Error);auto M=Move({1,0});M.MoveUntil=400+Duration;S->Execute(TEXT("player"),M);
        S->Queue(500,TEXT("player"),Cast(TEXT("guard")));S->Queue(600,TEXT("player"),Cast(TEXT("interrupt")));
        for(int64 At=500;At<M.MoveUntil;At+=100){TestTrue(TEXT("Continuous tick with intervening casts"),S->AdvanceTo(At,Error));TestTrue(TEXT("Move remains active before committed deadline"),!S->Direction(TEXT("player")).IsNearlyZero());}
        S->AdvanceTo(M.MoveUntil,Error);TestTrue(TEXT("Stops exactly on deadline despite guard/interrupt"),S->Direction(TEXT("player")).IsNearlyZero());const auto Trace=S->Trace();
        S->AdvanceTo(M.MoveUntil+500,Error);TestTrue(TEXT("No expired move reactivation"),S->Direction(TEXT("player")).IsNearlyZero());TestEqual(TEXT("No movement records after expiry"),S->Trace(),Trace);
        M.MoveUntil=S->Time();TestEqual(TEXT("Expired move rejected"),Parse(S->Execute(TEXT("player"),M))->GetStringField(TEXT("reason")),FString(TEXT("movement-deadline")));
    }
    // A newer explicit input owns movement and invalidates the previous timer.
    FArena B;auto T=Make(B,Error);auto M=Move({1,0});M.MoveUntil=100;T->Execute(TEXT("player"),M);T->Queue(80,TEXT("player"),Move({0,1}));T->AdvanceTo(100,Error);TestTrue(TEXT("Old deadline does not stop replacement input"),T->Direction(TEXT("player")).Equals({0,1}));
    return true;
}
#endif
