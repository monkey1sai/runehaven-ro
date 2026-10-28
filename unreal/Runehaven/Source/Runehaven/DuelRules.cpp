#include "DuelRules.h"
#include "DuelClassesNative.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

namespace
{
using Obj=TSharedPtr<FJsonObject>;
using Val=TSharedPtr<FJsonValue>;
const TArray<FString> Stats={TEXT("str"),TEXT("agi"),TEXT("vit"),TEXT("int"),TEXT("dex"),TEXT("luk")};
Obj Parse(const FString& Text)
{
    Obj O; const auto Reader=TJsonReaderFactory<>::Create(Text);
    return FJsonSerializer::Deserialize(Reader,O)?O:nullptr;
}
FString Encode(const Obj& O) { FString S; FJsonSerializer::Serialize(O.ToSharedRef(),TJsonWriterFactory<>::Create(&S)); return S; }
Obj New() { return MakeShared<FJsonObject>(); }
Obj Object(const Obj& O,const FString& K)
{
    const Obj* Found=nullptr; return O && O->TryGetObjectField(K,Found)?*Found:nullptr;
}
bool Shape(const Obj& O,const TArray<FString>& Required,const TArray<FString>& Optional={})
{
    if(!O)return false;
    for(const auto& K:Required)if(!O->HasField(K))return false;
    for(const auto& Field:O->Values)if(!Required.Contains(FString(*Field.Key))&&!Optional.Contains(FString(*Field.Key)))return false;
    return true;
}
bool Number(const Obj& O,const FString& K,double Min,double Max,bool Integer=true)
{
    const auto V=O?O->TryGetField(K):nullptr;
    if(!V||V->Type!=EJson::Number)return false;
    const double N=V->AsNumber(); return FMath::IsFinite(N)&&N>=Min&&N<=Max&&(!Integer||FMath::FloorToDouble(N)==N);
}
bool Text(const Obj& O,const FString& K,const TArray<FString>& Allowed={})
{
    const auto V=O?O->TryGetField(K):nullptr;
    return V&&V->Type==EJson::String&&!V->AsString().IsEmpty()&&(Allowed.IsEmpty()||Allowed.Contains(V->AsString()));
}
bool Boolean(const Obj& O,const FString& K) { const auto V=O?O->TryGetField(K):nullptr; return V&&V->Type==EJson::Boolean; }
bool Array(const Obj& O,const FString& K,int Min,int Max)
{
    const TArray<Val>* A=nullptr; return O&&O->TryGetArrayField(K,A)&&A->Num()>=Min&&A->Num()<=Max;
}
double N(const Obj& O,const FString& K) { return O->GetNumberField(K); }
FString S(const Obj& O,const FString& K) { return O->GetStringField(K); }
void Set(const Obj& O,const FString& K,double V) { O->SetNumberField(K,V); }
double Floor(double V) { return FMath::FloorToDouble(V); }
bool StatObject(const Obj& O,double Low,double High)
{
    if(!Shape(O,Stats))return false;
    for(const auto& K:Stats)if(!Number(O,K,Low,High))return false;
    return true;
}
bool EffectValid(const Obj& E)
{
    if(!Text(E,TEXT("type")))return false;
    const FString Type=S(E,TEXT("type"));
    if(Type==TEXT("damage"))return Shape(E,{TEXT("type")}); // filled from profile at issuance
    if(Type==TEXT("resource"))return Shape(E,{TEXT("type"),TEXT("amount")})&&Number(E,TEXT("amount"),0,1000000);
    if(Type==TEXT("interrupt"))return Shape(E,{TEXT("type"),TEXT("lockMs")})&&Number(E,TEXT("lockMs"),0,120000);
    if(Type==TEXT("cleanse"))return Shape(E,{TEXT("type")});
    if(Type==TEXT("control"))return Shape(E,{TEXT("type"),TEXT("group"),TEXT("durationMs"),TEXT("exclusiveKey")})
        &&Text(E,TEXT("group"),{TEXT("stun")})&&Text(E,TEXT("exclusiveKey"))&&Number(E,TEXT("durationMs"),1,120000);
    if(Type==TEXT("modifier"))return Shape(E,{TEXT("type"),TEXT("kind"),TEXT("multiplier"),TEXT("durationMs")})
        &&Text(E,TEXT("kind"),{TEXT("attack"),TEXT("defense")})&&Number(E,TEXT("multiplier"),0,100,false)&&Number(E,TEXT("durationMs"),1,120000);
    return false;
}
bool KitValid(const Obj& Job,const TArray<FString>& Keys)
{
    if(!Array(Job,TEXT("kit"),Keys.Num(),Keys.Num()))return false;
    TSet<FString> Seen;
    for(const auto& V:Job->GetArrayField(TEXT("kit")))
    {
        if(V->Type!=EJson::Object)return false;
        const Obj Row=V->AsObject(), T=Object(Row,TEXT("template"));
        if(!Shape(Row,{TEXT("key"),TEXT("baseCastMs"),TEXT("template")},{TEXT("damageQuantity"),TEXT("damageCoefficient")})
            ||!Text(Row,TEXT("key"),Keys)||!Number(Row,TEXT("baseCastMs"),0,120000))return false;
        const FString Key=S(Row,TEXT("key")); if(Seen.Contains(Key))return false; Seen.Add(Key);
        if(!Shape(T,{TEXT("key"),TEXT("name"),TEXT("hotkey"),TEXT("range"),TEXT("target"),TEXT("school"),TEXT("castMs"),TEXT("gcdMs"),TEXT("cooldownMs"),TEXT("cost"),TEXT("prevention"),TEXT("interruptible"),TEXT("effects")},
            Key==TEXT("basic")?TArray<FString>{}:TArray<FString>{TEXT("usableWhileCasting"),TEXT("usableWhileControlled")}))return false;
        if(!Text(T,TEXT("key"),{Key})||!Text(T,TEXT("name"))||!Text(T,TEXT("hotkey"))||!Text(T,TEXT("target"),{TEXT("self"),TEXT("enemy")})
            ||!Text(T,TEXT("prevention"),{TEXT("none"),TEXT("silence")})||!Boolean(T,TEXT("interruptible"))||!Array(T,TEXT("school"),1,1)||!Array(T,TEXT("effects"),0,1))return false;
        if(Key!=TEXT("basic")&&(!Boolean(T,TEXT("usableWhileCasting"))||!Boolean(T,TEXT("usableWhileControlled"))))return false;
        for(const auto& Field:{TEXT("castMs"),TEXT("gcdMs"),TEXT("cooldownMs"),TEXT("cost"),TEXT("range")})if(!Number(T,Field,0,120000))return false;
        const auto School=T->GetArrayField(TEXT("school"))[0];
        if(School->Type!=EJson::String||!TArray<FString>{TEXT("physical"),TEXT("frost"),TEXT("fire"),TEXT("arcane")}.Contains(School->AsString()))return false;
        bool Damage=false;
        for(const auto& E:T->GetArrayField(TEXT("effects")))
        {
            if(E->Type!=EJson::Object||!EffectValid(E->AsObject()))return false;
            Damage|=S(E->AsObject(),TEXT("type"))==TEXT("damage");
        }
        if(Damage){if(!Text(Row,TEXT("damageQuantity"),{TEXT("physical"),TEXT("magical")})||!Number(Row,TEXT("damageCoefficient"),0,100,false))return false;}
        else if(Row->HasField(TEXT("damageQuantity"))||Row->HasField(TEXT("damageCoefficient")))return false;
        if(T->GetBoolField(TEXT("interruptible"))!=(N(Row,TEXT("baseCastMs"))>0))return false;
        if((N(T,TEXT("range"))>0)!=(S(T,TEXT("target"))==TEXT("enemy")))return false;
    }
    return true;
}
bool ValidCatalog(const Obj& C)
{
    const bool Classes=Text(C,TEXT("version"),{TEXT("RH-CLASSES-v1")});
    const bool Growth=Classes||Text(C,TEXT("version"),{TEXT("RH-UE-GROWTH-v1")});
    if(!Shape(C,{TEXT("version"),TEXT("baseLevel"),TEXT("jobLevel"),TEXT("initialPoints"),TEXT("six"),TEXT("jobs")},Growth?TArray<FString>{TEXT("growth")}:TArray<FString>{})
        ||!Text(C,TEXT("version"),{TEXT("RH-UE-RULES-2A-v1"),TEXT("RH-UE-GROWTH-v1"),TEXT("RH-CLASSES-v1")})||!Number(C,TEXT("baseLevel"),20,20)||!Number(C,TEXT("jobLevel"),10,10)||!Number(C,TEXT("initialPoints"),48,48))return false;
    if(Classes&&!DuelClassesV1::ValidateGrowth(Object(C,TEXT("growth"))))return false;
    if(Growth&&!Classes)
    {
        const Obj G=Object(C,TEXT("growth")),Stages=Object(G,TEXT("stages"));
        if(!Shape(G,{TEXT("sourceDigest"),TEXT("stages")})||!Text(G,TEXT("sourceDigest"))||!Shape(Stages,{TEXT("10"),TEXT("15"),TEXT("20")}))return false;
        const FString Digest=S(G,TEXT("sourceDigest"));if(Digest!=TEXT("04692ef1e680358792cb78ed19c39178213e9438465bd2a3d34dba40640f43a4"))return false;
        for(TCHAR Ch:Digest)if(!((Ch>='0'&&Ch<='9')||(Ch>='a'&&Ch<='f')))return false;
        for(const FString Level:{TEXT("10"),TEXT("15"),TEXT("20")})
        {
            const Obj Stage=Object(Stages,Level);if(!Shape(Stage,{TEXT("swordsman"),TEXT("magician")}))return false;
            for(const FString Job:{TEXT("swordsman"),TEXT("magician")})
            {const Obj Row=Object(Stage,Job);if(!Shape(Row,{TEXT("hp"),TEXT("sp")})||!Number(Row,TEXT("hp"),1,1000000)||!Number(Row,TEXT("sp"),0,1000000))return false;}
        }
    }
    const Obj Six=Object(C,TEXT("six")),Jobs=Object(C,TEXT("jobs"));
    const TArray<FString> Fields={TEXT("seed"),TEXT("baseAttackMs"),TEXT("attackFloorMs"),TEXT("castFloorMs"),TEXT("agiHasteBp"),TEXT("dexHasteBp"),TEXT("hasteScale"),TEXT("reductionBp"),TEXT("defenseScale"),TEXT("hitBaseBp"),TEXT("hitPerPointBp"),TEXT("hitMinBp"),TEXT("hitMaxBp"),TEXT("critMaxBp"),TEXT("critMultiplier"),TEXT("targetLukSuppression"),TEXT("basicCoefficient"),TEXT("basicRange"),TEXT("blockedRetryMs")};
    TArray<FString> All=Fields;All.Append({TEXT("mode"),TEXT("profile"),TEXT("prefix")});
    if(!Shape(Six,All)||!Text(Six,TEXT("mode"),{TEXT("rh:mode/pvp-six/v1")})||!Text(Six,TEXT("profile"),{TEXT("RH-SIX-PVP-v1")})||!Text(Six,TEXT("prefix"),{TEXT("rh:pvp-six/v1/")}))return false;
    for(const auto& F:Fields)if(!Number(Six,F,0,120000,F!=TEXT("critMultiplier")&&F!=TEXT("targetLukSuppression")&&F!=TEXT("basicCoefficient")))return false;
    if(N(Six,TEXT("hasteScale"))<=0||N(Six,TEXT("defenseScale"))<=0||N(Six,TEXT("reductionBp"))>10000||N(Six,TEXT("dexHasteBp"))>1500)return false;
    const TArray<FString> JobKeys=Classes?DuelClassesV1::Jobs():TArray<FString>{TEXT("swordsman"),TEXT("magician")};
    if(!Shape(Jobs,JobKeys))return false;
    for(const FString& Key:JobKeys)
    {
        const Obj J=Object(Jobs,Key);
        if(Classes){if(!DuelClassesV1::ValidateJob(Key,J))return false;continue;}
        if(!Shape(J,{TEXT("hp"),TEXT("sp"),TEXT("bonus"),TEXT("delay"),TEXT("kit")})||!Number(J,TEXT("hp"),1,1000000)||!Number(J,TEXT("sp"),0,1000000)||!Number(J,TEXT("delay"),1,120000)||!StatObject(Object(J,TEXT("bonus")),0,99))return false;
        TArray<FString> Keys={TEXT("interrupt"),TEXT("guard"),TEXT("control"),TEXT("recover"),TEXT("shift"),TEXT("release"),TEXT("burst"),TEXT("basic")};
        if(Key==TEXT("swordsman"))Keys.Add(TEXT("break"));else Keys.Append({TEXT("frost"),TEXT("fire")});
        if(!KitValid(J,Keys))return false;
    }
    return true;
}
bool ActorValid(const FString& A)
{
    if(A.IsEmpty()||A.Len()>32||A[0]<'a'||A[0]>'z')return false;
    for(TCHAR C:A)if(!((C>='a'&&C<='z')||(C>='0'&&C<='9')||C=='_'||C=='-'))return false;
    return true;
}
}

