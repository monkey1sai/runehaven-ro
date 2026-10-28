#include "DuelCombat.h"
#include "DuelRules.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonSerializer.h"
#include <charconv>

namespace
{
using Obj=TSharedPtr<FJsonObject>;
using Val=TSharedPtr<FJsonValue>;
constexpr double SafeQuarter=9007199254740991.0/4.0;
Obj New() { return MakeShared<FJsonObject>(); }
Obj Parse(const FString& S) { Obj O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O; }
FString Encode(const Obj& O) { FString S;FJsonSerializer::Serialize(O.ToSharedRef(),TJsonWriterFactory<>::Create(&S));return S; }
Val Value(const Obj& O) { return MakeShared<FJsonValueObject>(O); }
bool Id(const FString& S) { return !S.IsEmpty()&&S!=TEXT("__proto__")&&S!=TEXT("constructor")&&S!=TEXT("prototype"); }
bool Num(double N) { return FMath::IsFinite(N)&&N>=0&&N<=SafeQuarter; }
bool TimeValue(double N) { return Num(N)&&FMath::FloorToDouble(N)==N; }
bool GetString(const Obj& O,const FString& K,FString& Out,bool Identifier=false)
{
    auto V=O?O->TryGetField(K):nullptr;
    if(!V||V->Type!=EJson::String)return false;Out=V->AsString();return !Identifier||Id(Out);
}
bool GetNumber(const Obj& O,const FString& K,double& Out,bool IsTime=false,bool Optional=false)
{
    auto V=O?O->TryGetField(K):nullptr;
    if(Optional&&(!V||V->IsNull())){Out=0;return true;}
    if(!V||V->Type!=EJson::Number)return false;Out=V->AsNumber();return IsTime?TimeValue(Out):Num(Out);
}
bool GetBool(const Obj& O,const FString& K,bool& Out,bool Optional=false)
{
    auto V=O?O->TryGetField(K):nullptr;if(Optional&&!V){Out=false;return true;}
    if(!V||V->Type!=EJson::Boolean)return false;Out=V->AsBool();return true;
}
FString String(const Obj& O,const FString& K) { return O->GetStringField(K); }
double Number(const Obj& O,const FString& K) { return O->GetNumberField(K); }
FString Result(bool OK,const FString& Reason=TEXT("")) {auto O=New();O->SetBoolField(TEXT("ok"),OK);if(!Reason.IsEmpty())O->SetStringField(TEXT("reason"),Reason);return Encode(O);}
// All emitted numeric details are nonnegative. Round happens only at damage impact.
FString NumericDetail(double N)
{
    if(N==0)return TEXT("0");
    char Buffer[128];const auto Format=N>=1e-6&&N<1e21?std::chars_format::fixed:std::chars_format::general;
    const auto Out=std::to_chars(Buffer,Buffer+127,N,Format);*Out.ptr='\0';FString S=UTF8_TO_TCHAR(Buffer);
    int32 Exponent=INDEX_NONE;
    if(S.FindChar('e',Exponent))
    {
        FString Digits=S.Mid(Exponent+1),Sign;
        if(Digits.StartsWith(TEXT("-"))||Digits.StartsWith(TEXT("+"))){Sign=Digits.Left(1);Digits.RightChopInline(1);}
        while(Digits.Len()>1&&Digits[0]=='0')Digits.RightChopInline(1);
        S=S.Left(Exponent)+TEXT("e")+(Sign.IsEmpty()?TEXT("+"):Sign)+Digits;
    }
    return S;
}
struct FEffect { FString Type,Group,Exclusive,Kind;double Amount=0,Multiplier=0;int64 Duration=0,Lock=0; };
struct FSkill
{
    FString Id,Name,Target,Prevention,Category;TArray<FString> Schools;TArray<FEffect> Effects;
    double Cost=0;int64 CastMs=0,GcdMs=0,CooldownMs=0,CategoryMs=0;
    bool Interruptible=false,WhileCasting=false,WhileControlled=false;
};
struct FCast { FString Skill,Target;int64 Start=0,End=0,Token=0; };
struct FAura { int64 Id=0,Expires=0;FString Skill,Source,Group,Kind,Exclusive;double Multiplier=0; };
struct FDr { FString Group;int32 Level=0,Active=0;TOptional<int64> Reset; };
struct FActor
{
    FString Id,Name;double Health=0,Resource=0,ResourceCap=0;int64 GcdUntil=0,GcdToken=0;
    TOptional<FCast> Cast;TArray<FAura> Auras;TArray<FDr> Dr;
    TMap<FString,int64> Cooldowns,Categories,Locks;
};
bool SkillFromJson(const Obj& O,FSkill& S)
{
    if(!GetString(O,TEXT("id"),S.Id,true)||!GetString(O,TEXT("name"),S.Name)||!GetString(O,TEXT("target"),S.Target)
        ||!GetString(O,TEXT("prevention"),S.Prevention)||!GetBool(O,TEXT("interruptible"),S.Interruptible)
        ||!GetBool(O,TEXT("usableWhileCasting"),S.WhileCasting,true)||!GetBool(O,TEXT("usableWhileControlled"),S.WhileControlled,true)
        ||!GetNumber(O,TEXT("cost"),S.Cost))return false;
    if((S.Target!=TEXT("self")&&S.Target!=TEXT("enemy"))||(S.Prevention!=TEXT("silence")&&S.Prevention!=TEXT("none")))return false;
    double Cast=0,Gcd=0,Cooldown=0,Category=0;
    if(!GetNumber(O,TEXT("castMs"),Cast,true)||!GetNumber(O,TEXT("gcdMs"),Gcd,true)||!GetNumber(O,TEXT("cooldownMs"),Cooldown,true)
        ||!GetNumber(O,TEXT("categoryCooldownMs"),Category,true,true))return false;
    S.CastMs=int64(Cast);S.GcdMs=int64(Gcd);S.CooldownMs=int64(Cooldown);S.CategoryMs=int64(Category);
    if(O->HasField(TEXT("categoryId"))&&!GetString(O,TEXT("categoryId"),S.Category,true))return false;
    if((S.Category.IsEmpty()&&S.CategoryMs>0)||(S.WhileCasting&&(S.CastMs>0||S.GcdMs>0)))return false;
    for(const auto* K:{TEXT("channelMs"),TEXT("channel"),TEXT("channelled"),TEXT("channeled")})if(O->HasField(K))return false;
    const TArray<Val>* Schools=nullptr;const TArray<Val>* Effects=nullptr;
    if(!O->TryGetArrayField(TEXT("school"),Schools)||Schools->IsEmpty()||!O->TryGetArrayField(TEXT("effects"),Effects))return false;
    for(const auto& V:*Schools){if(V->Type!=EJson::String||!Id(V->AsString()))return false;S.Schools.Add(V->AsString());}
    int32 Controls=0;
    for(const auto& V:*Effects)
    {
        if(V->Type!=EJson::Object)return false;const auto E=V->AsObject();FEffect X;double Duration=0,Lock=0;
        if(!GetString(E,TEXT("type"),X.Type))return false;
        if(X.Type==TEXT("damage")||X.Type==TEXT("resource"))
        {if(!GetNumber(E,TEXT("amount"),X.Amount)||(X.Type==TEXT("resource")&&S.Target!=TEXT("self")))return false;}
        else if(X.Type==TEXT("interrupt")){if(!GetNumber(E,TEXT("lockMs"),Lock,true))return false;X.Lock=int64(Lock);}
        else if(X.Type==TEXT("control"))
        {
            if(++Controls>1||S.Target!=TEXT("enemy")||!GetString(E,TEXT("group"),X.Group,true)||!GetNumber(E,TEXT("durationMs"),Duration,true)||Duration==0)return false;
            if(E->HasField(TEXT("exclusiveKey"))&&!GetString(E,TEXT("exclusiveKey"),X.Exclusive,true))return false;
            X.Duration=int64(Duration);
        }
        else if(X.Type==TEXT("cleanse")){if(E->HasField(TEXT("group"))&&!GetString(E,TEXT("group"),X.Group,true))return false;}
        else if(X.Type==TEXT("modifier"))
        {
            if(!GetString(E,TEXT("kind"),X.Kind)||(X.Kind!=TEXT("attack")&&X.Kind!=TEXT("defense"))||!GetNumber(E,TEXT("multiplier"),X.Multiplier)||X.Multiplier>100
                ||!GetNumber(E,TEXT("durationMs"),Duration,true)||Duration==0)return false;X.Duration=int64(Duration);
        }
        else return false;
        S.Effects.Add(X);
    }
    return true;
}
Obj Timers(const TMap<FString,int64>& M) { auto O=New();for(const auto& Pair:M)O->SetNumberField(Pair.Key,double(Pair.Value));return O; }
}

