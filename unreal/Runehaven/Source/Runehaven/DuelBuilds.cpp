#include "DuelBuilds.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonSerializer.h"

namespace BuildData
{
using Obj=TSharedPtr<FJsonObject>;
Obj Parse(const FString& S){Obj O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
FString Encode(const Obj& O){FString S;FJsonSerializer::Serialize(O.ToSharedRef(),TJsonWriterFactory<>::Create(&S));return S;}
bool Text(const Obj& O,const TCHAR* Key,int32 Max,FString& Out)
{return O&&O->TryGetStringField(Key,Out)&&!Out.IsEmpty()&&Out.Len()<=Max&&!Out.Contains(TEXT("\n"))&&!Out.Contains(TEXT("\r"));}
bool Array(const Obj& O,const TCHAR* Key,int32 Count,const TArray<TSharedPtr<FJsonValue>>*& Out)
{return O&&O->TryGetArrayField(Key,Out)&&Out->Num()==Count;}
const TCHAR* Stats[]={TEXT("str"),TEXT("agi"),TEXT("vit"),TEXT("int"),TEXT("dex"),TEXT("luk")};
const TCHAR* Ids[]={TEXT("str"),TEXT("agi"),TEXT("vit"),TEXT("int"),TEXT("dex"),TEXT("luk"),TEXT("str-agi-dex"),TEXT("vit-int-dex"),TEXT("agi-vit-luk")};
}

TSharedPtr<const FDuelBuildBook> FDuelBuildBook::Load(const FString& Templates,const FString& Metadata,const FDuelRuleBook& Rules,FString& Error)
{
    using namespace BuildData;
    Error=TEXT("Build templates or metadata invalid");const auto T=Parse(Templates),M=Parse(Metadata);FString V;
    const TArray<TSharedPtr<FJsonValue>> *Order=nullptr,*Focus=nullptr,*Mixed=nullptr,*Rows=nullptr;
    if(!Text(T,TEXT("version"),40,V)||V!=TEXT("RH-UE-COMPARE-v1")||!Text(M,TEXT("version"),40,V)||V!=TEXT("RH-UE-BUILDS-v1")
        ||M->Values.Num()!=2||!Array(T,TEXT("statsOrder"),6,Order)||!Array(T,TEXT("concentrated"),6,Focus)||!Array(T,TEXT("mixed"),3,Mixed)||!Array(M,TEXT("builds"),9,Rows))return {};
    for(int32 I=0;I<6;++I)if((*Order)[I]->Type!=EJson::String||(*Order)[I]->AsString()!=Stats[I])return {};
    auto Result=MakeShared<FDuelBuildBook>();
    for(int32 I=0;I<9;++I)
    {
        const auto TV=I<6?(*Focus)[I]:(*Mixed)[I-6],MV=(*Rows)[I];
        if(TV->Type!=EJson::Object||MV->Type!=EJson::Object)return {};
        const auto Template=TV->AsObject(),Row=MV->AsObject();FDuelBuildDefinition D;FString Id;
        const TArray<TSharedPtr<FJsonValue>>* Values=nullptr;
        if(Template->Values.Num()!=2||Row->Values.Num()!=3||!Text(Template,TEXT("id"),30,D.Id)||D.Id!=Ids[I]
            ||!Text(Row,TEXT("id"),30,Id)||Id!=D.Id||!Text(Row,TEXT("label"),24,D.Label)||!Text(Row,TEXT("note"),110,D.Note)||!Array(Template,TEXT("stats"),6,Values))return {};
        auto InputStats=MakeShared<FJsonObject>();
        for(int32 S=0;S<6;++S)
        {
            if((*Values)[S]->Type!=EJson::Number)return {};
            const double N=(*Values)[S]->AsNumber();if(!FMath::IsFinite(N)||N<1||N>99||FMath::FloorToDouble(N)!=N)return {};
            if(I<6&&N!=(I==S?40:1))return {};
            D.Stats.Add(int32(N));InputStats->SetNumberField(Stats[S],N);
        }
        for(const auto* Job:{TEXT("swordsman"),TEXT("magician")})
        {
            auto Input=MakeShared<FJsonObject>();Input->SetStringField(TEXT("job"),Job);Input->SetObjectField(TEXT("stats"),InputStats);
            FString RuleError;const auto P=Rules.CreateProfile(Encode(Input),TEXT("player"),RuleError);if(!P){Error=TEXT("Build issuance rejected: ")+RuleError;return {};}
            const auto View=Parse(P->SnapshotJson()),Ledger=View->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("ledger"));
            if(Ledger->GetNumberField(TEXT("spent"))!=135||Ledger->GetNumberField(TEXT("budget"))!=139||Ledger->GetNumberField(TEXT("remaining"))!=4)return {};
            Result->Issued.FindOrAdd(Job).Add(P);
        }
        Result->Builds.Add(MoveTemp(D));
    }
    Error.Empty();return Result;
}

TSharedPtr<const FDuelProfile> FDuelBuildBook::Profile(const FString& Job,int32 Index) const
{const auto* Profiles=Issued.Find(Job);return Profiles&&Profiles->IsValidIndex(Index)?(*Profiles)[Index]:nullptr;}
