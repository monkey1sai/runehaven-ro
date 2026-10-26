#include "DuelBuilds.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Dom/JsonObject.h"
#include "Misc/AutomationTest.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"
namespace BuildTest
{
TSharedPtr<FJsonObject> Parse(const FString& S){TSharedPtr<FJsonObject> O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
FString Encode(const TSharedPtr<FJsonObject>& O){FString S;FJsonSerializer::Serialize(O.ToSharedRef(),TJsonWriterFactory<>::Create(&S));return S;}
FString File(const TCHAR* Name){FString S;FFileHelper::LoadFileToString(S,*(FPaths::ProjectDir()/TEXT("SourceData")/Name));return S;}
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FBuildIssuance,"Runehaven.Builds.Issuance",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FBuildIssuance::RunTest(const FString&)
{
    using namespace BuildTest;FString Error;const auto Rules=FDuelRuleBook::Load(File(TEXT("catalog.json")),Error);if(!TestTrue(TEXT("Authoritative rules load"),Rules.IsValid()))return false;
    const auto Builds=FDuelBuildBook::Load(File(TEXT("comparison-v1.json")),File(TEXT("builds-v1.json")),*Rules,Error);if(!TestTrue(TEXT("Nine builds issue"),Builds.IsValid()))return false;
    TestEqual(TEXT("Nine definitions"),Builds->Count(),9);
    const int32 Expected[9][6]={{40,1,1,1,1,1},{1,40,1,1,1,1},{1,1,40,1,1,1},{1,1,1,40,1,1},{1,1,1,1,40,1},{1,1,1,1,1,40},{20,20,1,1,18,1},{1,1,18,20,20,1},{1,20,20,1,1,18}};
    const TCHAR* Names[]={TEXT("str"),TEXT("agi"),TEXT("vit"),TEXT("int"),TEXT("dex"),TEXT("luk")};
    for(int32 I=0;I<9;++I)for(const auto* Job:{TEXT("swordsman"),TEXT("magician")})
    {
        auto Input=MakeShared<FJsonObject>(),Stats=MakeShared<FJsonObject>();Input->SetStringField(TEXT("job"),Job);
        for(int32 S=0;S<6;++S){TestEqual(TEXT("Contract stats"),Builds->Get(I)->Stats[S],Expected[I][S]);Stats->SetNumberField(Names[S],Expected[I][S]);}Input->SetObjectField(TEXT("stats"),Stats);
        const auto Direct=Rules->CreateProfile(Encode(Input),TEXT("player"),Error),Preview=Builds->Profile(Job,I);
        if(!TestTrue(TEXT("Both issuances valid"),Direct.IsValid()&&Preview.IsValid()))continue;
        TestEqual(TEXT("Entire immutable snapshot matches direct issuance"),Preview->SnapshotJson(),Direct->SnapshotJson());
        const auto Ledger=Parse(Preview->SnapshotJson())->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("ledger"));
        TestEqual(TEXT("Spent"),Ledger->GetNumberField(TEXT("spent")),135.);TestEqual(TEXT("Budget"),Ledger->GetNumberField(TEXT("budget")),139.);TestEqual(TEXT("Remaining"),Ledger->GetNumberField(TEXT("remaining")),4.);
    }
    TestFalse(TEXT("No negative lookup"),Builds->Profile(TEXT("magician"),-1).IsValid());TestFalse(TEXT("No tenth build"),Builds->Profile(TEXT("magician"),9).IsValid());TestFalse(TEXT("No unknown job"),Builds->Profile(TEXT("unknown"),3).IsValid());
    AddInfo(TEXT("18 complete preview snapshots equal direct RuleBook issuance; nine fixed cost ledgers"));return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FBuildReject,"Runehaven.Builds.Reject",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FBuildReject::RunTest(const FString&)
{
    using namespace BuildTest;FString Error;const auto Rules=FDuelRuleBook::Load(File(TEXT("catalog.json")),Error);if(!Rules)return false;
    const auto T=File(TEXT("comparison-v1.json")),M=File(TEXT("builds-v1.json"));
    auto Reject=[&](const TCHAR* Label,TFunction<void(TSharedPtr<FJsonObject>,TSharedPtr<FJsonObject>)> Change){auto A=Parse(T),B=Parse(M);Change(A,B);TestFalse(Label,FDuelBuildBook::Load(Encode(A),Encode(B),*Rules,Error).IsValid());TestFalse(TEXT("Explains unavailable preview"),Error.IsEmpty());};
    Reject(TEXT("Unknown version"),[](auto A,auto B){B->SetStringField(TEXT("version"),TEXT("v99"));});
    Reject(TEXT("Unknown metadata field"),[](auto A,auto B){B->SetNumberField(TEXT("damage"),9999);});
    Reject(TEXT("Wrong stat order"),[](auto A,auto B){auto V=A->GetArrayField(TEXT("statsOrder"));Swap(V[0],V[1]);A->SetArrayField(TEXT("statsOrder"),V);});
    Reject(TEXT("Missing template"),[](auto A,auto B){A->SetArrayField(TEXT("mixed"),{});});
    Reject(TEXT("Duplicate id"),[](auto A,auto B){B->GetArrayField(TEXT("builds"))[6]->AsObject()->SetStringField(TEXT("id"),TEXT("str"));});
    Reject(TEXT("Missing label"),[](auto A,auto B){B->GetArrayField(TEXT("builds"))[0]->AsObject()->RemoveField(TEXT("label"));});
    Reject(TEXT("Multiline label"),[](auto A,auto B){B->GetArrayField(TEXT("builds"))[0]->AsObject()->SetStringField(TEXT("label"),TEXT("STR\nINT"));});
    Reject(TEXT("Fractional stat"),[](auto A,auto B){auto O=A->GetArrayField(TEXT("mixed"))[0]->AsObject();auto V=O->GetArrayField(TEXT("stats"));V[0]=MakeShared<FJsonValueNumber>(20.5);O->SetArrayField(TEXT("stats"),V);});
    Reject(TEXT("Illegal stat"),[](auto A,auto B){auto O=A->GetArrayField(TEXT("mixed"))[0]->AsObject();auto V=O->GetArrayField(TEXT("stats"));V[0]=MakeShared<FJsonValueNumber>(0);O->SetArrayField(TEXT("stats"),V);});
    Reject(TEXT("Different mixed cost"),[](auto A,auto B){auto O=A->GetArrayField(TEXT("mixed"))[0]->AsObject();auto V=O->GetArrayField(TEXT("stats"));V[0]=MakeShared<FJsonValueNumber>(19);O->SetArrayField(TEXT("stats"),V);});
    Reject(TEXT("Altered focus template"),[](auto A,auto B){auto O=A->GetArrayField(TEXT("concentrated"))[0]->AsObject();auto V=O->GetArrayField(TEXT("stats"));V[0]=MakeShared<FJsonValueNumber>(39);O->SetArrayField(TEXT("stats"),V);});
    for(const FString Bad:{TEXT(""),TEXT("null"),TEXT("[]"),TEXT("{")}){TestFalse(TEXT("Malformed metadata"),FDuelBuildBook::Load(T,Bad,*Rules,Error).IsValid());TestFalse(TEXT("Malformed templates"),FDuelBuildBook::Load(Bad,M,*Rules,Error).IsValid());}
    return true;
}
#endif