struct FDuelCombat::FState
{
    int64 Now=0,Serial=0;TArray<FActor> Actors;TMap<FString,FSkill> Skills;TArray<Val> Events,Queries;
    FDuelEligibility Eligibility;FDuelDamagePolicy DamagePolicy;FString Fault;
    EDuelDamageMode Mode=EDuelDamageMode::V1;
    FDuelCastStarted CastStarted;
    TFunction<void(int32,const FString&,const FString&)> EventObserved;
    FActor* Actor(const FString& Id) { return Actors.FindByPredicate([&](const auto& A){return A.Id==Id;}); }
    void Emit(const FString& Type,const FActor& A,const FString& Skill=TEXT(""),const FString& Target=TEXT(""),const FString& Detail=TEXT(""))
    {
        auto E=New();E->SetNumberField(TEXT("at"),double(Now));E->SetStringField(TEXT("type"),Type);E->SetStringField(TEXT("actorId"),A.Id);
        if(!Skill.IsEmpty())E->SetStringField(TEXT("skillId"),Skill);if(!Target.IsEmpty())E->SetStringField(TEXT("targetId"),Target);if(!Detail.IsEmpty())E->SetStringField(TEXT("detail"),Detail);Events.Add(Value(E));if(EventObserved)EventObserved(Events.Num()-1,A.Id,Target);
    }
    void Cancel(FActor& A,const FString& Reason)
    {
        if(!A.Cast)return;const auto C=A.Cast.GetValue();if(A.GcdToken==C.Token)A.GcdUntil=FMath::Min(A.GcdUntil,Now);A.Cast.Reset();Emit(TEXT("cast-cancelled"),A,C.Skill,C.Target,Reason);
    }
    void Remove(FActor& A,const FAura& Aura,const FString& Reason)
    {
        A.Auras.RemoveAll([&](const FAura& X){return X.Id==Aura.Id;});
        if(!Aura.Group.IsEmpty())
        {auto* Dr=A.Dr.FindByPredicate([&](const FDr& D){return D.Group==Aura.Group;});--Dr->Active;if(Dr->Active==0)Dr->Reset=Now;}
        Emit(TEXT("aura-removed"),A,Aura.Skill,A.Id,Reason+TEXT(":")+Aura.Kind+TEXT(":")+Aura.Group);
    }
    FString Blocked(const FActor& A,const FSkill& S) const
    {
        if(A.Health<=0)return TEXT("dead");
        if(!S.WhileControlled&&A.Auras.ContainsByPredicate([](const auto& X){return X.Kind==TEXT("control");}))return TEXT("controlled");
        if(S.Prevention==TEXT("silence"))for(const auto& School:S.Schools)if(A.Locks.FindRef(School)>Now)return TEXT("school-locked");
        if(A.Cooldowns.FindRef(S.Id)>Now)return TEXT("cooldown");
        if(!S.Category.IsEmpty()&&A.Categories.FindRef(S.Category)>Now)return TEXT("category-cooldown");
        if(A.Resource<S.Cost)return TEXT("resource");
        if(A.Resource>=A.ResourceCap&&S.Effects.ContainsByPredicate([](const auto& E){return E.Type==TEXT("resource");}))return TEXT("resource-full");
        return {};
    }
    FString AdmissionBlocked(const FActor& A,const FSkill& S) const
    {
        FString Reason=Blocked(A,S);
        if(Reason.IsEmpty()&&A.Cast&&!S.WhileCasting)Reason=TEXT("casting");
        if(Reason.IsEmpty()&&S.GcdMs>0&&A.GcdUntil>Now)Reason=TEXT("gcd");
        return Reason;
    }
    FString Eligible(const FActor& A,const FSkill& S,const FActor& T)
    {
        if(!Eligibility)return {};
        const FString Reason=Eligibility(A.Id,S.Id,T.Id,Now);auto Q=New();Q->SetStringField(TEXT("actorId"),A.Id);Q->SetStringField(TEXT("skillId"),S.Id);Q->SetStringField(TEXT("targetId"),T.Id);Q->SetNumberField(TEXT("at"),double(Now));
        if(Reason.IsEmpty())Q->SetField(TEXT("reason"),MakeShared<FJsonValueNull>());else Q->SetStringField(TEXT("reason"),Reason);Queries.Add(Value(Q));return Reason;
    }
    bool Launch(FActor& A,FActor& T,const FSkill& S)
    {
        FString Reason=Eligible(A,S,T);if(Reason.IsEmpty())Reason=Blocked(A,S);if(Reason.IsEmpty()&&T.Health<=0)Reason=TEXT("target-dead");
        if(!Reason.IsEmpty()){Emit(TEXT("cast-failed"),A,S.Id,T.Id,Reason);return true;}
        A.Resource-=S.Cost;A.Cooldowns.FindOrAdd(S.Id)=FMath::Max(A.Cooldowns.FindRef(S.Id),Now+S.CooldownMs);
        if(!S.Category.IsEmpty())A.Categories.FindOrAdd(S.Category)=FMath::Max(A.Categories.FindRef(S.Category),Now+S.CategoryMs);
        Emit(TEXT("cast-launched"),A,S.Id,T.Id);
        for(const auto& E:S.Effects)
        {
            if(T.Health<=0)break;
            if(E.Type==TEXT("damage"))
            {
                const auto R=DamagePolicy?DamagePolicy(A.Id,T.Id,S.Id,E.Amount):FDuelDamageResult{E.Amount,TEXT("hit")};
                const bool Avoided=R.Outcome==TEXT("dodge")||R.Outcome==TEXT("parry");
                const bool ValidOutcome=R.Outcome==TEXT("hit")||R.Outcome==TEXT("critical")
                    ||(Mode==EDuelDamageMode::V1?R.Outcome==TEXT("miss"):Avoided);
                if(!Num(R.Amount)||!ValidOutcome||((R.Outcome==TEXT("miss")||Avoided)&&R.Amount!=0))
                    {Fault=TEXT("Invalid damage policy result");return false;}
                if(R.Outcome==TEXT("miss")){Emit(TEXT("attack-missed"),A,S.Id,T.Id);continue;}
                if(Avoided){Emit(R.Outcome==TEXT("dodge")?TEXT("attack-dodged"):TEXT("attack-parried"),A,S.Id,T.Id);continue;}
                if(R.Outcome==TEXT("critical"))Emit(TEXT("critical"),A,S.Id,T.Id);
                double Attack=1,Defense=1;for(const auto& X:A.Auras)if(X.Kind==TEXT("attack"))Attack*=X.Multiplier;for(const auto& X:T.Auras)if(X.Kind==TEXT("defense"))Defense*=X.Multiplier;
                const double Raw=R.Amount*Attack*Defense;
                if(!FMath::IsFinite(Raw)){Fault=TEXT("Non-finite damage product");return false;}
                // Avoid floor(x+.5), which can round a large representable integer up.
                const double Lower=FMath::FloorToDouble(Raw),Amount=Lower+(Raw-Lower>=.5?1:0);
                T.Health=FMath::Max(0.0,T.Health-Amount);Emit(TEXT("damage"),A,S.Id,T.Id,NumericDetail(Amount));
                if(T.Health==0){Cancel(T,TEXT("death"));const auto Old=T.Auras;for(const auto& X:Old)Remove(T,X,TEXT("death"));Emit(TEXT("death"),T);}
            }
            else if(E.Type==TEXT("resource"))
            {double Before=A.Resource;A.Resource=FMath::Min(A.ResourceCap,A.Resource+E.Amount);Emit(TEXT("resource-restored"),A,S.Id,A.Id,NumericDetail(A.Resource-Before));}
            else if(E.Type==TEXT("interrupt"))
            {
                const FSkill* Casting=T.Cast?Skills.Find(T.Cast->Skill):nullptr;
                if(Casting&&Casting->Interruptible&&Casting->Prevention==TEXT("silence"))
                {Cancel(T,TEXT("interrupt"));for(const auto& School:Casting->Schools)T.Locks.FindOrAdd(School)=FMath::Max(T.Locks.FindRef(School),Now+E.Lock);Emit(TEXT("interrupted"),A,S.Id,T.Id,FString::Join(Casting->Schools,TEXT(",")));}
                else Emit(TEXT("interrupt-missed"),A,S.Id,T.Id,TEXT("no-interruptible-cast"));
            }
            else if(E.Type==TEXT("cleanse"))
            {const auto Old=T.Auras;for(const auto& X:Old)if(X.Kind==TEXT("control")&&(E.Group.IsEmpty()||E.Group==X.Group))Remove(T,X,TEXT("cleanse"));}
            else if(E.Type==TEXT("control"))
            {
                FDr* Dr=T.Dr.FindByPredicate([&](const auto& D){return D.Group==E.Group;});if(!Dr){FDr D;D.Group=E.Group;T.Dr.Add(D);Dr=&T.Dr.Last();}
                if(Dr->Active==0&&Dr->Reset&&Now-Dr->Reset.GetValue()>15000)Dr->Level=0;
                const double Factors[]={1,.5,.25,0};const double Factor=Factors[FMath::Min(Dr->Level,3)];
                if(Factor==0){Emit(TEXT("control-immune"),A,S.Id,T.Id,E.Group);continue;}
                const int64 Duration=int64(double(E.Duration)*Factor);++Dr->Level;
                if(Duration==0){Emit(TEXT("control-immune"),A,S.Id,T.Id,E.Group+TEXT(":zero-duration"));continue;}
                const auto Old=T.Auras;for(const auto& X:Old)if(X.Kind==TEXT("control")&&((!E.Exclusive.IsEmpty()&&X.Exclusive==E.Exclusive)||(X.Skill==S.Id&&X.Source==A.Id&&X.Group==E.Group)))Remove(T,X,TEXT("refresh"));
                ++Dr->Active;Dr->Reset.Reset();Cancel(T,TEXT("control"));
                T.Auras.Add({++Serial,Now+Duration,S.Id,A.Id,E.Group,TEXT("control"),E.Exclusive,0});Emit(TEXT("control-applied"),A,S.Id,T.Id,E.Group+TEXT(":")+FString::Printf(TEXT("%lld"),Duration));
            }
            else
            {
                const auto Old=T.Auras;for(const auto& X:Old)if(X.Kind==E.Kind&&X.Source==A.Id&&X.Skill==S.Id)Remove(T,X,TEXT("refresh"));
                T.Auras.Add({++Serial,Now+E.Duration,S.Id,A.Id,{},E.Kind,{},E.Multiplier});Emit(TEXT("modifier-applied"),A,S.Id,T.Id,E.Kind+TEXT(":")+NumericDetail(E.Multiplier));
            }
        }
        return true;
    }
};

