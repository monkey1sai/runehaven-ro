#include "DuelStatDraft.h"
#include "DuelBuilds.h"
#include "DuelFeedback.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Dom/JsonObject.h"
#include "Misc/AutomationTest.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"
namespace DraftTest
{
TSharedPtr<FJsonObject> Parse(const FString& S){TSharedPtr<FJsonObject> O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
FString Encode(const TSharedPtr<FJsonObject>& O){FString S;FJsonSerializer::Serialize(O.ToSharedRef(),TJsonWriterFactory<>::Create(&S));return S;}
FString File(const TCHAR* N){FString S;FFileHelper::LoadFileToString(S,*(FPaths::ProjectDir()/TEXT("SourceData")/N));return S;}
double Spent(const FDuelStatDraft& D){return Parse(D.Profile()->SnapshotJson())->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("ledger"))->GetNumberField(TEXT("spent"));}
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FDraftIssuance,"Runehaven.Stats.Issuance",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FDraftIssuance::RunTest(const FString&)
{
    using namespace DraftTest;FString Error;const auto R=FDuelRuleBook::Load(File(TEXT("catalog.json")),Error);if(!R)return false;
    const auto B=FDuelBuildBook::Load(File(TEXT("comparison-v1.json")),File(TEXT("builds-v1.json")),*R,Error);if(!B)return false;
    const TCHAR* Names[]={TEXT("str"),TEXT("agi"),TEXT("vit"),TEXT("int"),TEXT("dex"),TEXT("luk")};
    for(const auto* Job:{TEXT("swordsman"),TEXT("magician")})for(int32 I=0;I<6;++I)
    {
        const auto Seed=B->Profile(Job,I);const auto Frozen=Seed->SnapshotJson();auto D=FDuelStatDraft::Begin(R,Seed,Error);if(!TestTrue(TEXT("Draft from issued profile"),D.IsValid()))return false;
        TestTrue(TEXT("Focus decrement legal"),D->Adjust(I,-1,Error));const int32 Other=(I+1)%6;TestTrue(TEXT("Second stat increase legal"),D->Adjust(Other,1,Error));
        auto Input=MakeShared<FJsonObject>(),Stats=MakeShared<FJsonObject>();Input->SetStringField(TEXT("job"),Job);
        for(int32 S=0;S<6;++S)Stats->SetNumberField(Names[S],S==I?39:S==Other?2:1);Input->SetObjectField(TEXT("stats"),Stats);
        const auto Direct=R->CreateProfile(Encode(Input),TEXT("player"),Error);TestTrue(TEXT("Direct profile issued"),Direct.IsValid());if(!Direct)return false;
        TestEqual(TEXT("All stats/bonuses/skills match direct RuleBook"),D->Profile()->SnapshotJson(),Direct->SnapshotJson());TestEqual(TEXT("Seed immutable"),Seed->SnapshotJson(),Frozen);
        const auto Committed=D->Profile();const auto Old=Committed->SnapshotJson();D->Adjust(Other,1,Error);TestEqual(TEXT("Previously applied immutable snapshot"),Committed->SnapshotJson(),Old);
    }
    return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FDraftBudget,"Runehaven.Stats.BudgetAndReject",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FDraftBudget::RunTest(const FString&)
{
    using namespace DraftTest;FString E;const auto R=FDuelRuleBook::Load(File(TEXT("catalog.json")),E);if(!R)return false;
    const auto B=FDuelBuildBook::Load(File(TEXT("comparison-v1.json")),File(TEXT("builds-v1.json")),*R,E);if(!B)return false;
    for(const auto* Job:{TEXT("swordsman"),TEXT("magician")})
    {
        auto D=FDuelStatDraft::Begin(R,B->Profile(Job,3),E);TestEqual(TEXT("Seed spent135"),Spent(*D),135.);const auto Before=D->Profile()->SnapshotJson();
        for(const auto Pair:{FIntPoint(-1,1),FIntPoint(6,1),FIntPoint(0,0),FIntPoint(0,2),FIntPoint(0,-2),FIntPoint(0,-1),FIntPoint(3,1)})
        {TestFalse(TEXT("Reject index/delta/lower limit/overbudget"),D->Adjust(Pair.X,Pair.Y,E));TestFalse(TEXT("Rejection explained"),E.IsEmpty());TestEqual(TEXT("Rejected draft unchanged"),D->Profile()->SnapshotJson(),Before);}
        TestTrue(TEXT("First secondary costs2"),D->Adjust(0,1,E));TestEqual(TEXT("Spent137"),Spent(*D),137.);TestTrue(TEXT("Second secondary costs2"),D->Adjust(0,1,E));TestEqual(TEXT("Full budget139"),Spent(*D),139.);
        const auto Full=D->Profile()->SnapshotJson();TestFalse(TEXT("Third secondary refused"),D->Adjust(0,1,E));TestEqual(TEXT("Full draft preserved"),D->Profile()->SnapshotJson(),Full);
        TestTrue(TEXT("Refund2"),D->Adjust(0,-1,E));TestEqual(TEXT("Refund exact"),Spent(*D),137.);
    }
    TestFalse(TEXT("Missing rules fails closed"),FDuelStatDraft::Begin({},B->Profile(TEXT("magician"),3),E).IsValid());TestFalse(TEXT("Missing seed fails closed"),FDuelStatDraft::Begin(R,{},E).IsValid());return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FDraftCostBoundary,"Runehaven.Stats.NonlinearBoundary",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FDraftCostBoundary::RunTest(const FString&)
{
    using namespace DraftTest;FString E;const auto R=FDuelRuleBook::Load(File(TEXT("catalog.json")),E);if(!R)return false;
    const auto Seed=R->CreateProfile(TEXT("{\"job\":\"magician\",\"stats\":{\"str\":10,\"agi\":1,\"vit\":1,\"int\":1,\"dex\":1,\"luk\":1}}"),TEXT("player"),E);auto D=FDuelStatDraft::Begin(R,Seed,E);if(!D)return false;
    TestEqual(TEXT("STR10 costs18"),Spent(*D),18.);D->Adjust(0,1,E);TestEqual(TEXT("10 to11 costs2"),Spent(*D),20.);D->Adjust(0,1,E);TestEqual(TEXT("11 to12 costs3"),Spent(*D),23.);
    D->Adjust(0,-1,E);TestEqual(TEXT("12 to11 refunds3"),Spent(*D),20.);D->Adjust(0,-1,E);TestEqual(TEXT("11 to10 refunds2"),Spent(*D),18.);return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FDraftHistory,"Runehaven.Stats.HistoryIdentity",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FDraftHistory::RunTest(const FString&)
{
    using namespace DraftTest;FString E;const auto R=FDuelRuleBook::Load(File(TEXT("catalog.json")),E);if(!R)return false;
    const auto B=FDuelBuildBook::Load(File(TEXT("comparison-v1.json")),File(TEXT("builds-v1.json")),*R,E);if(!B)return false;
    auto D=FDuelStatDraft::Begin(R,B->Profile(TEXT("magician"),3),E);const auto A=D->Profile();D->Adjust(0,1,E);const auto C=D->Profile();FDuelFeedbackHistory H;
    auto Add=[&](const TSharedPtr<const FDuelProfile>& P){FDuelFeedback F;F.Begin(TEXT("{\"build\":\"custom\"}"),P->SnapshotJson(),TEXT("identical-rules-and-arena"),100);H.Add(F,TEXT("stopped"),1000,100);};
    Add(A);Add(A);TestTrue(TEXT("Identical custom profiles compare same"),Parse(H.Snapshot())->GetStringField(TEXT("comparison")).StartsWith(TEXT("Same setup")));
    Add(C);const auto V=Parse(H.Snapshot());TestTrue(TEXT("Only issued stat change compares different"),V->GetStringField(TEXT("comparison")).StartsWith(TEXT("Different setup")));
    TestEqual(TEXT("History preserved first profile"),Encode(V->GetArrayField(TEXT("rounds"))[0]->AsObject()->GetObjectField(TEXT("issued"))),A->SnapshotJson());return true;
}
#endif
