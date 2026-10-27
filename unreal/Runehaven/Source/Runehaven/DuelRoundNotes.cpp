#include "DuelRoundNotes.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonSerializer.h"

namespace NotesData
{
using Obj=TSharedPtr<FJsonObject>;
Obj Parse(const FString& S){Obj O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
FString Encode(const Obj& O){FString S;FJsonSerializer::Serialize(O.ToSharedRef(),TJsonWriterFactory<>::Create(&S));return S;}
bool Time(const Obj& O,const TCHAR* K,double& N){return O&&O->TryGetNumberField(K,N)&&FMath::IsFinite(N)&&N>=0&&FMath::FloorToDouble(N)==N&&N<=9007199254740991.;}
}
void FDuelRoundNotes::Begin(const FString& Context,const FString& Issued)
{
    *this=FDuelRoundNotes();bActive=true;ContextJson=Context;const auto P=NotesData::Parse(Issued);const TArray<TSharedPtr<FJsonValue>>* Skills=nullptr;
    if(!NotesData::Parse(Context)||!P||!P->TryGetArrayField(TEXT("skills"),Skills)){bValid=false;return;}
    for(const auto& V:*Skills)
    {
        const auto S=V&&V->Type==EJson::Object?V->AsObject():nullptr;FString Id,Key;if(!S||!S->TryGetStringField(TEXT("id"),Id)||Id.IsEmpty()||!S->TryGetStringField(TEXT("key"),Key)||Key.IsEmpty()||Keys.Contains(Id)){bValid=false;continue;}Keys.Add(Id,Key);
        if(Key==TEXT("burst"))
        {
            const TArray<TSharedPtr<FJsonValue>>* Effects=nullptr;if(!S->TryGetArrayField(TEXT("effects"),Effects)){bValid=false;continue;}
            int32 Matches=0;for(const auto& E:*Effects){const auto O=E&&E->Type==EJson::Object?E->AsObject():nullptr;FString Type,Kind;double Ms;if(!O){bValid=false;continue;}if(O->TryGetStringField(TEXT("type"),Type)&&Type==TEXT("modifier")&&O->TryGetStringField(TEXT("kind"),Kind)&&Kind==TEXT("attack")){if(!NotesData::Time(O,TEXT("durationMs"),Ms)||Ms<=0){bValid=false;continue;}BurstDuration=int64(Ms);++Matches;}}if(Matches!=1)bValid=false;
        }
    }
    if(BurstDuration<=0)bValid=false;
}
TSharedPtr<FJsonObject> FDuelRoundNotes::PublicEvent(const TSharedPtr<FJsonObject>& E,bool Visible)
{
    if(!E)return {};FString A,T,Type;E->TryGetStringField(TEXT("actorId"),A);E->TryGetStringField(TEXT("targetId"),T);E->TryGetStringField(TEXT("type"),Type);
    const bool Own=A==TEXT("player");
    const bool SelfKnown=Own&&(Type==TEXT("cast-started")||Type==TEXT("cast-launched")||Type==TEXT("cast-cancelled")||Type==TEXT("cast-failed")||Type==TEXT("resource-restored")||Type==TEXT("death"));
    const bool Relevant=SelfKnown||Type==TEXT("damage")||Type==TEXT("interrupted")||Type==TEXT("interrupt-missed")||Type==TEXT("death");
    if(!Relevant||(!SelfKnown&&!Visible)||(A!=TEXT("player")&&A!=TEXT("enemy")))return {};
    auto R=MakeShared<FJsonObject>();for(const TCHAR* K:{TEXT("at"),TEXT("type"),TEXT("actorId")})if(const auto V=E->TryGetField(K))R->SetField(K,V);
    // Only own skill IDs are known metadata. An enemy's skill/locks/resource never escape.
    if(Own)if(const auto V=E->TryGetField(TEXT("skillId")))R->SetField(TEXT("skillId"),V);
    if(Visible||T!=TEXT("enemy"))if(const auto V=E->TryGetField(TEXT("targetId")))R->SetField(TEXT("targetId"),V);
    FString Detail;if(E->TryGetStringField(TEXT("detail"),Detail))
    {
        if(Type==TEXT("damage")||Type==TEXT("resource-restored"))
        {double N;if((Visible||Type==TEXT("resource-restored"))&&LexTryParseString(N,*Detail)&&FMath::IsFinite(N)&&N>=0)R->SetStringField(TEXT("detail"),Detail);else if(Visible||Type==TEXT("resource-restored"))R->SetBoolField(TEXT("malformed"),true);}
        if(Own&&Type==TEXT("cast-cancelled"))
        {const TArray<FString> Known={TEXT("manual"),TEXT("interrupt"),TEXT("control"),TEXT("death"),TEXT("movement")};R->SetStringField(TEXT("detail"),Known.Contains(Detail)?Detail:TEXT("other"));}
    }
    else if(Type==TEXT("damage")||Type==TEXT("resource-restored"))R->SetBoolField(TEXT("malformed"),true);
    return R;
}
void FDuelRoundNotes::Add(int32 Index,int64 At,const FString& A,const FString& Key,const FString& Kind,const FString& Detail)
{
    auto R=MakeShared<FJsonObject>();R->SetNumberField(TEXT("index"),Index);R->SetNumberField(TEXT("at"),At);R->SetStringField(TEXT("actor"),A);R->SetStringField(TEXT("key"),Key);R->SetStringField(TEXT("kind"),Kind);if(!Detail.IsEmpty())R->SetStringField(TEXT("detail"),Detail);Timeline.Add(MakeShared<FJsonValueObject>(R));
}
void FDuelRoundNotes::Observe(int32 Index,int64 At,const TSharedPtr<FJsonObject>& E)
{
    if(!bActive||Index<NextIndex)return;
    if(Index!=NextIndex||At<LastAt||At<0)bValid=false;NextIndex=Index+1;LastAt=At;if(!E)return;
    FString A,Type,Skill,Detail,T;double EventAt;
    if(!NotesData::Time(E,TEXT("at"),EventAt)||EventAt!=At||!E->TryGetStringField(TEXT("actorId"),A)||(A!=TEXT("player")&&A!=TEXT("enemy"))||!E->TryGetStringField(TEXT("type"),Type)||E->HasField(TEXT("malformed"))){bValid=false;return;}
    E->TryGetStringField(TEXT("skillId"),Skill);E->TryGetStringField(TEXT("detail"),Detail);E->TryGetStringField(TEXT("targetId"),T);
    const bool Own=A==TEXT("player");const FString Key=Own?Keys.FindRef(Skill):FString();
    if(Own&&Type!=TEXT("death")&&Key.IsEmpty()){bValid=false;return;}
    if((Type==TEXT("damage")||Type==TEXT("resource-restored")))
    {double N;if(Detail.IsEmpty()||!LexTryParseString(N,*Detail)||!FMath::IsFinite(N)||N<0){bValid=false;return;}}
    if(Type==TEXT("damage")&&(T!=TEXT("player")&&T!=TEXT("enemy"))){bValid=false;return;}
    if(Own&&Type==TEXT("cast-launched"))
    {
        if(Key==TEXT("burst")){if(At>9007199254740991LL-BurstDuration){bValid=false;return;}Bursts.Add({At,At+BurstDuration,0});Add(Index,At,A,Key,TEXT("burst-launched"));}
        else if(Key==TEXT("frost")||Key==TEXT("fire")){for(auto& B:Bursts)if(At>=B.At&&At<B.Until)++B.Launches;Add(Index,At,A,Key,TEXT("main-launched"));}
    }
    if(Own&&Type==TEXT("resource-restored")&&Key==TEXT("recover")){if(Detail.IsEmpty())bValid=false;++Recoveries;Add(Index,At,A,Key,TEXT("recovery-completed"),Detail);}
    if(Own&&Type==TEXT("cast-cancelled")){if(Key==TEXT("recover"))++RecoveryCancelled;Add(Index,At,A,Key,Key==TEXT("recover")?TEXT("recovery-cancelled"):TEXT("cast-cancelled"),Detail);}
    if(Own&&(Type==TEXT("interrupted")||Type==TEXT("interrupt-missed")))
    {if(T!=TEXT("enemy"))bValid=false;if(Type==TEXT("interrupted"))++Interrupts;else ++EmptyInterrupts;Add(Index,At,A,Key,Type);}
    if(!Own&&(Type==TEXT("interrupted")||Type==TEXT("interrupt-missed")))Add(Index,At,A,FString(),Type);
    if(Type==TEXT("damage")&&(T==TEXT("player")||T==TEXT("enemy")))Add(Index,At,A,Key,Type,Detail);
    if(Type==TEXT("death")){for(auto& B:Bursts)B.Until=FMath::Min(B.Until,At);Add(Index,At,A,FString(),Type);}
}
FString FDuelRoundNotes::Complete(const FString& Outcome,int64 At)
{
    if(!bActive)return {};bActive=false;
    if(!TArray<FString>{TEXT("victory"),TEXT("defeated"),TEXT("timeout"),TEXT("stopped")}.Contains(Outcome)||At<LastAt)return {};
    auto R=MakeShared<FJsonObject>();R->SetStringField(TEXT("version"),TEXT("RH-MAGE-NOTES-v1"));R->SetObjectField(TEXT("context"),NotesData::Parse(ContextJson).IsValid()?NotesData::Parse(ContextJson):MakeShared<FJsonObject>());R->SetStringField(TEXT("outcome"),Outcome);R->SetNumberField(TEXT("durationMs"),At);R->SetBoolField(TEXT("valid"),bValid);
    auto M=MakeShared<FJsonObject>();auto Metric=[&](const TCHAR* K,int32 N){if(bValid)M->SetNumberField(K,N);else M->SetField(K,MakeShared<FJsonValueNull>());};
    int32 Launches=0,Empty=0;TArray<TSharedPtr<FJsonValue>> Windows;for(const auto& B:Bursts){auto W=MakeShared<FJsonObject>();W->SetNumberField(TEXT("at"),B.At);W->SetNumberField(TEXT("until"),FMath::Min(B.Until,At));W->SetNumberField(TEXT("mainLaunches"),B.Launches);Windows.Add(MakeShared<FJsonValueObject>(W));Launches+=B.Launches;if(B.Launches==0)++Empty;}
    Metric(TEXT("interrupts"),Interrupts);Metric(TEXT("emptyInterrupts"),EmptyInterrupts);Metric(TEXT("recoveries"),Recoveries);Metric(TEXT("recoveryCancelled"),RecoveryCancelled);Metric(TEXT("burstMainLaunches"),Launches);Metric(TEXT("unfilledBursts"),Empty);R->SetObjectField(TEXT("metrics"),M);R->SetArrayField(TEXT("burstWindows"),Windows);
    R->SetArrayField(TEXT("events"),Timeline);R->SetStringField(TEXT("scope"),TEXT("Observed chronological exchanges only; hidden enemy events omitted. No causal verdict or build ranking."));return NotesData::Encode(R);
}
