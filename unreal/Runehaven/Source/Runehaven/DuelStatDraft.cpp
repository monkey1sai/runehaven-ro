#include "DuelStatDraft.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonSerializer.h"

namespace StatDraftData
{
TSharedPtr<FJsonObject> Parse(const FString& S){TSharedPtr<FJsonObject> O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
FString Encode(const TSharedPtr<FJsonObject>& O){FString S;FJsonSerializer::Serialize(O.ToSharedRef(),TJsonWriterFactory<>::Create(&S));return S;}
const TCHAR* Names[]={TEXT("str"),TEXT("agi"),TEXT("vit"),TEXT("int"),TEXT("dex"),TEXT("luk")};
TSharedPtr<FJsonObject> Input(const TSharedPtr<const FDuelProfile>& P)
{
    const auto O=Parse(P->SnapshotJson())->GetObjectField(TEXT("profile"));auto I=MakeShared<FJsonObject>();
    I->SetStringField(TEXT("job"),O->GetStringField(TEXT("job")));I->SetObjectField(TEXT("stats"),O->GetObjectField(TEXT("stats")));
    if(O->HasField(TEXT("baseLevel"))){I->SetNumberField(TEXT("baseLevel"),O->GetNumberField(TEXT("baseLevel")));I->SetNumberField(TEXT("jobLevel"),O->GetNumberField(TEXT("jobLevel")));}return I;
}
}
TUniquePtr<FDuelStatDraft> FDuelStatDraft::Begin(TSharedPtr<const FDuelRuleBook> Rules,const TSharedPtr<const FDuelProfile>& Seed,FString& Error)
{
    Error.Empty();if(!Rules||!Seed){Error=TEXT("Validated rules and seed unavailable");return {};}
    const auto P=Rules->CreateProfile(StatDraftData::Encode(StatDraftData::Input(Seed)),TEXT("player"),Error);if(!P||P->SnapshotJson()!=Seed->SnapshotJson()){Error=TEXT("Seed does not match rules / actor");return {};}
    auto D=MakeUnique<FDuelStatDraft>();D->Book=MoveTemp(Rules);D->Issued=P;return D;
}
TSharedPtr<const FDuelProfile> FDuelStatDraft::Candidate(int32 Index,int32 Delta,FString& Error) const
{
    Error.Empty();if(Index<0||Index>=6||(Delta!=1&&Delta!=-1)){Error=TEXT("Choose one stat and adjust by one point");return {};}
    auto I=StatDraftData::Input(Issued);const auto S=I->GetObjectField(TEXT("stats"));const double N=S->GetNumberField(StatDraftData::Names[Index])+Delta;
    if(N<1||N>99){Error=TEXT("Base stat range is 1 to 99");return {};}
    S->SetNumberField(StatDraftData::Names[Index],N);const auto P=Book->CreateProfile(StatDraftData::Encode(I),TEXT("player"),Error);
    if(!P)Error=TEXT("Not enough points for this increase");return P;
}
bool FDuelStatDraft::Adjust(int32 Index,int32 Delta,FString& Error)
{const auto P=Candidate(Index,Delta,Error);if(!P)return false;Issued=P;return true;}

bool FDuelStatDraft::ChangeGrowth(int32 Level,const FString& Job,bool Reset,FString& Error)
{
    auto I=StatDraftData::Input(Issued);
    if(!I->HasField(TEXT("baseLevel"))){Error=TEXT("Growth draft required");return false;}
    I->SetNumberField(TEXT("baseLevel"),Level);I->SetStringField(TEXT("job"),Job);
    if(Reset)for(const TCHAR* K:StatDraftData::Names)I->GetObjectField(TEXT("stats"))->SetNumberField(K,1);
    const auto P=Book->CreateProfile(StatDraftData::Encode(I),TEXT("player"),Error);
    if(!P)return false;Issued=P;return true;
}
bool FDuelStatReference::Pin(TSharedPtr<const FDuelRuleBook> Rules,TSharedPtr<const FDuelProfile> Profile)
{
    if(!Rules||!Profile)return false;
    FString Error;const auto Reissued=Rules->CreateProfile(StatDraftData::Encode(StatDraftData::Input(Profile)),TEXT("player"),Error);
    if(!Reissued||Reissued->SnapshotJson()!=Profile->SnapshotJson())return false;
    Book=MoveTemp(Rules);Issued=MoveTemp(Profile);return true;
}
FString FDuelStatReference::Compare(const TSharedPtr<const FDuelRuleBook>& Rules,const TSharedPtr<const FDuelProfile>& Candidate) const
{
    if(!Issued)return TEXT("no-reference");
    if(!Rules||Rules!=Book)return TEXT("source-mismatch");
    if(!Candidate)return TEXT("no-candidate");
    const auto A=StatDraftData::Parse(Issued->SnapshotJson())->GetObjectField(TEXT("profile")),B=StatDraftData::Parse(Candidate->SnapshotJson())->GetObjectField(TEXT("profile"));
    if(A->GetStringField(TEXT("job"))!=B->GetStringField(TEXT("job")))return TEXT("job-mismatch");
    FString Error;const auto Reissued=Rules->CreateProfile(StatDraftData::Encode(StatDraftData::Input(Candidate)),TEXT("player"),Error);
    if(!Reissued||Reissued->SnapshotJson()!=Candidate->SnapshotJson())return TEXT("source-mismatch");
    if(A->HasField(TEXT("baseLevel"))&&A->GetNumberField(TEXT("baseLevel"))!=B->GetNumberField(TEXT("baseLevel")))return TEXT("stage-mismatch");
    return A->GetObjectField(TEXT("ledger"))->GetNumberField(TEXT("spent"))==B->GetObjectField(TEXT("ledger"))->GetNumberField(TEXT("spent"))?TEXT("same-cost"):TEXT("cost-mismatch");
}
