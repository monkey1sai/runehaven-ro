#include "DuelRules.h"
#include "DuelCombat.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Dom/JsonObject.h"
#include "Misc/AutomationTest.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"
namespace ClassesFixture
{
TSharedPtr<FJsonObject> Parse(const FString& S){TSharedPtr<FJsonObject> O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
FString Encode(const TSharedPtr<FJsonObject>& O){FString S;FJsonSerializer::Serialize(O.ToSharedRef(),TJsonWriterFactory<>::Create(&S));return S;}
TSharedPtr<FJsonObject> File(const TCHAR* Name){FString S;if(!FFileHelper::LoadFileToString(S,*(FPaths::ProjectDir()/TEXT("SourceData")/Name)))return {};return Parse(S);}
bool Equal(const TSharedPtr<FJsonObject>& A,const TSharedPtr<FJsonObject>& B){return A&&B&&FJsonValue::CompareEqual(*MakeShared<FJsonValueObject>(A),*MakeShared<FJsonValueObject>(B));}
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FClassProfiles,"Runehaven.Classes.Profiles",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FClassProfiles::RunTest(const FString&)
{
    FString Catalog,Error;if(!FFileHelper::LoadFileToString(Catalog,*(FPaths::ProjectDir()/TEXT("SourceData/classes-catalog.json"))))return AddError(TEXT("Missing class catalog")),false;
    const auto Book=FDuelRuleBook::Load(Catalog,Error);if(!TestTrue(TEXT("Class catalog validates"),Book.IsValid()))return false;
    for(const FString Job:{TEXT("barbarian"),TEXT("paladin"),TEXT("assassin"),TEXT("necromancer"),TEXT("druid")})for(const int32 Level:{10,15,20})
    {
        const FString Input=FString::Printf(TEXT("{\"job\":\"%s\",\"baseLevel\":%d,\"jobLevel\":10,\"stats\":{\"str\":1,\"agi\":1,\"vit\":1,\"int\":1,\"dex\":1,\"luk\":1}}"),*Job,Level);
        const auto Issued=Book->CreateProfile(Input,TEXT("player"),Error);if(!TestTrue(TEXT("Legal class stage issued"),Issued.IsValid()))return false;
        TSharedPtr<FJsonObject> O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Issued->SnapshotJson()),O);const auto P=O->GetObjectField(TEXT("profile"));
        TestEqual(TEXT("Issued class"),P->GetStringField(TEXT("job")),Job);TestEqual(TEXT("Rules version"),P->GetStringField(TEXT("rulesVersion")),FString(TEXT("RH-CLASSES-v1")));
        TestEqual(TEXT("Primary resource cap"),O->GetNumberField(TEXT("resourceMax")),1000.0);TestEqual(TEXT("Ten skills"),O->GetArrayField(TEXT("skills")).Num(),10);
        TestTrue(TEXT("Identical resource policy"),FJsonValue::CompareEqual(*MakeShared<FJsonValueObject>(P->GetObjectField(TEXT("resourcePolicy"))),*MakeShared<FJsonValueObject>(O->GetObjectField(TEXT("resourcePolicy")))));
    }
    TestFalse(TEXT("Legacy job rejected by class catalog"),Book->CreateProfile(TEXT("{\"job\":\"magician\",\"baseLevel\":10,\"jobLevel\":10,\"stats\":{\"str\":1,\"agi\":1,\"vit\":1,\"int\":1,\"dex\":1,\"luk\":1}}"),TEXT("player"),Error).IsValid());
    return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FClassState,"Runehaven.Classes.StateAndClock",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FClassState::RunTest(const FString&)
{
    FString Error;const FString Config=TEXT(R"({"rulesVersion":"RH-CLASSES-v1","actors":[{"id":"player","name":"Player","maxHealth":1000,"maxResource":1000,"classPolicy":{"job":"druid","kind":"mana","initial":1000,"max":1000,"regenPerSecond":10,"secondaryMax":0}},{"id":"enemy","name":"Enemy","maxHealth":1000,"maxResource":1000,"classPolicy":{"job":"legacy","kind":"legacy","initial":1000,"max":1000,"regenPerSecond":0,"secondaryMax":0}}],"skills":[{"id":"rh:duel/v1/player/root","name":"Root","target":"enemy","prevention":"none","interruptible":false,"school":["nature"],"cost":100,"castMs":0,"gcdMs":0,"cooldownMs":0,"effects":[{"type":"status","kind":"root","durationMs":2000,"multiplier":0,"dispel":"magic"}]},{"id":"rh:duel/v1/player/hot","name":"Hot","target":"self","prevention":"none","interruptible":false,"school":["nature"],"cost":0,"castMs":0,"gcdMs":0,"cooldownMs":0,"effects":[{"type":"periodic","amount":50,"damageKind":"magical","kind":"heal","intervalMs":1000,"durationMs":2000,"dispel":"magic"}]}]})");
    auto Core=FDuelCombat::Create(Config,Error);if(!TestTrue(TEXT("Versioned combat created"),Core.IsValid()))return false;
    auto Command=[](const TCHAR* Key,const TCHAR* Target){return FString::Printf(TEXT("{\"type\":\"cast\",\"actorId\":\"player\",\"skillId\":\"rh:duel/v1/player/%s\",\"targetId\":\"%s\"}"),Key,Target);};
    TestTrue(TEXT("Root admitted"),Core->Execute(Command(TEXT("root"),TEXT("enemy"))).Contains(TEXT("true")));TestEqual(TEXT("Root blocks movement"),Core->MovementMultiplier(TEXT("enemy")),0.0);
    TestTrue(TEXT("Periodic admitted"),Core->Execute(Command(TEXT("hot"),TEXT("player"))).Contains(TEXT("true")));TestTrue(TEXT("Advance to final tick"),Core->AdvanceTo(2000,Error));
    TestEqual(TEXT("Root expires"),Core->MovementMultiplier(TEXT("enemy")),1.0);TSharedPtr<FJsonObject> Snapshot;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Core->Snapshot()),Snapshot);
    int32 Heals=0;for(const auto& V:Snapshot->GetArrayField(TEXT("events")))if(V->AsObject()->GetStringField(TEXT("type"))==TEXT("healed"))++Heals;TestEqual(TEXT("Two periodic healing ticks precede expiry"),Heals,2);const auto P=Snapshot->GetArrayField(TEXT("actors"))[0]->AsObject();TestEqual(TEXT("Resource regenerated twice"),P->GetNumberField(TEXT("resource")),920.0);
    return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FClassProfileParity,"Runehaven.Classes.ProfileParity",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FClassProfileParity::RunTest(const FString&)
{
    using namespace ClassesFixture;FString Catalog,Error;if(!FFileHelper::LoadFileToString(Catalog,*(FPaths::ProjectDir()/TEXT("SourceData/classes-catalog.json")))){AddError(TEXT("Missing class catalog"));return false;}
    const auto Book=FDuelRuleBook::Load(Catalog,Error);const auto Fixtures=File(TEXT("classes-profile-fixtures.json"));if(!Book||!Fixtures){AddError(TEXT("Missing profile rules / fixtures: ")+Error);return false;}
    for(const auto& V:Fixtures->GetArrayField(TEXT("cases")))
    {
        const auto C=V->AsObject();const FString Name=C->GetStringField(TEXT("name"));const auto Profile=Book->CreateProfile(Encode(C->GetObjectField(TEXT("input"))),C->GetStringField(TEXT("actor")),Error);
        if(!TestEqual(Name+TEXT(" accepted"),Profile.IsValid(),C->GetBoolField(TEXT("accepted"))))continue;
        if(Profile&&!TestTrue(Name+TEXT(" snapshot"),Equal(Parse(Profile->SnapshotJson()),C->GetObjectField(TEXT("expected")))))FFileHelper::SaveStringToFile(Profile->SnapshotJson(),*(FPaths::ProjectSavedDir()/TEXT("class-profile-")+Name+TEXT(".json")));
    }
    return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FClassCombatParity,"Runehaven.Classes.CombatParity",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FClassCombatParity::RunTest(const FString&)
{
    using namespace ClassesFixture;const auto Fixtures=File(TEXT("classes-combat-fixtures.json"));if(!Fixtures){AddError(TEXT("Missing combat fixtures"));return false;}
    for(const auto& V:Fixtures->GetArrayField(TEXT("cases")))
    {
        const auto C=V->AsObject();const FString Name=C->GetStringField(TEXT("name"));FString Error;auto Core=FDuelCombat::Create(Encode(C->GetObjectField(TEXT("config"))),Error);
        if(!TestTrue(Name+TEXT(" created: ")+Error,Core.IsValid()))continue;
        bool Valid=true;
        for(const auto& S:C->GetArrayField(TEXT("steps")))
        {
            const auto Step=S->AsObject();if(!Core->AdvanceTo(Step->GetNumberField(TEXT("at")),Error)){AddError(Name+TEXT(" advance: ")+Error);Valid=false;break;}
            const auto Actual=Parse(Core->Execute(Encode(Step->GetObjectField(TEXT("command")))));
            if(!TestTrue(Name+TEXT(" command result"),Equal(Actual,Step->GetObjectField(TEXT("result")))))Valid=false;
        }
        if(!Valid)continue;if(!Core->AdvanceTo(C->GetNumberField(TEXT("end")),Error)){AddError(Name+TEXT(" final advance: ")+Error);continue;}
        if(!TestTrue(Name+TEXT(" snapshot/events"),Equal(Parse(Core->Snapshot()),C->GetObjectField(TEXT("expected"))))){FString Safe=Name;Safe.ReplaceInline(TEXT("/"),TEXT("-"));FFileHelper::SaveStringToFile(Core->Snapshot(),*(FPaths::ProjectSavedDir()/TEXT("class-parity-")+Safe+TEXT(".json")));}
    }
    return true;
}
#endif