TSharedPtr<const FDuelRuleBook> FDuelRuleBook::Load(const FString& CatalogJson,FString& Error)
{
    Error.Reset(); const Obj C=Parse(CatalogJson);
    if(!ValidCatalog(C)){Error=TEXT("Invalid rules catalog / version");return nullptr;}
    return MakeShareable(new FDuelRuleBook(C));
}

TSharedPtr<const FDuelProfile> FDuelRuleBook::CreateProfile(const FString& InputJson,const FString& ActorId,FString& Error) const
{
    Error.Reset(); const Obj Input=Parse(InputJson), Base=Object(Input,TEXT("stats"));
    const bool Classes=S(Catalog,TEXT("version"))==TEXT("RH-CLASSES-v1");
    const bool Growth=Classes||S(Catalog,TEXT("version"))==TEXT("RH-UE-GROWTH-v1");
    if(Growth&&(!Number(Input,TEXT("baseLevel"),10,20)||!TArray<double>{10,15,20}.Contains(N(Input,TEXT("baseLevel")))||!Number(Input,TEXT("jobLevel"),10,10)))
        {Error=TEXT("Invalid growth stage");return nullptr;}
    if(!Shape(Input,Growth?TArray<FString>{TEXT("job"),TEXT("stats"),TEXT("baseLevel"),TEXT("jobLevel")}:TArray<FString>{TEXT("job"),TEXT("stats")})||!Text(Input,TEXT("job"),Classes?DuelClassesV1::Jobs():TArray<FString>{TEXT("swordsman"),TEXT("magician")})||!StatObject(Base,1,99)||!ActorValid(ActorId)||(Classes&&ActorId.EndsWith(TEXT("_pet"))))
        {Error=TEXT("Invalid study profile / actor");return nullptr;}
    const double Level=Growth?N(Input,TEXT("baseLevel")):N(Catalog,TEXT("baseLevel"));
    double Spent=0,Budget=N(Catalog,TEXT("initialPoints"));
    for(const auto& Key:Stats)for(int32 V=1;V<N(Base,Key);++V)Spent+=Floor((V-1)/10.0)+2;
    for(int32 Lv=2;Lv<=Level;++Lv)Budget+=Floor(Lv/5.0)+3;
    if(Spent>Budget){Error=TEXT("Invalid profile ledger");return nullptr;}
    const FString Job=S(Input,TEXT("job"));const Obj J=Object(Object(Catalog,TEXT("jobs")),Job),Bonus=Object(J,TEXT("bonus")),K=Object(Catalog,TEXT("six"));
    const Obj Points=Growth?Object(Object(Object(Object(Catalog,TEXT("growth")),TEXT("stages")),FString::FromInt(int32(Level))),Job):J;
    const Obj Total=New(),D=New(),Q=New(),Traits=New(),Ledger=New(),Profile=New(),Output=New();
    for(const auto& Key:Stats)Set(Total,Key,N(Base,Key)+N(Bonus,Key));
    const double Str=N(Total,TEXT("str")),Agi=N(Total,TEXT("agi")),Vit=N(Total,TEXT("vit")),Int=N(Total,TEXT("int")),Dex=N(Total,TEXT("dex")),Luk=N(Total,TEXT("luk"));
    // Preserve JS double operation order, including multiplication before floor.
    Set(D,TEXT("maxHp"),Floor(N(Points,TEXT("hp"))*(1+Vit*.01)));Set(D,TEXT("maxSp"),Floor(N(Points,TEXT("sp"))*(1+Int*.01)));
    Set(D,TEXT("statusAtk"),Str+FMath::Square(Floor(Str/10))+Floor(Dex/5)+Floor(Luk/5));
    Set(D,TEXT("matkMin"),FMath::Max(1.0,Int+FMath::Square(Floor(Int/7))));Set(D,TEXT("matkMax"),FMath::Max(N(D,TEXT("matkMin")),Int+FMath::Square(Floor(Int/5))));
    Set(D,TEXT("softDef"),Vit);Set(D,TEXT("softMdef"),Int+Floor(Vit/2));Set(D,TEXT("hit"),Level+Dex);Set(D,TEXT("flee"),Level+Agi);
    Set(D,TEXT("perfectDodge"),(Luk+10)/10);Set(D,TEXT("cri"),(10+Floor(Luk*10/3))/10);
    const double Delay=N(J,TEXT("delay")),Interval=FMath::Max(200.0,Delay-FMath::TruncToDouble(Delay*(4*Agi+Dex)/1000));
    Set(D,TEXT("attackIntervalMs"),Interval);Set(D,TEXT("aspd"),200-Interval/20);Set(D,TEXT("castTimeReductionRatio"),FMath::Min(1.0,Dex/150));
    for(const auto& Key:{TEXT("weaponAtk"),TEXT("weaponLevel"),TEXT("refineAtk"),TEXT("cardAtkFlat"),TEXT("hardDef"),TEXT("hardMdef"),TEXT("splashAttackRadiusPx")})Set(D,Key,0);
    for(const auto& Key:{TEXT("armorElement"),TEXT("weaponElement")})D->SetStringField(Key,TEXT("neutral"));
    for(const auto& Key:{TEXT("raceDamageMods"),TEXT("sizeDamageMods"),TEXT("elementDamageMods")})D->SetObjectField(Key,New());
    D->SetObjectField(TEXT("totalStats"),Total);D->SetObjectField(TEXT("bonusStats"),Bonus);
    // The source profile factory validates derived quantities as well as input stats.
    // A structurally valid catalog must not bypass those issuance limits.
    const double MatkSum=N(D,TEXT("matkMin"))+N(D,TEXT("matkMax"));
    if(!Number(D,TEXT("maxHp"),1,10000000)||!Number(D,TEXT("maxSp"),0,1000000)
        ||!Number(D,TEXT("statusAtk"),0,1000000)||!FMath::IsFinite(MatkSum)||Floor(MatkSum)!=MatkSum
        ||MatkSum>9007199254740991.0||Floor(MatkSum/2)<0||Floor(MatkSum/2)>1000000)
        {Error=TEXT("Invalid profile quantity");return nullptr;}
    auto Map=[](double V,double Start,double Added,double Scale){return Start+Floor(Added*V/(V+Scale));};
    Set(Q,TEXT("health"),Map(N(D,TEXT("maxHp")),2000,2000,1000));Set(Q,TEXT("mana"),Map(N(D,TEXT("maxSp")),10000,10000,100));
    Set(Q,TEXT("physical"),Map(N(D,TEXT("statusAtk")),200,100,200));Set(Q,TEXT("magical"),Map(Floor((N(D,TEXT("matkMin"))+N(D,TEXT("matkMax")))/2),200,100,200));
    Set(Traits,TEXT("attackMs"),FMath::Max(N(K,TEXT("attackFloorMs")),Floor(N(K,TEXT("baseAttackMs"))*10000/(10000+Floor(N(K,TEXT("agiHasteBp"))*Agi/(Agi+N(K,TEXT("hasteScale"))))))));
    Set(Traits,TEXT("castHasteBp"),Floor(N(K,TEXT("dexHasteBp"))*Dex/(Dex+N(K,TEXT("hasteScale")))));
    Set(Traits,TEXT("physicalReductionBp"),Floor(N(K,TEXT("reductionBp"))*Vit/(Vit+N(K,TEXT("defenseScale")))));
    const double Mdef=N(D,TEXT("softMdef"));Set(Traits,TEXT("magicalReductionBp"),Floor(N(K,TEXT("reductionBp"))*Mdef/(Mdef+N(K,TEXT("defenseScale")))));
    Set(Ledger,TEXT("budget"),Budget);Set(Ledger,TEXT("spent"),Spent);Set(Ledger,TEXT("remaining"),Budget-Spent);
    Profile->SetStringField(TEXT("job"),Job);Profile->SetObjectField(TEXT("stats"),Base);Profile->SetObjectField(TEXT("derived"),D);Profile->SetObjectField(TEXT("ledger"),Ledger);Profile->SetObjectField(TEXT("quantities"),Q);
    if(Growth){Set(Profile,TEXT("baseLevel"),Level);Set(Profile,TEXT("jobLevel"),10);Profile->SetStringField(TEXT("rulesVersion"),S(Catalog,TEXT("version")));Profile->SetStringField(TEXT("sourceDigest"),S(Object(Catalog,TEXT("growth")),TEXT("sourceDigest")));}
    TArray<Val> Skills;
    for(const auto& V:J->GetArrayField(TEXT("kit")))
    {
        const Obj Row=V->AsObject(),Skill=Parse(Encode(Object(Row,TEXT("template"))));const FString Key=S(Row,TEXT("key"));
        Skill->SetStringField(TEXT("id"),TEXT("rh:duel/v1/")+ActorId+TEXT("/")+Key);
        const double Cast=N(Row,TEXT("baseCastMs"));Set(Skill,TEXT("castMs"),Cast==0?0:FMath::Max(N(K,TEXT("castFloorMs")),Floor(Cast*10000/(10000+N(Traits,TEXT("castHasteBp"))))));
        if(Key==TEXT("basic"))Set(Skill,TEXT("cooldownMs"),N(Traits,TEXT("attackMs")));
        if(Row->HasField(TEXT("damageQuantity")))for(const auto& E:Skill->GetArrayField(TEXT("effects")))if(S(E->AsObject(),TEXT("type"))==TEXT("damage"))Set(E->AsObject(),TEXT("amount"),N(Q,S(Row,TEXT("damageQuantity")))*N(Row,TEXT("damageCoefficient")));
        if(Classes)for(const auto& E:Skill->GetArrayField(TEXT("effects")))
        {
            const Obj Effect=E->AsObject();
            if(Effect->HasField(TEXT("quantity")))
            {
                Set(Effect,TEXT("amount"),N(Q,S(Effect,TEXT("quantity")))*N(Effect,TEXT("coefficient")));
                Effect->RemoveField(TEXT("quantity"));Effect->RemoveField(TEXT("coefficient"));
            }
        }
        Skills.Add(MakeShared<FJsonValueObject>(Skill));
    }
    Output->SetObjectField(TEXT("profile"),Profile);Output->SetObjectField(TEXT("traits"),Traits);Set(Output,TEXT("resourceMax"),Classes?1000:Job==TEXT("swordsman")?1000:Floor(N(Q,TEXT("mana"))/16));Output->SetArrayField(TEXT("skills"),Skills);
    if(Classes){const Obj Policy=Parse(Encode(Object(J,TEXT("resource"))));Policy->SetStringField(TEXT("job"),Job);Profile->SetObjectField(TEXT("resourcePolicy"),Policy);Output->SetObjectField(TEXT("resourcePolicy"),Policy);}
    return MakeShareable(new FDuelProfile(Encode(Output)));
}
