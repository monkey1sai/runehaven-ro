#include "DuelScene.h"
#include "ForestGame.h"
#include "Dom/JsonObject.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Serialization/JsonSerializer.h"

namespace StatEditorUI
{
struct FLayout
{
    double Scale;FVector2D Origin;
    explicit FLayout(FVector2D Size):Scale(FMath::Min(Size.X/1280.0,Size.Y/720.0)),Origin(Size.X/Scale*.5-450,Size.Y/Scale*.5-180){}
    FBox2D Box(double X,double Y,double W,double H) const{return FBox2D(Origin+FVector2D(X,Y),Origin+FVector2D(X+W,Y+H));}
    FBox2D Step(int32 I,int32 Delta) const{return Box(Delta<0?180:232,110+I*40,42,30);}
    FBox2D Apply() const{return Box(24,402,190,32);}
    FBox2D Cancel() const{return Box(230,402,190,32);}
};
TSharedPtr<FJsonObject> Parse(const FString& S){TSharedPtr<FJsonObject> O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
}
bool UDuelSceneComponent::OpenStatEditor()
{
    if(!PC||PC->IsPaused()||IsRunning()||ExerciseMode>0||IsEditingStats())
    {Status=TEXT("Custom stats require Free training between rounds");return false;}
    const auto Seed=CustomProfile?CustomProfile:BuildBook?BuildBook->Profile(PlayerJob,Preset):nullptr;
    FString Error;StatDraft=FDuelStatDraft::Begin(ProfileRules,Seed,Error);
    if(!StatDraft){Status=TEXT("Custom stats unavailable: ")+Error;return false;}
    PC->ClearCombatInput();bShowSummary=false;Status=TEXT("Draft only - Apply to use, Cancel to keep previous build");return true;
}
bool UDuelSceneComponent::AdjustStat(int32 Index,int32 Delta)
{
    if(!PC||PC->IsPaused()||!IsEditingStats()||IsRunning()||ExerciseMode>0)return false;
    FString Error;const bool OK=StatDraft->Adjust(Index,Delta,Error);Status=OK?TEXT("Draft updated - Apply to use these stats"):Error;return OK;
}
bool UDuelSceneComponent::ApplyStats()
{
    if(!PC||PC->IsPaused()||!IsEditingStats()||IsRunning()||ExerciseMode>0)return false;
    CustomProfile=StatDraft->Profile();StatDraft.Reset();Status=TEXT("CUSTOM applied - memory only; F3 to start");return true;
}
bool UDuelSceneComponent::CancelStats()
{
    if(!PC||PC->IsPaused()||!IsEditingStats())return false;
    StatDraft.Reset();Status=TEXT("Draft cancelled - previous build unchanged");return true;
}
bool UDuelSceneComponent::StatEditorClick(FVector2D Screen,FVector2D Size)
{
    if(!IsEditingStats())return false;
    if(!PC||PC->IsPaused()||Size.X<=0||Size.Y<=0)return true;
    const StatEditorUI::FLayout L(Size);const auto P=Screen/L.Scale;
    for(int32 I=0;I<6;++I)for(const int32 Delta:{-1,1})if(L.Step(I,Delta).IsInsideOrOn(P)){AdjustStat(I,Delta);return true;}
    if(L.Apply().IsInsideOrOn(P))ApplyStats();else if(L.Cancel().IsInsideOrOn(P))CancelStats();
    return true; // Modal owns every screen point, including blank world / other HUDs.
}
void UDuelSceneComponent::DrawStatEditor(AForestHUD& HUD)
{
    if(!StatDraft||!HUD.GameCanvas())return;
    const StatEditorUI::FLayout L(FVector2D(HUD.GameCanvas()->SizeX,HUD.GameCanvas()->SizeY));const auto O=L.Origin;const double S=L.Scale;
    const FLinearColor Gold(.98f,.84f,.44f),Mint(.35f,.94f,.8f),Muted(.63f,.74f,.76f);
    auto Rect=[&](FBox2D B,FLinearColor Color){HUD.DrawRect(Color,B.Min.X*S,B.Min.Y*S,B.GetSize().X*S,B.GetSize().Y*S);};
    auto Text=[&](const FString& T,double X,double Y,FLinearColor Color,double Size=.78){HUD.DrawText(T,Color,(O.X+X)*S,(O.Y+Y)*S,GEngine->GetMediumFont(),S*Size);};
    const auto P=StatEditorUI::Parse(StatDraftSnapshot()),Profile=P->GetObjectField(TEXT("profile")),Stats=Profile->GetObjectField(TEXT("stats")),Ledger=Profile->GetObjectField(TEXT("ledger")),Q=Profile->GetObjectField(TEXT("quantities")),Traits=P->GetObjectField(TEXT("traits"));
    Rect(L.Box(0,0,900,466),FLinearColor(.012f,.035f,.045f,.98f));
    Text(TEXT("CUSTOM STAT DRAFT"),24,16,Gold,1.05);
    Text(TEXT("Base 20 / Job 10 | ")+PlayerJob+TEXT(" | memory only"),24,46,Mint);
    Text(FString::Printf(TEXT("Spent %.0f / %.0f   Remaining %.0f"),Ledger->GetNumberField(TEXT("spent")),Ledger->GetNumberField(TEXT("budget")),Ledger->GetNumberField(TEXT("remaining"))),24,72,Gold,.88);
    const TCHAR* Names[]={TEXT("str"),TEXT("agi"),TEXT("vit"),TEXT("int"),TEXT("dex"),TEXT("luk")};
    const TCHAR* Notes[]={TEXT("Physical power"),TEXT("Basic speed / dodge"),TEXT("Health / mitigation"),TEXT("Magic / mana"),TEXT("Casting / accuracy"),TEXT("Critical / avoidance")};
    for(int32 I=0;I<6;++I)
    {
        const double Y=116+I*40;Text(FString(Names[I]).ToUpper(),24,Y,Mint);Text(FString::Printf(TEXT("%.0f"),Stats->GetNumberField(Names[I])),120,Y,FLinearColor::White);
        for(const int32 Delta:{-1,1}){FString Error;const bool Enabled=StatDraft->Candidate(I,Delta,Error).IsValid();const auto B=L.Step(I,Delta);Rect(B,Enabled?FLinearColor(.1f,.26f,.25f):FLinearColor(.05f,.08f,.09f));Text(Delta<0?TEXT("-"):TEXT("+"),B.Min.X-O.X+16,B.Min.Y-O.Y+3,Enabled?Gold:Muted,.9);}
        Text(Notes[I],330,Y,Muted,.72);
    }
    Text(FString::Printf(TEXT("Issued HP %.0f | resource %.0f | basic %.0fms"),Q->GetNumberField(TEXT("health")),P->GetNumberField(TEXT("resourceMax")),Traits->GetNumberField(TEXT("attackMs"))),330,76,Mint,.72);
    Text(FString::Printf(TEXT("Physical %.0f / magic %.0f | mitigation %.1f%% / %.1f%%"),Q->GetNumberField(TEXT("physical")),Q->GetNumberField(TEXT("magical")),Traits->GetNumberField(TEXT("physicalReductionBp"))/100,Traits->GetNumberField(TEXT("magicalReductionBp"))/100),330,96,Muted,.65);
    double Y=355;
    FString Main;
    for(const auto& V:P->GetArrayField(TEXT("skills")))
    {const auto K=V->AsObject();const auto Key=K->GetStringField(TEXT("key"));if(Key!=TEXT("break")&&Key!=TEXT("frost")&&Key!=TEXT("fire")&&Key!=TEXT("recover"))continue;
     double Damage=0;for(const auto& E:K->GetArrayField(TEXT("effects")))if(E->AsObject()->GetStringField(TEXT("type"))==TEXT("damage"))Damage+=E->AsObject()->GetNumberField(TEXT("amount"));
     Main+=FString::Printf(TEXT("%s %.0fms / %.0f cost%s  "),*Key,K->GetNumberField(TEXT("castMs")),K->GetNumberField(TEXT("cost")),Key==TEXT("recover")?TEXT(""):*FString::Printf(TEXT(" / %.0f dmg"),Damage));}
    Text(Main.Left(110),24,Y,FLinearColor::White,.66);Text(Main.Mid(110),24,Y+18,FLinearColor::White,.66);
    Text(TEXT("Job bonuses included above. Damage before target / buffs; avoidance depends on opponent."),24,384,Muted,.63);
    for(const bool Apply:{true,false}){const auto B=Apply?L.Apply():L.Cancel();Rect(B,Apply?FLinearColor(.12f,.36f,.32f):FLinearColor(.08f,.14f,.16f));Text(Apply?TEXT("Apply CUSTOM"):TEXT("Cancel / C"),B.Min.X-O.X+18,B.Min.Y-O.Y+5,Gold);}
    Text(Status.Left(116),24,442,Gold,.67);
}
