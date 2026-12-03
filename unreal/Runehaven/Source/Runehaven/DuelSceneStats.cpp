#include "DuelScene.h"
#include "ForestGame.h"
#include "RunehavenHudLanguage.h"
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
    FBox2D Pin() const{return Box(450,402,190,32);}
    FBox2D Clear() const{return Box(650,402,190,32);}
};
TSharedPtr<FJsonObject> Parse(const FString& S){TSharedPtr<FJsonObject> O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
}
void UDuelSceneComponent::TraceGrowth(const FString& Event) const
{
#if !UE_BUILD_SHIPPING
    auto O=MakeShared<FJsonObject>();O->SetStringField(TEXT("event"),Event);O->SetStringField(TEXT("status"),Status);O->SetStringField(TEXT("phase"),Phase);
    O->SetNumberField(TEXT("enemyLevel"),IsEditingStats()?GrowthEnemyDraft:GrowthEnemyLevel);
    if(StatDraft)O->SetObjectField(TEXT("draft"),StatEditorUI::Parse(StatDraftSnapshot()));
    const auto Applied=StatEditorUI::Parse(BuildPreviewSnapshot());if(Applied)O->SetObjectField(TEXT("applied"),Applied);
    if(Event==TEXT("start")||Event==TEXT("finish")){O->SetObjectField(TEXT("core"),StatEditorUI::Parse(Snapshot()));if(PlayerProfile)O->SetObjectField(TEXT("player"),PlayerProfile);if(EnemyProfile)O->SetObjectField(TEXT("enemy"),EnemyProfile);}
    if(Event==TEXT("finish"))O->SetObjectField(TEXT("feedback"),StatEditorUI::Parse(FeedbackSnapshot()));
    FString Json;FJsonSerializer::Serialize(O,TJsonWriterFactory<TCHAR,TCondensedJsonPrintPolicy<TCHAR>>::Create(&Json));UE_LOG(LogTemp,Display,TEXT("GROWTH_RECEIPT %s"),*Json);
#endif
}
bool UDuelSceneComponent::IsGrowthApplied() const
{return CustomProfile&&StatEditorUI::Parse(CustomProfile->SnapshotJson())->GetObjectField(TEXT("profile"))->HasField(TEXT("baseLevel"));}
TSharedPtr<const FDuelRuleBook> UDuelSceneComponent::EditingRules() const
{return bClassMode?ClassRules:(IsEditingStats()?bGrowthDraft:IsGrowthApplied())?GrowthRules:ProfileRules;}
bool UDuelSceneComponent::OpenGrowthEditor()
{
    if(!PC||PC->IsPaused()||IsRunning()||ExerciseMode>0||IsEditingStats()||bMagePractice||!GrowthRules)
    {Status=TEXT("Growth requires Free training between rounds and valid source data");return false;}
    const auto Book=bClassMode?ClassRules:GrowthRules;if(!Book){Status=TEXT("Rules unavailable");return false;}
    FString Error;auto Seed=IsGrowthApplied()?CustomProfile:Book->CreateProfile(TEXT("{\"job\":\"")+PlayerJob+TEXT("\",\"baseLevel\":10,\"jobLevel\":10,\"stats\":{\"str\":1,\"agi\":1,\"vit\":1,\"int\":1,\"dex\":1,\"luk\":1}}"),TEXT("player"),Error);
    auto Draft=FDuelStatDraft::Begin(Book,Seed,Error);if(!Draft){Status=Error;return false;}
    GrowthEnemyDraft=IsGrowthApplied()?GrowthEnemyLevel:10;bGrowthDraft=true;GrowthStat=0;StatDraft=MoveTemp(Draft);
    PC->ClearCombatInput();bShowSummary=false;Status=TEXT("Growth: R stage / Tab opponent / B class / X all1 / T Apply / G Cancel");return true;
}
bool UDuelSceneComponent::GrowthKey(FKey Key)
{
    if(!StatDraft||!bGrowthDraft||!PC||PC->IsPaused()||IsRunning())return false;
    if(Key==EKeys::G)return CancelStats();if(Key==EKeys::T)return ApplyStats();
    const TArray<FKey> Digits={EKeys::One,EKeys::Two,EKeys::Three,EKeys::Four,EKeys::Five,EKeys::Six};
    const int32 Index=Digits.IndexOfByKey(Key);if(Index>=0){GrowthStat=Index;Status=TEXT("Selected stat ")+FString::FromInt(Index+1);return true;}
    if(Key==EKeys::Q||Key==EKeys::E)return AdjustStat(GrowthStat,Key==EKeys::Q?-1:1);
    if(Key==EKeys::Tab){GrowthEnemyDraft=GrowthEnemyDraft==20?10:GrowthEnemyDraft+5;Status=TEXT("Opponent draft stage ")+FString::FromInt(GrowthEnemyDraft);return true;}
    if(Key!=EKeys::R&&Key!=EKeys::X&&Key!=EKeys::B){Status=TEXT("Finish growth draft with T or G");return false;}
    const auto P=StatEditorUI::Parse(StatDraftSnapshot())->GetObjectField(TEXT("profile"));
    int32 Level=int32(P->GetNumberField(TEXT("baseLevel")));FString Job=P->GetStringField(TEXT("job"));
    if(Key==EKeys::R)Level=Level==20?10:Level+5;if(Key==EKeys::B){if(bClassMode){const TArray<FString> Jobs={TEXT("barbarian"),TEXT("paladin"),TEXT("assassin"),TEXT("necromancer"),TEXT("druid")};const int32 JobIndex=Jobs.IndexOfByKey(Job);Job=Jobs[(JobIndex+1)%Jobs.Num()];}else Job=Job==TEXT("magician")?TEXT("swordsman"):TEXT("magician");}
    FString Error;const bool OK=StatDraft->ChangeGrowth(Level,Job,Key==EKeys::X,Error);Status=OK?TEXT("Growth draft updated; T Apply / G Cancel"):TEXT("Rejected; draft unchanged: ")+Error;return OK;
}
bool UDuelSceneComponent::OpenStatEditor()
{
    if(!PC||PC->IsPaused()||IsRunning()||ExerciseMode>0||IsEditingStats()||bMagePractice)
    {Status=TEXT("Custom stats require Free training between rounds");return false;}
    bGrowthDraft=false;
    const auto Seed=CustomProfile&&!IsGrowthApplied()?CustomProfile:BuildBook?BuildBook->Profile(PlayerJob,Preset):nullptr;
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
    CustomProfile=StatDraft->Profile();
    if(bGrowthDraft){GrowthEnemyLevel=GrowthEnemyDraft;PlayerJob=StatEditorUI::Parse(CustomProfile->SnapshotJson())->GetObjectField(TEXT("profile"))->GetStringField(TEXT("job"));}
    bGrowthDraft=false;StatDraft.Reset();Status=TEXT("CUSTOM applied - memory only; F3 to start");return true;
}
bool UDuelSceneComponent::CancelStats()
{
    if(!PC||PC->IsPaused()||!IsEditingStats())return false;
    bGrowthDraft=false;StatDraft.Reset();Status=TEXT("Draft cancelled - previous build unchanged");return true;
}
bool UDuelSceneComponent::PinStatsReference()
{
    if(!PC||PC->IsPaused()||!IsEditingStats()||IsRunning()||ExerciseMode>0)return false;
    const bool OK=StatReference.Pin(EditingRules(),StatDraft->Profile());Status=OK?TEXT("A pinned; edit B or Cancel. A is not changed by Apply."):TEXT("Reference unavailable - issued source mismatch");return OK;
}
bool UDuelSceneComponent::ClearStatsReference()
{
    if(!PC||PC->IsPaused()||!IsEditingStats()||IsRunning()||ExerciseMode>0)return false;
    StatReference.Clear();Status=TEXT("Reference A cleared; draft and applied build unchanged");return true;
}
FString UDuelSceneComponent::StatComparisonSnapshot() const
{
    const auto P=StatDraft?StatDraft->Profile():CustomProfile?CustomProfile:BuildBook?BuildBook->Profile(PlayerJob,Preset):nullptr;
    auto O=MakeShared<FJsonObject>();O->SetStringField(TEXT("status"),StatReference.Compare(EditingRules(),P));
    if(StatReference.Profile())O->SetObjectField(TEXT("reference"),StatEditorUI::Parse(StatReference.Profile()->SnapshotJson()));else O->SetField(TEXT("reference"),MakeShared<FJsonValueNull>());
    if(P)O->SetObjectField(TEXT("candidate"),StatEditorUI::Parse(P->SnapshotJson()));else O->SetField(TEXT("candidate"),MakeShared<FJsonValueNull>());
    FString S;FJsonSerializer::Serialize(O,TJsonWriterFactory<>::Create(&S));return S;
}
bool UDuelSceneComponent::StatEditorClick(FVector2D Screen,FVector2D Size)
{
    if(!IsEditingStats())return false;
    if(!PC||PC->IsPaused()||Size.X<=0||Size.Y<=0)return true;
    const StatEditorUI::FLayout L(Size);const auto P=Screen/L.Scale;
    for(int32 I=0;I<6;++I)for(const int32 Delta:{-1,1})if(L.Step(I,Delta).IsInsideOrOn(P)){AdjustStat(I,Delta);return true;}
    if(L.Apply().IsInsideOrOn(P))ApplyStats();else if(L.Cancel().IsInsideOrOn(P))CancelStats();
    else if(L.Pin().IsInsideOrOn(P))PinStatsReference();else if(L.Clear().IsInsideOrOn(P))ClearStatsReference();
    return true; // Modal owns every screen point, including blank world / other HUDs.
}
void UDuelSceneComponent::DrawStatEditor(AForestHUD& HUD)
{
    if(!StatDraft||!HUD.GameCanvas())return;
    const StatEditorUI::FLayout L(FVector2D(HUD.GameCanvas()->SizeX,HUD.GameCanvas()->SizeY));const auto O=L.Origin;const double S=L.Scale;
    const FLinearColor Gold(.98f,.84f,.44f),Mint(.35f,.94f,.8f),Muted(.63f,.74f,.76f);
    auto Rect=[&](FBox2D B,FLinearColor Color){HUD.DrawRect(Color,B.Min.X*S,B.Min.Y*S,B.GetSize().X*S,B.GetSize().Y*S);};
    auto Text=[&](const FString& T,double X,double Y,FLinearColor Color,double Size=.78){FRunehavenHudLanguage::Draw(HUD,T,Color,(O.X+X)*S,(O.Y+Y)*S,S*Size);};
    const auto P=StatEditorUI::Parse(StatDraftSnapshot()),Profile=P->GetObjectField(TEXT("profile")),Stats=Profile->GetObjectField(TEXT("stats")),Ledger=Profile->GetObjectField(TEXT("ledger")),Q=Profile->GetObjectField(TEXT("quantities")),Traits=P->GetObjectField(TEXT("traits"));
    Rect(L.Box(0,0,900,bGrowthDraft?504:466),FLinearColor(.012f,.035f,.045f,.98f));
    Text(bGrowthDraft?TEXT("GROWTH STAT DRAFT"):TEXT("CUSTOM STAT DRAFT"),24,16,Gold,1.05);
    Text(bGrowthDraft?FString::Printf(TEXT("Base %.0f / Job 10 | %s | opponent Base %d spent66"),Profile->GetNumberField(TEXT("baseLevel")),*Profile->GetStringField(TEXT("job")),GrowthEnemyDraft):TEXT("Base 20 / Job 10 | ")+PlayerJob+TEXT(" | memory only"),24,46,Mint);
    if(bGrowthDraft)Text(FString::Printf(TEXT("Stat %d | 1-6 select Q/E adjust R stage Tab enemy B class X all1 T Apply G Cancel"),GrowthStat+1),24,474,Mint,.62);
    Text(FString::Printf(TEXT("Spent %.0f / %.0f   Remaining %.0f"),Ledger->GetNumberField(TEXT("spent")),Ledger->GetNumberField(TEXT("budget")),Ledger->GetNumberField(TEXT("remaining"))),24,72,Gold,.88);
    const auto Reference=StatReference.Profile()?StatEditorUI::Parse(StatReference.Profile()->SnapshotJson()):nullptr;
    const auto A=Reference?Reference->GetObjectField(TEXT("profile")):nullptr;
    const FString Comparison=StatReference.Compare(EditingRules(),StatDraft->Profile());
    const FString Label=Comparison==TEXT("same-cost")?TEXT("SAME COST"):Comparison==TEXT("cost-mismatch")?TEXT("COST MISMATCH"):Comparison==TEXT("stage-mismatch")?TEXT("STAGE MISMATCH"):Comparison==TEXT("no-reference")?TEXT("Pin draft as A to compare"):TEXT("Reference incompatible");
    Text(Label,550,16,Comparison==TEXT("same-cost")?Mint:Gold,.83);
    if(A)Text(FString::Printf(TEXT("A spent %.0f | B spent %.0f | delta = B - A"),A->GetObjectField(TEXT("ledger"))->GetNumberField(TEXT("spent")),Ledger->GetNumberField(TEXT("spent"))),450,46,Muted,.7);
    const TCHAR* Names[]={TEXT("str"),TEXT("agi"),TEXT("vit"),TEXT("int"),TEXT("dex"),TEXT("luk")};
    const TCHAR* Notes[]={TEXT("Physical power"),TEXT("Basic speed / dodge"),TEXT("Health / mitigation"),TEXT("Magic / mana"),TEXT("Casting / accuracy"),TEXT("Critical / avoidance")};
    for(int32 I=0;I<6;++I)
    {
        const double Y=116+I*40;Text(FString(Names[I]).ToUpper(),24,Y,bGrowthDraft&&I==GrowthStat?Gold:Mint);Text(FString::Printf(TEXT("%.0f"),Stats->GetNumberField(Names[I])),120,Y,FLinearColor::White);
        for(const int32 Delta:{-1,1}){FString Error;const bool Enabled=StatDraft->Candidate(I,Delta,Error).IsValid();const auto B=L.Step(I,Delta);Rect(B,Enabled?FLinearColor(.1f,.26f,.25f):FLinearColor(.05f,.08f,.09f));Text(Delta<0?TEXT("-"):TEXT("+"),B.Min.X-O.X+16,B.Min.Y-O.Y+3,Enabled?Gold:Muted,.9);}
        if(A){const double N=A->GetObjectField(TEXT("stats"))->GetNumberField(Names[I]);Text(FString::Printf(TEXT("A %.0f  |  delta %+.0f"),N,Stats->GetNumberField(Names[I])-N),330,Y,Mint,.72);}
        else Text(Notes[I],330,Y,Muted,.72);
    }
    Text(FString::Printf(TEXT("Issued HP %.0f | resource %.0f | basic %.0fms"),Q->GetNumberField(TEXT("health")),P->GetNumberField(TEXT("resourceMax")),Traits->GetNumberField(TEXT("attackMs"))),330,76,Mint,.72);
    Text(FString::Printf(TEXT("Physical %.0f / magic %.0f | mitigation %.1f%% / %.1f%%"),Q->GetNumberField(TEXT("physical")),Q->GetNumberField(TEXT("magical")),Traits->GetNumberField(TEXT("physicalReductionBp"))/100,Traits->GetNumberField(TEXT("magicalReductionBp"))/100),330,96,Muted,.65);
    if(A)
    {
        const auto AQ=A->GetObjectField(TEXT("quantities")),AT=Reference->GetObjectField(TEXT("traits"));
        Text(FString::Printf(TEXT("HP delta %+.0f | resource delta %+.0f"),Q->GetNumberField(TEXT("health"))-AQ->GetNumberField(TEXT("health")),P->GetNumberField(TEXT("resourceMax"))-Reference->GetNumberField(TEXT("resourceMax"))),540,116,Muted,.65);
        Text(FString::Printf(TEXT("Basic interval delta %+.0fms"),Traits->GetNumberField(TEXT("attackMs"))-AT->GetNumberField(TEXT("attackMs"))),540,156,Muted,.65);
        Text(FString::Printf(TEXT("Physical delta %+.0f | magic delta %+.0f"),Q->GetNumberField(TEXT("physical"))-AQ->GetNumberField(TEXT("physical")),Q->GetNumberField(TEXT("magical"))-AQ->GetNumberField(TEXT("magical"))),540,196,Muted,.65);
        int32 Row=0;
        for(const auto& V:P->GetArrayField(TEXT("skills")))
        {
            const auto K=V->AsObject();const auto Key=K->GetStringField(TEXT("key"));if(Key!=TEXT("break")&&Key!=TEXT("frost")&&Key!=TEXT("fire")&&Key!=TEXT("recover"))continue;
            for(const auto& AV:Reference->GetArrayField(TEXT("skills")))if(AV->AsObject()->GetStringField(TEXT("key"))==Key)
            {
                const auto AK=AV->AsObject();auto Damage=[](const TSharedPtr<FJsonObject>& Skill){double D=0;for(const auto& E:Skill->GetArrayField(TEXT("effects")))if(E->AsObject()->GetStringField(TEXT("type"))==TEXT("damage"))D+=E->AsObject()->GetNumberField(TEXT("amount"));return D;};
                Text(FString::Printf(TEXT("%s: %+.0fms / %+.0f cost / %+.0f dmg"),*Key,K->GetNumberField(TEXT("castMs"))-AK->GetNumberField(TEXT("castMs")),K->GetNumberField(TEXT("cost"))-AK->GetNumberField(TEXT("cost")),Damage(K)-Damage(AK)),540,236+Row++*40,Muted,.62);break;
            }
        }
    }
    double Y=355;
    FString Main;
    for(const auto& V:P->GetArrayField(TEXT("skills")))
    {const auto K=V->AsObject();const auto Key=K->GetStringField(TEXT("key"));if(Key!=TEXT("break")&&Key!=TEXT("frost")&&Key!=TEXT("fire")&&Key!=TEXT("recover"))continue;
     double Damage=0;for(const auto& E:K->GetArrayField(TEXT("effects")))if(E->AsObject()->GetStringField(TEXT("type"))==TEXT("damage"))Damage+=E->AsObject()->GetNumberField(TEXT("amount"));
     Main+=FString::Printf(TEXT("%s %.0fms / %.0f cost%s  "),*Key,K->GetNumberField(TEXT("castMs")),K->GetNumberField(TEXT("cost")),Key==TEXT("recover")?TEXT(""):*FString::Printf(TEXT(" / %.0f dmg"),Damage));}
    Text(Main.Left(110),24,Y,FLinearColor::White,.66);Text(Main.Mid(110),24,Y+18,FLinearColor::White,.66);
    Text(TEXT("Job bonuses included above. Damage before target / buffs; avoidance depends on opponent."),24,384,Muted,.63);
    for(const bool Apply:{true,false}){const auto B=Apply?L.Apply():L.Cancel();Rect(B,Apply?FLinearColor(.12f,.36f,.32f):FLinearColor(.08f,.14f,.16f));Text(Apply?(bGrowthDraft?TEXT("Apply Growth / T"):TEXT("Apply CUSTOM")):(bGrowthDraft?TEXT("Cancel / G"):TEXT("Cancel / C")),B.Min.X-O.X+18,B.Min.Y-O.Y+5,Gold);}
    for(const bool Pin:{true,false}){const auto B=Pin?L.Pin():L.Clear();Rect(B,FLinearColor(.08f,.22f,.23f));Text(Pin?TEXT("Pin draft as A"):TEXT("Clear A"),B.Min.X-O.X+18,B.Min.Y-O.Y+5,Mint);}
    Text(Status.Left(116),24,442,Gold,.67);
}
