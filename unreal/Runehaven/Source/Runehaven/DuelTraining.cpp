#include "DuelTraining.h"
#include "DuelRules.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonSerializer.h"

namespace TrainingData
{
using Obj=TSharedPtr<FJsonObject>;
Obj Parse(const FString& S){Obj O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
FString Encode(const Obj& O){FString S;FJsonSerializer::Serialize(O.ToSharedRef(),TJsonWriterFactory<>::Create(&S));return S;}
TSharedPtr<FJsonValue> Value(const Obj& O){return MakeShared<FJsonValueObject>(O);}
TArray<TSharedPtr<FJsonValue>> Point(FVector2D P){return {MakeShared<FJsonValueNumber>(P.X),MakeShared<FJsonValueNumber>(P.Y)};}
bool Id(const FString& S){return S==TEXT("player")||S==TEXT("enemy");}
bool Controlled(const Obj& O,int64){for(const auto& V:O->GetArrayField(TEXT("auras")))if(V->AsObject()->GetStringField(TEXT("kind"))==TEXT("control"))return true;return false;}
FString Reject(const TCHAR* Why){auto O=MakeShared<FJsonObject>();O->SetBoolField(TEXT("ok"),false);O->SetStringField(TEXT("reason"),Why);return Encode(O);}
}
FDuelTraining::FDuelTraining()=default;
FDuelTraining::~FDuelTraining()=default;
TUniquePtr<FDuelTraining> FDuelTraining::Create(const FString& Catalog,const FString& Attack,TSharedPtr<const FDuelProfile> Player,TSharedPtr<const FDuelProfile> Enemy,FDuelArena Geometry,FString& Error,uint32 Seed,const FString& EnemyCatalog)
{
    if(!Player||!Enemy||!Geometry.Position||!Geometry.Move||!Geometry.LineOfSight){Error=TEXT("Invalid training geometry / profiles");return nullptr;}
    auto T=TUniquePtr<FDuelTraining>(new FDuelTraining());auto* Self=T.Get();T->Arena=MoveTemp(Geometry);
    T->Profiles.Add(TEXT("player"),TrainingData::Parse(Player->SnapshotJson()));T->Profiles.Add(TEXT("enemy"),TrainingData::Parse(Enemy->SnapshotJson()));
    FString RulesVersion;T->bClasses=T->Profiles[TEXT("player")]->GetObjectField(TEXT("profile"))->TryGetStringField(TEXT("rulesVersion"),RulesVersion)&&RulesVersion==TEXT("RH-CLASSES-v1");
    for(const auto& P:T->Profiles)
    {
        if(T->Arena.Position(P.Key).ContainsNaN()){Error=TEXT("Invalid arena position");return nullptr;}
        T->Facings.Add(P.Key,P.Key==TEXT("player")?FVector2D(0,1):FVector2D(0,-1));T->LastMoves.Add(P.Key,T->Facings[P.Key]);T->Directions.Add(P.Key,FVector2D::ZeroVector);T->Autos.Add(P.Key,{});
        T->Targets.Add(P.Key,P.Key==TEXT("enemy")?TEXT("player"):TEXT(""));
        for(const auto& V:P.Value->GetArrayField(TEXT("skills")))T->Skills.Add(V->AsObject()->GetStringField(TEXT("id")),V->AsObject());
    }
    T->Session=FDuelV2Session::Create(Catalog,Attack,Player,Enemy,Error,
        [Self](const FString& A,const FString& S,const FString& Target,int64 At){return Self->Eligibility(A,S,Target,At);},
        [Self](const FString& A,const FString& Target)->TOptional<bool>
        {const auto AP=Self->Arena.Position(A),TP=Self->Arena.Position(Target);if(AP.ContainsNaN()||TP.ContainsNaN())return {};return DuelAttack::InFront(Self->Facing(Target),AP,TP);},Seed,EnemyCatalog);
    if(!T->Session)return nullptr;
    T->Core().ObserveCastStarts([Self](const FString& A,const FString& Target,bool WasCasting)
    {if(A!=Target&&!WasCasting){const auto Direction=(Self->Arena.Position(Target)-Self->Arena.Position(A)).GetSafeNormal();if(!Direction.IsNearlyZero())Self->Facings[A]=Direction;}});
    return T;
}
int64 FDuelTraining::Time() const{return Session->Core().Time();}
FString FDuelTraining::Fault() const{return RuntimeFault.IsEmpty()?Session->Core().Fault():RuntimeFault;}
bool FDuelTraining::Ended() const{return bEnded||Time()>=120000||!Fault().IsEmpty()||!Session->Core().DefenseState(TEXT("player")).Alive||!Session->Core().DefenseState(TEXT("enemy")).Alive;}
TSharedPtr<FJsonObject> FDuelTraining::Actor(const FString& Id) const
{const auto View=TrainingData::Parse(Session->Core().Snapshot(false));for(const auto& V:View->GetArrayField(TEXT("actors")))if(V->AsObject()->GetStringField(TEXT("id"))==Id)return V->AsObject();return {};}
TSharedPtr<FJsonObject> FDuelTraining::Profile(const FString& Id) const
{const auto* P=Profiles.Find(Id);return P?TrainingData::Parse(TrainingData::Encode(*P)):nullptr;}
TSharedPtr<FJsonObject> FDuelTraining::Skill(const FString& A,const FString& Key) const
{const auto* S=Skills.Find(TEXT("rh:duel/v1/")+A+TEXT("/")+Key);return S?TrainingData::Parse(TrainingData::Encode(*S)):nullptr;}
FVector2D FDuelTraining::Facing(const FString& A) const{return Facings.FindRef(A);}
FVector2D FDuelTraining::Direction(const FString& A) const{return Directions.FindRef(A);}
FVector2D FDuelTraining::LastMove(const FString& A) const{return LastMoves.FindRef(A);}
bool FDuelTraining::AutoEnabled(const FString& A) const{const auto* V=Autos.Find(A);return V&&V->Enabled;}
void FDuelTraining::SetTarget(const FString& A,const FString& T)
{const bool EnemyTarget=T==(A==TEXT("player")?TEXT("enemy"):TEXT("player"))||(bClasses&&T==(A==TEXT("player")?TEXT("enemy_pet"):TEXT("player_pet")));if(!Ended()&&TrainingData::Id(A)&&(T.IsEmpty()||(EnemyTarget&&Core().Visible(T)))&&Targets[A]!=T){Targets[A]=T;Core().SetClassTarget(A,T);auto E=MakeShared<FJsonObject>();E->SetNumberField(TEXT("at"),Time());E->SetStringField(TEXT("kind"),TEXT("target"));E->SetStringField(TEXT("actor"),A);E->SetStringField(TEXT("target"),T);Record(E);}}
void FDuelTraining::StopMovement(){for(auto& D:Directions)D.Value=FVector2D::ZeroVector;Routes.Reset();MoveDeadlines.Reset();}
void FDuelTraining::ClearPlayerInput(){Directions[TEXT("player")]=FVector2D::ZeroVector;Routes.Remove(TEXT("player"));MoveDeadlines.Remove(TEXT("player"));Commands.RemoveAll([](const auto& C){return C.Actor==TEXT("player");});}
void FDuelTraining::End(){if(!bEnded)Core().EndClassPets();bEnded=true;StopMovement();Commands.Reset();Brains.Reset();Tactics.Reset();for(auto& A:Autos)A.Value={};}
void FDuelTraining::Record(const TSharedPtr<FJsonObject>& Item){Records.Add(TrainingData::Value(Item));}
bool FDuelTraining::Queue(int64 At,const FString& A,const FDuelAction& Action)
{
    if(Ended()||!TrainingData::Id(A)||At<Time()||At>120000||Action.Direction.ContainsNaN())return false;
    FDuelAction Bound=Action;int64 Generation=-1;
    if(bClasses&&Bound.Type==TEXT("cast")){const auto S=Skill(A,Bound.Key);if(!S)return false;Bound.Target=S->GetStringField(TEXT("target"))==TEXT("self")?A:Bound.Target.IsEmpty()?Targets.FindRef(A):Bound.Target;const auto T=Actor(Bound.Target);if(T)Generation=int64(T->GetNumberField(TEXT("generation")));}
    Commands.Add({At,++Serial,A,Bound,Generation});Commands.StableSort([](const auto& X,const auto& Y){return X.At==Y.At?X.Sequence<Y.Sequence:X.At<Y.At;});return true;
}
FString FDuelTraining::Eligibility(const FString& A,const FString& Id,const FString& T,int64)
{
    const auto Result=SpatialEligibility(A,Id,T);
    if(Result.Reason.IsEmpty()&&Result.Shift)ShiftPlans.Add(A,*Result.Shift);
    return Result.Reason;
}
bool FDuelTraining::OwnerCanSee(const FString& Owner,const FString& Target) const
{
    if(!Session->Core().Visible(Target))return false;
    const auto P=Arena.Position(Owner),Q=Arena.Position(Target);
    const auto* Policy=Tactics.Find(Owner);const double Vision=Policy?(*Policy)->Number(TEXT("visionCm")):3000.0;
    return !P.ContainsNaN()&&!Q.ContainsNaN()&&FVector2D::Distance(P,Q)<=Vision&&Arena.LineOfSight(Owner,Target);
}
FDuelTraining::FSpatialEligibility FDuelTraining::SpatialEligibility(const FString& A,const FString& Id,const FString& T) const
{
    if(bClasses&&A.EndsWith(TEXT("_pet"))&&Id==TEXT("rh:duel/v1/")+A+TEXT("/basic"))
    {
        const auto Pet=Actor(A),Target=Actor(T);if(!Pet||!Target||Pet->GetNumberField(TEXT("health"))<=0||Target->GetNumberField(TEXT("health"))<=0||!Session->Core().Visible(T))return {TEXT("target"),{}};
        if(!OwnerCanSee(Pet->GetObjectField(TEXT("pet"))->GetStringField(TEXT("ownerId")),T))return {TEXT("owner-vision"),{}};
        const auto P=Arena.Position(A),Q=Arena.Position(T);if(P.ContainsNaN()||Q.ContainsNaN())return {TEXT("position"),{}};
        if(FVector2D::Distance(P,Q)>Pet->GetObjectField(TEXT("pet"))->GetNumberField(TEXT("range"))*.1)return {TEXT("range"),{}};
        return Arena.LineOfSight(A,T)?FSpatialEligibility{}:FSpatialEligibility{TEXT("line-of-sight"),{}};
    }
    const auto* Found=Skills.Find(Id);if(!Found)return {TEXT("skill"),{}};const auto& S=*Found;
    if(S->GetNumberField(TEXT("castMs"))>0&&!Direction(A).IsNearlyZero())return {TEXT("moving"),{}};
    if(S->GetStringField(TEXT("target"))==TEXT("enemy"))
    {
        if(!Session->Core().Visible(T))return {TEXT("target-hidden"),{}};
        const auto P=Arena.Position(A),Q=Arena.Position(T);if(P.ContainsNaN()||Q.ContainsNaN())return {TEXT("position"),{}};
        if(FVector2D::Distance(P,Q)>S->GetNumberField(TEXT("range"))*.1)return {TEXT("range"),{}};
        if(!Arena.LineOfSight(A,T))return {TEXT("line-of-sight"),{}};
        const TSharedPtr<FJsonObject>* Meta=nullptr;
        if(S->TryGetObjectField(TEXT("class"),Meta)&&(*Meta)->HasField(TEXT("rearOnly"))&&(*Meta)->GetBoolField(TEXT("rearOnly"))&&DuelAttack::InFront(Facing(T),P,Q))return {TEXT("rear-required"),{}};
    }
    if(S->GetStringField(TEXT("key"))==TEXT("shift"))
    {
        const FString Job=Profiles[A]->GetObjectField(TEXT("profile"))->GetStringField(TEXT("job"));const bool Sword=Job==TEXT("swordsman")||(bClasses&&Job==TEXT("barbarian"));
        const FString Other=bClasses&&Job==TEXT("barbarian")?T:(A==TEXT("player")?TEXT("enemy"):TEXT("player"));
        const auto D=Sword?(Arena.Position(Other)-Arena.Position(A)).GetSafeNormal():LastMove(A);
        const auto P=Arena.Move(A,D*400,false);if(!P.IsSet()||P->ContainsNaN()||FVector2D::Distance(*P,Arena.Position(A))<5)return {TEXT("path-blocked"),{}};
        return {{},P};
    }
    return {};
}
FString FDuelTraining::CastBlockReason(const FString& A,const FString& Key,const FString& RequestedTarget) const
{
    if(Ended())return TEXT("ended");if(!TrainingData::Id(A))return TEXT("actor");
    const auto S=Skill(A,Key);if(!S)return TEXT("skill");
    const FString T=S->GetStringField(TEXT("target"))==TEXT("self")?A:RequestedTarget.IsEmpty()?Targets.FindRef(A):RequestedTarget;
    const bool ValidTarget=TrainingData::Id(T)||(bClasses&&(T==TEXT("player_pet")||T==TEXT("enemy_pet")));
    if(!ValidTarget||!Session->Core().DefenseState(T).Alive||(S->GetStringField(TEXT("target"))==TEXT("enemy")&&T==A))return TEXT("target");
    const auto Geometry=SpatialEligibility(A,S->GetStringField(TEXT("id")),T);
    return Geometry.Reason.IsEmpty()?Session->Core().OwnBlockReason(A,S->GetStringField(TEXT("id"))):Geometry.Reason;
}
FString FDuelTraining::Execute(const FString& A,const FDuelAction& Action)
{
    using namespace TrainingData;
    auto Fail=[&](const TCHAR* Why){return Result(A,Action,Reject(Why));};
    if(Ended())return Fail(TEXT("ended"));if(!Id(A))return Fail(TEXT("actor"));
    Obj R=MakeShared<FJsonObject>();R->SetBoolField(TEXT("ok"),true);
    const auto Self=Actor(A);
    if(Action.Type==TEXT("move"))
    {
        if(Action.MoveUntil<0||(Action.MoveUntil>0&&(Action.MoveUntil<=Time()||Action.MoveUntil>120000)))return Fail(TEXT("movement-deadline"));
        if(Action.Direction.ContainsNaN()||Action.Direction.SizeSquared()>1.000001)return Fail(TEXT("direction"));
        if(!Action.Direction.IsNearlyZero()&&(Controlled(Self,Time())||Core().MovementMultiplier(A)==0))return Fail(TEXT("controlled"));
        TArray<FVector2D> Path;
        if(Action.Destination)
        {
            if(Action.Destination->ContainsNaN()||!Arena.Route)return Fail(TEXT("path-unavailable"));
            Path=Arena.Route(A,*Action.Destination);
            if(Path.IsEmpty()||Path.Num()>256||Path.ContainsByPredicate([](auto P){return P.ContainsNaN();})||!Path.Last().Equals(*Action.Destination,25))return Fail(TEXT("path-blocked"));
            auto E=MakeShared<FJsonObject>();E->SetNumberField(TEXT("at"),Time());E->SetStringField(TEXT("kind"),TEXT("route"));E->SetStringField(TEXT("actor"),A);TArray<TSharedPtr<FJsonValue>> Points;for(auto P:Path)Points.Add(MakeShared<FJsonValueArray>(Point(P)));E->SetArrayField(TEXT("points"),Points);Record(E);
        }
        Routes.Add(A,MoveTemp(Path));Directions[A]=Action.Direction;
        MoveDeadlines.Remove(A);if(Action.MoveUntil>0&&!Action.Direction.IsNearlyZero())MoveDeadlines.Add(A,Action.MoveUntil);
    }
    else if(Action.Type==TEXT("auto"))
    {auto& Auto=Autos[A];if(Auto.Enabled!=Action.Enabled){Auto.Enabled=Action.Enabled;Auto.Next=Auto.Enabled?Time()+int64(Profiles[A]->GetObjectField(TEXT("traits"))->GetNumberField(TEXT("attackMs"))):MAX_int64;}}
    else
    {
        auto C=MakeShared<FJsonObject>();C->SetStringField(TEXT("type"),Action.Type);C->SetStringField(TEXT("actorId"),A);
        if(Action.Type==TEXT("cast"))
        {
            const auto S=Skill(A,Action.Key);if(!S)return Fail(TEXT("skill"));
            const FString Target=S->GetStringField(TEXT("target"))==TEXT("self")?A:Action.Target.IsEmpty()?Targets.FindRef(A):Action.Target;
            C->SetStringField(TEXT("skillId"),S->GetStringField(TEXT("id")));C->SetStringField(TEXT("targetId"),Target);
        }
        const int32 Cursor=Core().EventCount();R=Parse(Core().Execute(Encode(C)));
        if(Action.Type==TEXT("cast")&&Action.Key==TEXT("shift")&&R->GetBoolField(TEXT("ok")))
        {
            FString Error;TArray<TSharedPtr<FJsonValue>> Events;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Core().EventsSince(Cursor,Error)),Events);
            if(Events.ContainsByPredicate([](const auto& V){return V->AsObject()->GetStringField(TEXT("type"))==TEXT("cast-launched");}))
            {
                const auto* Plan=ShiftPlans.Find(A);const auto From=Arena.Position(A);const auto To=Plan?Arena.Move(A,*Plan-From,true):TOptional<FVector2D>();
                if(!To.IsSet()||To->ContainsNaN()||!To->Equals(*Plan,.001)){RuntimeFault=TEXT("shift-contract");End();return Fail(TEXT("shift-contract"));}
                const auto D=(*To-From).GetSafeNormal();if(!D.IsNearlyZero())Facings[A]=D;Directions[A]=FVector2D::ZeroVector;Routes.Remove(A);MoveDeadlines.Remove(A);ShiftPlans.Remove(A);
            }
        }
    }
    return Result(A,Action,Encode(R));
}
FString FDuelTraining::Result(const FString& A,const FDuelAction& Action,const FString& Json)
{
    using namespace TrainingData;
    auto Entry=MakeShared<FJsonObject>();Entry->SetNumberField(TEXT("at"),Time());Entry->SetStringField(TEXT("kind"),TEXT("command"));Entry->SetStringField(TEXT("actor"),A);Entry->SetStringField(TEXT("type"),Action.Type);Entry->SetStringField(TEXT("key"),Action.Key);Entry->SetStringField(TEXT("target"),Action.Target);Entry->SetBoolField(TEXT("enabled"),Action.Enabled);if(!Action.Direction.ContainsNaN())Entry->SetArrayField(TEXT("direction"),Point(Action.Direction));Entry->SetObjectField(TEXT("result"),Parse(Json));Record(Entry);
    if(Action.Destination)Entry->SetArrayField(TEXT("destination"),Point(*Action.Destination));
    if(Action.MoveUntil>0)Entry->SetNumberField(TEXT("moveUntil"),Action.MoveUntil);
    if(CommandResult)CommandResult(A,Action,Json);return Json;
}
void FDuelTraining::MoveStep(int64 At)
{
    using namespace TrainingData;
    for(const FString A:{TEXT("player"),TEXT("enemy")})
    {
        const auto State=Actor(A);if(State->GetNumberField(TEXT("health"))<=0||Controlled(State,At)||Core().MovementMultiplier(A)==0){Directions[A]=FVector2D::ZeroVector;Routes.Remove(A);continue;}
        if(MovementInput){const auto Input=MovementInput(A,At);if(Input.IsSet()&&!Input->ContainsNaN()){Directions[A]=Input->GetSafeNormal()*FMath::Min(1.0,Input->Size());Routes.Remove(A);MoveDeadlines.Remove(A);}}
        auto* Path=Routes.Find(A);double Step=10;
        if(Path&&!Path->IsEmpty())
        {while(!Path->IsEmpty()&&FVector2D::Distance(Arena.Position(A),(*Path)[0])<1)Path->RemoveAt(0);if(Path->IsEmpty())Directions[A]=FVector2D::ZeroVector;else{const auto Delta=(*Path)[0]-Arena.Position(A);Directions[A]=Delta.GetSafeNormal();Step=FMath::Min(10.0,Delta.Size());}}
        const auto D=Direction(A);if(D.IsNearlyZero())continue;Facings[A]=LastMoves[A]=D.GetSafeNormal();
        const auto From=Arena.Position(A);const auto To=Arena.Move(A,D*Step*Core().MovementMultiplier(A),true); // 500 cm/s * 20 ms
        if(!To.IsSet()||To->ContainsNaN()){RuntimeFault=TEXT("movement-geometry");End();return;}
        auto E=MakeShared<FJsonObject>();E->SetNumberField(TEXT("at"),At);E->SetStringField(TEXT("kind"),TEXT("move"));E->SetStringField(TEXT("actor"),A);E->SetArrayField(TEXT("from"),Point(From));E->SetArrayField(TEXT("to"),Point(*To));E->SetArrayField(TEXT("facing"),Point(Facing(A)));Record(E);
    }
    if(bClasses)for(const FString Owner:{TEXT("player"),TEXT("enemy")})
    {
        const FString Id=Owner+TEXT("_pet");const auto Pet=Actor(Id);if(!Pet||Pet->GetNumberField(TEXT("health"))<=0||Controlled(Pet,At)||Core().MovementMultiplier(Id)==0)continue;
        const auto Info=Pet->GetObjectField(TEXT("pet"));FString Target=Info->GetStringField(TEXT("targetId"));if(!Target.IsEmpty()&&!OwnerCanSee(Owner,Target))Target.Reset();const auto From=Arena.Position(Id),Goal=Arena.Position(Target.IsEmpty()?Owner:Target);if(From.ContainsNaN()||Goal.ContainsNaN())continue;
        const auto Delta=Goal-From;const double Stop=Target.IsEmpty()?100:Info->GetNumberField(TEXT("range"))*.1*.8;if(Delta.Size()<=Stop)continue;
        const auto Direction=Delta.GetSafeNormal();const auto To=Arena.Move(Id,Direction*FMath::Min(10.0*Core().MovementMultiplier(Id),Delta.Size()-Stop),true);if(To.IsSet()&&!To->ContainsNaN())Facings.Add(Id,Direction);
    }
}
bool FDuelTraining::AdvanceTo(int64 Target,FString& Error)
{
    Error.Reset();if(Target<Time()||Target>120000){Error=TEXT("Invalid training time");return false;}
    while((Time()<Target||(!Commands.IsEmpty()&&Commands[0].At==Time()))&&!Ended())
    {
        int64 Next=FMath::Min3(Target,NextMove,NextAI);Next=FMath::Min(Next,Core().NextDeadline());if(!Commands.IsEmpty())Next=FMath::Min(Next,Commands[0].At);
        for(const auto& Deadline:MoveDeadlines)Next=FMath::Min(Next,Deadline.Value);
        for(const auto& Auto:Autos)Next=FMath::Min(Next,Auto.Value.Next);
        bool Boundary=Next==NextMove||Next==NextAI||Next==Core().NextDeadline()||(!Commands.IsEmpty()&&Next==Commands[0].At);
        for(const auto& Auto:Autos)Boundary|=Next==Auto.Value.Next;
        if(!Core().AdvanceTo(Next,Error,bClasses))return false;
        // Previously committed stop time: no new observation or reaction required.
        for(const FString A:{TEXT("player"),TEXT("enemy")})if(MoveDeadlines.Contains(A)&&MoveDeadlines[A]<=Next)
        {
            Directions[A]=FVector2D::ZeroVector;Routes.Remove(A);MoveDeadlines.Remove(A);
            auto E=MakeShared<FJsonObject>();E->SetStringField(TEXT("kind"),TEXT("movement-deadline"));E->SetStringField(TEXT("actor"),A);E->SetNumberField(TEXT("at"),Next);Record(E);
        }
        while(!Commands.IsEmpty()&&Commands[0].At==Next&&!Ended())
        {const auto C=Commands[0];Commands.RemoveAt(0);
         const auto BoundTarget=bClasses&&C.Action.Type==TEXT("cast")?Actor(C.Action.Target):nullptr;
         if(bClasses&&C.Action.Type==TEXT("cast")&&(!BoundTarget||int64(BoundTarget->GetNumberField(TEXT("generation")))!=C.TargetGeneration))Result(C.Actor,C.Action,TrainingData::Reject(TEXT("target-generation")));
         else Execute(C.Actor,C.Action);}
        if(Ended())break;
        if(Next==NextMove){MoveStep(Next);NextMove+=20;}
        if(Ended())break;
        if(Boundary&&!Core().AdvanceTo(Next,Error))return false;
        for(const FString A:{TEXT("player"),TEXT("enemy")})if(!Ended())
        {
            auto& Auto=Autos[A];if(Auto.Enabled&&Auto.Next<=Next)
            {FDuelAction Action;Action.Key=TEXT("basic");const auto R=TrainingData::Parse(Execute(A,Action));Auto.Next=Next+(R->GetBoolField(TEXT("ok"))?int64(Profiles[A]->GetObjectField(TEXT("traits"))->GetNumberField(TEXT("attackMs"))):20);}
        }
        if(Next==NextAI){if(!Ended())AIStep();if(!Ended()&&ObserveAI)ObserveAI(Next);NextAI+=100;}
    }
    if(Ended())End();Error=Fault();return Error.IsEmpty();
}
FString FDuelTraining::RngSnapshot() const{return Session->RngSnapshot();}
FString FDuelTraining::AttackTrace() const{return Session->AttackTrace();}
FString FDuelTraining::Trace() const
{FString S;FJsonSerializer::Serialize(Records,TJsonWriterFactory<>::Create(&S));return S;}
