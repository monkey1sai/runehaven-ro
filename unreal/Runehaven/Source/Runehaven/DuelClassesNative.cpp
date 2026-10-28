#include "DuelClassesNative.h"
#include "Dom/JsonObject.h"

namespace DuelClassesV1
{
namespace
{
using Obj = TSharedPtr<FJsonObject>;
using Val = TSharedPtr<FJsonValue>;
const TArray<FString> Stats={TEXT("str"),TEXT("agi"),TEXT("vit"),TEXT("int"),TEXT("dex"),TEXT("luk")};
bool Shape(const Obj& O,const TArray<FString>& Required,const TArray<FString>& Optional={})
{
    if(!O)return false;
    for(const auto& Key:Required)if(!O->HasField(Key))return false;
    for(const auto& Field:O->Values)if(!Required.Contains(FString(Field.Key))&&!Optional.Contains(FString(Field.Key)))return false;
    return true;
}
Obj Object(const Obj& O,const FString& Key)
{const Obj* V=nullptr;return O&&O->TryGetObjectField(Key,V)?*V:nullptr;}
bool Text(const Obj& O,const FString& Key,const TArray<FString>& Allowed={})
{
    const auto V=O?O->TryGetField(Key):nullptr;
    return V&&V->Type==EJson::String&&!V->AsString().IsEmpty()&&(Allowed.IsEmpty()||Allowed.Contains(V->AsString()));
}
bool Num(const Obj& O,const FString& Key,double Low,double High,bool Integer=true)
{
    const auto V=O?O->TryGetField(Key):nullptr;if(!V||V->Type!=EJson::Number)return false;
    const double N=V->AsNumber();return FMath::IsFinite(N)&&N>=Low&&N<=High&&(!Integer||FMath::FloorToDouble(N)==N);
}
bool Bool(const Obj& O,const FString& Key)
{const auto V=O?O->TryGetField(Key):nullptr;return V&&V->Type==EJson::Boolean;}
bool Array(const Obj& O,const FString& Key,const TArray<Val>*& Out,int32 Min,int32 Max)
{return O&&O->TryGetArrayField(Key,Out)&&Out->Num()>=Min&&Out->Num()<=Max;}
bool Effect(const Obj& E)
{
    if(!Text(E,TEXT("type")))return false;
    const FString T=E->GetStringField(TEXT("type"));
    const TArray<FString> Q={TEXT("physical"),TEXT("magical")},D={TEXT("physical"),TEXT("magical")};
    if(T==TEXT("damage"))return Shape(E,{TEXT("type"),TEXT("quantity"),TEXT("coefficient"),TEXT("damageKind")})&&Text(E,TEXT("quantity"),Q)&&Text(E,TEXT("damageKind"),D)&&Num(E,TEXT("coefficient"),0,100,false);
    if(T==TEXT("heal"))return Shape(E,{TEXT("type"),TEXT("quantity"),TEXT("coefficient")})&&Text(E,TEXT("quantity"),Q)&&Num(E,TEXT("coefficient"),0,100,false);
    if(T==TEXT("lifesteal"))return Shape(E,{TEXT("type"),TEXT("quantity"),TEXT("coefficient"),TEXT("damageKind"),TEXT("healRatio")})&&Text(E,TEXT("quantity"),Q)&&Text(E,TEXT("damageKind"),D)&&Num(E,TEXT("coefficient"),0,100,false)&&Num(E,TEXT("healRatio"),0,1,false);
    if(T==TEXT("periodic"))return Shape(E,{TEXT("type"),TEXT("quantity"),TEXT("coefficient"),TEXT("damageKind"),TEXT("kind"),TEXT("intervalMs"),TEXT("durationMs"),TEXT("dispel")})&&Text(E,TEXT("quantity"),Q)&&Text(E,TEXT("damageKind"),D)&&Text(E,TEXT("kind"),{TEXT("damage"),TEXT("heal")})&&Text(E,TEXT("dispel"),{TEXT("curse"),TEXT("poison"),TEXT("magic")})&&Num(E,TEXT("coefficient"),0,100,false)&&Num(E,TEXT("intervalMs"),1,120000)&&Num(E,TEXT("durationMs"),1,120000)&&int64(E->GetNumberField(TEXT("durationMs")))%int64(E->GetNumberField(TEXT("intervalMs")))==0;
    if(T==TEXT("status"))return Shape(E,{TEXT("type"),TEXT("kind"),TEXT("durationMs"),TEXT("multiplier"),TEXT("dispel")})&&Text(E,TEXT("kind"),{TEXT("root"),TEXT("slow"),TEXT("stealth"),TEXT("smoke"),TEXT("freedom")})&&Text(E,TEXT("dispel"),{TEXT("none"),TEXT("curse"),TEXT("poison"),TEXT("magic")})&&Num(E,TEXT("durationMs"),1,120000)&&Num(E,TEXT("multiplier"),0,1,false);
    if(T==TEXT("dispel"))
    {const TArray<Val>* A=nullptr;if(!Shape(E,{TEXT("type"),TEXT("categories")})||!Array(E,TEXT("categories"),A,1,3))return false;TSet<FString> Seen;for(const auto& V:*A){if(V->Type!=EJson::String||!TArray<FString>{TEXT("poison"),TEXT("curse"),TEXT("magic")}.Contains(V->AsString())||Seen.Contains(V->AsString()))return false;Seen.Add(V->AsString());}return true;}
    if(T==TEXT("form"))return Shape(E,{TEXT("type"),TEXT("form")})&&Text(E,TEXT("form"),{TEXT("toggle-bear")});
    if(T==TEXT("pet"))return Shape(E,{TEXT("type"),TEXT("quantity"),TEXT("coefficient"),TEXT("health"),TEXT("intervalMs"),TEXT("range")})&&Text(E,TEXT("quantity"),Q)&&Num(E,TEXT("coefficient"),0,100,false)&&Num(E,TEXT("health"),1,1000000)&&Num(E,TEXT("intervalMs"),1,120000)&&Num(E,TEXT("range"),1,1000000);
    if(T==TEXT("petOrder"))return Shape(E,{TEXT("type")});
    if(T==TEXT("petBuff"))return Shape(E,{TEXT("type"),TEXT("multiplier"),TEXT("durationMs")})&&Num(E,TEXT("multiplier"),0,100,false)&&Num(E,TEXT("durationMs"),1,120000);
    if(T==TEXT("interrupt"))return Shape(E,{TEXT("type"),TEXT("lockMs")})&&Num(E,TEXT("lockMs"),0,120000);
    if(T==TEXT("cleanse"))return Shape(E,{TEXT("type")});
    if(T==TEXT("control"))return Shape(E,{TEXT("type"),TEXT("group"),TEXT("durationMs"),TEXT("exclusiveKey")})&&Text(E,TEXT("group"),{TEXT("stun")})&&Text(E,TEXT("exclusiveKey"))&&Num(E,TEXT("durationMs"),1,120000);
    if(T==TEXT("modifier"))return Shape(E,{TEXT("type"),TEXT("kind"),TEXT("multiplier"),TEXT("durationMs")},{TEXT("dispel")})&&Text(E,TEXT("kind"),{TEXT("attack"),TEXT("defense")})&&Num(E,TEXT("multiplier"),0,100,false)&&Num(E,TEXT("durationMs"),1,120000)&&(!E->HasField(TEXT("dispel"))||Text(E,TEXT("dispel"),{TEXT("curse"),TEXT("poison"),TEXT("magic"),TEXT("none")}));
    return false;
}
bool ClassFields(const Obj& O)
{
    if(!Shape(O,{}, {TEXT("requiredForm"),TEXT("rearOnly"),TEXT("outOfCombat"),TEXT("requiresPet"),TEXT("secondaryCost"),TEXT("gainResource"),TEXT("gainSecondary")}))return false;
    if(O->HasField(TEXT("requiredForm"))&&!Text(O,TEXT("requiredForm"),{TEXT("human"),TEXT("bear")}))return false;
    for(const auto K:{TEXT("rearOnly"),TEXT("outOfCombat"),TEXT("requiresPet")})if(O->HasField(K)&&!Bool(O,K))return false;
    for(const auto K:{TEXT("secondaryCost"),TEXT("gainResource"),TEXT("gainSecondary")})if(O->HasField(K)&&!Num(O,K,0,1000))return false;
    return true;
}
bool Kit(const Obj& Job)
{
    const TArray<Val>* Rows=nullptr;if(!Array(Job,TEXT("kit"),Rows,10,10))return false;TSet<FString> Keys,Hotkeys;
    for(const auto& V:*Rows)
    {
        if(V->Type!=EJson::Object)return false;const auto R=V->AsObject(),T=Object(R,TEXT("template"));
        if(!Shape(R,{TEXT("key"),TEXT("baseCastMs"),TEXT("template")})||!Text(R,TEXT("key"))||!Num(R,TEXT("baseCastMs"),0,120000)||!Shape(T,{TEXT("key"),TEXT("name"),TEXT("hotkey"),TEXT("range"),TEXT("target"),TEXT("school"),TEXT("castMs"),TEXT("gcdMs"),TEXT("cooldownMs"),TEXT("cost"),TEXT("prevention"),TEXT("interruptible"),TEXT("effects")},{TEXT("usableWhileCasting"),TEXT("usableWhileControlled"),TEXT("class")}))return false;
        if(!Text(T,TEXT("key"),{R->GetStringField(TEXT("key"))})||!Text(T,TEXT("name"))||!Text(T,TEXT("hotkey"),{TEXT("1"),TEXT("2"),TEXT("3"),TEXT("4"),TEXT("5"),TEXT("6"),TEXT("e"),TEXT("r"),TEXT("q"),TEXT("t")})||!Text(T,TEXT("target"),{TEXT("self"),TEXT("enemy")})||!Text(T,TEXT("prevention"),{TEXT("none"),TEXT("silence")})||!Bool(T,TEXT("interruptible")))return false;
        const FString Key=R->GetStringField(TEXT("key")),Hotkey=T->GetStringField(TEXT("hotkey"));if(Keys.Contains(Key)||Hotkeys.Contains(Hotkey))return false;Keys.Add(Key);Hotkeys.Add(Hotkey);
        for(const auto K:{TEXT("castMs"),TEXT("gcdMs"),TEXT("cooldownMs"),TEXT("cost"),TEXT("range")})if(!Num(T,K,0,120000))return false;
        if(T->GetNumberField(TEXT("castMs"))!=R->GetNumberField(TEXT("baseCastMs"))||
            (T->GetNumberField(TEXT("range"))>0)!=(T->GetStringField(TEXT("target"))==TEXT("enemy"))||
            (Key==TEXT("basic")&&Hotkey!=TEXT("t"))||(Key==TEXT("release")&&Hotkey!=TEXT("q")))return false;
        for(const auto K:{TEXT("usableWhileCasting"),TEXT("usableWhileControlled")})if(T->HasField(K)&&!Bool(T,K))return false;
        if(T->HasField(TEXT("usableWhileCasting"))&&T->GetBoolField(TEXT("usableWhileCasting"))&&
            (T->GetNumberField(TEXT("castMs"))>0||T->GetNumberField(TEXT("gcdMs"))>0))return false;
        if(T->HasField(TEXT("class"))&&!ClassFields(Object(T,TEXT("class"))))return false;
        const TArray<Val>* A=nullptr;if(!Array(T,TEXT("school"),A,1,1)||(*A)[0]->Type!=EJson::String||!TArray<FString>{TEXT("physical"),TEXT("holy"),TEXT("shadow"),TEXT("nature")}.Contains((*A)[0]->AsString()))return false;
        if(!Array(T,TEXT("effects"),A,0,2))return false;for(const auto& E:*A)if(E->Type!=EJson::Object||!Effect(E->AsObject()))return false;
        if(T->GetBoolField(TEXT("interruptible"))!=(R->GetNumberField(TEXT("baseCastMs"))>0))return false;
    }
    return Keys.Contains(TEXT("basic"))&&Keys.Contains(TEXT("release"))&&Hotkeys.Num()==10;
}
}

const TArray<FString>& Jobs()
{static const TArray<FString> Value={TEXT("barbarian"),TEXT("paladin"),TEXT("assassin"),TEXT("necromancer"),TEXT("druid")};return Value;}

bool ValidateJob(const FString& Id,const TSharedPtr<FJsonObject>& Job)
{
    if(!Jobs().Contains(Id)||!Shape(Job,{TEXT("hp"),TEXT("sp"),TEXT("bonus"),TEXT("delay"),TEXT("kit"),TEXT("resource")})||!Num(Job,TEXT("hp"),1,1000000)||!Num(Job,TEXT("sp"),0,1000000)||!Num(Job,TEXT("delay"),1,120000))return false;
    const auto Bonus=Object(Job,TEXT("bonus"));if(!Shape(Bonus,Stats))return false;for(const auto& K:Stats)if(!Num(Bonus,K,0,0))return false;
    const auto R=Object(Job,TEXT("resource"));
    if(!Shape(R,{TEXT("kind"),TEXT("initial"),TEXT("max"),TEXT("regenPerSecond"),TEXT("secondaryMax")})||!Text(R,TEXT("kind"),{TEXT("rage"),TEXT("mana"),TEXT("energy")})||!Num(R,TEXT("initial"),0,1000)||!Num(R,TEXT("max"),1000,1000)||!Num(R,TEXT("regenPerSecond"),0,1000)||!Num(R,TEXT("secondaryMax"),0,5)||R->GetNumberField(TEXT("initial"))>R->GetNumberField(TEXT("max")))return false;
    const FString ExpectedKind=Id==TEXT("barbarian")?TEXT("rage"):Id==TEXT("assassin")?TEXT("energy"):TEXT("mana");
    const double ExpectedInitial=Id==TEXT("barbarian")?200:1000,ExpectedRegen=Id==TEXT("barbarian")?0:Id==TEXT("assassin")?100:10,ExpectedSecondary=Id==TEXT("assassin")?5:Id==TEXT("paladin")?3:0;
    if(R->GetStringField(TEXT("kind"))!=ExpectedKind||R->GetNumberField(TEXT("initial"))!=ExpectedInitial||R->GetNumberField(TEXT("regenPerSecond"))!=ExpectedRegen||R->GetNumberField(TEXT("secondaryMax"))!=ExpectedSecondary)return false;
    return Kit(Job);
}
bool ValidateGrowth(const TSharedPtr<FJsonObject>& Growth)
{
    if(!Shape(Growth,{TEXT("sourceDigest"),TEXT("stages")})||!Text(Growth,TEXT("sourceDigest")))return false;
    const auto Digest=Growth->GetStringField(TEXT("sourceDigest"));if(Digest!=TEXT("a3c5e69946bca1d564a59daeefea16a63d9b29d9a813545ea3f578507e6dee4a"))return false;
    const auto Stages=Object(Growth,TEXT("stages"));if(!Shape(Stages,{TEXT("10"),TEXT("15"),TEXT("20")}))return false;
    for(const auto& Level:{TEXT("10"),TEXT("15"),TEXT("20")}){const auto Stage=Object(Stages,Level);if(!Shape(Stage,Jobs()))return false;for(const auto& Id:Jobs()){const auto Row=Object(Stage,Id);if(!Shape(Row,{TEXT("hp"),TEXT("sp")})||!Num(Row,TEXT("hp"),1,1000000)||!Num(Row,TEXT("sp"),0,1000000))return false;}}
    return true;
}
}