FDuelCombat::FDuelCombat(TUniquePtr<FState> InState):State(MoveTemp(InState)) {}
FDuelCombat::~FDuelCombat()=default;
TUniquePtr<FDuelCombat> FDuelCombat::Create(const FString& ConfigJson,FString& Error,FDuelEligibility Eligibility,FDuelDamagePolicy DamagePolicy,EDuelDamageMode Mode)
{
    Error=TEXT("Invalid combat config");auto O=Parse(ConfigJson);const TArray<Val>* Actors=nullptr;const TArray<Val>* Skills=nullptr;
    if(!O||!O->TryGetArrayField(TEXT("actors"),Actors)||!O->TryGetArrayField(TEXT("skills"),Skills))return nullptr;
    auto St=MakeUnique<FState>();St->Mode=Mode;TSet<FString> Ids;
    for(const auto& V:*Actors)
    {
        Error=TEXT("Invalid actor");if(V->Type!=EJson::Object)return nullptr;auto X=V->AsObject();FActor A;
        if(!GetString(X,TEXT("id"),A.Id,true)||Ids.Contains(A.Id)||!GetString(X,TEXT("name"),A.Name)||!GetNumber(X,TEXT("maxHealth"),A.Health)||A.Health==0||!GetNumber(X,TEXT("maxResource"),A.Resource))return nullptr;
        A.ResourceCap=A.Resource;Ids.Add(A.Id);St->Actors.Add(A);
    }
    for(const auto& V:*Skills)
    {
        Error=TEXT("Invalid skill / unsupported effect");FSkill S;if(V->Type!=EJson::Object||!SkillFromJson(V->AsObject(),S)||St->Skills.Contains(S.Id))return nullptr;
        if(Mode==EDuelDamageMode::AttackV2&&S.Effects.ContainsByPredicate([](const auto& E){return E.Type==TEXT("damage");})
            &&(S.Effects.Num()!=1||S.Target!=TEXT("enemy"))){Error=TEXT("Mixed v2 damage effects");return nullptr;}
        St->Skills.Add(S.Id,S);
    }
    St->Eligibility=MoveTemp(Eligibility);St->DamagePolicy=MoveTemp(DamagePolicy);Error.Reset();return TUniquePtr<FDuelCombat>(new FDuelCombat(MoveTemp(St)));
}
FString FDuelCombat::Execute(const FString& CommandJson)
{
    auto& St=*State;if(!St.Fault.IsEmpty())return Result(false,TEXT("runtime-fault"));
    auto C=Parse(CommandJson);FString Type,ActorId,SkillId,TargetId;
    if(!GetString(C,TEXT("type"),Type)||(Type!=TEXT("cast")&&Type!=TEXT("cancel")))return Result(false,TEXT("invalid-command"));
    GetString(C,TEXT("actorId"),ActorId);auto* A=St.Actor(ActorId);if(!A)return Result(false,TEXT("actor"));if(A->Health<=0)return Result(false,TEXT("dead"));
    if(Type==TEXT("cancel")){if(!A->Cast)return Result(false,TEXT("no-cast"));St.Cancel(*A,TEXT("manual"));return Result(true);}
    GetString(C,TEXT("skillId"),SkillId);const auto* S=St.Skills.Find(SkillId);if(!S)return Result(false,TEXT("skill"));
    const bool HasTarget=C->HasField(TEXT("targetId")),TargetString=GetString(C,TEXT("targetId"),TargetId);
    FActor* T=S->Target==TEXT("self")?A:TargetString?St.Actor(TargetId):nullptr;
    if(!T||T->Health<=0||(S->Target==TEXT("enemy")&&T==A)||(S->Target==TEXT("self")&&HasTarget&&(!TargetString||TargetId!=A->Id)))return Result(false,TEXT("target"));
    FString Reason=St.Eligible(*A,*S,*T);if(Reason.IsEmpty())Reason=St.AdmissionBlocked(*A,*S);
    if(!Reason.IsEmpty())return Result(false,Reason);
    const int64 Token=++St.Serial;if(S->GcdMs>0){A->GcdUntil=St.Now+S->GcdMs;A->GcdToken=Token;}St.Emit(TEXT("cast-started"),*A,S->Id,T->Id);
    if(St.CastStarted)St.CastStarted(A->Id,T->Id,A->Cast.IsSet());
    if(S->CastMs>0)A->Cast=FCast{S->Id,T->Id,St.Now,St.Now+S->CastMs,Token};else if(!St.Launch(*A,*T,*S))return Result(false,TEXT("runtime-fault"));
    return Result(true);
}
bool FDuelCombat::AdvanceTo(double TimeMs,FString& Error,bool IncludeEnd)
{
    auto& St=*State;Error.Reset();if(!St.Fault.IsEmpty()){Error=St.Fault;return false;}
    if(!TimeValue(TimeMs)||TimeMs<St.Now){Error=TEXT("Invalid time");return false;}const int64 End=int64(TimeMs);
    while(true)
    {
        int64 Next=MAX_int64;for(const auto& A:St.Actors){for(const auto& X:A.Auras)Next=FMath::Min(Next,X.Expires);if(A.Cast)Next=FMath::Min(Next,A.Cast->End);}
        if(Next>End||(!IncludeEnd&&Next==End))break;St.Now=Next;
        for(auto& A:St.Actors){const auto Old=A.Auras;for(const auto& X:Old)if(X.Expires<=Next)St.Remove(A,X,TEXT("expired"));}
        for(auto& A:St.Actors)if(A.Cast&&A.Cast->End<=Next)
        {
            const auto C=A.Cast.GetValue();const auto& S=St.Skills.FindChecked(C.Skill);auto* T=St.Actor(C.Target);
            if(St.Eligible(A,S,*T)==TEXT("moving")){St.Cancel(A,TEXT("movement"));continue;}A.Cast.Reset();if(!St.Launch(A,*T,S)){Error=St.Fault;return false;}
        }
    }
    St.Now=End;for(auto& A:St.Actors)if(IncludeEnd&&A.Cast)
    {const auto C=A.Cast.GetValue();if(St.Eligible(A,St.Skills.FindChecked(C.Skill),*St.Actor(C.Target))==TEXT("moving"))St.Cancel(A,TEXT("movement"));}
    return true;
}
FString FDuelCombat::Snapshot(bool IncludeEvents) const
{
    const auto& St=*State;auto O=New();O->SetNumberField(TEXT("now"),double(St.Now));TArray<Val> Actors;
    for(const auto& A:St.Actors)
    {
        auto X=New();X->SetStringField(TEXT("id"),A.Id);X->SetStringField(TEXT("name"),A.Name);X->SetNumberField(TEXT("health"),A.Health);X->SetNumberField(TEXT("resource"),A.Resource);X->SetNumberField(TEXT("gcdUntil"),double(A.GcdUntil));
        if(A.Cast){const auto& C=A.Cast.GetValue();auto V=New();V->SetStringField(TEXT("skillId"),C.Skill);V->SetStringField(TEXT("targetId"),C.Target);V->SetNumberField(TEXT("startedAt"),double(C.Start));V->SetNumberField(TEXT("endsAt"),double(C.End));V->SetNumberField(TEXT("gcdToken"),double(C.Token));X->SetObjectField(TEXT("cast"),V);}else X->SetField(TEXT("cast"),MakeShared<FJsonValueNull>());
        X->SetObjectField(TEXT("cooldowns"),Timers(A.Cooldowns));X->SetObjectField(TEXT("categoryCooldowns"),Timers(A.Categories));X->SetObjectField(TEXT("schoolLocks"),Timers(A.Locks));
        TArray<Val> Auras,Dr;
        for(const auto& Aura:A.Auras)
        {
            auto V=New();V->SetNumberField(TEXT("id"),double(Aura.Id));V->SetStringField(TEXT("skillId"),Aura.Skill);V->SetStringField(TEXT("sourceId"),Aura.Source);V->SetNumberField(TEXT("expiresAt"),double(Aura.Expires));V->SetStringField(TEXT("kind"),Aura.Kind);
            if(!Aura.Group.IsEmpty())V->SetStringField(TEXT("group"),Aura.Group);if(!Aura.Exclusive.IsEmpty())V->SetStringField(TEXT("exclusiveKey"),Aura.Exclusive);if(Aura.Kind!=TEXT("control"))V->SetNumberField(TEXT("multiplier"),Aura.Multiplier);Auras.Add(Value(V));
        }
        for(const auto& D:A.Dr){auto V=New();V->SetStringField(TEXT("group"),D.Group);V->SetNumberField(TEXT("level"),D.Level);V->SetNumberField(TEXT("activeCount"),D.Active);if(D.Reset)V->SetNumberField(TEXT("resetAt"),double(D.Reset.GetValue()));else V->SetField(TEXT("resetAt"),MakeShared<FJsonValueNull>());Dr.Add(Value(V));}
        X->SetArrayField(TEXT("auras"),Auras);X->SetArrayField(TEXT("dr"),Dr);Actors.Add(Value(X));
    }
    O->SetArrayField(TEXT("actors"),Actors);O->SetArrayField(TEXT("events"),IncludeEvents?St.Events:TArray<Val>{});return Encode(O);
}
FString FDuelCombat::EventsSince(double Cursor,FString& Error) const
{
    Error.Reset();if(!FMath::IsFinite(Cursor)||Cursor<0||Cursor>State->Events.Num()||FMath::FloorToDouble(Cursor)!=Cursor){Error=TEXT("Invalid event cursor");return {};}
    TArray<Val> Out;for(int32 I=int32(Cursor);I<State->Events.Num();++I)Out.Add(State->Events[I]);FString S;FJsonSerializer::Serialize(Out,TJsonWriterFactory<>::Create(&S));return S;
}
int64 FDuelCombat::Time() const { return State->Now; }
int32 FDuelCombat::EventCount() const { return State->Events.Num(); }
const FString& FDuelCombat::Fault() const { return State->Fault; }
FDuelDefenseState FDuelCombat::DefenseState(const FString& Id) const
{
    const auto* A=State->Actor(Id);if(!A)return {};
    return {true,A->Health>0,A->Auras.ContainsByPredicate([](const auto& X){return X.Kind==TEXT("control");}),A->Cast.IsSet()};
}
int64 FDuelCombat::NextDeadline() const
{int64 Next=MAX_int64;for(const auto& A:State->Actors){for(const auto& X:A.Auras)Next=FMath::Min(Next,X.Expires);if(A.Cast)Next=FMath::Min(Next,A.Cast->End);}return Next;}
bool FDuelCombat::OwnReady(const FString& Id,const FString& Skill) const
{return OwnBlockReason(Id,Skill).IsEmpty();}
FString FDuelCombat::OwnBlockReason(const FString& Id,const FString& Skill) const
{
    const auto* A=State->Actor(Id);const auto* S=State->Skills.Find(Skill);
    if(!State->Fault.IsEmpty())return TEXT("runtime-fault");if(!A)return TEXT("actor");if(!S)return TEXT("skill");
    return State->AdmissionBlocked(*A,*S);
}
void FDuelCombat::ObserveCastStarts(FDuelCastStarted Observer){State->CastStarted=MoveTemp(Observer);}
void FDuelCombat::ObserveEvents(TFunction<void(int32,const FString&,const FString&)> Observer){State->EventObserved=MoveTemp(Observer);}
FString FDuelCombat::EligibilityTrace() const { FString S;FJsonSerializer::Serialize(State->Queries,TJsonWriterFactory<>::Create(&S));return S; }

