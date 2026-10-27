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
    I->SetStringField(TEXT("job"),O->GetStringField(TEXT("job")));I->SetObjectField(TEXT("stats"),O->GetObjectField(TEXT("stats")));return I;
}
}
TUniquePtr<FDuelStatDraft> FDuelStatDraft::Begin(TSharedPtr<const FDuelRuleBook> Rules,const TSharedPtr<const FDuelProfile>& Seed,FString& Error)
{
    Error.Empty();if(!Rules||!Seed){Error=TEXT("Validated rules and seed unavailable");return {};}
    const auto P=Rules->CreateProfile(StatDraftData::Encode(StatDraftData::Input(Seed)),TEXT("player"),Error);if(!P)return {};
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
