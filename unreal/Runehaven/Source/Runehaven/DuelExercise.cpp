#include "DuelExercise.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonSerializer.h"

namespace ExerciseData
{
using Obj=TSharedPtr<FJsonObject>;
bool Fields(const Obj& O,std::initializer_list<const TCHAR*> Names)
{if(!O||O->Values.Num()!=int32(Names.size()))return false;for(const auto* K:Names)if(!O->HasField(K))return false;return true;}
bool Number(const Obj& O,const TCHAR* Key,double& Out,double Min,double Max)
{const auto V=O->TryGetField(Key);return V&&V->Type==EJson::Number&&V->TryGetNumber(Out)&&FMath::IsFinite(Out)&&Out>=Min&&Out<=Max;}
bool Integer(const Obj& O,const TCHAR* Key,int64& Out,int64 Min,int64 Max)
{double N;if(!Number(O,Key,N,Min,Max)||N!=FMath::FloorToDouble(N))return false;Out=int64(N);return true;}
bool String(const Obj& O,const TCHAR* Key,FString& Out,int32 Max)
{return O->TryGetStringField(Key,Out)&&!Out.IsEmpty()&&Out.Len()<=Max&&!Out.Contains(TEXT("\n"))&&!Out.Contains(TEXT("\r"));}
bool Point(const Obj& O,const TCHAR* Key,FVector2D& Out)
{const TArray<TSharedPtr<FJsonValue>>* A;if(!O->TryGetArrayField(Key,A)||A->Num()!=2)return false;double X,Y;if((*A)[0]->Type!=EJson::Number||(*A)[1]->Type!=EJson::Number||!(*A)[0]->TryGetNumber(X)||!(*A)[1]->TryGetNumber(Y)||!FMath::IsFinite(X)||!FMath::IsFinite(Y)||FMath::Abs(X)>1400||FMath::Abs(Y)>1400)return false;Out=FVector2D(X,Y);return true;}
FString Text(const Obj& O,const TCHAR* K){FString S;O->TryGetStringField(K,S);return S;}
}
TSharedPtr<const FDuelExerciseBook> FDuelExerciseBook::Load(const FString& Json,FString& Error)
{
    using namespace ExerciseData;Error=TEXT("Invalid exercise data");Obj Root;
    if(!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Json),Root)||!Fields(Root,{TEXT("version"),TEXT("limitMs"),TEXT("escapeGainCm"),TEXT("counterMs"),TEXT("coverMoveCm"),TEXT("exercises")})||Text(Root,TEXT("version"))!=TEXT("RH-UE-EXERCISES-v1"))return {};
    auto B=MakeShared<FDuelExerciseBook>();
    if(!Integer(Root,TEXT("limitMs"),B->LimitMs,45000,45000)||!Integer(Root,TEXT("counterMs"),B->CounterMs,5000,5000)||!Number(Root,TEXT("escapeGainCm"),B->EscapeGainCm,200,200)||!Number(Root,TEXT("coverMoveCm"),B->CoverMoveCm,100,100))return {};
    const TArray<TSharedPtr<FJsonValue>>* Values;if(!Root->TryGetArrayField(TEXT("exercises"),Values)||Values->Num()!=3)return {};
    const TCHAR* IDs[]={TEXT("interrupt-recover"),TEXT("escape-counter"),TEXT("cover-recover")};
    for(int32 I=0;I<3;++I)
    {
        if((*Values)[I]->Type!=EJson::Object)return {};const auto O=(*Values)[I]->AsObject();FDuelExerciseDefinition D;
        if(!Fields(O,{TEXT("id"),TEXT("title"),TEXT("hint"),TEXT("enemyJob"),TEXT("playerSpawn"),TEXT("enemySpawn"),TEXT("periodMs"),TEXT("steps")})||Text(O,TEXT("id"))!=IDs[I]||!String(O,TEXT("title"),D.Title,32)||!String(O,TEXT("hint"),D.Hint,90)||!String(O,TEXT("enemyJob"),D.EnemyJob,16)||D.EnemyJob!=(I==1?TEXT("swordsman"):TEXT("magician"))||!Point(O,TEXT("playerSpawn"),D.PlayerSpawn)||!Point(O,TEXT("enemySpawn"),D.EnemySpawn)||FVector2D::Distance(D.PlayerSpawn,D.EnemySpawn)<100||!Integer(O,TEXT("periodMs"),D.PeriodMs,1000,20000)||D.PeriodMs%100)return {};
        D.Id=IDs[I];const TArray<TSharedPtr<FJsonValue>>* Steps;if(!O->TryGetArrayField(TEXT("steps"),Steps)||Steps->IsEmpty()||Steps->Num()>4)return {};
        int64 Previous=0;
        for(const auto& V:*Steps){if(V->Type!=EJson::Object)return {};const auto S=V->AsObject();FDuelExerciseStep Step;if(!Fields(S,{TEXT("at"),TEXT("key")})||!Integer(S,TEXT("at"),Step.At,100,D.PeriodMs-100)||Step.At<=Previous||Step.At%100||!String(S,TEXT("key"),Step.Key,16))return {};if(D.EnemyJob==TEXT("swordsman")?Step.Key!=TEXT("break"):(Step.Key!=TEXT("frost")&&Step.Key!=TEXT("recover")))return {};Previous=Step.At;D.Steps.Add(Step);}
        B->Exercises.Add(MoveTemp(D));
    }
    Error.Reset();return B;
}
void FDuelExercise::Start(const FDuelExerciseBook& B,const FDuelExerciseDefinition& D,FVector2D Origin)
{*this=FDuelExercise();Id=D.Id;StartPosition=Origin;LimitMs=B.LimitMs;CounterMs=B.CounterMs;MinGain=B.EscapeGainCm;MinMove=B.CoverMoveCm;Message=D.Hint;}
void FDuelExercise::Note(int64 At,const FString& Text)
{Lines.Add(FString::Printf(TEXT("%.2fs  %s"),At/1000.0,*Text));if(Lines.Num()>6)Lines.RemoveAt(0);}
void FDuelExercise::Complete(int64 At,bool Pass,const FString& Why)
{if(!Active()||Finished())return;Outcome=Pass?TEXT("pass"):TEXT("incomplete");FinishedAt=At;Message=Why;ShiftAt=-1;ShiftIndex=-1;Note(At,Why);}
void FDuelExercise::Event(const TSharedPtr<FJsonObject>& E,int32 Index,FVector2D Position,TOptional<FVector2D> VisibleEnemy,bool LOS)
{
    using namespace ExerciseData;if(!Active()||Finished()||!E||Index<=LastIndex)return;LastIndex=Index;
    const int64 At=int64(E->GetNumberField(TEXT("at")));if(At>LimitMs)return;
    const FString Type=Text(E,TEXT("type")),Actor=Text(E,TEXT("actorId")),Target=Text(E,TEXT("targetId")),Skill=Text(E,TEXT("skillId")),Detail=Text(E,TEXT("detail"));
    if(Type==TEXT("death")){Complete(At,false,Actor==TEXT("player")?TEXT("Defeated before the objective"):TEXT("Partner defeated before the objective"));return;}
    const bool Own=Actor==TEXT("player"),Recover=Skill.EndsWith(TEXT("/recover"));
    if(Type==TEXT("cast-started"))
    {
        if(!Own)EnemyRecover=Recover;
        if(Own&&Recover)CoverCast=!LOS&&FVector2D::Distance(StartPosition,Position)>=MinMove;
    }
    if(Type==TEXT("cast-cancelled"))
    {
        if(!Own){InterruptedRecoverAt=EnemyRecover&&Recover&&Detail==TEXT("interrupt")?At:-1;EnemyRecover=false;}
        if(Own&&Recover)CoverCast=false;
    }
    if(!Own&&Type==TEXT("cast-launched")&&Recover)EnemyRecover=false;
    if(Own&&Type==TEXT("cast-launched")&&Skill.EndsWith(TEXT("/shift")))
    {ShiftAt=-1;ShiftIndex=-1;if(VisibleEnemy.IsSet()){ShiftFrom=Position;ShiftEnemy=*VisibleEnemy;ShiftAt=At;ShiftIndex=Index;}}
    double Amount=0;LexTryParseString(Amount,*Detail);
    if((Own||VisibleEnemy.IsSet())&&(Type==TEXT("cast-started")||Type==TEXT("cast-cancelled")||Type==TEXT("damage")||Type==TEXT("resource-restored")||Type==TEXT("interrupted")))
    {FString Key=Skill;int32 Slash;if(Key.FindLastChar('/',Slash))Key=Key.Mid(Slash+1);Note(At,(Own?TEXT("You "):TEXT("Partner "))+Type+TEXT(" ")+Key);}
    if(Id==TEXT("interrupt-recover")&&Type==TEXT("interrupted")&&Own&&Target==TEXT("enemy")&&InterruptedRecoverAt==At)Complete(At,true,TEXT("Recovery interrupted by your counter"));
    if(Id==TEXT("escape-counter")&&Type==TEXT("damage")&&Own&&Target==TEXT("enemy")&&(Skill.EndsWith(TEXT("/frost"))||Skill.EndsWith(TEXT("/fire")))&&FMath::IsFinite(Amount)&&Amount>0&&CounterUntil>=At)Complete(At,true,TEXT("Escape gained space; spell counter landed in time"));
    if(Id==TEXT("cover-recover")&&Type==TEXT("resource-restored")&&Own&&Recover&&CoverCast&&!LOS&&FMath::IsFinite(Amount)&&Amount>0)Complete(At,true,TEXT("Recovered mana after moving behind cover"));
}
void FDuelExercise::ShiftResult(int64 At,bool OK,FVector2D Position)
{
    if(!Active()||Finished())return;
    if(ShiftAt==At&&ShiftIndex>=0&&OK&&!Position.ContainsNaN())
    {LastGain=FVector2D::Distance(Position,ShiftEnemy)-FVector2D::Distance(ShiftFrom,ShiftEnemy);if(LastGain>=MinGain){CounterUntil=At+CounterMs;Message=TEXT("Space gained: land Frost or Fire within 5 seconds");}else{CounterUntil=-1;Message=TEXT("Shift gained less than 200 cm; move away before shifting");}Note(At,FString::Printf(TEXT("Shift distance gain %.1f cm"),LastGain));}
    ShiftAt=-1;ShiftIndex=-1;
}
void FDuelExercise::Command(int64 At,const FString& Key,const FString& Rejection)
{if(!Active()||Finished()||Rejection.IsEmpty())return;Message=TEXT("Rejected ")+Key+TEXT(": ")+Rejection;Note(At,Message);}
void FDuelExercise::Advance(int64 At)
{if(!Active()||Finished())return;if(CounterUntil>=0&&At>CounterUntil){CounterUntil=-1;Message=TEXT("Counter window expired; retry the escape and spell");}if(At>=LimitMs)Complete(LimitMs,false,TEXT("Time expired before the objective"));}
void FDuelExercise::Stop(int64 At,const FString& Why){Complete(At,false,Why);}
FString FDuelExercise::Snapshot() const
{auto O=MakeShared<FJsonObject>();O->SetStringField(TEXT("exercise"),Id);O->SetStringField(TEXT("outcome"),Outcome);O->SetStringField(TEXT("reason"),Message);O->SetNumberField(TEXT("finishedAt"),FinishedAt);O->SetNumberField(TEXT("lastShiftGainCm"),LastGain);O->SetNumberField(TEXT("counterUntil"),CounterUntil);TArray<TSharedPtr<FJsonValue>> V;for(const auto& Line:Lines)V.Add(MakeShared<FJsonValueString>(Line));O->SetArrayField(TEXT("recent"),V);FString S;FJsonSerializer::Serialize(O,TJsonWriterFactory<>::Create(&S));return S;}