struct FDuelV1Session::FPolicy
{
    Obj Constants;TMap<FString,Obj> Profiles;TMap<FString,FString> Owners;TMap<FString,bool> EnemyTarget;
    struct FDamageSkill { FString Owner;bool Basic=false,Physical=false; };TMap<FString,FDamageSkill> DamageSkills;
    uint32 State=1;int64 Counter=0;
    double Roll(){State=State*1664525u+1013904223u;++Counter;return FMath::FloorToDouble(double(State)/4294967296.0*10000);}
    FDuelDamageResult Resolve(const FString& A,const FString& T,const FString& Skill,double Amount)
    {
        const auto* K=DamageSkills.Find(Skill);const auto* Source=Profiles.Find(A);const auto* Target=Profiles.Find(T);
        if(!K||K->Owner!=A||!Source||!Target)return {-1,TEXT("invalid")};
        const auto AD=(*Source)->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("derived")),TD=(*Target)->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("derived"));FString Outcome=TEXT("hit");
        if(K->Basic)
        {
            const double Hit=FMath::Clamp(Number(Constants,TEXT("hitBaseBp"))+Number(Constants,TEXT("hitPerPointBp"))*(Number(AD,TEXT("hit"))-Number(TD,TEXT("flee"))),Number(Constants,TEXT("hitMinBp")),Number(Constants,TEXT("hitMaxBp")));
            const double RawCrit=100*(Number(AD,TEXT("cri"))-Number(Constants,TEXT("targetLukSuppression"))*Number(TD->GetObjectField(TEXT("totalStats")),TEXT("luk")));
            const double Crit=FMath::Clamp(FMath::FloorToDouble(RawCrit+.5),0.0,Number(Constants,TEXT("critMaxBp")));
            if(Roll()>=Hit)return {0,TEXT("miss")};if(Roll()<Crit)Outcome=TEXT("critical");
        }
        const auto Traits=(*Target)->GetObjectField(TEXT("traits"));const double Reduction=Number(Traits,K->Physical?TEXT("physicalReductionBp"):TEXT("magicalReductionBp"));
        return {Amount*(1-Reduction/10000)*(Outcome==TEXT("critical")?Number(Constants,TEXT("critMultiplier")):1),Outcome};
    }
};
FDuelV1Session::FDuelV1Session()=default;
FDuelV1Session::~FDuelV1Session()=default;
TUniquePtr<FDuelV1Session> FDuelV1Session::Create(const FString& CatalogJson,TSharedPtr<const FDuelProfile> Player,TSharedPtr<const FDuelProfile> Enemy,FString& Error,FDuelEligibility SpatialQuery)
{
    const auto Book=FDuelRuleBook::Load(CatalogJson,Error);
    if(!Book)return nullptr;if(!Player||!Enemy){Error=TEXT("Unissued duel profile");return nullptr;}
    auto Session=TUniquePtr<FDuelV1Session>(new FDuelV1Session());Session->Policy=MakeShared<FPolicy>();auto P=Session->Policy;P->Constants=Parse(CatalogJson)->GetObjectField(TEXT("six"));
    if(Number(P->Constants,TEXT("seed"))!=1){Error=TEXT("Unsupported v1 seed");return nullptr;}
    TArray<Val> Actors,Skills;
    const TArray<TSharedPtr<const FDuelProfile>> Issued={Player,Enemy};const TArray<FString> Ids={TEXT("player"),TEXT("enemy")};
    for(int I=0;I<2;++I)
    {
        const FString Id=Ids[I];auto Snapshot=Parse(Issued[I]->SnapshotJson());
        // A valid issued profile may still come from a different balance catalog.
        // Re-derive the entire immutable value with this session's rule book.
        auto Input=New();const auto Profile=Snapshot->GetObjectField(TEXT("profile"));
        Input->SetStringField(TEXT("job"),String(Profile,TEXT("job")));Input->SetObjectField(TEXT("stats"),Profile->GetObjectField(TEXT("stats")));
        if(Profile->HasField(TEXT("baseLevel"))){Input->SetNumberField(TEXT("baseLevel"),Profile->GetNumberField(TEXT("baseLevel")));Input->SetNumberField(TEXT("jobLevel"),Profile->GetNumberField(TEXT("jobLevel")));}
        const auto Reissued=Book->CreateProfile(Encode(Input),Id,Error);
        if(!Reissued||!FJsonValue::CompareEqual(*Value(Snapshot),*Value(Parse(Reissued->SnapshotJson()))))
            {Error=TEXT("Profile catalog mismatch");return nullptr;}
        P->Profiles.Add(Id,Snapshot);auto Actor=New();Actor->SetStringField(TEXT("id"),Id);Actor->SetStringField(TEXT("name"),I==0?TEXT("玩家"):TEXT("對手"));Actor->SetNumberField(TEXT("maxHealth"),Number(Snapshot->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("quantities")),TEXT("health")));Actor->SetNumberField(TEXT("maxResource"),Number(Snapshot,TEXT("resourceMax")));Actors.Add(Value(Actor));
        for(const auto& V:Snapshot->GetArrayField(TEXT("skills")))
        {
            const auto S=V->AsObject();const FString Key=String(S,TEXT("key")),Skill=String(S,TEXT("id"));
            if(Skill!=TEXT("rh:duel/v1/")+Id+TEXT("/")+Key){Error=TEXT("Profile actor mismatch");return nullptr;}
            P->Owners.Add(Skill,Id);P->EnemyTarget.Add(Skill,String(S,TEXT("target"))==TEXT("enemy"));Skills.Add(V);
            if(TArray<FString>{TEXT("basic"),TEXT("break"),TEXT("frost"),TEXT("fire")}.Contains(Key))P->DamageSkills.Add(Skill,{Id,Key==TEXT("basic"),Key==TEXT("basic")||Key==TEXT("break")});
        }
    }
    auto Config=New();Config->SetArrayField(TEXT("actors"),Actors);Config->SetArrayField(TEXT("skills"),Skills);
    Session->Combat=FDuelCombat::Create(Encode(Config),Error,
        [P,Q=MoveTemp(SpatialQuery)](const FString& A,const FString& S,const FString& T,int64 At)
        {
            if(P->Owners.FindRef(S)!=A)return FString(TEXT("skill-owner"));
            if(P->EnemyTarget.FindRef(S)&&T!=(A==TEXT("player")?TEXT("enemy"):TEXT("player")))return FString(TEXT("team"));
            return Q?Q(A,S,T,At):FString();
        },[P](const FString& A,const FString& T,const FString& S,double N){return P->Resolve(A,T,S,N);});
    if(!Session->Combat)return nullptr;return Session;
}
FString FDuelV1Session::RngSnapshot() const
{
    auto O=New();O->SetNumberField(TEXT("seed"),1);O->SetNumberField(TEXT("combatCounter"),double(Policy->Counter));O->SetNumberField(TEXT("state"),Policy->State);O->SetStringField(TEXT("algorithm"),TEXT("lcg32-v1"));return Encode(O);
}
