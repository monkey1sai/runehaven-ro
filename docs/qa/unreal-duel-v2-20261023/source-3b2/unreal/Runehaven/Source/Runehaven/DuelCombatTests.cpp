#include "DuelCombat.h"
#include "DuelRules.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Dom/JsonObject.h"
#include "Misc/AutomationTest.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"
#include <limits>

namespace CombatTest
{
using Obj=TSharedPtr<FJsonObject>;
using Val=TSharedPtr<FJsonValue>;
Val Decode(const FString& S)
{
    Val V;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),V);return V;
}
FString Encode(const Val& V)
{
    FString S;FJsonSerializer::Serialize(V,TEXT(""),TJsonWriterFactory<>::Create(&S));return S;
}
Val Object(const Obj& O){return MakeShared<FJsonValueObject>(O);}
Val Null(){return MakeShared<FJsonValueNull>();}
bool Equal(FAutomationTestBase& Test,const Val& A,const Val& B,const FString& Path)
{
    if(!A||!B||A->Type!=B->Type){Test.AddError(Path+TEXT(" type mismatch"));return false;}
    if(A->Type==EJson::Object)
    {
        if(!Test.TestEqual(Path+TEXT(" field count"),A->AsObject()->Values.Num(),B->AsObject()->Values.Num()))return false;
        for(const auto& Pair:B->AsObject()->Values)
            if(!Equal(Test,A->AsObject()->TryGetField(Pair.Key),Pair.Value,Path+TEXT(".")+Pair.Key))return false;
    }
    else if(A->Type==EJson::Array)
    {
        if(!Test.TestEqual(Path+TEXT(" length"),A->AsArray().Num(),B->AsArray().Num()))return false;
        for(int32 I=0;I<A->AsArray().Num();++I)
            if(!Equal(Test,A->AsArray()[I],B->AsArray()[I],Path+FString::Printf(TEXT("[%d]"),I)))return false;
    }
    else if(A->Type==EJson::Number&&A->AsNumber()!=B->AsNumber())
    {Test.AddError(FString::Printf(TEXT("%s exact number %.17g != %.17g"),*Path,A->AsNumber(),B->AsNumber()));return false;}
    else if(A->Type==EJson::String)return Test.TestEqual(Path,A->AsString(),B->AsString());
    else if(A->Type==EJson::Boolean)return Test.TestEqual(Path,A->AsBool(),B->AsBool());
    return true;
}
bool Load(FString& Catalog,Obj& Fixtures)
{
    FString S;if(!FFileHelper::LoadFileToString(Catalog,*(FPaths::ProjectDir()/TEXT("SourceData/catalog.json")))
        ||!FFileHelper::LoadFileToString(S,*(FPaths::ProjectDir()/TEXT("SourceData/combat-fixtures.json"))))return false;
    auto V=Decode(S);if(!V||V->Type!=EJson::Object)return false;Fixtures=V->AsObject();return true;
}
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FDuelCombatParity,"Runehaven.Rules.CombatParity",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FDuelCombatParity::RunTest(const FString&)
{
    using namespace CombatTest;
    FString Catalog,Error;Obj Fixtures;
    if(!TestTrue(TEXT("Load combat oracle"),Load(Catalog,Fixtures)))return false;
    TestEqual(TEXT("Oracle version"),Fixtures->GetStringField(TEXT("version")),FString(TEXT("RH-UE-RULES-2B-v1")));
    const auto Book=FDuelRuleBook::Load(Catalog,Error);if(!TestTrue(TEXT("Catalog factory"),Book.IsValid()))return false;
    int32 ScenarioCount=0,StepCount=0,InvalidCount=0;
    TMap<FString,Val> ClockFinal;
    for(const auto& V:Fixtures->GetArrayField(TEXT("scenarios")))
    {
        const auto S=V->AsObject();const FString Name=S->GetStringField(TEXT("name"));
        TArray<Val> Rules;int32 QueryCount=0,DamageIndex=0;
        FDuelEligibility Query=[&](const FString& A,const FString& Skill,const FString& T,int64 At)
        {
            ++QueryCount;
            for(const auto& Rule:Rules)
            {
                auto R=Rule->AsObject();bool Match=true;
                for(const auto& P:TArray<TPair<FString,FString>>{{TEXT("actorId"),A},{TEXT("skillId"),Skill},{TEXT("targetId"),T}})
                    if(R->HasField(P.Key)&&R->GetStringField(P.Key)!=P.Value)Match=false;
                if(R->HasField(TEXT("fromMs"))&&At<R->GetNumberField(TEXT("fromMs")))Match=false;
                if(R->HasField(TEXT("toMs"))&&At>R->GetNumberField(TEXT("toMs")))Match=false;
                if(R->HasField(TEXT("call"))&&QueryCount!=R->GetNumberField(TEXT("call")))Match=false;
                if(Match)return R->GetStringField(TEXT("reason"));
            }
            return FString();
        };
        TUniquePtr<FDuelCombat> Generic;TUniquePtr<FDuelV1Session> Duel;FDuelCombat* Core=nullptr;
        if(S->GetStringField(TEXT("mode"))==TEXT("duel"))
        {
            const auto Profiles=S->GetObjectField(TEXT("profiles"));
            const auto Player=Book->CreateProfile(Encode(Profiles->TryGetField(TEXT("player"))),TEXT("player"),Error);
            const auto Enemy=Book->CreateProfile(Encode(Profiles->TryGetField(TEXT("enemy"))),TEXT("enemy"),Error);
            Duel=FDuelV1Session::Create(Catalog,Player,Enemy,Error,MoveTemp(Query));if(Duel)Core=&Duel->Core();
        }
        else
        {
            FDuelDamagePolicy Damage;
            if(S->HasField(TEXT("damageResults")))Damage=[&](const FString&,const FString&,const FString&,double)
            {
                const auto& Results=S->GetArrayField(TEXT("damageResults"));
                if(DamageIndex>=Results.Num())return FDuelDamageResult{-1,TEXT("invalid")};
                auto R=Results[DamageIndex++]->AsObject();return FDuelDamageResult{R->GetNumberField(TEXT("amount")),R->GetStringField(TEXT("outcome"))};
            };
            Generic=FDuelCombat::Create(Encode(S->TryGetField(TEXT("config"))),Error,MoveTemp(Query),MoveTemp(Damage));Core=Generic.Get();
        }
        if(!TestNotNull(Name+TEXT(" creates: ")+Error,Core))continue;
        ++ScenarioCount;
        if(!Equal(*this,Decode(Core->Snapshot()),S->TryGetField(TEXT("initial")),Name+TEXT(".initial")))continue;
        int32 EventCursor=0;const auto& Steps=S->GetArrayField(TEXT("steps"));const auto& Expected=S->GetArrayField(TEXT("expected"));
        for(int32 I=0;I<Steps.Num();++I)
        {
            const auto Step=Steps[I]->AsObject();const auto Op=Step->GetStringField(TEXT("op"));Val Result=Null();Error.Reset();
            if(Op==TEXT("command"))
            {Result=Decode(Core->Execute(Encode(Step->TryGetField(TEXT("command")))));if(!Core->Fault().IsEmpty()){Error=Core->Fault();Result=Null();}}
            else if(Op==TEXT("advance"))Core->AdvanceTo(Step->GetNumberField(TEXT("at")),Error);
            else if(Op==TEXT("query"))Rules=Step->GetArrayField(TEXT("rules"));
            else if(Op==TEXT("cursor")){const auto R=Core->EventsSince(Step->GetNumberField(TEXT("cursor")),Error);if(Error.IsEmpty())Result=Decode(R);}
            else {AddError(Name+TEXT(" unknown fixture step"));break;}
            auto Actual=MakeShared<FJsonObject>();Actual->SetField(TEXT("result"),Result);
            Actual->SetField(TEXT("error"),Error.IsEmpty()?Null():MakeShared<FJsonValueString>(Error));
            Actual->SetField(TEXT("snapshot"),Decode(Core->Snapshot()));Actual->SetField(TEXT("withoutEvents"),Decode(Core->Snapshot(false)));
            FString CursorError;Actual->SetField(TEXT("delta"),Decode(Core->EventsSince(EventCursor,CursorError)));EventCursor=Core->EventCount();
            Actual->SetNumberField(TEXT("eventCount"),EventCursor);Actual->SetField(TEXT("queries"),Decode(Core->EligibilityTrace()));
            Actual->SetField(TEXT("rng"),Duel?Decode(Duel->RngSnapshot()):Null());
            ++StepCount;
            if(!Equal(*this,Object(Actual),Expected[I],Name+FString::Printf(TEXT(".step[%d]"),I)))break;
            // Caller mutations of parsed DTOs cannot affect the internal state or event journal.
            auto Detached=Decode(Core->Snapshot())->AsObject();Detached->GetArrayField(TEXT("actors"))[0]->AsObject()->SetNumberField(TEXT("health"),-999);
            Detached->SetArrayField(TEXT("events"),{});
            if(!Equal(*this,Decode(Core->Snapshot()),Actual->TryGetField(TEXT("snapshot")),Name+TEXT(" DTO isolation")))break;
        }
        if(Name.StartsWith(TEXT("split-clock-")))ClockFinal.Add(Name,Decode(Core->Snapshot()));
    }
    for(const auto& V:Fixtures->GetArrayField(TEXT("invalid")))
    {
        const auto C=V->AsObject();const auto Core=FDuelCombat::Create(Encode(C->TryGetField(TEXT("config"))),Error);
        TestFalse(C->GetStringField(TEXT("name"))+TEXT(" rejects invalid config"),Core.IsValid());TestFalse(TEXT("Rejection explains cause"),Error.IsEmpty());++InvalidCount;
    }
    Equal(*this,ClockFinal.FindRef(TEXT("split-clock-false")),ClockFinal.FindRef(TEXT("split-clock-true")),TEXT("Partition-independent final state"));
    TestEqual(TEXT("Scenario corpus"),ScenarioCount,65);TestEqual(TEXT("Step corpus"),StepCount,1578);TestEqual(TEXT("Invalid config corpus"),InvalidCount,39);
    AddInfo(FString::Printf(TEXT("C++ replayed %d scenarios, %d steps, %d rejected configs; exact snapshots/events/query traces/RNG"),ScenarioCount,StepCount,InvalidCount));
    return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FDuelCombatGuards,"Runehaven.Rules.CombatGuards",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FDuelCombatGuards::RunTest(const FString&)
{
    using namespace CombatTest;
    FString Catalog,Error;Obj Fixtures;if(!Load(Catalog,Fixtures))return false;
    const auto S=Fixtures->GetArrayField(TEXT("scenarios"))[0]->AsObject();const FString Config=Encode(S->TryGetField(TEXT("config")));
    auto Core=FDuelCombat::Create(Config,Error);if(!Core)return false;
    const FString Before=Core->Snapshot();
    for(double Bad:{std::numeric_limits<double>::quiet_NaN(),std::numeric_limits<double>::infinity(),-1.0,.5,9007199254740991.0})
    {
        TestFalse(TEXT("Invalid clock rejects"),Core->AdvanceTo(Bad,Error));TestEqual(TEXT("Clock reject leaves state"),Core->Snapshot(),Before);
        Core->EventsSince(Bad,Error);TestFalse(TEXT("Invalid cursor explains rejection"),Error.IsEmpty());TestEqual(TEXT("Cursor reject leaves state"),Core->Snapshot(),Before);
    }
    for(const FString Bad:{TEXT("{"),TEXT("[]"),TEXT("null")})
    {TestFalse(TEXT("Malformed config rejects"),FDuelCombat::Create(Bad,Error).IsValid());Core->Execute(Bad);TestEqual(TEXT("Malformed command leaves state"),Core->Snapshot(),Before);}
    const auto Book=FDuelRuleBook::Load(Catalog,Error);const auto Profiles=Fixtures->GetArrayField(TEXT("scenarios")).Last()->AsObject()->GetObjectField(TEXT("profiles"));
    const auto Player=Book->CreateProfile(Encode(Profiles->TryGetField(TEXT("player"))),TEXT("player"),Error);
    const auto Enemy=Book->CreateProfile(Encode(Profiles->TryGetField(TEXT("enemy"))),TEXT("enemy"),Error);
    TestFalse(TEXT("Reject unissued profile"),FDuelV1Session::Create(Catalog,nullptr,Enemy,Error).IsValid());
    TestFalse(TEXT("Reject swapped issued identities"),FDuelV1Session::Create(Catalog,Enemy,Player,Error).IsValid());
    // A schema-valid catalog and a factory-issued value cannot be mixed silently.
    // Compare all derived fields, not just job/stats/skill IDs or serialized key order.
    for(bool ChangeDefense:{false,true})
    {
        auto OtherCatalog=Decode(Catalog)->AsObject();
        if(ChangeDefense)OtherCatalog->GetObjectField(TEXT("six"))->SetNumberField(TEXT("defenseScale"),400);
        else for(const auto& Job:OtherCatalog->GetObjectField(TEXT("jobs"))->Values)
            Job.Value->AsObject()->SetNumberField(TEXT("hp"),Job.Value->AsObject()->GetNumberField(TEXT("hp"))+100);
        const FString OtherJson=Encode(Object(OtherCatalog));const auto OtherBook=FDuelRuleBook::Load(OtherJson,Error);
        if(!TestTrue(TEXT("Alternate catalog is valid"),OtherBook.IsValid()))continue;
        const auto OtherPlayer=OtherBook->CreateProfile(Encode(Profiles->TryGetField(TEXT("player"))),TEXT("player"),Error);
        const auto OtherEnemy=OtherBook->CreateProfile(Encode(Profiles->TryGetField(TEXT("enemy"))),TEXT("enemy"),Error);
        TestTrue(TEXT("Matching alternate catalog succeeds"),FDuelV1Session::Create(OtherJson,OtherPlayer,OtherEnemy,Error).IsValid());
        TestFalse(TEXT("Reject both profiles from old catalog"),FDuelV1Session::Create(OtherJson,Player,Enemy,Error).IsValid());
        TestEqual(TEXT("Catalog mismatch explains rejection"),Error,FString(TEXT("Profile catalog mismatch")));
        TestFalse(TEXT("Reject mismatched player"),FDuelV1Session::Create(Catalog,OtherPlayer,Enemy,Error).IsValid());
        TestFalse(TEXT("Reject mismatched enemy"),FDuelV1Session::Create(Catalog,Player,OtherEnemy,Error).IsValid());
    }
    auto A=FDuelV1Session::Create(Catalog,Player,Enemy,Error),B=FDuelV1Session::Create(Catalog,Player,Enemy,Error);
    for(int I=0;I<25;++I)
    {
        const FString Command=TEXT("{\"type\":\"cast\",\"actorId\":\"player\",\"skillId\":\"rh:duel/v1/player/basic\",\"targetId\":\"enemy\"}");
        A->Core().AdvanceTo(I*1600,Error);B->Core().AdvanceTo(I*1600,Error);A->Core().Execute(Command);B->Core().Execute(Command);
        TestEqual(TEXT("Fresh replay state deterministic"),A->Core().Snapshot(),B->Core().Snapshot());TestEqual(TEXT("Fresh replay RNG deterministic"),A->RngSnapshot(),B->RngSnapshot());
    }
    for(const auto& V:Fixtures->GetArrayField(TEXT("scenarios")))if(V->AsObject()->GetStringField(TEXT("name"))==TEXT("invalid-damage-policy-fault"))
    {
        auto Bad=FDuelCombat::Create(Encode(V->AsObject()->TryGetField(TEXT("config"))),Error,{},[](const FString&,const FString&,const FString&,double){return FDuelDamageResult{-1,TEXT("hit")};});
        const FString Command=Encode(V->AsObject()->GetArrayField(TEXT("steps"))[0]->AsObject()->TryGetField(TEXT("command")));Bad->Execute(Command);
        TestEqual(TEXT("Invalid policy latches fault"),Bad->Fault(),FString(TEXT("Invalid damage policy result")));const FString Frozen=Bad->Snapshot();
        TestFalse(TEXT("Fault refuses clock advance"),Bad->AdvanceTo(1000,Error));
        TestEqual(TEXT("Fault refuses commands"),Decode(Bad->Execute(Command))->AsObject()->GetStringField(TEXT("reason")),FString(TEXT("runtime-fault")));
        TestEqual(TEXT("Fault preserves diagnostic snapshot"),Bad->Snapshot(),Frozen);
    }
    return true;
}
#endif
