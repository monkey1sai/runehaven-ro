#pragma once
#include "CoreMinimal.h"

class FJsonObject;
class FJsonValue;

// Passive observer. Input is already filtered at event time by the scene adapter.
// Never calls the core, changes rules, or owns an opponent snapshot.
class FDuelFeedback final
{
public:
    void Begin(const FString& Context,const FString& Issued,const FString& Sources,double Resource);
    static TSharedPtr<FJsonObject> PublicEvent(const TSharedPtr<FJsonObject>& Event,bool EnemyVisible);
    void Observe(int32 Index,int64 At,const TSharedPtr<FJsonObject>& Public,double Resource);
    void Mode(int64 At,bool Tactical,bool Drill);
    FString Complete(const FString& Outcome,int64 At,double Resource);
    FString SetupKey() const;
    bool Active() const{return bActive;}
    void Invalidate(){bEventsValid=bResourceValid=false;}
private:
    FString ContextJson,IssuedJson,SourceKey;
    FString ModesJson() const;
    TMap<FString,double> Costs;
    TArray<TSharedPtr<FJsonValue>> Modes,Ledger;
    int32 NextIndex=0;
    int64 LastAt=0;
    double StartResource=0,LastResource=0,Paid=0,Restored=0,Damage=0;
    int32 Interrupts=0,EmptyInterrupts=0,Controls=0,Cancelled=0;
    bool bActive=false,bEventsValid=true,bResourceValid=true;
};

// Completed records are serialized copies; menu/profile mutations cannot relabel them.
class FDuelFeedbackHistory final
{
public:
    void Add(FDuelFeedback& Live,const FString& Outcome,int64 At,double Resource);
    FString Snapshot() const;
    int32 Count() const{return Rounds.Num();}
private:
    struct FRound{FString Json,Setup;};
    TArray<FRound> Rounds;
};
