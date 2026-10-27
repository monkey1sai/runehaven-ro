#pragma once
#include "CoreMinimal.h"
class FJsonObject;
class FJsonValue;

// Passive, public-event observer. Never receives a core/world/AI pointer.
class FDuelRoundNotes final
{
public:
    void Begin(const FString& Context,const FString& OwnIssued);
    static TSharedPtr<FJsonObject> PublicEvent(const TSharedPtr<FJsonObject>& Event,bool EnemyVisible);
    void Observe(int32 Index,int64 At,const TSharedPtr<FJsonObject>& Public);
    void Invalidate(){bValid=false;}
    FString Complete(const FString& Outcome,int64 At);
private:
    void Add(int32 Index,int64 At,const FString& Actor,const FString& Key,const FString& Kind,const FString& Detail=FString());
    struct FBurst{int64 At=0,Until=0;int32 Launches=0;};
    FString ContextJson;
    TMap<FString,FString> Keys;
    TArray<TSharedPtr<FJsonValue>> Timeline;
    TArray<FBurst> Bursts;
    int32 NextIndex=0,Interrupts=0,EmptyInterrupts=0,Recoveries=0,RecoveryCancelled=0;
    int64 LastAt=0,BurstDuration=0;
    bool bActive=false,bValid=true;
};
