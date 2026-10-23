#include "DuelRules.h"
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

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FDuelProfileParity,"Runehaven.Rules.ProfileParity",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FDuelProfileParity::RunTest(const FString&)
{
    FString Catalog,Fixtures,Error;
    if(!TestTrue(TEXT("Load catalog"),FFileHelper::LoadFileToString(Catalog,*(FPaths::ProjectDir()/TEXT("SourceData/catalog.json"))))
        ||!TestTrue(TEXT("Load TS fixtures"),FFileHelper::LoadFileToString(Fixtures,*(FPaths::ProjectDir()/TEXT("SourceData/profile-fixtures.json")))))return false;
    const auto Book=FDuelRuleBook::Load(Catalog,Error);
    if(!TestTrue(TEXT("Validate catalog: ")+Error,Book.IsValid()))return false;
    const auto Data=Decode(Fixtures);if(!TestTrue(TEXT("Decode fixtures"),Data.IsValid()))return false;
    TestEqual(TEXT("Fixtures version"),Data->GetStringField(TEXT("version")),FString(TEXT("RH-UE-RULES-2A-v1")));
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
    TestEqual(TEXT("Expected accepted corpus"),Accepted,187);TestEqual(TEXT("Expected rejected corpus"),Rejected,42);
    const auto* Asset=LoadObject<UDuelRulesDataAsset>(nullptr,TEXT("/Game/Rules/DA_DuelRules2A.DA_DuelRules2A"));
    if(TestNotNull(TEXT("Generated Data Asset loads"),Asset))TestEqual(TEXT("Data Asset matches authoritative catalog"),Asset->CatalogJson,Catalog);
    return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FDuelCatalogReject,"Runehaven.Rules.CatalogReject",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FDuelCatalogReject::RunTest(const FString&)
{
    FString Catalog,Error;FFileHelper::LoadFileToString(Catalog,*(FPaths::ProjectDir()/TEXT("SourceData/catalog.json")));
    auto Reject=[&](const FString& Name,TFunction<void(TSharedPtr<FJsonObject>)> Change)
    {auto C=Decode(Catalog);Change(C);TestFalse(Name,FDuelRuleBook::Load(EncodeTest(C),Error).IsValid());TestFalse(Name+TEXT(" reason"),Error.IsEmpty());};
    Reject(TEXT("Unknown version"),[](auto C){C->SetStringField(TEXT("version"),TEXT("v999"));});
    Reject(TEXT("Missing field"),[](auto C){C->RemoveField(TEXT("jobs"));});
    Reject(TEXT("Extra field"),[](auto C){C->SetNumberField(TEXT("fallback"),1);});
    Reject(TEXT("Wrong type"),[](auto C){C->SetStringField(TEXT("initialPoints"),TEXT("48"));});
    Reject(TEXT("Fractional bonus"),[](auto C){C->GetObjectField(TEXT("jobs"))->GetObjectField(TEXT("swordsman"))->GetObjectField(TEXT("bonus"))->SetNumberField(TEXT("str"),1.5);});
    Reject(TEXT("Zero divisor"),[](auto C){C->GetObjectField(TEXT("six"))->SetNumberField(TEXT("hasteScale"),0);});
    Reject(TEXT("Missing skill"),[](auto C){C->GetObjectField(TEXT("jobs"))->GetObjectField(TEXT("magician"))->SetArrayField(TEXT("kit"),{});});
    Reject(TEXT("Bad effect"),[](auto C){C->GetObjectField(TEXT("jobs"))->GetObjectField(TEXT("swordsman"))->GetArrayField(TEXT("kit"))[0]->AsObject()->GetObjectField(TEXT("template"))->GetArrayField(TEXT("effects"))[0]->AsObject()->SetStringField(TEXT("type"),TEXT("unknown"));});
    Reject(TEXT("Noninteger cost"),[](auto C){C->GetObjectField(TEXT("jobs"))->GetObjectField(TEXT("swordsman"))->GetArrayField(TEXT("kit"))[0]->AsObject()->GetObjectField(TEXT("template"))->SetNumberField(TEXT("cost"),.1);});
    for(const FString Bad:{TEXT("null"),TEXT("[]"),TEXT("{"),TEXT("{\"version\":NaN}")})TestFalse(TEXT("Malformed catalog"),FDuelRuleBook::Load(Bad,Error).IsValid());
    // Valid data types do not imply that every derived profile passes source limits.
    auto HighSp=Decode(Catalog);HighSp->GetObjectField(TEXT("jobs"))->GetObjectField(TEXT("magician"))->SetNumberField(TEXT("sp"),1000000);
    const auto HighBook=FDuelRuleBook::Load(EncodeTest(HighSp),Error);
    if(TestTrue(TEXT("High SP catalog structurally valid"),HighBook.IsValid()))
    {
        TestFalse(TEXT("Reject derived SP over source maximum"),HighBook->CreateProfile(TEXT("{\"job\":\"magician\",\"stats\":{\"str\":1,\"agi\":1,\"vit\":1,\"int\":1,\"dex\":1,\"luk\":1}}"),TEXT("player"),Error).IsValid());
        TestEqual(TEXT("Derived bound reason"),Error,FString(TEXT("Invalid profile quantity")));
    }
    return true;
}
#endif
