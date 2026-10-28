#include "DuelFeedback.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonSerializer.h"

namespace FeedbackData
{
using Obj=TSharedPtr<FJsonObject>;
Obj Parse(const FString& S){Obj O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
FString Encode(const Obj& O){FString S;FJsonSerializer::Serialize(O.ToSharedRef(),TJsonWriterFactory<>::Create(&S));return S;}
bool Number(const Obj& O,const TCHAR* K,double& N){return O&&O->TryGetNumberField(K,N)&&FMath::IsFinite(N)&&N>=0;}
void Metric(const Obj& O,const TCHAR* K,double N,bool Valid){if(Valid)O->SetNumberField(K,N);else O->SetField(K,MakeShared<FJsonValueNull>());}
}

void FDuelFeedback::Begin(const FString& Context,const FString& Issued,const FString& Sources,double Resource)
{
    *this=FDuelFeedback();bActive=true;ContextJson=Context;IssuedJson=Issued;SourceKey=Sources;
    StartResource=LastResource=Resource;bResourceValid=FMath::IsFinite(Resource)&&Resource>=0;
    const auto P=FeedbackData::Parse(Issued);const TArray<TSharedPtr<FJsonValue>>* Skills=nullptr;
    if(!P||!P->TryGetArrayField(TEXT("skills"),Skills)){bResourceValid=false;return;}
    for(const auto& V:*Skills)
    {
        const auto S=V->AsObject();FString Id;double Cost;
        if(!S||!S->TryGetStringField(TEXT("id"),Id)||!FeedbackData::Number(S,TEXT("cost"),Cost)||Costs.Contains(Id)){bResourceValid=false;continue;}
        Costs.Add(Id,Cost);
    }
    Mode(0,false,false);
}

TSharedPtr<FJsonObject> FDuelFeedback::PublicEvent(const TSharedPtr<FJsonObject>& E,bool Visible)
{
    if(!E)return {};
    FString Type,A,T;E->TryGetStringField(TEXT("type"),Type);E->TryGetStringField(TEXT("actorId"),A);E->TryGetStringField(TEXT("targetId"),T);
    const bool Own=A==TEXT("player");
    const bool OwnKnown=Own&&(Type==TEXT("cast-started")||Type==TEXT("cast-launched")||Type==TEXT("cast-cancelled")||Type==TEXT("cast-failed")||Type==TEXT("resource-restored")||Type==TEXT("resource-regenerated"));
    if(!Own||(!Visible&&!OwnKnown))return {};
    // Explicit field whitelist. A hidden enemy's target id/details never cross this boundary.
    auto P=MakeShared<FJsonObject>();
    for(const TCHAR* Key:{TEXT("at"),TEXT("type"),TEXT("actorId"),TEXT("skillId")})if(const auto V=E->TryGetField(Key))P->SetField(Key,V);
    if(Visible||T!=TEXT("enemy"))if(const auto V=E->TryGetField(TEXT("targetId")))P->SetField(TEXT("targetId"),V);
    if(Visible||Type==TEXT("resource-restored")||Type==TEXT("resource-regenerated"))if(const auto V=E->TryGetField(TEXT("detail")))P->SetField(TEXT("detail"),V);
    return P;
}

void FDuelFeedback::Observe(int32 Index,int64 At,const TSharedPtr<FJsonObject>& E,double Resource)
{
    if(!bActive||Index<NextIndex)return; // idempotent stable core indices, not timestamp deduplication
    if(Index!=NextIndex||At<LastAt||At<0)bEventsValid=false;
    NextIndex=Index+1;LastAt=At;
    FString Type,A,T,Skill,Detail;double EventAt;
    if(E)
    {
        if(!FeedbackData::Number(E,TEXT("at"),EventAt)||EventAt!=At||!E->TryGetStringField(TEXT("type"),Type)||!E->TryGetStringField(TEXT("actorId"),A))bEventsValid=false;
        E->TryGetStringField(TEXT("targetId"),T);E->TryGetStringField(TEXT("skillId"),Skill);E->TryGetStringField(TEXT("detail"),Detail);
    }
    double Expected=0;
    if(A==TEXT("player")&&Type==TEXT("cast-launched"))
    {if(const auto* Cost=Costs.Find(Skill)){Paid+=*Cost;Expected=-*Cost;}else bResourceValid=false;}
    if(A==TEXT("player")&&(Type==TEXT("resource-restored")||Type==TEXT("resource-regenerated")))
    {double N;if(!LexTryParseString(N,*Detail)||!FMath::IsFinite(N)||N<0)bResourceValid=false;else{Restored+=N;Expected=N;}}
    if(!FMath::IsFinite(Resource)||Resource<0||!FMath::IsNearlyEqual(Resource-LastResource,Expected,.001))bResourceValid=false;
    LastResource=Resource;
    if(A!=TEXT("player"))return;
    if((Type==TEXT("damage")||Type==TEXT("interrupted")||Type==TEXT("interrupt-missed")||Type==TEXT("control-applied"))&&T!=TEXT("enemy"))bEventsValid=false;
    if(Type==TEXT("cast-cancelled"))++Cancelled;
    if(T==TEXT("enemy"))
    {
        if(Type==TEXT("damage")){double N;if(!LexTryParseString(N,*Detail)||!FMath::IsFinite(N)||N<0)bEventsValid=false;else Damage+=N;}
        if(Type==TEXT("interrupted"))++Interrupts;
        if(Type==TEXT("interrupt-missed"))++EmptyInterrupts;
        if(Type==TEXT("control-applied"))++Controls;
    }
    // Copy safe player events only. QA may cross-check original indices; no hidden enemy payload.
    auto Row=FeedbackData::Parse(FeedbackData::Encode(E));Row->SetNumberField(TEXT("index"),Index);Ledger.Add(MakeShared<FJsonValueObject>(Row));
}

void FDuelFeedback::Mode(int64 At,bool Tactical,bool Drill)
{
    if(!bActive)return;
    auto M=MakeShared<FJsonObject>();M->SetNumberField(TEXT("at"),At);M->SetBoolField(TEXT("tactical"),Tactical);M->SetBoolField(TEXT("drill"),Drill);Modes.Add(MakeShared<FJsonValueObject>(M));
}
FString FDuelFeedback::ModesJson() const{FString S;FJsonSerializer::Serialize(Modes,TJsonWriterFactory<>::Create(&S));return S;}
FString FDuelFeedback::SetupKey() const{return ContextJson+TEXT("\n")+IssuedJson+TEXT("\n")+SourceKey+TEXT("\n")+ModesJson();}
FString FDuelFeedback::Complete(const FString& Outcome,int64 At,double Resource)
{
    if(!bActive)return {};
    bActive=false;
    if(!TArray<FString>{TEXT("victory"),TEXT("defeated"),TEXT("timeout"),TEXT("stopped")}.Contains(Outcome)||At<LastAt)return {};
    bResourceValid=bResourceValid&&FMath::IsFinite(Resource)&&FMath::IsNearlyEqual(Resource,LastResource,.001)&&FMath::IsNearlyEqual(StartResource-Paid+Restored,Resource,.001);
    auto O=MakeShared<FJsonObject>();O->SetStringField(TEXT("version"),TEXT("RH-FEEDBACK-v1"));
    const auto C=FeedbackData::Parse(ContextJson),P=FeedbackData::Parse(IssuedJson);
    if(C)O->SetObjectField(TEXT("context"),C);else O->SetField(TEXT("context"),MakeShared<FJsonValueNull>());
    if(P)O->SetObjectField(TEXT("issued"),P);else O->SetField(TEXT("issued"),MakeShared<FJsonValueNull>());
    O->SetStringField(TEXT("outcome"),Outcome);O->SetNumberField(TEXT("durationMs"),At);O->SetArrayField(TEXT("modes"),Modes);O->SetArrayField(TEXT("events"),Ledger);
    auto M=MakeShared<FJsonObject>();const bool R=bResourceValid&&bEventsValid;
    FeedbackData::Metric(M,TEXT("damage"),Damage,bEventsValid);FeedbackData::Metric(M,TEXT("interrupts"),Interrupts,bEventsValid);FeedbackData::Metric(M,TEXT("emptyInterrupts"),EmptyInterrupts,bEventsValid);
    FeedbackData::Metric(M,TEXT("controls"),Controls,bEventsValid);FeedbackData::Metric(M,TEXT("cancelled"),Cancelled,bEventsValid);
    FeedbackData::Metric(M,TEXT("resourceStart"),StartResource,R);FeedbackData::Metric(M,TEXT("resourceEnd"),Resource,R);FeedbackData::Metric(M,TEXT("paid"),Paid,R);FeedbackData::Metric(M,TEXT("restored"),Restored,R);O->SetObjectField(TEXT("metrics"),M);
    return FeedbackData::Encode(O);
}
void FDuelFeedbackHistory::Add(FDuelFeedback& Live,const FString& Outcome,int64 At,double Resource)
{
    const FString Setup=Live.SetupKey(),Json=Live.Complete(Outcome,At,Resource);if(Json.IsEmpty())return;
    Rounds.Add({Json,Setup});if(Rounds.Num()>2)Rounds.RemoveAt(0);
}
FString FDuelFeedbackHistory::Snapshot() const
{
    auto O=MakeShared<FJsonObject>();TArray<TSharedPtr<FJsonValue>> Values;for(const auto& R:Rounds)Values.Add(MakeShared<FJsonValueObject>(FeedbackData::Parse(R.Json)));
    O->SetArrayField(TEXT("rounds"),Values);O->SetStringField(TEXT("comparison"),Rounds.Num()<2?TEXT("One round only"):Rounds[0].Setup==Rounds[1].Setup?TEXT("Same setup; inputs may differ"):TEXT("Different setup; do not compare directly"));
    O->SetStringField(TEXT("scope"),TEXT("Observed events only; damage may include overkill. No causal build ranking."));return FeedbackData::Encode(O);
}
