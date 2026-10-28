#pragma once
#include "DuelRules.h"

// An editor adapter. All costs, limits, bonuses and skills still belong to RuleBook.
class FDuelStatDraft final
{
public:
    static TUniquePtr<FDuelStatDraft> Begin(TSharedPtr<const FDuelRuleBook> Rules,const TSharedPtr<const FDuelProfile>& Seed,FString& Error);
    bool Adjust(int32 Index,int32 Delta,FString& Error);
    bool ChangeGrowth(int32 Level,const FString& Job,bool Reset,FString& Error);
    TSharedPtr<const FDuelProfile> Candidate(int32 Index,int32 Delta,FString& Error) const;
    TSharedPtr<const FDuelProfile> Profile() const { return Issued; }
private:
    TSharedPtr<const FDuelRuleBook> Book;
    TSharedPtr<const FDuelProfile> Issued;
};

// Memory-only comparison of issued quantities, never a battle outcome predictor.
// The immutable book identity binds the fixed level and source catalog as well.
class FDuelStatReference final
{
public:
    bool Pin(TSharedPtr<const FDuelRuleBook> Rules,TSharedPtr<const FDuelProfile> Profile);
    void Clear() { Book.Reset();Issued.Reset(); }
    TSharedPtr<const FDuelProfile> Profile() const { return Issued; }
    FString Compare(const TSharedPtr<const FDuelRuleBook>& Rules,const TSharedPtr<const FDuelProfile>& Candidate) const;
private:
    TSharedPtr<const FDuelRuleBook> Book;
    TSharedPtr<const FDuelProfile> Issued;
};
