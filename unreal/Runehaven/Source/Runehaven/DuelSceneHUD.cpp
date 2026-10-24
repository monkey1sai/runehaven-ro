#include "DuelScene.h"
#include "ForestGame.h"
#include "Dom/JsonObject.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"

namespace DuelLayout
{
struct FLayout
{
    double Scale,Width,Height;
    explicit FLayout(FVector2D Size):Scale(FMath::Min(Size.X/1280.0,Size.Y/720.0)),Width(Size.X/Scale),Height(Size.Y/Scale){}
    FBox2D Header() const{return FBox2D(FVector2D(24,24),FVector2D(540,142));}
    FBox2D Prepare() const{return FBox2D(FVector2D(Width*.5-310,Height*.5-100),FVector2D(Width*.5+310,Height*.5+110));}
    FBox2D Button(int32 Index) const{const auto O=Prepare().Min;return FBox2D(O+FVector2D(18+Index*148,152),O+FVector2D(158+Index*148,190));}
    FBox2D Slot(int32 Index,int32 Count) const{const double X=(Width-Count*88)*.5+Index*88;return FBox2D(FVector2D(X,Height-88),FVector2D(X+82,Height-24));}
    FBox2D Player() const{return FBox2D(FVector2D(24,180),FVector2D(330,282));}
    FBox2D Enemy() const{return FBox2D(FVector2D(Width-330,24),FVector2D(Width-24,140));}
    FBox2D Status() const{return FBox2D(FVector2D(24,Height-185),FVector2D(Width-24,Height-94));}
    FBox2D Exercise() const{return FBox2D(FVector2D(Width-490,160),FVector2D(Width-24,246));}
};
}

bool UDuelSceneComponent::HudClick(FVector2D Screen,FVector2D Size)
{
    if(Size.X<=0||Size.Y<=0)return false;const DuelLayout::FLayout L(Size);const auto P=Screen/L.Scale;
    if(L.Exercise().IsInsideOrOn(P)){HandleKey(EKeys::F12);return true;}
    if(!IsRunning()&&L.Prepare().IsInsideOrOn(P))
    {
        const FKey Keys[]={EKeys::F4,EKeys::F5,EKeys::F7,EKeys::F3};
        if(P.Y>=L.Prepare().Min.Y+104&&P.Y<=L.Prepare().Min.Y+140){HandleKey(EKeys::F9);return true;}
        for(int32 I=0;I<4;++I)if(L.Button(I).IsInsideOrOn(P))HandleKey(Keys[I]);return true;
    }
    if(IsRunning())for(int32 I=0;I<OrderedPlayerSkills.Num();++I)if(L.Slot(I,OrderedPlayerSkills.Num()).IsInsideOrOn(P))
    {
        ++ReceivedInputs;const FString Hotkey=OrderedPlayerSkills[I]->GetStringField(TEXT("hotkey"));
        if(Hotkey==TEXT("t"))HandleKey(EKeys::T);else UseHotkey(Hotkey);return true;
    }
    return L.Header().IsInsideOrOn(P)||L.Player().IsInsideOrOn(P)||L.Enemy().IsInsideOrOn(P)||L.Status().IsInsideOrOn(P)
        ||(IsRunning()&&P.Y>=L.Height-90);
}
bool UDuelSceneComponent::HandleClick(FVector2D Screen)
{
    if(!PC)return false;
    if(PC->IsPaused()||PC->IsOrbiting())return true;
    int32 W,H;PC->GetViewportSize(W,H);
    if(!FMath::IsFinite(Screen.X)||!FMath::IsFinite(Screen.Y)||Screen.X<0||Screen.Y<0||Screen.X>=W||Screen.Y>=H)return true;
    if(HudClick(Screen,FVector2D(W,H)))return true;
    if(IsRunning()&&Enemy)
    {
        Refresh();FHitResult Hit;
        if(PC->GetHitResultAtScreenPosition(Screen,ECC_Visibility,false,Hit)&&Hit.GetActor()==Enemy)
        {
            if(bEnemyVisible){Selected=TEXT("enemy");Session->SetTarget(TEXT("player"),Selected);Status=TEXT("Training partner selected");++ReceivedInputs;}
            return true;
        }
    }
    return false;
}

