#if WITH_DEV_AUTOMATION_TESTS
#include "DuelExercise.h"
#include "Misc/AutomationTest.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonSerializer.h"

namespace ExerciseTest
{
TSharedPtr<const FDuelExerciseBook> Book()
{FString Json,Error;FFileHelper::LoadFileToString(Json,*(FPaths::ProjectDir()/TEXT("SourceData/exercises-v1.json")));return FDuelExerciseBook::Load(Json,Error);}
TSharedPtr<FJsonObject> Event(int64 At,const TCHAR* Type,const TCHAR* Actor=TEXT("player"),const TCHAR* Skill=TEXT(""),const TCHAR* Detail=TEXT(""))
{auto E=MakeShared<FJsonObject>();E->SetNumberField(TEXT("at"),At);E->SetStringField(TEXT("type"),Type);E->SetStringField(TEXT("actorId"),Actor);E->SetStringField(TEXT("targetId"),Actor==FString(TEXT("player"))?TEXT("enemy"):TEXT("player"));E->SetStringField(TEXT("skillId"),FString(TEXT("rh:duel/v1/"))+Actor+TEXT("/")+Skill);E->SetStringField(TEXT("detail"),Detail);return E;}
void Emit(FDuelExercise& E,int32 I,int64 At,const TCHAR* Type,const TCHAR* Actor=TEXT("player"),const TCHAR* Skill=TEXT(""),const TCHAR* Detail=TEXT(""),FVector2D Position=FVector2D::ZeroVector,bool Visible=true,bool LOS=true)
{E.Event(Event(At,Type,Actor,Skill,Detail),I,Position,Visible?TOptional<FVector2D>(FVector2D(0,200)):TOptional<FVector2D>(),LOS);}
void Shift(FDuelExercise& E,int64 At=1000,int32 I=0,double Gain=400,bool OK=true,bool Visible=true)
{Emit(E,I,At,TEXT("cast-launched"),TEXT("player"),TEXT("shift"),TEXT(""),FVector2D::ZeroVector,Visible);E.ShiftResult(At,OK,FVector2D(0,-Gain));}
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FExerciseDataTest,"Runehaven.Exercise.StrictData",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FExerciseDataTest::RunTest(const FString&)
{
    FString Json,Error;FFileHelper::LoadFileToString(Json,*(FPaths::ProjectDir()/TEXT("SourceData/exercises-v1.json")));
    TestTrue(TEXT("Versioned data loads"),FDuelExerciseBook::Load(Json,Error).IsValid());
    const TArray<TPair<FString,FString>> Changes={{TEXT("45000"),TEXT("45001")},{TEXT("5000"),TEXT("5000.5")},{TEXT("200,"),TEXT("-200,")},{TEXT("RH-UE-EXERCISES-v1"),TEXT("v2")},{TEXT("\"at\": 1000"),TEXT("\"at\": 1010")},{TEXT("\"key\": \"break\""),TEXT("\"key\": \"recover\"")},{TEXT("[0, -300]"),TEXT("[0, -3000]")},{TEXT("\"periodMs\": 4000"),TEXT("\"periodMs\": 1000")}};
    for(const auto& Change:Changes)TestFalse(*FString::Printf(TEXT("Reject %s"),*Change.Value),FDuelExerciseBook::Load(Json.Replace(*Change.Key,*Change.Value),Error).IsValid());
    TestFalse(TEXT("Unknown fields rejected"),FDuelExerciseBook::Load(Json.Replace(TEXT("\"limitMs\""),TEXT("\"extra\": 1, \"limitMs\"")),Error).IsValid());
    TestFalse(TEXT("Missing data rejected"),FDuelExerciseBook::Load(TEXT("{}"),Error).IsValid());return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FExerciseInterruptTest,"Runehaven.Exercise.Interrupt",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FExerciseInterruptTest::RunTest(const FString&)
{
    using namespace ExerciseTest;auto B=Book();if(!B)return false;FDuelExercise E;E.Start(*B,B->Exercises[0],{});
    Emit(E,0,1000,TEXT("interrupted"));TestFalse(TEXT("Empty interrupt cannot pass"),E.Passed());
    Emit(E,1,2000,TEXT("cast-started"),TEXT("enemy"),TEXT("frost"));Emit(E,2,2200,TEXT("cast-cancelled"),TEXT("enemy"),TEXT("frost"),TEXT("interrupt"));Emit(E,3,2200,TEXT("interrupted"));TestFalse(TEXT("Wrong spell cannot pass"),E.Passed());
    Emit(E,4,4000,TEXT("cast-started"),TEXT("enemy"),TEXT("recover"));Emit(E,5,4200,TEXT("cast-cancelled"),TEXT("enemy"),TEXT("recover"),TEXT("interrupt"));Emit(E,6,4201,TEXT("interrupted"));TestFalse(TEXT("Mismatched time cannot pass"),E.Passed());
    Emit(E,7,14000,TEXT("cast-started"),TEXT("enemy"),TEXT("recover"));Emit(E,8,14200,TEXT("cast-cancelled"),TEXT("enemy"),TEXT("recover"),TEXT("interrupt"));Emit(E,9,14200,TEXT("interrupted"));TestTrue(TEXT("Matching real interruption passes"),E.Passed());
    E.Start(*B,B->Exercises[0],{});TestFalse(TEXT("Replay clears terminal state"),E.Finished());Emit(E,0,0,TEXT("cast-started"),TEXT("enemy"),TEXT("recover"));Emit(E,1,100,TEXT("cast-launched"),TEXT("enemy"),TEXT("recover"));Emit(E,2,200,TEXT("interrupted"));TestFalse(TEXT("Completed recovery not interrupted"),E.Passed());
    E.Stop(300,TEXT("manual"));Emit(E,3,400,TEXT("cast-started"),TEXT("enemy"),TEXT("recover"));TestTrue(TEXT("Manual finish retained"),E.Reason()==TEXT("manual")&&!E.Passed());return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FExerciseEscapeTest,"Runehaven.Exercise.Escape",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FExerciseEscapeTest::RunTest(const FString&)
{
    using namespace ExerciseTest;auto B=Book();if(!B)return false;FDuelExercise E;
    for(int Case=0;Case<6;++Case)
    {E.Start(*B,B->Exercises[1],{});Shift(E,1000,0,Case==0?199:400,Case!=1,Case!=2);Emit(E,1,Case==3?6001:6000,TEXT("damage"),TEXT("player"),Case==4?TEXT("auto"):TEXT("frost"),Case==5?TEXT("0"):TEXT("42"));TestFalse(TEXT("Invalid escape or counter cannot pass"),E.Passed());}
    E.Start(*B,B->Exercises[1],{});Shift(E,1000,0,200);Emit(E,1,6000,TEXT("damage"),TEXT("player"),TEXT("fire"),TEXT("1"));TestTrue(TEXT("Inclusive gain and time edges pass"),E.Passed());
    E.Start(*B,B->Exercises[1],{});Shift(E);E.Advance(6001);Emit(E,1,6020,TEXT("damage"),TEXT("player"),TEXT("fire"),TEXT("10"));TestFalse(TEXT("Expired window remains expired"),E.Passed());
    E.Start(*B,B->Exercises[1],{});Emit(E,0,1000,TEXT("cast-launched"),TEXT("player"),TEXT("shift"));E.ShiftResult(1001,true,FVector2D(0,-400));Emit(E,1,2000,TEXT("damage"),TEXT("player"),TEXT("fire"),TEXT("10"));TestFalse(TEXT("Wrong command boundary cannot arm"),E.Passed());return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FExerciseCoverTest,"Runehaven.Exercise.Cover",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FExerciseCoverTest::RunTest(const FString&)
{
    using namespace ExerciseTest;auto B=Book();if(!B)return false;FDuelExercise E;
    for(int Case=0;Case<6;++Case)
    {E.Start(*B,B->Exercises[2],{});const FVector2D P(Case==0?99:100,0);Emit(E,0,1000,TEXT("cast-started"),TEXT("player"),TEXT("recover"),TEXT(""),P,false,Case==1);if(Case==2)Emit(E,1,1100,TEXT("cast-cancelled"),TEXT("player"),TEXT("recover"),TEXT("move"),P,false,false);Emit(E,2,2800,TEXT("resource-restored"),TEXT("player"),TEXT("recover"),Case==3?TEXT("0"):TEXT("180"),P,false,Case==4);TestEqual(TEXT("Only moved, completed, occluded, positive recovery passes"),E.Passed(),Case==5);}
    E.Start(*B,B->Exercises[2],{});Emit(E,0,100,TEXT("cast-started"),TEXT("enemy"),TEXT("recover"),TEXT(""),{},false,false);TestTrue(TEXT("Hidden opponent log omitted"),E.Recent().IsEmpty());return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FExerciseTerminalTest,"Runehaven.Exercise.TerminalOrder",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FExerciseTerminalTest::RunTest(const FString&)
{
    using namespace ExerciseTest;auto B=Book();if(!B)return false;FDuelExercise E;
    E.Start(*B,B->Exercises[1],{});Shift(E,40000);Emit(E,1,45000,TEXT("damage"),TEXT("player"),TEXT("frost"),TEXT("1"));Emit(E,2,45000,TEXT("death"),TEXT("enemy"));E.Advance(45000);TestTrue(TEXT("Eligible lethal counter wins before death and timeout"),E.Passed());TestEqual(TEXT("Exact event completion time"),E.CompletedAt(),int64(45000));
    E.Start(*B,B->Exercises[1],{});Shift(E);Emit(E,1,2000,TEXT("death"));Emit(E,2,2000,TEXT("damage"),TEXT("player"),TEXT("frost"),TEXT("1"));TestTrue(TEXT("Death first locks failure"),E.Finished()&&!E.Passed());
    E.Start(*B,B->Exercises[1],{});Shift(E,40001);Emit(E,1,45001,TEXT("damage"),TEXT("player"),TEXT("frost"),TEXT("1"));E.Advance(45001);TestTrue(TEXT("Beyond limit cannot pass"),E.Finished()&&!E.Passed());TestEqual(TEXT("Timeout timestamp clamped"),E.CompletedAt(),int64(45000));
    FDuelExercise A,C;A.Start(*B,B->Exercises[1],{});C.Start(*B,B->Exercises[1],{});Shift(A);Shift(C);for(int64 T=1000;T<2000;T+=20)C.Advance(T);Emit(A,1,2000,TEXT("damage"),TEXT("player"),TEXT("frost"),TEXT("1"));Emit(C,1,2000,TEXT("damage"),TEXT("player"),TEXT("frost"),TEXT("1"));A.Advance(2017);C.Advance(2001);TestEqual(TEXT("Frame chunks preserve terminal evidence"),A.Snapshot(),C.Snapshot());
    E.Start(*B,B->Exercises[0],{});for(int I=0;I<20;++I)E.Command(I,TEXT("frost"),TEXT("no-los"));TestEqual(TEXT("Summary is bounded"),E.Recent().Num(),6);return true;
}
#endif
