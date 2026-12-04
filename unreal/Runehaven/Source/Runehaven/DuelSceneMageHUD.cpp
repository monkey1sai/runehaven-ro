#include "DuelScene.h"
#include "ForestGame.h"
#include "RunehavenHudLanguage.h"
#include "Dom/JsonObject.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Serialization/JsonSerializer.h"

void UDuelSceneComponent::DrawMagePractice(AForestHUD& H)
{
    const float S=FMath::Min(H.GameCanvas()->SizeX/1280.f,H.GameCanvas()->SizeY/720.f);
    const FLinearColor Mint(.35f,.94f,.8f),Gold(.98f,.84f,.44f),Muted(.63f,.74f,.76f);
    auto T=[&](const FString& V,double X,double Y,FLinearColor C,double Scale){FRunehavenHudLanguage::Draw(H,V,C,X*S,Y*S,S*Scale);};
    H.DrawRect(FLinearColor(.015f,.04f,.045f,.95f),24*S,152*S,516*S,94*S);
    T(bMagePractice?TEXT("M  MAGE DUEL  /  leave for Free training"):TEXT("M  Choose mage duel / mixed builds + tactical partner"),36,158,Gold,.8);
    if(!bMagePractice){T(TEXT("Manual play / 5 opponent policies / key exchanges after the round"),36,189,Muted,.68);return;}
    H.DrawRect(MageMixed==0?FLinearColor(.15f,.4f,.33f):FLinearColor(.08f,.2f,.2f),36*S,179*S,130*S,27*S);
    H.DrawRect(MageMixed==1?FLinearColor(.15f,.4f,.33f):FLinearColor(.08f,.2f,.2f),177*S,179*S,110*S,27*S);
    T(TEXT("B  Mixed A"),44,183,MageMixed==0?Gold:Muted,.78);T(TEXT("Mixed B"),187,183,MageMixed==1?Gold:Muted,.78);
    T(TEXT("G  ")+FDuelMagePractice::StrategyId(MagePolicy),304,183,Mint,.8);
    T(FDuelMagePractice::Hint(MagePolicy),36,211,Mint,.62);
    T(TEXT("Only your build changes. Partner = INT 40 / Aggressive Classic."),36,228,Muted,.62);
}
void UDuelSceneComponent::DrawRoundNotes(AForestHUD& H)
{
    const float S=FMath::Min(H.GameCanvas()->SizeX/1280.f,H.GameCanvas()->SizeY/720.f);
    const float X=H.GameCanvas()->SizeX/S*.5f-450,Y=H.GameCanvas()->SizeY/S*.5f-100;
    const FLinearColor Mint(.35f,.94f,.8f),Gold(.98f,.84f,.44f),Muted(.63f,.74f,.76f);
    auto T=[&](const FString& V,double A,double B,FLinearColor C,double Scale){FRunehavenHudLanguage::Draw(H,V,C,(X+A)*S,(Y+B)*S,S*Scale);};
    H.DrawRect(FLinearColor(.015f,.04f,.045f,.96f),X*S,Y*S,900*S,340*S);
    T(TEXT("KEY EXCHANGES / OBSERVED EVENTS"),22,16,Gold,1.05);
    T(TEXT("Chronological observations; hidden enemy events omitted. No causal verdict or ranking."),22,46,Muted,.69);
    T(TEXT("Burst expiry excluded. F1 closes notes before changing mage setup."),22,67,Mint,.69);
    H.DrawRect(FLinearColor(.08f,.2f,.2f),(X+18)*S,(Y+94)*S,208*S,36*S);T(TEXT("G  Resource totals"),28,103,Mint,.85);
    H.DrawRect(FLinearColor(.12f,.36f,.32f),(X+666)*S,(Y+94)*S,208*S,36*S);T(TEXT("F3  Replay same setup"),676,103,Gold,.78);
    for(int32 I=0;I<CompletedNotes.Num();++I)
    {
        TSharedPtr<FJsonObject> R;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(CompletedNotes[I]),R);if(!R)continue;
        const auto C=R->GetObjectField(TEXT("context")),M=R->GetObjectField(TEXT("metrics"));const float A=22+I*438;
        auto V=[&](const TCHAR* K){const auto F=M->TryGetField(K);return F&&F->Type==EJson::Number?FString::Printf(TEXT("%.0f"),F->AsNumber()):FString(TEXT("UNKNOWN"));};
        FString Strategy,Mixed;C->TryGetStringField(TEXT("mageStrategy"),Strategy);C->TryGetStringField(TEXT("mixed"),Mixed);
        T((Strategy.IsEmpty()?TEXT("Free / ")+C->GetStringField(TEXT("playerJob"))+TEXT(" / ")+C->GetStringField(TEXT("build")):Strategy+TEXT(" / ")+Mixed)+TEXT(" / ")+R->GetStringField(TEXT("outcome")),A,140,Gold,.72);
        T(TEXT("Interrupt ")+V(TEXT("interrupts"))+TEXT(" / empty ")+V(TEXT("emptyInterrupts")),A,162,Mint,.68);
        T(TEXT("Recovery completed ")+V(TEXT("recoveries"))+TEXT(" / cancelled ")+V(TEXT("recoveryCancelled")),A,181,Mint,.65);
        T(TEXT("Burst main launches ")+V(TEXT("burstMainLaunches"))+TEXT(" / unfilled ")+V(TEXT("unfilledBursts")),A,200,Mint,.65);
        const auto& Events=R->GetArrayField(TEXT("events"));int32 Row=0;
        for(int32 J=FMath::Max(0,Events.Num()-5);J<Events.Num();++J)
        {const auto E=Events[J]->AsObject();const FString Actor=E->GetStringField(TEXT("actor"))==TEXT("player")?TEXT("You"):TEXT("Partner");
         FString Detail;E->TryGetStringField(TEXT("detail"),Detail);T(FString::Printf(TEXT("%.2fs  %s %s %s %s"),E->GetNumberField(TEXT("at"))/1000,*Actor,*E->GetStringField(TEXT("key")),*E->GetStringField(TEXT("kind")),*Detail),A,223+Row++*17,Muted,.65);}
        if(Events.IsEmpty())T(TEXT("No retained exchanges observed."),A,223,Muted,.65);
        T(R->GetBoolField(TEXT("valid"))?TEXT("Memory only / last 5 observed events shown"):TEXT("Incomplete observation / totals UNKNOWN"),A,314,Muted,.6);
    }
}