void UDuelSceneComponent::Draw(AForestHUD& HUD)
{
    if(!HUD.GameCanvas()||!PC)return;
    const DuelLayout::FLayout L(FVector2D(HUD.GameCanvas()->SizeX,HUD.GameCanvas()->SizeY));const float S=L.Scale;
    const FLinearColor Panel(.015f,.04f,.045f,.91f),Gold(.98f,.84f,.44f),Mint(.35f,.94f,.8f),Muted(.63f,.74f,.76f);
    auto Rect=[&](FBox2D B,FLinearColor Color){HUD.DrawRect(Color,B.Min.X*S,B.Min.Y*S,B.GetSize().X*S,B.GetSize().Y*S);};
    auto Text=[&](const FString& T,double X,double Y,FLinearColor Color=FLinearColor::White,double Size=1)
    {HUD.DrawText(T,Color,X*S,Y*S,GEngine->GetMediumFont(),S*Size);};
    auto Bar=[&](double X,double Y,double Width,double Ratio,FLinearColor Color)
    {Rect(FBox2D(FVector2D(X,Y),FVector2D(X+Width,Y+10)),FLinearColor(.1f,.15f,.17f));Rect(FBox2D(FVector2D(X,Y),FVector2D(X+Width*FMath::Clamp(Ratio,0.0,1.0),Y+10)),Color);};
    Rect(L.Header(),Panel);Text(TEXT("RUNEHAVEN  /  FOREST TRAINING"),40,36,Gold);
    Text(TEXT("WASD / ground click: move    Right drag: orbit"),40,58,Muted,.82);
    Text(TEXT("Wheel: zoom    Home: reset    Esc / Enter: pause"),40,78,Muted,.82);
    Text(TEXT("Tab / click: select    X: cancel    T: auto attack"),40,98,Muted,.82);
    Text(FString::Printf(TEXT("F6: drill %s   F10: AI %s   F8: end   F2: flow"),bDrill?TEXT("ON"):TEXT("OFF"),bTactical?TEXT("ON"):TEXT("OFF")),40,118,Mint,.82);
    const auto Practice=L.Exercise();Rect(Practice,Panel);
    Text(TEXT("F12  ")+ExerciseName(),Practice.Min.X+12,Practice.Min.Y+10,Gold,.86);
    const FString Hint=ExerciseHint();
    Text(Hint.Left(64),Practice.Min.X+12,Practice.Min.Y+35,Mint,.72);
    Text(Hint.Mid(64,64),Practice.Min.X+12,Practice.Min.Y+53,Mint,.72);
    if(ExerciseMode>0&&IsRunning())Text(FString::Printf(TEXT("Fixed INT mage / stationary partner | %.1fs left"),FMath::Max(0.0,(Exercise.Limit()-Clock())/1000.0)),Practice.Min.X+12,Practice.Min.Y+70,Muted,.62);
    if(!IsRunning())
    {
        const auto R=L.Prepare();Rect(R,Panel);Text(Phase==TEXT("ready")?TEXT("PREPARE YOUR TRAINING"):TEXT("ROUND FINISHED"),R.Min.X+22,R.Min.Y+18,Gold,1.12);
        const TCHAR* Stats[]={TEXT("STR"),TEXT("AGI"),TEXT("VIT"),TEXT("INT"),TEXT("DEX"),TEXT("LUK")};
        Text(TEXT("You: ")+PlayerJob+TEXT("    Partner: ")+EnemyJob,R.Min.X+22,R.Min.Y+55);
        Text(FString::Printf(TEXT("%s 40 / other stats 1    135 points    %d seconds"),Stats[Preset],ExerciseMode?45:120),R.Min.X+22,R.Min.Y+83,Mint,.86);
        Text(ExerciseMode?FString(TEXT("Fixed exercise setup / stationary partner / F12 to change")):TEXT("F9: AI ")+FDuelTactics::Name(AIStyle)+TEXT(" | F11: ")+(bPressureExperiment?TEXT("Escape v4 EXP"):TEXT("Classic")),R.Min.X+22,R.Min.Y+112,Gold,.78);
        const TCHAR* Labels[]={TEXT("F4  Your class"),TEXT("F5  Partner"),TEXT("F7  Stat build"),TEXT("F3  Start")};
        for(int32 I=0;I<4;++I){const auto B=L.Button(I);const bool Locked=ExerciseMode&&I<3;Rect(B,I==3?FLinearColor(.12f,.36f,.32f):FLinearColor(.08f,.14f,.16f));Text(Locked?TEXT("Fixed setup"):Labels[I],B.Min.X+10,B.Min.Y+9,Locked?Muted:I==3?Gold:FLinearColor::White,.85);}
    }
    else
    {
        const auto P=PublicPlayer(),E=PublicEnemy();
        if(P)
        {
            Rect(L.Player(),Panel);Text(TEXT("YOU / ")+PlayerJob,40,191,Mint,.85);
            const double MaxHP=PlayerProfile->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("quantities"))->GetNumberField(TEXT("health")),MaxResource=PlayerProfile->GetNumberField(TEXT("resourceMax"));
            Bar(40,218,274,P->GetNumberField(TEXT("health"))/MaxHP,Mint);
            Text(FString::Printf(TEXT("HP %.0f / %.0f"),P->GetNumberField(TEXT("health")),MaxHP),40,232,FLinearColor::White,.75);
            Bar(40,256,274,MaxResource>0?P->GetNumberField(TEXT("resource"))/MaxResource:0,FLinearColor(.32f,.65f,1));
            Text(FString::Printf(TEXT("Resource %.0f / %.0f"),P->GetNumberField(TEXT("resource")),MaxResource),40,270,Muted,.68);
        }
        Rect(L.Enemy(),Panel);Text(Selected.IsEmpty()?TEXT("NO TARGET"):TEXT("PARTNER / ")+EnemyJob,L.Width-314,36,Gold,.85);
        if(!Selected.IsEmpty()&&E)
        {
            const double HP=E->GetNumberField(TEXT("healthRatio"));Bar(L.Width-314,64,274,HP,FLinearColor(1,.47f,.29f));
            Text(FString::Printf(TEXT("HP %.0f%%"),HP*100),L.Width-314,81,Muted,.8);
            const auto Cast=E->TryGetField(TEXT("cast"));
            if(Cast&&!Cast->IsNull())
            {const auto C=Cast->AsObject();Bar(L.Width-314,119,274,(Clock()-C->GetNumberField(TEXT("startedAt")))/(C->GetNumberField(TEXT("endsAt"))-C->GetNumberField(TEXT("startedAt"))),Gold);Text(TEXT("Casting - interrupt window"),L.Width-314,99,Gold,.72);}
        }
        else Text(Selected.IsEmpty()?TEXT("Tab or click a visible partner"):TEXT("Out of sight / range"),L.Width-314,76,Muted,.78);
        if(P)
        {
            const auto Cast=P->TryGetField(TEXT("cast"));if(Cast&&!Cast->IsNull())
            {const auto C=Cast->AsObject();const double End=C->GetNumberField(TEXT("endsAt")),Start=C->GetNumberField(TEXT("startedAt"));Bar(L.Width*.5-180,L.Height-216,360,(Clock()-Start)/(End-Start),Gold);Text(FString::Printf(TEXT("CASTING  %.2fs   [X cancel]"),(End-Clock())/1000),L.Width*.5-160,L.Height-242,Gold,.9);}
        }
        for(int32 I=0;I<OrderedPlayerSkills.Num();++I)
        {
            const auto& Skill=OrderedPlayerSkills[I];const FString K=Skill->GetStringField(TEXT("key"));const double CD=SkillReadyIn(Skill);const auto B=L.Slot(I,OrderedPlayerSkills.Num());
            const auto Reason=SkillBlockReason(K);
            Rect(B,!Reason.IsEmpty()?FLinearColor(.07f,.1f,.12f,.97f):FLinearColor(.06f,.22f,.24f,.97f));
            Text(Skill->GetStringField(TEXT("hotkey")).ToUpper(),B.Min.X+8,B.Min.Y+6,Gold,.8);
            Text(SkillLabel(K),B.Min.X+8,B.Min.Y+25,FLinearColor::White,.75);
            FString Label=SkillStatusLabel(Reason);
            if((Reason==TEXT("cooldown")||Reason==TEXT("gcd")||Reason==TEXT("category-cooldown"))&&CD>0)Label=FString::Printf(TEXT("%.1fs"),CD/1000);
            if(K==TEXT("basic"))Text(bAutoAttack?TEXT("ON"):TEXT("OFF"),B.Max.X-28,B.Min.Y+6,Mint,.65);
            Text(Label,B.Min.X+6,B.Min.Y+44,Reason.IsEmpty()?Mint:Muted,.62);
        }
        if(bEnemyVisible&&!Selected.IsEmpty()&&Enemy)
        {
            FVector2D Point;if(PC->ProjectWorldLocationToScreen(Enemy->GetActorLocation()-FVector(0,0,80),Point))
                for(int32 I=0;I<32;++I){const double A=2*PI*I/32,B=2*PI*(I+1)/32;HUD.DrawLine(Point.X+32*S*FMath::Cos(A),Point.Y+12*S*FMath::Sin(A),Point.X+32*S*FMath::Cos(B),Point.Y+12*S*FMath::Sin(B),Gold,2*S);}
        }
        auto Auras=[&](const TSharedPtr<FJsonObject>& Actor,const AActor* Model)
        {
            if(!Actor||!Model)return;
            FVector2D Point;if(!PC->ProjectWorldLocationToScreen(Model->GetActorLocation()-FVector(0,0,80),Point))return;
            int32 Ring=0;
            for(const auto& Value:Actor->GetArrayField(TEXT("auras")))
            {
                const auto Aura=Value->AsObject();const FString Kind=Aura->GetStringField(TEXT("kind"));
                const FLinearColor Color=Kind==TEXT("defense")?FLinearColor(.25f,.65f,1):Kind==TEXT("attack")?FLinearColor(1,.35f,.12f):FLinearColor(.85f,.4f,1);
                const double Radius=(40+Ring*8)*S;
                for(int32 I=0;I<32;++I){const double A=2*PI*I/32,B=2*PI*(I+1)/32;HUD.DrawLine(Point.X+Radius*FMath::Cos(A),Point.Y+Radius*.4*FMath::Sin(A),Point.X+Radius*FMath::Cos(B),Point.Y+Radius*.4*FMath::Sin(B),Color,3*S);}
                const FString Label=Kind==TEXT("defense")?TEXT("GUARD"):Kind==TEXT("attack")?TEXT("BURST"):TEXT("CONTROL");
                Text(FString::Printf(TEXT("%s %.1fs"),*Label,FMath::Max(0.0,Aura->GetNumberField(TEXT("expiresAt"))-Clock())/1000),Point.X/S-40,Point.Y/S+22+Ring*18,Color,.75);
                ++Ring;
            }
        };
        Auras(P,PC->GetPawn());if(bEnemyVisible)Auras(E,Enemy);
    }
    Rect(L.Status(),Panel);Text(Status,40,L.Height-174,Gold,.85);
    if(Exercise.Finished())
    {const auto& Lines=Exercise.Recent();Text(FString::Printf(TEXT("Result at %.2fs | F3 replay / F12 choose exercise"),Exercise.CompletedAt()/1000.0),40,L.Height-147,Mint,.76);if(Lines.Num()>1)Text(Lines[Lines.Num()-2],40,L.Height-123,Muted,.72);}
    else
    {if(FeedbackAge<3)Text(Feedback,40,L.Height-147,Mint,.8);
     Text(FString::Printf(TEXT("%s   %.1f / %ds   %s   |   AI: %s / %s"),*Phase,Clock()/1000.0,ExerciseMode?45:120,*PC->GetMoveStatus(),bTactical?*FDuelTactics::Name(AIStyle):TEXT("OFF"),bPressureExperiment?TEXT("Escape v4 EXP"):TEXT("Classic")),40,L.Height-119,Muted,.72);}
    if(PC->IsClickMoving())
    {FVector2D Point;if(PC->ProjectWorldLocationToScreen(PC->GetMoveDestination()+FVector(0,0,5),Point)){HUD.DrawLine(Point.X-10,Point.Y,Point.X+10,Point.Y,Mint,2);HUD.DrawLine(Point.X,Point.Y-10,Point.X,Point.Y+10,Mint,2);}}
    if(PC->IsPaused())
    {const double X=L.Width*.5-210,Y=L.Height*.5-55;Rect(FBox2D(FVector2D(X,Y),FVector2D(X+420,Y+110)),Panel);Text(TEXT("PAUSED"),X+155,Y+18,Gold,1.25);Text(TEXT("Enter or Esc to continue"),X+80,Y+65);}
}
