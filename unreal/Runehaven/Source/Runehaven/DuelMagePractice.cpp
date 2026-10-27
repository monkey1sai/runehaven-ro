#include "DuelMagePractice.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonSerializer.h"

namespace MagePracticeData
{
using Obj=TSharedPtr<FJsonObject>;
Obj Parse(const FString& S){Obj O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
FString Encode(const Obj& O){FString S;FJsonSerializer::Serialize(O.ToSharedRef(),TJsonWriterFactory<>::Create(&S));return S;}
const TCHAR* Stats[]={TEXT("str"),TEXT("agi"),TEXT("vit"),TEXT("int"),TEXT("dex"),TEXT("luk")};
}
FString FDuelMagePractice::StrategyId(int32 I)
{const TCHAR* Names[]={TEXT("control"),TEXT("reserve"),TEXT("recovery"),TEXT("followup"),TEXT("combined")};return I>=0&&I<5?Names[I]:FString();}
FString FDuelMagePractice::Hint(int32 I)
{
    const TCHAR* Hints[]={TEXT("Original AI. No extra reserve or followup rules."),TEXT("Keep interrupt budget; reject stale casts. Less pressure is possible."),TEXT("Recover earlier in observed safe gaps. Safety is not guaranteed."),TEXT("Budget a main spell after burst. More pressure can mean more risk."),TEXT("All three rules. A cleaner burst does not guarantee a win.")};
    return I>=0&&I<5?Hints[I]:FString(TEXT("Unavailable strategy"));
}
bool FDuelMagePractice::Eligible(const FString& P,const FString& E,EDuelStyle S,const FString& Policy)
{return P==TEXT("magician")&&E==TEXT("magician")&&S==EDuelStyle::Aggressive&&Policy==TEXT("RH-UE-TACTICS-v1");}
TSharedPtr<const FDuelMagePractice> FDuelMagePractice::Load(const FString& Builds,const FString& StrategiesJson,const FDuelRuleBook& Rules,FString& Error)
{
    using namespace MagePracticeData;Error=TEXT("Mage practice source unavailable or invalid");const auto C=Parse(Builds);FString Version;
    const TSharedPtr<FJsonObject>* Custom=nullptr;const TArray<TSharedPtr<FJsonValue>> *Rows=nullptr,*Order=nullptr;
    if(!C||!C->TryGetStringField(TEXT("version"),Version)||Version!=TEXT("RH-UE-CUSTOM-COMPARE-v1")||!C->TryGetArrayField(TEXT("statsOrder"),Order)||Order->Num()!=6||!C->TryGetObjectField(TEXT("customBuilds"),Custom)||!(*Custom)->TryGetArrayField(TEXT("magician"),Rows))return {};
    for(int32 I=0;I<6;++I)if((*Order)[I]->Type!=EJson::String||(*Order)[I]->AsString()!=Stats[I])return {};
    auto R=MakeShared<FDuelMagePractice>();
    for(const TCHAR* Id:{TEXT("custom-a"),TEXT("custom-b")})
    {
        Obj Found;int32 Count=0;
        for(const auto& V:*Rows){if(V->Type!=EJson::Object)return {};const auto O=V->AsObject();FString Name;if(!O->TryGetStringField(TEXT("id"),Name))return {};if(Name==Id){Found=O;++Count;}}
        const TArray<TSharedPtr<FJsonValue>>* Values=nullptr;if(Count!=1||!Found->TryGetArrayField(TEXT("stats"),Values)||Values->Num()!=6)return {};
        auto Input=MakeShared<FJsonObject>(),S=MakeShared<FJsonObject>();Input->SetStringField(TEXT("job"),TEXT("magician"));
        for(int32 I=0;I<6;++I){if((*Values)[I]->Type!=EJson::Number)return {};S->SetNumberField(Stats[I],(*Values)[I]->AsNumber());}Input->SetObjectField(TEXT("stats"),S);
        const auto P=Rules.CreateProfile(Encode(Input),TEXT("player"),Error);if(!P)return {};
        const auto Ledger=Parse(P->SnapshotJson())->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("ledger"));
        if(Ledger->GetNumberField(TEXT("spent"))!=135||Ledger->GetNumberField(TEXT("budget"))!=139||Ledger->GetNumberField(TEXT("remaining"))!=4)return {};
        R->Profiles.Add(P);
    }
    R->Strategies.Add(nullptr); // control uses the original null-policy path
    for(int32 I=1;I<5;++I){const auto S=FDuelMageStrategy::Load(StrategiesJson,StrategyId(I),Error);if(!S)return {};R->Strategies.Add(S);}
    Error.Empty();return R;
}
TSharedPtr<const FDuelProfile> FDuelMagePractice::Profile(int32 I) const{return Profiles.IsValidIndex(I)?Profiles[I]:nullptr;}
TSharedPtr<const FDuelMageStrategy> FDuelMagePractice::Strategy(int32 I) const{return Strategies.IsValidIndex(I)?Strategies[I]:nullptr;}
