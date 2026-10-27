#pragma once
#include "DuelRules.h"

// An editor adapter. All costs, limits, bonuses and skills still belong to RuleBook.
class FDuelStatDraft final
{
public:
    static TUniquePtr<FDuelStatDraft> Begin(TSharedPtr<const FDuelRuleBook> Rules,const TSharedPtr<const FDuelProfile>& Seed,FString& Error);
    bool Adjust(int32 Index,int32 Delta,FString& Error);
    TSharedPtr<const FDuelProfile> Candidate(int32 Index,int32 Delta,FString& Error) const;
    TSharedPtr<const FDuelProfile> Profile() const { return Issued; }
private:
    TSharedPtr<const FDuelRuleBook> Book;
    TSharedPtr<const FDuelProfile> Issued;
};
