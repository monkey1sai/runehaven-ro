#include "DuelAttack.h"
#include "DuelRules.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonSerializer.h"

namespace AttackData
{
using Obj=TSharedPtr<FJsonObject>;
using Val=TSharedPtr<FJsonValue>;
Obj Parse(const FString& S){Obj O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
FString Encode(const Obj& O){FString S;FJsonSerializer::Serialize(O.ToSharedRef(),TJsonWriterFactory<>::Create(&S));return S;}
Val Value(const Obj& O){return MakeShared<FJsonValueObject>(O);}
double N(const Obj& O,const TCHAR* K){return O->GetNumberField(K);}
FString S(const Obj& O,const TCHAR* K){return O->GetStringField(K);}
}

bool FDuelAttackRules::Load(const FString& Json,FDuelAttackRules& Out,FString& Error)
{
    const auto O=AttackData::Parse(Json);FString Version;Error=TEXT("Invalid attack v2 data");
    if(!O||O->Values.Num()!=13||!O->TryGetStringField(TEXT("version"),Version)||Version!=TEXT("RH-UE-ATTACK-v2"))return false;
    FDuelAttackRules R;
    const TArray<TPair<FString,double*>> Fields={{TEXT("hitBaseBp"),&R.HitBase},{TEXT("hitPerPointBp"),&R.HitPerPoint},
        {TEXT("hitMinBp"),&R.HitMin},{TEXT("hitMaxBp"),&R.HitMax},{TEXT("critMaxBp"),&R.CritMax},
        {TEXT("critMultiplier"),&R.CritMultiplier},{TEXT("targetLukSuppression"),&R.LukSuppression},
        {TEXT("parryBaseBp"),&R.ParryBase},{TEXT("parryScaleBp"),&R.ParryScale},{TEXT("parryDivisor"),&R.ParryDivisor},
        {TEXT("parryMaxBp"),&R.ParryMax},{TEXT("avoidMaxBp"),&R.AvoidMax}};
    for(const auto& F:Fields)
    {const auto V=O->TryGetField(F.Key);if(!V||V->Type!=EJson::Number)return false;*F.Value=V->AsNumber();if(!FMath::IsFinite(*F.Value)||*F.Value<0||*F.Value>10000)return false;}
    if(R.HitMin<7500||R.HitMax>9900||R.HitMin>R.HitMax||R.HitBase<R.HitMin||R.HitBase>R.HitMax
        ||R.ParryDivisor<=0||R.ParryMax>1000||R.AvoidMax>3000||R.AvoidMax<10000-R.HitMin
        ||R.CritMax>1500||R.CritMultiplier!=1.5)return false;
    for(const auto& F:Fields)if(F.Key!=TEXT("critMultiplier")&&F.Key!=TEXT("targetLukSuppression")&&FMath::FloorToDouble(*F.Value)!=*F.Value)return false;
    Out=R;Error.Reset();return true;
}
bool DuelAttack::InFront(FVector2D Facing,FVector2D Attacker,FVector2D Defender)
{
    return !Facing.ContainsNaN()&&!Attacker.ContainsNaN()&&!Defender.ContainsNaN()
        &&FVector2D::DotProduct(Facing,Attacker-Defender)>0;
}
bool DuelAttack::Table(const FDuelAttackInput& I,const FDuelAttackRules& R,FDuelAttackTable& O)
{
    O={};
    for(double N:{I.Amount,I.Hit,I.Flee,I.Dex,I.Cri,I.Luk,I.ReductionBp})if(!FMath::IsFinite(N)||N<0||N>1000000)return false;
    if(I.ReductionBp>10000||I.Dex+R.ParryDivisor<=0)return false;
    if(I.Physical)
    {
        const double Hit=FMath::Clamp(R.HitBase+R.HitPerPoint*(I.Hit-I.Flee),R.HitMin,R.HitMax);
        if(!I.Controlled)O.Dodge=10000-Hit;
        if(I.Sword&&!I.Controlled&&!I.Casting&&I.Front)
            O.Parry=FMath::Min3(R.ParryBase+FMath::FloorToDouble(R.ParryScale*I.Dex/(I.Dex+R.ParryDivisor)),R.ParryMax,R.AvoidMax-O.Dodge);
        if(I.Basic)O.Crit=FMath::Clamp(FMath::FloorToDouble(100*(I.Cri-R.LukSuppression*I.Luk)+.5),0.0,R.CritMax);
    }
    return true;
}
FDuelDamageResult DuelAttack::Resolve(const FDuelAttackInput& I,const FDuelAttackRules& R,int32 First,int32 Second)
{
    FDuelAttackTable T;
    if(First<0||First>=10000||Second<0||Second>=10000||!Table(I,R,T))return {-1,TEXT("invalid")};
    if(First<T.Dodge)return {0,TEXT("dodge")};
    if(First<T.Dodge+T.Parry)return {0,TEXT("parry")};
    const bool Crit=Second<T.Crit;
    return {I.Amount*(1-I.ReductionBp/10000)*(Crit?R.CritMultiplier:1),Crit?TEXT("critical"):TEXT("hit")};
}

struct FDuelV2Session::FPolicy
{
    FDuelAttackRules Rules;FDuelCombat* Core=nullptr;FDuelFacingQuery Facing;
    TMap<FString,AttackData::Obj> Profiles;
    struct FSkill {FString Owner;bool Enemy=false,Damage=false,Physical=false,Basic=false;};
    TMap<FString,FSkill> Skills;
    uint32 Seed=1,State=1;int64 Counter=0;
    TArray<AttackData::Val> Trace;
    int32 Roll(){State=State*1664525u+1013904223u;++Counter;return int32(FMath::FloorToDouble(double(State)/4294967296.0*10000));}
    FDuelDamageResult Resolve(const FString& A,const FString& T,const FString& Skill,double Amount)
    {
        using namespace AttackData;
        const auto* K=Skills.Find(Skill);const auto* Source=Profiles.Find(A);const auto* Target=Profiles.Find(T);
        if(!Core||!K||!K->Damage||K->Owner!=A||!Source||!Target)return {-1,TEXT("invalid")};
        const auto StateNow=Core->DefenseState(T);const auto Front=Facing?Facing(A,T):TOptional<bool>();
        if(!StateNow.Valid||!StateNow.Alive||!Front.IsSet())return {-1,TEXT("invalid")};
        const auto AP=(*Source)->GetObjectField(TEXT("profile")),TP=(*Target)->GetObjectField(TEXT("profile"));
        const auto AD=AP->GetObjectField(TEXT("derived")),TD=TP->GetObjectField(TEXT("derived")),Total=TD->GetObjectField(TEXT("totalStats"));
        FDuelAttackInput I;I.Amount=Amount;I.Hit=N(AD,TEXT("hit"));I.Flee=N(TD,TEXT("flee"));I.Dex=N(Total,TEXT("dex"));I.Cri=N(AD,TEXT("cri"));I.Luk=N(Total,TEXT("luk"));
        I.ReductionBp=N((*Target)->GetObjectField(TEXT("traits")),K->Physical?TEXT("physicalReductionBp"):TEXT("magicalReductionBp"));
        I.Physical=K->Physical;I.Basic=K->Basic;I.Controlled=StateNow.Controlled;I.Casting=StateNow.Casting;I.Sword=TArray<FString>{TEXT("swordsman"),TEXT("barbarian"),TEXT("paladin")}.Contains(S(TP,TEXT("job")));I.Front=Front.GetValue();
        FDuelAttackTable Table;if(!DuelAttack::Table(I,Rules,Table))return {-1,TEXT("invalid")};
        const int32 R1=Roll(),R2=Roll();const auto Result=DuelAttack::Resolve(I,Rules,R1,R2);
        auto Record=MakeShared<FJsonObject>();Record->SetNumberField(TEXT("at"),Core->Time());Record->SetStringField(TEXT("actorId"),A);Record->SetStringField(TEXT("targetId"),T);Record->SetStringField(TEXT("skillId"),Skill);
        Record->SetBoolField(TEXT("controlled"),I.Controlled);Record->SetBoolField(TEXT("casting"),I.Casting);Record->SetBoolField(TEXT("front"),I.Front);
        Record->SetNumberField(TEXT("dodgeBp"),Table.Dodge);Record->SetNumberField(TEXT("parryBp"),Table.Parry);Record->SetNumberField(TEXT("critBp"),Table.Crit);
        Record->SetNumberField(TEXT("r1"),R1);Record->SetNumberField(TEXT("r2"),R2);Record->SetNumberField(TEXT("counter"),Counter);Record->SetStringField(TEXT("outcome"),Result.Outcome);Trace.Add(Value(Record));
        return Result;
    }
};
FDuelV2Session::FDuelV2Session()=default;
FDuelV2Session::~FDuelV2Session()=default;
TUniquePtr<FDuelV2Session> FDuelV2Session::Create(const FString& Catalog,const FString& AttackJson,
    TSharedPtr<const FDuelProfile> Player,TSharedPtr<const FDuelProfile> Enemy,FString& Error,
    FDuelEligibility SpatialQuery,FDuelFacingQuery FacingQuery,uint32 Seed,const FString& EnemyCatalog)
{
    using namespace AttackData;
    const auto Book=FDuelRuleBook::Load(Catalog,Error);if(!Book)return nullptr;
    const auto CatalogObject=Parse(Catalog);const bool Classes=CatalogObject&&S(CatalogObject,TEXT("version"))==TEXT("RH-CLASSES-v1");
    TSharedPtr<const FDuelRuleBook> EnemyBook=Book;
    if(Classes){EnemyBook=FDuelRuleBook::Load(EnemyCatalog,Error);if(!EnemyBook)return nullptr;const auto Legacy=Parse(EnemyCatalog);if(!Legacy||S(Legacy,TEXT("version"))!=TEXT("RH-UE-GROWTH-v1")){Error=TEXT("Invalid enemy growth catalog");return nullptr;}}
    if(!Player||!Enemy||!FacingQuery){Error=TEXT("Unissued v2 profile or missing facing");return nullptr;}
    auto Session=TUniquePtr<FDuelV2Session>(new FDuelV2Session());Session->Policy=MakeShared<FPolicy>();const auto P=Session->Policy;
    if(!FDuelAttackRules::Load(AttackJson,P->Rules,Error))return nullptr;
    P->Seed=P->State=Seed;P->Facing=MoveTemp(FacingQuery);
    TArray<Val> Actors,Skills;const TArray<TSharedPtr<const FDuelProfile>> Issued={Player,Enemy};
    const TArray<FString> Ids={TEXT("player"),TEXT("enemy")};
    for(int32 I=0;I<2;++I)
    {
        const FString Id=Ids[I];const auto Snapshot=Parse(Issued[I]->SnapshotJson()),Profile=Snapshot->GetObjectField(TEXT("profile"));
        auto Input=MakeShared<FJsonObject>();Input->SetStringField(TEXT("job"),S(Profile,TEXT("job")));Input->SetObjectField(TEXT("stats"),Profile->GetObjectField(TEXT("stats")));
        if(Profile->HasField(TEXT("baseLevel"))){Input->SetNumberField(TEXT("baseLevel"),Profile->GetNumberField(TEXT("baseLevel")));Input->SetNumberField(TEXT("jobLevel"),Profile->GetNumberField(TEXT("jobLevel")));}
        const auto Reissued=(I==0?Book:EnemyBook)->CreateProfile(Encode(Input),Id,Error);
        if(!Reissued||!FJsonValue::CompareEqual(*Value(Snapshot),*Value(Parse(Reissued->SnapshotJson())))){Error=TEXT("V2 profile catalog mismatch");return nullptr;}
        P->Profiles.Add(Id,Snapshot);auto A=MakeShared<FJsonObject>();A->SetStringField(TEXT("id"),Id);A->SetStringField(TEXT("name"),Id);
        A->SetNumberField(TEXT("maxHealth"),N(Profile->GetObjectField(TEXT("quantities")),TEXT("health")));A->SetNumberField(TEXT("maxResource"),N(Snapshot,TEXT("resourceMax")));
        if(Classes)
        {
            auto Policy=MakeShared<FJsonObject>();
            if(I==0){const auto Resource=Profile->GetObjectField(TEXT("resourcePolicy"));for(const auto& Field:Resource->Values)Policy->SetField(Field.Key,Field.Value);Policy->SetStringField(TEXT("job"),S(Profile,TEXT("job")));}
            else{Policy->SetStringField(TEXT("job"),TEXT("legacy"));Policy->SetStringField(TEXT("kind"),TEXT("legacy"));Policy->SetNumberField(TEXT("initial"),N(Snapshot,TEXT("resourceMax")));Policy->SetNumberField(TEXT("max"),N(Snapshot,TEXT("resourceMax")));Policy->SetNumberField(TEXT("regenPerSecond"),0);Policy->SetNumberField(TEXT("secondaryMax"),0);}
            A->SetObjectField(TEXT("classPolicy"),Policy);
        }
        Actors.Add(Value(A));
        for(const auto& V:Snapshot->GetArrayField(TEXT("skills")))
        {
            const auto Skill=V->AsObject();const FString Key=S(Skill,TEXT("key")),SkillId=S(Skill,TEXT("id"));
            const bool LegacyDamage=TArray<FString>{TEXT("basic"),TEXT("break"),TEXT("frost"),TEXT("fire")}.Contains(Key);
            if(SkillId!=TEXT("rh:duel/v1/")+Id+TEXT("/")+Key){Error=TEXT("V2 profile actor mismatch");return nullptr;}
            const auto& Effects=Skill->GetArrayField(TEXT("effects"));
            const bool HasDamage=Effects.ContainsByPredicate([](const auto& E){return S(E->AsObject(),TEXT("type"))==TEXT("damage");});
            bool Damage=LegacyDamage,Physical=Key==TEXT("basic")||Key==TEXT("break");
            if(Classes&&I==0){Damage=false;for(const auto& E:Effects){const auto Effect=E->AsObject();const auto Type=S(Effect,TEXT("type"));if(Type==TEXT("damage")||Type==TEXT("lifesteal")||Type==TEXT("periodic")){Damage=true;Physical=S(Effect,TEXT("damageKind"))==TEXT("physical");break;}}}
            else if(Damage!=HasDamage||(Damage&&(Effects.Num()!=1||S(Skill,TEXT("target"))!=TEXT("enemy")))){Error=TEXT("Invalid v2 skill effects");return nullptr;}
            P->Skills.Add(SkillId,{Id,S(Skill,TEXT("target"))==TEXT("enemy"),Damage,Physical,Key==TEXT("basic")});Skills.Add(V);
        }
    }
    if(Classes)
    {
        for(const FString Owner:{TEXT("player"),TEXT("enemy")})
        {const FString Pet=Owner+TEXT("_pet"),Skill=TEXT("rh:duel/v1/")+Pet+TEXT("/basic");P->Profiles.Add(Pet,P->Profiles.FindChecked(Owner));P->Skills.Add(Skill,{Pet,true,true,true,true});}
    }
    auto Config=MakeShared<FJsonObject>();Config->SetArrayField(TEXT("actors"),Actors);Config->SetArrayField(TEXT("skills"),Skills);if(Classes)Config->SetStringField(TEXT("rulesVersion"),TEXT("RH-CLASSES-v1"));
    Session->Combat=FDuelCombat::Create(Encode(Config),Error,[P,Q=MoveTemp(SpatialQuery),Classes](const FString& A,const FString& S,const FString& T,int64 At)
    {
        const auto* K=P->Skills.Find(S);if(!K||K->Owner!=A)return FString(TEXT("skill-owner"));
        if(K->Enemy){if(Classes){const bool PlayerTeam=A==TEXT("player")||A==TEXT("player_pet"),TargetPlayer=T==TEXT("player")||T==TEXT("player_pet");if(PlayerTeam==TargetPlayer)return FString(TEXT("team"));}else if(T!=(A==TEXT("player")?TEXT("enemy"):TEXT("player")))return FString(TEXT("team"));}
        return Q?Q(A,S,T,At):FString();
    },[P](const FString& A,const FString& T,const FString& S,double Amount){return P->Resolve(A,T,S,Amount);},EDuelDamageMode::AttackV2,
    [P](const FString&,const FString& Target,const FString& Kind,double Amount)
    {const auto* Profile=P->Profiles.Find(Target);if(!Profile||!TArray<FString>{TEXT("physical"),TEXT("magical")}.Contains(Kind))return -1.0;const auto Traits=(*Profile)->GetObjectField(TEXT("traits"));return Amount*(1-AttackData::N(Traits,Kind==TEXT("physical")?TEXT("physicalReductionBp"):TEXT("magicalReductionBp"))/10000);});
    if(!Session->Combat)return nullptr;P->Core=Session->Combat.Get();return Session;
}
FString FDuelV2Session::RngSnapshot() const
{
    auto O=MakeShared<FJsonObject>();O->SetStringField(TEXT("version"),TEXT("RH-UE-ATTACK-v2"));O->SetStringField(TEXT("algorithm"),TEXT("lcg32-v1"));
    O->SetNumberField(TEXT("seed"),Policy->Seed);O->SetNumberField(TEXT("state"),Policy->State);O->SetNumberField(TEXT("combatCounter"),Policy->Counter);return AttackData::Encode(O);
}
FString FDuelV2Session::AttackTrace() const
{FString S;FJsonSerializer::Serialize(Policy->Trace,TJsonWriterFactory<>::Create(&S));return S;}
