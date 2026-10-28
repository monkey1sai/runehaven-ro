#include "DuelScene.h"
#include "ForestGame.h"
#include "Dom/JsonObject.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Serialization/JsonSerializer.h"

namespace DuelLayout
{
struct FLayout
{
    double Scale,Width,Height;
    explicit FLayout(FVector2D Size):Scale(FMath::Min(Size.X/1280.0,Size.Y/720.0)),Width(Size.X/Scale),Height(Size.Y/Scale){}
    FBox2D Header() const{return FBox2D(FVector2D(24,24),FVector2D(540,142));}
    FBox2D Prepare() const{return FBox2D(FVector2D(Width*.5-450,Height*.5-100),FVector2D(Width*.5+450,Height*.5+240));}
    FBox2D Summary() const{const auto O=Prepare().Min;return FBox2D(O+FVector2D(600,8),O+FVector2D(880,38));}
    FBox2D Custom() const{const auto O=Prepare().Min;return FBox2D(O+FVector2D(600,44),O+FVector2D(880,74));}
    FBox2D Button(int32 Index) const{const auto O=Prepare().Min;return FBox2D(O+FVector2D(18+Index*216,94),O+FVector2D(226+Index*216,130));}
    FBox2D Build(int32 Index) const{const auto O=Prepare().Min;return FBox2D(O+FVector2D(18+Index*96,138),O+FVector2D(108+Index*96,166));}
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
    if(StatEditorClick(Screen,Size))return true;
    if(!IsRunning()&&!IsEditingStats()&&!bShowSummary&&ExerciseMode==0&&FBox2D(FVector2D(24,152),FVector2D(540,246)).IsInsideOrOn(P))
    {
        if(P.Y<178)HandleKey(EKeys::M);
        else if(bMagePractice&&P.Y<208){if(P.X<175)SelectMageMixed(0);else if(P.X<295)SelectMageMixed(1);else HandleKey(EKeys::G);}
        return true;
    }
    if(L.Exercise().IsInsideOrOn(P)){HandleKey(EKeys::F12);return true;}
    if(!IsRunning()&&L.Prepare().IsInsideOrOn(P))
    {
        if(ExerciseMode==0&&L.Summary().IsInsideOrOn(P)){HandleKey(EKeys::F1);return true;}
        if(bShowSummary&&ExerciseMode==0){if(L.Button(3).IsInsideOrOn(P))HandleKey(EKeys::F3);else if(L.Button(0).IsInsideOrOn(P))HandleKey(EKeys::G);return true;}
        if(ExerciseMode==0&&L.Custom().IsInsideOrOn(P)){HandleKey(bClassMode||IsGrowthApplied()?EKeys::G:EKeys::C);return true;}
        const FKey Keys[]={EKeys::F4,EKeys::F5,EKeys::F7,EKeys::F3};
        EnsureBuildSelection();
        if(P.Y>=L.Prepare().Min.Y+64&&P.Y<=L.Prepare().Min.Y+88){HandleKey(EKeys::F9);return true;}
        for(int32 I=0;I<BuildCount();++I)if(L.Build(I).IsInsideOrOn(P)){SelectBuild(I);return true;}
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
        if(PC->GetHitResultAtScreenPosition(Screen,ECC_Visibility,false,Hit)&&Hit.GetActor()==EnemyPet&&bClassMode&&EnemyPet&&Session->Core().Visible(TEXT("enemy_pet"))&&HasLineOfSight(PC->GetPawn(),EnemyPet))
        {Selected=TEXT("enemy_pet");Session->SetTarget(TEXT("player"),Selected);Status=TEXT("Skeleton selected");++ReceivedInputs;return true;}
        if(Hit.GetActor()==Enemy)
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
    Text(!IsRunning()?TEXT("R: five-class mode    G: class / stats    F3: start"):TEXT("Tab / click: select    X: cancel    T: auto attack"),40,98,Muted,.82);
    Text(FString::Printf(TEXT("F6: drill %s   F10: AI %s   F8: end   F2: flow"),bDrill?TEXT("ON"):TEXT("OFF"),bTactical?TEXT("ON"):TEXT("OFF")),40,118,Mint,.82);
    const auto Practice=L.Exercise();Rect(Practice,Panel);
    Text(TEXT("F12  ")+ExerciseName(),Practice.Min.X+12,Practice.Min.Y+10,Gold,.86);
    const FString Hint=ExerciseHint();
    Text(Hint.Left(64),Practice.Min.X+12,Practice.Min.Y+35,Mint,.72);
    Text(Hint.Mid(64,64),Practice.Min.X+12,Practice.Min.Y+53,Mint,.72);
    if(ExerciseMode>0&&IsRunning())Text(FString::Printf(TEXT("Fixed INT mage / stationary partner | %.1fs left"),FMath::Max(0.0,(Exercise.Limit()-Clock())/1000.0)),Practice.Min.X+12,Practice.Min.Y+70,Muted,.62);
    if(!IsRunning())
    {
      if(IsEditingStats())DrawStatEditor(HUD);
      else if(bShowSummary&&ExerciseMode==0&&bShowNotes)DrawRoundNotes(HUD);
      else if(bShowSummary&&ExerciseMode==0)
      {
        const auto R=L.Prepare();Rect(R,Panel);Text(TEXT("TACTICAL ROUND NOTES"),R.Min.X+22,R.Min.Y+16,Gold,1.05);
        TSharedPtr<FJsonObject> Summary;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(FeedbackSnapshot()),Summary);
        const auto& Rounds=Summary->GetArrayField(TEXT("rounds"));
        Text(Summary->GetStringField(TEXT("comparison")),R.Min.X+22,R.Min.Y+45,Mint,.8);
        Text(TEXT("Last two training rounds / memory only. F1 closes notes before changing mage setup."),R.Min.X+22,R.Min.Y+66,Muted,.7);
        const auto Page=L.Button(0);Rect(Page,FLinearColor(.08f,.2f,.2f));Text(TEXT("G  Key exchanges"),Page.Min.X+10,Page.Min.Y+9,Mint,.85);
        const auto Start=L.Button(3);Rect(Start,FLinearColor(.12f,.36f,.32f));Text(TEXT("F3  New round"),Start.Min.X+10,Start.Min.Y+9,Gold,.85);
        for(int32 I=0;I<Rounds.Num();++I)
        {
            const auto B=Rounds[I]->AsObject(),C=B->GetObjectField(TEXT("context")),M=B->GetObjectField(TEXT("metrics"));
            const auto Stats=B->GetObjectField(TEXT("issued"))->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("stats"));const double X=R.Min.X+22+I*438,Y=R.Min.Y+140;
            auto Value=[&](const TCHAR* K){const auto V=M->TryGetField(K);return V&&V->Type==EJson::Number?FString::Printf(TEXT("%.0f"),V->AsNumber()):FString(TEXT("UNKNOWN"));};
            Text(FString::Printf(TEXT("%s  /  %s  /  %s  %.2fs"),*C->GetStringField(TEXT("playerJob")),*C->GetStringField(TEXT("build")),*B->GetStringField(TEXT("outcome")),B->GetNumberField(TEXT("durationMs"))/1000),X,Y,Gold,.7);
            Text(FString::Printf(TEXT("STR %.0f  AGI %.0f  VIT %.0f | INT %.0f  DEX %.0f  LUK %.0f"),Stats->GetNumberField(TEXT("str")),Stats->GetNumberField(TEXT("agi")),Stats->GetNumberField(TEXT("vit")),Stats->GetNumberField(TEXT("int")),Stats->GetNumberField(TEXT("dex")),Stats->GetNumberField(TEXT("luk"))),X,Y+21,Mint,.62);
            Text(TEXT("Observed damage: ")+Value(TEXT("damage"))+TEXT(" (may include overkill)"),X,Y+43,FLinearColor::White,.68);
            Text(TEXT("Resource paid ")+Value(TEXT("paid"))+TEXT(" / restored ")+Value(TEXT("restored")),X,Y+64,FLinearColor::White,.68);
            Text(TEXT("Resource ")+Value(TEXT("resourceStart"))+TEXT(" -> ")+Value(TEXT("resourceEnd")),X,Y+84,Muted,.68);
            Text(TEXT("Interrupt success ")+Value(TEXT("interrupts"))+TEXT(" / empty ")+Value(TEXT("emptyInterrupts")),X,Y+104,Mint,.68);
            Text(TEXT("Controls applied ")+Value(TEXT("controls"))+TEXT(" / own casts cancelled ")+Value(TEXT("cancelled")),X,Y+124,Mint,.65);
            Text(TEXT("Partner ")+C->GetStringField(TEXT("enemyJob"))+TEXT(" / ")+C->GetStringField(TEXT("style"))+TEXT(" | ")+C->GetStringField(TEXT("policy")),X,Y+145,Muted,.6);
            Text(C->GetStringField(TEXT("rules"))+TEXT(" / ")+C->GetStringField(TEXT("attack")),X,Y+161,Muted,.56);
            Text(FString::Printf(TEXT("Seed %.0f | %.0fs limit / %.0fms step | forest arena"),C->GetNumberField(TEXT("seed")),C->GetNumberField(TEXT("limitMs"))/1000,C->GetNumberField(TEXT("stepMs"))),X,Y+177,Muted,.6);
        }
      }
      else
      {
        EnsureBuildSelection();const auto R=L.Prepare();Rect(R,Panel);Text(Phase==TEXT("ready")?TEXT("PREPARE YOUR TRAINING"):TEXT("ROUND FINISHED"),R.Min.X+22,R.Min.Y+16,Gold,1.05);
        Text(TEXT("You: ")+PlayerJob+TEXT("    Partner: ")+EnemyJob+(IsGrowthApplied()?TEXT("    GROWTH / Job 10"):TEXT("    Base 20 / Job 10")),R.Min.X+22,R.Min.Y+44,FLinearColor::White,.82);
        Text(bMagePractice?TEXT("Mage duel / Aggressive Classic / enemy AI starts automatically"):ExerciseMode?FString(TEXT("Fixed INT exercise / stationary partner / F12 to change")):TEXT("F9: AI ")+FDuelTactics::Name(AIStyle)+TEXT(" | F11: ")+(bPressureExperiment?TEXT("Escape v4 EXP"):TEXT("Classic")),R.Min.X+22,R.Min.Y+68,Gold,.78);
        if(ExerciseMode==0){const auto B=L.Custom();Rect(B,FLinearColor(.08f,.2f,.2f));Text(bClassMode?TEXT("G Choose class / stats"):bMagePractice?TEXT("Fixed mixed build / B to switch"):IsGrowthApplied()?TEXT("G Edit Growth / C Fixed20"):HasCustomStats()?TEXT("C  Edit CUSTOM stats"):TEXT("C Custom / G Growth"),B.Min.X+12,B.Min.Y+6,bMagePractice?Muted:Gold,.72);}
        const TCHAR* Labels[]={TEXT("F4  Your class"),TEXT("F5  Partner"),TEXT("F7  Stat build"),TEXT("F3  Start")};
        for(int32 I=0;I<4;++I){const auto B=L.Button(I);const bool Locked=(ExerciseMode||bMagePractice)&&I<3;Rect(B,I==3?FLinearColor(.12f,.36f,.32f):FLinearColor(.08f,.14f,.16f));Text(Locked?TEXT("Fixed setup"):I==3&&bMagePractice&&Phase!=TEXT("ready")?TEXT("F3  Replay same setup"):Labels[I],B.Min.X+10,B.Min.Y+9,Locked?Muted:I==3?Gold:FLinearColor::White,.78);}
        const TCHAR* Names[]={TEXT("STR"),TEXT("AGI"),TEXT("VIT"),TEXT("INT"),TEXT("DEX"),TEXT("LUK"),TEXT("S/A/D"),TEXT("V/I/D"),TEXT("A/V/L")};
        for(int32 I=0;I<BuildCount();++I){const auto B=L.Build(I);const bool Chosen=!HasCustomStats()&&I==Preset;Rect(B,Chosen?FLinearColor(.15f,.4f,.33f):FLinearColor(.08f,.14f,.16f));Text(Names[I],B.Min.X+12,B.Min.Y+5,(ExerciseMode||bMagePractice)?Muted:Chosen?Gold:FLinearColor::White,.8);}
        TSharedPtr<FJsonObject> Preview;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(BuildPreviewSnapshot()),Preview);
        if(Preview)
        {
            const auto Profile=Preview->GetObjectField(TEXT("profile")),Stats=Profile->GetObjectField(TEXT("stats")),Q=Profile->GetObjectField(TEXT("quantities")),Ledger=Profile->GetObjectField(TEXT("ledger")),Traits=Preview->GetObjectField(TEXT("traits"));
            Text(FString::Printf(TEXT("Base STR %.0f  AGI %.0f  VIT %.0f  INT %.0f  DEX %.0f  LUK %.0f"),Stats->GetNumberField(TEXT("str")),Stats->GetNumberField(TEXT("agi")),Stats->GetNumberField(TEXT("vit")),Stats->GetNumberField(TEXT("int")),Stats->GetNumberField(TEXT("dex")),Stats->GetNumberField(TEXT("luk"))),R.Min.X+22,R.Min.Y+176,Mint,.78);
            Text(FString::Printf(TEXT("Spent %.0f / %.0f | remaining %.0f | job bonuses included below | %ds round"),Ledger->GetNumberField(TEXT("spent")),Ledger->GetNumberField(TEXT("budget")),Ledger->GetNumberField(TEXT("remaining")),ExerciseMode?45:120),R.Min.X+22,R.Min.Y+194,Muted,.7);
            Text(FString::Printf(TEXT("HP %.0f | Resource %.0f | Basic interval %.0fms"),Q->GetNumberField(TEXT("health")),Preview->GetNumberField(TEXT("resourceMax"))/(bClassMode?10:1),Traits->GetNumberField(TEXT("attackMs"))),R.Min.X+22,R.Min.Y+214,Mint,.78);
            Text(FString::Printf(TEXT("Physical %.1f / Magic %.1f | mitigation physical %.1f%% / magic %.1f%%"),Q->GetNumberField(TEXT("physical")),Q->GetNumberField(TEXT("magical")),Traits->GetNumberField(TEXT("physicalReductionBp"))/100,Traits->GetNumberField(TEXT("magicalReductionBp"))/100),R.Min.X+22,R.Min.Y+232,Muted,.72);
            FString Main,Recover;for(const auto& V:Preview->GetArrayField(TEXT("skills")))
            {const auto K=V->AsObject();const auto Key=K->GetStringField(TEXT("key"));if(Key!=TEXT("break")&&Key!=TEXT("frost")&&Key!=TEXT("fire")&&Key!=TEXT("recover"))continue;
                double Damage=0;for(const auto& E:K->GetArrayField(TEXT("effects")))if(E->AsObject()->GetStringField(TEXT("type"))==TEXT("damage"))Damage+=E->AsObject()->GetNumberField(TEXT("amount"));
                const FString Line=FString::Printf(TEXT("%s %.0fms / cost %.0f%s"),*Key,K->GetNumberField(TEXT("castMs")),K->GetNumberField(TEXT("cost")),Key==TEXT("recover")?TEXT(""):*FString::Printf(TEXT(" / dmg %.1f  "),Damage));if(Key==TEXT("recover"))Recover=Line;else Main+=Line;}
            Text(Main,R.Min.X+22,R.Min.Y+250,FLinearColor::White,.72);Text(Recover+TEXT(" | damage before target / buffs; avoidance depends on opponent"),R.Min.X+22,R.Min.Y+268,Muted,.65);
            if(!Exercise.Finished())Text(IsGrowthApplied()?FString::Printf(TEXT("G Growth | You Base %.0f / Enemy Base %d / Job10 | Enemy spent66 focus25 | Levels may differ"),Profile->GetNumberField(TEXT("baseLevel")),GrowthEnemyLevel):bMagePractice?TEXT("Mixed ")+FString(MageMixed?TEXT("B"):TEXT("A"))+TEXT(" / spent 135 of 139. Enemy stays INT 40; M returns to Free."):HasCustomStats()?FString(TEXT("CUSTOM / memory only. Preset or class change clears custom stats.")):BuildBook->Get(Preset)->Note,R.Min.X+22,R.Min.Y+286,Mint,.65);
        }
        else Text(TEXT("Preview unavailable: ")+BuildError+TEXT(". Six legacy focus builds remain."),R.Min.X+22,R.Min.Y+194,Gold,.7);
        const auto& Recent=Exercise.Recent();if(Exercise.Finished()&&Recent.Num()>1)Text(Recent[Recent.Num()-2],R.Min.X+22,R.Min.Y+286,Mint,.65);
        Text(Status,R.Min.X+22,R.Min.Y+310,Gold,.75);
        if(Exercise.Finished())Text(FString::Printf(TEXT("Result at %.2fs | F3 replay / F12 choose exercise"),Exercise.CompletedAt()/1000.0),R.Min.X+420,R.Min.Y+16,Mint,.72);
      }
      if(!IsEditingStats()&&ExerciseMode==0&&FeedbackHistory.Count()>0){const auto B=L.Summary();Rect(B,FLinearColor(.08f,.2f,.2f));Text(FString::Printf(TEXT("F1  %s (%d/2)"),bShowSummary?TEXT("Close notes"):TEXT("Round notes"),FeedbackHistory.Count()),B.Min.X+12,B.Min.Y+7,Gold,.78);}
      if(!IsEditingStats()&&!bShowSummary&&ExerciseMode==0)DrawMagePractice(HUD);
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
            Text(FString::Printf(TEXT("Resource %.0f / %.0f"),P->GetNumberField(TEXT("resource"))/(bClassMode?10:1),MaxResource/(bClassMode?10:1)),40,270,Muted,.68);
            if(bClassMode&&P->HasField(TEXT("classState"))){const auto C=P->GetObjectField(TEXT("classState"));Text(FString::Printf(TEXT("%s  |  points %.0f / %.0f"),*C->GetStringField(TEXT("form")),C->GetNumberField(TEXT("secondary")),C->GetNumberField(TEXT("secondaryMax"))),40,286,Mint,.65);}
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
            Text(SkillLabel(K).Left(10),B.Min.X+8,B.Min.Y+25,FLinearColor::White,.65);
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
            auto VisibleAuras=Actor->GetArrayField(TEXT("auras"));const TArray<TSharedPtr<FJsonValue>>* ClassAuras=nullptr;if(Actor->TryGetArrayField(TEXT("classAuras"),ClassAuras))VisibleAuras.Append(*ClassAuras);
            for(const auto& Value:VisibleAuras)
            {
                const auto Aura=Value->AsObject();const FString Kind=Aura->GetStringField(TEXT("kind"));
                const FLinearColor Color=Kind==TEXT("defense")?FLinearColor(.25f,.65f,1):Kind==TEXT("attack")?FLinearColor(1,.35f,.12f):FLinearColor(.85f,.4f,1);
                const double Radius=(40+Ring*8)*S;
                for(int32 I=0;I<32;++I){const double A=2*PI*I/32,B=2*PI*(I+1)/32;HUD.DrawLine(Point.X+Radius*FMath::Cos(A),Point.Y+Radius*.4*FMath::Sin(A),Point.X+Radius*FMath::Cos(B),Point.Y+Radius*.4*FMath::Sin(B),Color,3*S);}
                const FString Label=Kind==TEXT("defense")?TEXT("GUARD"):Kind==TEXT("attack")?TEXT("BURST"):Kind.ToUpper();
                Text(FString::Printf(TEXT("%s %.1fs"),*Label,FMath::Max(0.0,Aura->GetNumberField(TEXT("expiresAt"))-Clock())/1000),Point.X/S-40,Point.Y/S+22+Ring*18,Color,.75);
                ++Ring;
            }
        };
        Auras(P,PC->GetPawn());if(bEnemyVisible)Auras(E,Enemy);
    }
    if(IsRunning())
    {Rect(L.Status(),Panel);Text(Status,40,L.Height-174,Gold,.85);
     if(FeedbackAge<3)Text(Feedback,40,L.Height-147,Mint,.8);
     Text(FString::Printf(TEXT("%s   %.1f / %ds   %s   |   AI: %s / %s"),*Phase,Clock()/1000.0,ExerciseMode?45:120,*PC->GetMoveStatus(),bTactical?*FDuelTactics::Name(AIStyle):TEXT("OFF"),bPressureExperiment?TEXT("Escape v4 EXP"):TEXT("Classic")),40,L.Height-119,Muted,.72);}
    if(PC->IsClickMoving())
    {FVector2D Point;if(PC->ProjectWorldLocationToScreen(PC->GetMoveDestination()+FVector(0,0,5),Point)){HUD.DrawLine(Point.X-10,Point.Y,Point.X+10,Point.Y,Mint,2);HUD.DrawLine(Point.X,Point.Y-10,Point.X,Point.Y+10,Mint,2);}}
    if(PC->IsPaused())
    {const double X=L.Width*.5-210,Y=L.Height*.5-(IsEditingStats()?310:IsRunning()?55:215);Rect(FBox2D(FVector2D(X,Y),FVector2D(X+420,Y+110)),Panel);Text(TEXT("PAUSED"),X+155,Y+18,Gold,1.25);Text(TEXT("Enter or Esc to continue"),X+80,Y+65);}
}
