#include "DuelAttack.h"
#include "DuelRules.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Dom/JsonObject.h"
#include "Misc/AutomationTest.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"

namespace AttackTests
{
using Obj=TSharedPtr<FJsonObject>;
Obj Parse(const FString& S){Obj O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
FString Encode(const Obj& O){FString S;FJsonSerializer::Serialize(O.ToSharedRef(),TJsonWriterFactory<>::Create(&S));return S;}
FString Load(const TCHAR* Name){FString S;FFileHelper::LoadFileToString(S,*(FPaths::ProjectDir()/TEXT("SourceData")/Name));return S;}
FString Input(const FString& Job,const FString& Stat=TEXT("str"))
{auto O=MakeShared<FJsonObject>(),Stats=MakeShared<FJsonObject>();O->SetStringField(TEXT("job"),Job);for(const TCHAR* K:{TEXT("str"),TEXT("agi"),TEXT("vit"),TEXT("int"),TEXT("dex"),TEXT("luk")})Stats->SetNumberField(K,Stat==K?40:1);O->SetObjectField(TEXT("stats"),Stats);return Encode(O);}
FString Cast(FDuelCombat& C,const TCHAR* A,const TCHAR* Key)
{
    const FString Actor=A,Skill=Key;auto O=MakeShared<FJsonObject>();O->SetStringField(TEXT("type"),TEXT("cast"));O->SetStringField(TEXT("actorId"),Actor);O->SetStringField(TEXT("skillId"),TEXT("rh:duel/v1/")+Actor+TEXT("/")+Skill);
    const bool Self=TArray<FString>{TEXT("guard"),TEXT("burst"),TEXT("recover"),TEXT("release")}.Contains(Skill);
    O->SetStringField(TEXT("targetId"),Self?Actor:Actor==TEXT("player")?TEXT("enemy"):TEXT("player"));return C.Execute(Encode(O));
}
Obj Actor(FDuelCombat& C,const TCHAR* Id)
{const auto O=Parse(C.Snapshot(false));for(const auto& V:O->GetArrayField(TEXT("actors")))if(V->AsObject()->GetStringField(TEXT("id"))==Id)return V->AsObject();return {};}
Obj LastTrace(FDuelV2Session& S)
{TArray<TSharedPtr<FJsonValue>> A;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S.AttackTrace()),A);return A.IsEmpty()?nullptr:A.Last()->AsObject();}
double Count(FDuelV2Session& S){return Parse(S.RngSnapshot())->GetNumberField(TEXT("combatCounter"));}
uint32 SeedFor(int32 Low,int32 High)
{for(uint32 Seed=0;Seed<100000;++Seed){const uint32 Next=Seed*1664525u+1013904223u;const int32 Roll=int32(double(Next)/4294967296.0*10000);if(Roll>=Low&&Roll<High)return Seed;}return 1;}
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FDuelAttackParity,"Runehaven.Rules.AttackV2Parity",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FDuelAttackParity::RunTest(const FString&)
{
    using namespace AttackTests;FString Error;FDuelAttackRules Rules;
    if(!TestTrue(TEXT("Load reviewed data"),FDuelAttackRules::Load(Load(TEXT("attack-v2.json")),Rules,Error)))return false;
    const auto Fixtures=Parse(Load(TEXT("attack-v2-fixtures.json")));if(!TestTrue(TEXT("Load independent TS oracle"),Fixtures.IsValid()))return false;
    int32 Index=0;
    for(const auto& V:Fixtures->GetArrayField(TEXT("cases")))
    {
        const auto C=V->AsObject(),O=C->GetObjectField(TEXT("input")),E=C->GetObjectField(TEXT("expected"));FDuelAttackInput I;
        I.Amount=O->GetNumberField(TEXT("amount"));I.Hit=O->GetNumberField(TEXT("hit"));I.Flee=O->GetNumberField(TEXT("flee"));I.Dex=O->GetNumberField(TEXT("dex"));I.Cri=O->GetNumberField(TEXT("cri"));I.Luk=O->GetNumberField(TEXT("luk"));I.ReductionBp=O->GetNumberField(TEXT("reductionBp"));
        I.Physical=O->GetBoolField(TEXT("physical"));I.Basic=O->GetBoolField(TEXT("basic"));I.Controlled=O->GetBoolField(TEXT("controlled"));I.Casting=O->GetBoolField(TEXT("casting"));I.Sword=O->GetBoolField(TEXT("sword"));I.Front=O->GetBoolField(TEXT("front"));
        FDuelAttackTable Table;const auto R=DuelAttack::Resolve(I,Rules,C->GetNumberField(TEXT("first")),C->GetNumberField(TEXT("second")));
        if(!DuelAttack::Table(I,Rules,Table)||Table.Dodge!=E->GetNumberField(TEXT("dodge"))||Table.Parry!=E->GetNumberField(TEXT("parry"))||Table.Crit!=E->GetNumberField(TEXT("crit"))||R.Outcome!=E->GetStringField(TEXT("outcome"))||R.Amount!=E->GetNumberField(TEXT("amount")))
        {AddError(FString::Printf(TEXT("Independent fixture mismatch %d"),Index));return false;}++Index;
    }
    TestEqual(TEXT("Fixture count"),Index,5460);
    TestTrue(TEXT("Front"),DuelAttack::InFront({1,0},{1,0},{0,0}));
    TestFalse(TEXT("Exact side"),DuelAttack::InFront({1,0},{0,1},{0,0}));
    TestFalse(TEXT("Back"),DuelAttack::InFront({1,0},{-1,0},{0,0}));
    TestFalse(TEXT("Overlap"),DuelAttack::InFront({1,0},{0,0},{0,0}));
    auto Bad=Parse(Load(TEXT("attack-v2.json")));Bad->SetNumberField(TEXT("avoidMaxBp"),3001);
    TestFalse(TEXT("Reject excessive avoidance"),FDuelAttackRules::Load(Encode(Bad),Rules,Error));
    Bad=Parse(Load(TEXT("attack-v2.json")));Bad->SetStringField(TEXT("version"),TEXT("unknown"));TestFalse(TEXT("Reject unknown version"),FDuelAttackRules::Load(Encode(Bad),Rules,Error));
    Bad=Parse(Load(TEXT("attack-v2.json")));Bad->SetBoolField(TEXT("extra"),true);TestFalse(TEXT("Reject unknown field"),FDuelAttackRules::Load(Encode(Bad),Rules,Error));
    return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FDuelAttackIntegration,"Runehaven.Rules.AttackV2Integration",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FDuelAttackIntegration::RunTest(const FString&)
{
    using namespace AttackTests;
    const FString Catalog=Load(TEXT("catalog.json")),Attack=Load(TEXT("attack-v2.json"));FString Error;
    const auto Book=FDuelRuleBook::Load(Catalog,Error);if(!TestTrue(TEXT("Rule factory"),Book.IsValid()))return false;
    bool Front=true,Blocked=false;
    auto Make=[&](const TCHAR* PlayerJob,const TCHAR* EnemyJob,uint32 Seed=1)
    {
        return FDuelV2Session::Create(Catalog,Attack,Book->CreateProfile(Input(PlayerJob),TEXT("player"),Error),Book->CreateProfile(Input(EnemyJob,TEXT("dex")),TEXT("enemy"),Error),Error,
            [&](const FString&,const FString&,const FString&,int64){return Blocked?FString(TEXT("range")):FString();},
            [&](const FString&,const FString&)->TOptional<bool>{return Front;},Seed);
    };
    for(const auto& Example:TArray<TPair<uint32,FString>>{{SeedFor(0,100),TEXT("dodge")},{SeedFor(1100,1200),TEXT("parry")},{SeedFor(9000,9999),TEXT("hit")}})
    {
        auto S=Make(TEXT("swordsman"),TEXT("swordsman"),Example.Key);if(!TestTrue(TEXT("Create issued v2"),S.IsValid()))return false;
        const double HP=Actor(S->Core(),TEXT("enemy"))->GetNumberField(TEXT("health"));
        TestTrue(TEXT("Legal launch"),Parse(Cast(S->Core(),TEXT("player"),TEXT("break")))->GetBoolField(TEXT("ok")));
        TestEqual(TEXT("Single table result"),LastTrace(*S)->GetStringField(TEXT("outcome")),Example.Value);
        TestEqual(TEXT("Two draws per successful launch"),Count(*S),2.0);
        TestEqual(TEXT("Costs paid even avoided"),Actor(S->Core(),TEXT("player"))->GetNumberField(TEXT("resource")),800.0);
        TestEqual(TEXT("Cooldown paid even avoided"),Actor(S->Core(),TEXT("player"))->GetObjectField(TEXT("cooldowns"))->GetNumberField(TEXT("rh:duel/v1/player/break")),6000.0);
        if(Example.Value!=TEXT("hit"))TestEqual(TEXT("Avoided means zero damage"),Actor(S->Core(),TEXT("enemy"))->GetNumberField(TEXT("health")),HP);
        const FString Before=S->Core().Snapshot();Cast(S->Core(),TEXT("player"),TEXT("break"));TestEqual(TEXT("Rejected cooldown no mutation"),S->Core().Snapshot(),Before);TestEqual(TEXT("Rejected no draws"),Count(*S),2.0);
    }
    {
        auto S=Make(TEXT("magician"),TEXT("swordsman"),SeedFor(0,100));
        Cast(S->Core(),TEXT("player"),TEXT("frost"));TestEqual(TEXT("Cast start no draw"),Count(*S),0.0);
        S->Core().Execute(TEXT("{\"type\":\"cancel\",\"actorId\":\"player\"}"));TestEqual(TEXT("Cancellation no draw"),Count(*S),0.0);
        Cast(S->Core(),TEXT("player"),TEXT("frost"));Blocked=true;S->Core().AdvanceTo(2500,Error);Blocked=false;
        TestEqual(TEXT("Failed launch no draw"),Count(*S),0.0);
        Cast(S->Core(),TEXT("player"),TEXT("frost"));S->Core().AdvanceTo(5000,Error);
        TestEqual(TEXT("Magic consumes two"),Count(*S),2.0);TestEqual(TEXT("Magic fixed hit"),LastTrace(*S)->GetStringField(TEXT("outcome")),FString(TEXT("hit")));
    }
    {
        auto S=Make(TEXT("swordsman"),TEXT("swordsman"));
        Cast(S->Core(),TEXT("player"),TEXT("control"));TestEqual(TEXT("Control no draw"),Count(*S),0.0);
        S->Core().AdvanceTo(1500,Error);Cast(S->Core(),TEXT("player"),TEXT("break"));
        TestTrue(TEXT("Core live control state"),LastTrace(*S)->GetBoolField(TEXT("controlled")));
        TestEqual(TEXT("Controlled no avoidance"),LastTrace(*S)->GetNumberField(TEXT("dodgeBp"))+LastTrace(*S)->GetNumberField(TEXT("parryBp")),0.0);
        S->Core().AdvanceTo(3000,Error);Cast(S->Core(),TEXT("player"),TEXT("basic"));
        TestFalse(TEXT("Expiry before exact-time impact"),LastTrace(*S)->GetBoolField(TEXT("controlled")));
        TestTrue(TEXT("Avoidance restored at expiry"),LastTrace(*S)->GetNumberField(TEXT("dodgeBp"))>0);
    }
    {
        auto S=Make(TEXT("swordsman"),TEXT("swordsman"));
        Cast(S->Core(),TEXT("enemy"),TEXT("break"));S->Core().AdvanceTo(1500,Error);Cast(S->Core(),TEXT("enemy"),TEXT("recover"));
        const double Ends=Actor(S->Core(),TEXT("enemy"))->GetObjectField(TEXT("cast"))->GetNumberField(TEXT("endsAt"));
        Cast(S->Core(),TEXT("player"),TEXT("basic"));TestTrue(TEXT("Target casting at impact"),LastTrace(*S)->GetBoolField(TEXT("casting")));TestEqual(TEXT("Casting no parry"),LastTrace(*S)->GetNumberField(TEXT("parryBp")),0.0);
        S->Core().AdvanceTo(Ends,Error);Cast(S->Core(),TEXT("player"),TEXT("break"));TestFalse(TEXT("Completed cast no stale scene view"),LastTrace(*S)->GetBoolField(TEXT("casting")));TestTrue(TEXT("Parry restored"),LastTrace(*S)->GetNumberField(TEXT("parryBp"))>0);
    }
    {
        const auto P=Book->CreateProfile(Input(TEXT("swordsman")),TEXT("player"),Error),E=Book->CreateProfile(Input(TEXT("magician")),TEXT("enemy"),Error);
        auto Other=Parse(Catalog);Other->GetObjectField(TEXT("jobs"))->GetObjectField(TEXT("swordsman"))->SetNumberField(TEXT("hp"),1234);
        TestFalse(TEXT("Foreign catalog profile rejected"),FDuelV2Session::Create(Encode(Other),Attack,P,E,Error,{},[](const FString&,const FString&)->TOptional<bool>{return true;}).IsValid());
        auto S=Make(TEXT("swordsman"),TEXT("swordsman"));
        const FString Before=S->Core().Snapshot();S->Core().Execute(TEXT("{\"type\":\"cast\",\"actorId\":\"player\",\"skillId\":\"rh:duel/v1/enemy/break\",\"targetId\":\"enemy\"}"));
        TestEqual(TEXT("Owner rejection no state change"),S->Core().Snapshot(),Before);TestEqual(TEXT("Owner rejection no RNG"),Count(*S),0.0);
        auto Invalid=FDuelV2Session::Create(Catalog,Attack,P,E,Error,{},[](const FString&,const FString&)->TOptional<bool>{return {};});
        TestFalse(TEXT("Unknown facing faults rather than assumes hit"),Parse(Cast(Invalid->Core(),TEXT("player"),TEXT("basic")))->GetBoolField(TEXT("ok")));
        TestFalse(TEXT("Fault recorded"),Invalid->Core().Fault().IsEmpty());TestEqual(TEXT("Invalid context no RNG"),Count(*Invalid),0.0);
        const FString Frozen=Invalid->Core().Snapshot();Cast(Invalid->Core(),TEXT("player"),TEXT("break"));TestFalse(TEXT("Fault prevents time advancement"),Invalid->Core().AdvanceTo(5000,Error));TestEqual(TEXT("Fault freezes state"),Invalid->Core().Snapshot(),Frozen);TestEqual(TEXT("Fault remains zero draw"),Count(*Invalid),0.0);
    }
    {
        auto A=Make(TEXT("magician"),TEXT("swordsman"),42),B=Make(TEXT("magician"),TEXT("swordsman"),42);
        for(int64 At=0;At<=12000;At+=2000)for(auto* S:{A.Get(),B.Get()})
        {S->Core().AdvanceTo(At,Error);Cast(S->Core(),TEXT("player"),TEXT("frost"));Cast(S->Core(),TEXT("enemy"),TEXT("basic"));}
        TestEqual(TEXT("Full session replay events and state"),A->Core().Snapshot(),B->Core().Snapshot());
        TestEqual(TEXT("Full session replay rolls"),A->RngSnapshot(),B->RngSnapshot());TestEqual(TEXT("Full session replay context"),A->AttackTrace(),B->AttackTrace());
    }
    {
        uint32 Seed=1;for(uint32 I=0;I<1000000;++I){const uint32 A=I*1664525u+1013904223u,B=A*1664525u+1013904223u;if(double(A)/4294967296.0>=.9&&double(B)/4294967296.0<.001){Seed=I;break;}}
        auto S=Make(TEXT("swordsman"),TEXT("swordsman"),Seed);
        const double Before=Actor(S->Core(),TEXT("enemy"))->GetNumberField(TEXT("health"));
        Cast(S->Core(),TEXT("player"),TEXT("burst"));Cast(S->Core(),TEXT("enemy"),TEXT("guard"));Cast(S->Core(),TEXT("player"),TEXT("basic"));
        TestEqual(TEXT("Actual critical with attack and defense active"),LastTrace(*S)->GetStringField(TEXT("outcome")),FString(TEXT("critical")));
        const auto P=Parse(Book->CreateProfile(Input(TEXT("swordsman")),TEXT("player"),Error)->SnapshotJson());
        const auto E=Parse(Book->CreateProfile(Input(TEXT("swordsman"),TEXT("dex")),TEXT("enemy"),Error)->SnapshotJson());
        double Base=0;for(const auto& V:P->GetArrayField(TEXT("skills")))if(V->AsObject()->GetStringField(TEXT("key"))==TEXT("basic"))Base=V->AsObject()->GetArrayField(TEXT("effects"))[0]->AsObject()->GetNumberField(TEXT("amount"));
        const double Raw=Base*(1-E->GetObjectField(TEXT("traits"))->GetNumberField(TEXT("physicalReductionBp"))/10000)*1.5*1.5*.5;
        TestEqual(TEXT("Critical burst guard rounds once into actual HP"),Actor(S->Core(),TEXT("enemy"))->GetNumberField(TEXT("health")),Before-FMath::FloorToDouble(Raw+.5));
    }
    return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FDuelAttackContract,"Runehaven.Rules.AttackV2Contract",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FDuelAttackContract::RunTest(const FString&)
{
    using namespace AttackTests;FString Error;const auto Book=FDuelRuleBook::Load(Load(TEXT("catalog.json")),Error);
    if(!TestTrue(TEXT("Catalog"),Book.IsValid()))return false;
    auto Config=MakeShared<FJsonObject>();TArray<TSharedPtr<FJsonValue>> Actors,Skills;
    for(const TCHAR* Id:{TEXT("player"),TEXT("enemy")})
    {
        auto A=MakeShared<FJsonObject>();A->SetStringField(TEXT("id"),Id);A->SetStringField(TEXT("name"),Id);A->SetNumberField(TEXT("maxHealth"),10000);A->SetNumberField(TEXT("maxResource"),1000);Actors.Add(MakeShared<FJsonValueObject>(A));
        const auto Profile=Parse(Book->CreateProfile(Input(TEXT("swordsman")),Id,Error)->SnapshotJson());
        for(const auto& V:Profile->GetArrayField(TEXT("skills")))if(V->AsObject()->GetStringField(TEXT("key"))==TEXT("basic"))Skills.Add(V);
    }
    Config->SetArrayField(TEXT("actors"),Actors);Config->SetArrayField(TEXT("skills"),Skills);
    for(const FString Outcome:{TEXT("dodge"),TEXT("parry")})
    {
        auto V1=FDuelCombat::Create(Encode(Config),Error,{},[&](const FString&,const FString&,const FString&,double){return FDuelDamageResult{0,Outcome};});
        TestFalse(TEXT("V1 rejects new outcomes"),Parse(Cast(*V1,TEXT("player"),TEXT("basic")))->GetBoolField(TEXT("ok")));
        auto Nonzero=FDuelCombat::Create(Encode(Config),Error,{},[&](const FString&,const FString&,const FString&,double){return FDuelDamageResult{1,Outcome};},EDuelDamageMode::AttackV2);
        TestFalse(TEXT("V2 rejects nonzero avoidance"),Parse(Cast(*Nonzero,TEXT("player"),TEXT("basic")))->GetBoolField(TEXT("ok")));
    }
    auto Miss=FDuelCombat::Create(Encode(Config),Error,{},[](const FString&,const FString&,const FString&,double){return FDuelDamageResult{0,TEXT("miss")};},EDuelDamageMode::AttackV2);
    TestFalse(TEXT("V2 rejects legacy miss"),Parse(Cast(*Miss,TEXT("player"),TEXT("basic")))->GetBoolField(TEXT("ok")));
    const auto Mixed=Parse(Encode(Config)),First=Mixed->GetArrayField(TEXT("skills"))[0]->AsObject();auto Effects=First->GetArrayField(TEXT("effects"));
    auto Control=MakeShared<FJsonObject>();Control->SetStringField(TEXT("type"),TEXT("control"));Control->SetStringField(TEXT("group"),TEXT("stun"));Control->SetNumberField(TEXT("durationMs"),3000);Effects.Add(MakeShared<FJsonValueObject>(Control));First->SetArrayField(TEXT("effects"),Effects);
    TestTrue(TEXT("V1 mixed effects preserved"),FDuelCombat::Create(Encode(Mixed),Error).IsValid());
    TestFalse(TEXT("V2 mixed damage rejected"),FDuelCombat::Create(Encode(Mixed),Error,{},{},EDuelDamageMode::AttackV2).IsValid());
    auto Interrupt=MakeShared<FJsonObject>();Interrupt->SetStringField(TEXT("type"),TEXT("interrupt"));Interrupt->SetNumberField(TEXT("lockMs"),4000);Effects.Last()=MakeShared<FJsonValueObject>(Interrupt);First->SetArrayField(TEXT("effects"),Effects);
    TestFalse(TEXT("V2 damage with interrupt rejected"),FDuelCombat::Create(Encode(Mixed),Error,{},{},EDuelDamageMode::AttackV2).IsValid());
    for(const auto& V:Skills)V->AsObject()->SetNumberField(TEXT("castMs"),1000);
    TArray<bool> During;FDuelCombat* Live=nullptr;
    auto Simultaneous=FDuelCombat::Create(Encode(Config),Error,{},[&](const FString&,const FString& Target,const FString&,double)
    {During.Add(Live->DefenseState(Target).Casting);return FDuelDamageResult{1,TEXT("hit")};},EDuelDamageMode::AttackV2);Live=Simultaneous.Get();
    Cast(*Live,TEXT("player"),TEXT("basic"));Cast(*Live,TEXT("enemy"),TEXT("basic"));Live->AdvanceTo(1000,Error);
    TestEqual(TEXT("Two same-time impacts"),During.Num(),2);
    if(During.Num()==2){TestTrue(TEXT("First actor sees second still casting"),During[0]);TestFalse(TEXT("Second actor sees first completed"),During[1]);}
    return true;
}
#endif
