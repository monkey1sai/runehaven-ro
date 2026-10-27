#pragma once
#include "DuelRules.h"
#include "DuelMageStrategy.h"

// Read-only composition of existing issued builds and optional strategy policies.
class FDuelMagePractice final
{
public:
    static TSharedPtr<const FDuelMagePractice> Load(const FString& Builds,const FString& Strategies,const FDuelRuleBook& Rules,FString& Error);
    TSharedPtr<const FDuelProfile> Profile(int32 Index) const;
    TSharedPtr<const FDuelMageStrategy> Strategy(int32 Index) const;
    static FString StrategyId(int32 Index);
    static FString Hint(int32 Index);
    static bool Eligible(const FString& PlayerJob,const FString& EnemyJob,EDuelStyle Style,const FString& Policy);
private:
    TArray<TSharedPtr<const FDuelProfile>> Profiles;
    TArray<TSharedPtr<const FDuelMageStrategy>> Strategies;
};
