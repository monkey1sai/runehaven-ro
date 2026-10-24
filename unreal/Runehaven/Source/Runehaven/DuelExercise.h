#pragma once
#include "CoreMinimal.h"

class FJsonObject;
struct FDuelExerciseStep { int64 At=0; FString Key; };
struct FDuelExerciseDefinition
{
    FString Id,Title,Hint,EnemyJob;
    FVector2D PlayerSpawn,EnemySpawn;
    int64 PeriodMs=0;
    TArray<FDuelExerciseStep> Steps;
};
struct FDuelExerciseBook
{
    int64 LimitMs=0,CounterMs=0;
    double EscapeGainCm=0,CoverMoveCm=0;
    TArray<FDuelExerciseDefinition> Exercises;
    static TSharedPtr<const FDuelExerciseBook> Load(const FString& Json,FString& Error);
};

// Read-only observer. Never writes combat state or issues commands. Result is first-terminal-wins.
class FDuelExercise
{
public:
    void Start(const FDuelExerciseBook& Book,const FDuelExerciseDefinition& Definition,FVector2D Origin);
    void Event(const TSharedPtr<FJsonObject>& Event,int32 Index,FVector2D Position,TOptional<FVector2D> VisibleEnemy,bool LOS);
    void ShiftResult(int64 At,bool OK,FVector2D Position);
    void Command(int64 At,const FString& Key,const FString& Rejection);
    void Advance(int64 At);
    void Stop(int64 At,const FString& Why);
    bool Active() const{return !Id.IsEmpty();}
    bool Finished() const{return Active()&&!Outcome.IsEmpty();}
    bool Passed() const{return Outcome==TEXT("pass");}
    int64 Limit() const{return LimitMs;}
    int64 CompletedAt() const{return FinishedAt;}
    const FString& Reason() const{return Message;}
    const TArray<FString>& Recent() const{return Lines;}
    FString Snapshot() const;
private:
    void Complete(int64 At,bool Passed,const FString& Why);
    void Note(int64 At,const FString& Text);
    FString Id,Outcome,Message;
    TArray<FString> Lines;
    FVector2D StartPosition,ShiftFrom,ShiftEnemy;
    int64 LimitMs=0,CounterMs=0,FinishedAt=0,ShiftAt=-1,CounterUntil=-1,InterruptedRecoverAt=-1;
    double MinGain=0,MinMove=0,LastGain=0;
    int32 LastIndex=-1,ShiftIndex=-1;
    bool EnemyRecover=false,CoverCast=false;
};
