#pragma once
#include "DuelBrain.h"

// Optional experiment, never a replacement for Classic/v2-v4 or Core admission.
class FDuelMageStrategy final
{
public:
    static TSharedPtr<const FDuelMageStrategy> Load(const FString& Json,const FString& Variant,FString& Error);
    FString Name() const{return Variant;}
    bool Reserve() const{return bReserve;}
    bool Recovery() const{return bRecovery;}
    bool Followup() const{return bFollowup;}
    bool Allows(const FDuelObservation& O,const FString& Key) const;
    bool InterruptFits(const FDuelObservation& O,int64 Delay) const;
    bool RecoverNow(const FDuelObservation& O) const;
    bool BurstFits(const FDuelObservation& O,int64 Delay) const;
    bool FollowupFits(const FDuelObservation& O,const FString& Key,int64 Delay) const;
    FString Reject(const FDuelObservation& O,const FDuelDecision& D) const;
private:
    FString Variant;
    bool bReserve=false,bRecovery=false,bFollowup=false;
    int32 RecoveryCasts=2;
};
