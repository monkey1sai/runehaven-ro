#pragma once
#include "CoreMinimal.h"
#include "DuelRules.h"

struct FDuelBuildDefinition
{
    FString Id,Label,Note;
    TArray<int32> Stats;
};

// UI adapter only: all gameplay values are issued by the existing immutable RuleBook.
class FDuelBuildBook final
{
public:
    static TSharedPtr<const FDuelBuildBook> Load(const FString& Templates,const FString& Metadata,const FDuelRuleBook& Rules,FString& Error);
    int32 Count() const { return Builds.Num(); }
    const FDuelBuildDefinition* Get(int32 Index) const { return Builds.IsValidIndex(Index)?&Builds[Index]:nullptr; }
    TSharedPtr<const FDuelProfile> Profile(const FString& Job,int32 Index) const;
private:
    TArray<FDuelBuildDefinition> Builds;
    TMap<FString,TArray<TSharedPtr<const FDuelProfile>>> Issued;
};
