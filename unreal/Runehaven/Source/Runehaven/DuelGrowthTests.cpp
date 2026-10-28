#include "DuelRules.h"
#include "DuelStatDraft.h"
#include "DuelAttack.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Dom/JsonObject.h"
#include "Misc/AutomationTest.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"

namespace
{
TSharedPtr<FJsonObject> Decode(const FString& S)
{
    TSharedPtr<FJsonObject> O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;
}
FString EncodeTest(const TSharedPtr<FJsonObject>& O)
{
    FString S;FJsonSerializer::Serialize(O.ToSharedRef(),TJsonWriterFactory<>::Create(&S));return S;
}
bool Compare(FAutomationTestBase& Test,const TSharedPtr<FJsonValue>& A,const TSharedPtr<FJsonValue>& B,const FString& Path)
{
    if(A->Type!=B->Type){Test.AddError(Path+TEXT(" type mismatch"));return false;}
    bool OK=true;
    if(A->Type==EJson::Object)
    {
        OK&=Test.TestEqual(Path+TEXT(" field count"),A->AsObject()->Values.Num(),B->AsObject()->Values.Num());
        for(const auto& Pair:B->AsObject()->Values)
        {
            auto Found=A->AsObject()->TryGetField(Pair.Key);
            if(!Found){Test.AddError(Path+TEXT(" missing ")+Pair.Key);OK=false;}
            else OK&=Compare(Test,Found,Pair.Value,Path+TEXT(".")+Pair.Key);
        }
    }
    else if(A->Type==EJson::Array)
    {
        if(!Test.TestEqual(Path+TEXT(" array count"),A->AsArray().Num(),B->AsArray().Num()))return false;
        for(int32 I=0;I<A->AsArray().Num();++I)OK&=Compare(Test,A->AsArray()[I],B->AsArray()[I],Path+FString::Printf(TEXT("[%d]"),I));
    }
    else if(A->Type==EJson::Number)
    {
        // Deliberately exact: no tolerance hides a floor/operation-order mismatch.
        if(A->AsNumber()!=B->AsNumber()){Test.AddError(FString::Printf(TEXT("%s number mismatch %.17g != %.17g"),*Path,A->AsNumber(),B->AsNumber()));return false;}
    }
    else if(A->Type==EJson::String)OK&=Test.TestEqual(Path,A->AsString(),B->AsString());
    else if(A->Type==EJson::Boolean)OK&=Test.TestEqual(Path,A->AsBool(),B->AsBool());
    return OK;
}
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FGrowthProfileParity,"Runehaven.Growth.ProfileParity",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FGrowthProfileParity::RunTest(const FString&)
{
    FString Catalog,Fixtures,Error;
    if(!TestTrue(TEXT("Load catalog"),FFileHelper::LoadFileToString(Catalog,*(FPaths::ProjectDir()/TEXT("SourceData/growth-catalog.json"))))
        ||!TestTrue(TEXT("Load TS fixtures"),FFileHelper::LoadFileToString(Fixtures,*(FPaths::ProjectDir()/TEXT("SourceData/growth-profile-fixtures.json")))))return false;
    const auto Book=FDuelRuleBook::Load(Catalog,Error);
    if(!TestTrue(TEXT("Validate catalog: ")+Error,Book.IsValid()))return false;
    const auto Data=Decode(Fixtures);if(!TestTrue(TEXT("Decode fixtures"),Data.IsValid()))return false;
    TestEqual(TEXT("Fixtures version"),Data->GetStringField(TEXT("version")),FString(TEXT("RH-UE-GROWTH-v1")));
    int32 Accepted=0,Rejected=0;
    for(const auto& Item:Data->GetArrayField(TEXT("cases")))
    {
        const auto C=Item->AsObject();const auto Input=C->TryGetField(TEXT("input"));
        const FString InputString=Input->Type==EJson::Object?EncodeTest(Input->AsObject()):Input->Type==EJson::Array?TEXT("[]"):TEXT("null");
        const FString Name=C->GetStringField(TEXT("name"));
        const auto P=Book->CreateProfile(InputString,C->GetStringField(TEXT("actor")),Error);
        if(!TestEqual(Name+TEXT(" acceptance"),P.IsValid(),C->GetBoolField(TEXT("accepted"))))continue;
        if(P)
        {
            ++Accepted;const auto Actual=Decode(P->SnapshotJson());
            Compare(*this,MakeShared<FJsonValueObject>(Actual),C->GetField<EJson::Object>(TEXT("expected")),Name);
            // A later issuance must not mutate the earlier issued immutable value.
            const FString Before=P->SnapshotJson();Book->CreateProfile(InputString,TEXT("another_actor"),Error);
            TestEqual(Name+TEXT(" immutable issuance"),P->SnapshotJson(),Before);
        }
        else {++Rejected;TestFalse(Name+TEXT(" explains rejection"),Error.IsEmpty());}
    }
    AddInfo(FString::Printf(TEXT("TS/C++ complete snapshots: %d accepted, %d rejected; exact numeric and all kit fields checked"),Accepted,Rejected));
    TestEqual(TEXT("Accepted corpus"),Accepted,217);TestEqual(TEXT("Rejected corpus"),Rejected,116);return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FGrowthDraft,"Runehaven.Growth.Draft",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FGrowthDraft::RunTest(const FString&)
{
 FString Catalog,Error;FFileHelper::LoadFileToString(Catalog,*(FPaths::ProjectDir()/TEXT("SourceData/growth-catalog.json")));
 const auto Book=FDuelRuleBook::Load(Catalog,Error);if(!TestTrue(TEXT("Growth book"),Book.IsValid()))return false;
 const FString Input=TEXT("{\"job\":\"swordsman\",\"stats\":{\"str\":40,\"agi\":1,\"vit\":1,\"int\":1,\"dex\":1,\"luk\":1},\"baseLevel\":20,\"jobLevel\":10}");
 const auto Seed=Book->CreateProfile(Input,TEXT("player"),Error);if(!TestTrue(TEXT("Legal high stage"),Seed.IsValid()))return false;
 auto Draft=FDuelStatDraft::Begin(Book,Seed,Error);if(!TestTrue(TEXT("Draft begins"),Draft.IsValid()))return false;
 const FString Before=Draft->Profile()->SnapshotJson();
 TestFalse(TEXT("Downgrade overbudget rejects"),Draft->ChangeGrowth(10,TEXT("swordsman"),false,Error));
 TestEqual(TEXT("Rejected draft immutable"),Draft->Profile()->SnapshotJson(),Before);TestEqual(TEXT("Seed immutable"),Seed->SnapshotJson(),Before);
 TestFalse(TEXT("Unknown level rejects"),Draft->ChangeGrowth(11,TEXT("swordsman"),true,Error));TestEqual(TEXT("Invalid reset atomic"),Draft->Profile()->SnapshotJson(),Before);
 TestTrue(TEXT("Explicit all1 seed permits10"),Draft->ChangeGrowth(10,TEXT("swordsman"),true,Error));
 auto P=Decode(Draft->Profile()->SnapshotJson())->GetObjectField(TEXT("profile"));TestEqual(TEXT("Budget82"),P->GetObjectField(TEXT("ledger"))->GetNumberField(TEXT("budget")),82.);
 FDuelStatReference Reference;TestTrue(TEXT("Pin at10"),Reference.Pin(Book,Draft->Profile()));
 TestTrue(TEXT("Stage15 legal"),Draft->ChangeGrowth(15,TEXT("swordsman"),false,Error));TestEqual(TEXT("Different stage is not same cost"),Reference.Compare(Book,Draft->Profile()),FString(TEXT("stage-mismatch")));
 for(int32 I=0;I<6;++I){TestTrue(TEXT("Stat increase"),Draft->Adjust(I,1,Error));TestTrue(TEXT("Stat decrease"),Draft->Adjust(I,-1,Error));}
 TestTrue(TEXT("Job switch legal"),Draft->ChangeGrowth(15,TEXT("magician"),false,Error));TestEqual(TEXT("Different job"),Reference.Compare(Book,Draft->Profile()),FString(TEXT("job-mismatch")));
 auto Reject=[&](TFunction<void(TSharedPtr<FJsonObject>)> Change){auto C=Decode(Catalog);Change(C);TestFalse(TEXT("Bad growth catalog"),FDuelRuleBook::Load(EncodeTest(C),Error).IsValid());};
 Reject([](auto C){C->GetObjectField(TEXT("growth"))->GetObjectField(TEXT("stages"))->RemoveField(TEXT("10"));});
 Reject([](auto C){C->GetObjectField(TEXT("growth"))->SetStringField(TEXT("sourceDigest"),TEXT("not-a-sha"));});
 Reject([](auto C){C->GetObjectField(TEXT("growth"))->SetStringField(TEXT("sourceDigest"),FString::ChrN(64,'a'));});
 Reject([](auto C){C->GetObjectField(TEXT("growth"))->GetObjectField(TEXT("stages"))->GetObjectField(TEXT("10"))->GetObjectField(TEXT("magician"))->SetNumberField(TEXT("hp"),1.5);});
 return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FGrowthAdmission,"Runehaven.Growth.Admission",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FGrowthAdmission::RunTest(const FString&)
{
 FString Catalog,Attack,Error;FFileHelper::LoadFileToString(Catalog,*(FPaths::ProjectDir()/TEXT("SourceData/growth-catalog.json")));FFileHelper::LoadFileToString(Attack,*(FPaths::ProjectDir()/TEXT("SourceData/attack-v2.json")));
 const auto Book=FDuelRuleBook::Load(Catalog,Error);if(!TestTrue(TEXT("Book available"),Book.IsValid()))return false;
 auto Input=[](const TCHAR* Job,int32 Lv){return FString::Printf(TEXT("{\"job\":\"%s\",\"stats\":{\"str\":1,\"agi\":1,\"vit\":1,\"int\":25,\"dex\":1,\"luk\":1},\"baseLevel\":%d,\"jobLevel\":10}"),Job,Lv);};
 for(const TCHAR* Job:{TEXT("swordsman"),TEXT("magician")})for(int32 A:{10,15,20})for(int32 B:{10,15,20})
 {
    const auto P=Book->CreateProfile(Input(Job,A),TEXT("player"),Error),E=Book->CreateProfile(Input(TEXT("magician"),B),TEXT("enemy"),Error);
    auto Session=FDuelV2Session::Create(Catalog,Attack,P,E,Error,{},[](const FString&,const FString&)->TOptional<bool>{return true;});
    TestTrue(TEXT("Same/cross-stage complete reissuance: ")+Error,Session.IsValid());
    auto Changed=Decode(Catalog);Changed->GetObjectField(TEXT("growth"))->SetStringField(TEXT("sourceDigest"),FString::ChrN(64,'a'));
    TestFalse(TEXT("Foreign source profile rejected"),FDuelV2Session::Create(EncodeTest(Changed),Attack,P,E,Error,{},[](const FString&,const FString&)->TOptional<bool>{return true;}).IsValid());
 }
 return true;
}
#endif
