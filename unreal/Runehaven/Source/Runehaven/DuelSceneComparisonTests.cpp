#include "DuelScene.h"
#include "ForestGame.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "InputKeyEventArgs.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/AutomationTest.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"
#include "UnrealClient.h"

// Engine keys and product HUD clicks. Only attack placement and source-unavailable
// injection are fixtures; HP/resource/CD/RNG are never overwritten.
class FStatComparisonSceneCommand : public IAutomationLatentCommand
{
public:
    explicit FStatComparisonSceneCommand(FAutomationTestBase* T):Test(T),Started(FPlatformTime::Seconds())
    {FParse::Value(FCommandLine::Get(),TEXT("ReportExportPath="),Output);IFileManager::Get().MakeDirectory(*Output,true);}
    bool Update() override
    {
        const double Now=FPlatformTime::Seconds();AForestController* PC=nullptr;
        for(const auto& C:GEngine->GetWorldContexts())if(C.WorldType==EWorldType::Game||C.WorldType==EWorldType::PIE)PC=Cast<AForestController>(UGameplayStatics::GetPlayerController(C.World(),0));
        if(!PC||!PC->Duel)return false;auto* D=PC->Duel.Get();
        if(Phase==99){if(Now<Wait)return false;PC->Resume();return true;}
        if(Now-Started>180||D->Phase==TEXT("fault")){Test->AddError(TEXT("Comparison scene deadline/fault: ")+D->Status);Capture(D,TEXT("failure"));Next(99,1);return false;}
        if(Now<Wait)return false;
        if(Capturing){Test->TestEqual(TEXT("Capture freezes clock"),D->Clock(),CaptureClock);PC->Resume();Capturing=false;}
        switch(Phase)
        {
        case 0:
            if(Now-Started<3)return false;PC->Resume();PC->ResetView();D->HandleKey(EKeys::H);Tap(PC,EKeys::F4);Next(1);break;
        case 1:
            Test->TestEqual(TEXT("Expected class"),D->PlayerJob,Attack<2?FString(TEXT("swordsman")):FString(TEXT("magician")));
            Test->TestEqual(TEXT("Class change clears A"),Comparison(D),FString(TEXT("no-reference")));
            ClickBuild(PC,Attack<2?6:7);Tap(PC,EKeys::C);Next(100);break;
        case 100:
            if(!ReadyDraft(D))break;SetDraft(PC,VectorA());Click(PC,520,418);FrozenA=Encode(Parse(D->StatComparisonSnapshot())->GetObjectField(TEXT("reference")));
            Test->TestEqual(TEXT("Pin exact135"),Comparison(D),FString(TEXT("same-cost")));Test->TestEqual(TEXT("A actual spent135"),Parse(FrozenA)->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("ledger"))->GetNumberField(TEXT("spent")),135.);
            Step(PC,0,1);Test->TestEqual(TEXT("Different cost refuses equal label"),Comparison(D),FString(TEXT("cost-mismatch")));Capture(D,Attack<2?TEXT("sword-cost-mismatch"):TEXT("mage-cost-mismatch"));Next(2,.7);break;
        case 2:
        {
            if(!ReadyDraft(D))break;SetDraft(PC,VectorB());Test->TestEqual(TEXT("Different vector same issued cost"),Comparison(D),FString(TEXT("same-cost")));
            FrozenBeforePause=D->StatComparisonSnapshot();Tap(PC,EKeys::Escape);Next(20);break;
        }
        case 20:
            Test->TestTrue(TEXT("Escape processed by engine"),PC->IsPaused());Click(PC,520,418);Click(PC,720,418);Test->TestFalse(TEXT("Paused direct pin refused"),D->PinStatsReference());Test->TestFalse(TEXT("Paused direct clear refused"),D->ClearStatsReference());Test->TestEqual(TEXT("Paused buttons preserve A/B"),D->StatComparisonSnapshot(),FrozenBeforePause);Tap(PC,EKeys::Enter);Next(21);break;
        case 21:
        {
            Test->TestFalse(TEXT("Enter processed by engine"),PC->IsPaused());
            {const auto R=D->ProfileRules;D->ProfileRules.Reset();Test->TestEqual(TEXT("Source unavailable explicit"),Comparison(D),FString(TEXT("source-mismatch")));Test->TestFalse(TEXT("Unavailable source cannot replace A"),D->PinStatsReference());D->ProfileRules=R;}
            CheckA(D);Capture(D,Attack<2?TEXT("sword-equal-1280"):TEXT("mage-equal-1280"));Next(3,.7);break;
        }
        case 3:GEngine->Exec(PC->GetWorld(),TEXT("r.SetRes 1024x768w"));Next(4,1);break;
        case 4:
            {int32 W,H;PC->GetViewportSize(W,H);Test->TestEqual(TEXT("Width1024"),W,1024);Test->TestEqual(TEXT("Height768"),H,768);}CheckA(D);Capture(D,Attack<2?TEXT("sword-equal-1024"):TEXT("mage-equal-1024"));Next(5,.7);break;
        case 5:
            Click(PC,300,418);Test->TestFalse(TEXT("Cancel closes B"),D->IsEditingStats());CheckA(D);Tap(PC,EKeys::C);Next(50);break;
        case 50:
            if(!ReadyDraft(D))break;SetDraft(PC,VectorA());CheckA(D);Click(PC,100,418);CheckA(D);
            GEngine->Exec(PC->GetWorld(),TEXT("r.SetRes 1280x720w"));Next(10,1);break;
        case 10:Issued=D->BuildPreviewSnapshot();Tap(PC,EKeys::F3);Next(11,.25);break;
        case 11:
            Test->TestTrue(TEXT("Real custom round running"),D->IsRunning());Test->TestEqual(TEXT("Issued equals applied preview"),Encode(D->PlayerProfile),Issued);
            Test->TestFalse(TEXT("Running pin rejected"),D->PinStatsReference());Test->TestFalse(TEXT("Running clear rejected"),D->ClearStatsReference());
            PC->GetPawn()->SetActorLocation(FVector(0,-300,92));D->Enemy->SetActorLocation(FVector(0,-100,92));Tap(PC,EKeys::Tab);Next(12,.2);break;
        case 12:Resource=D->PublicPlayer()->GetNumberField(TEXT("resource"));Tap(PC,EKeys::One);Next(13,.1);break;
        case 13:if(Bind(D)){Capture(D,*FString::Printf(TEXT("attack-%d"),Attack));Next(14,.7);}break;
        case 14:Tap(PC,EKeys::F8);Next(15);break;
        case 15:
            CheckA(D);Save(D->FeedbackSnapshot(),*FString::Printf(TEXT("attack-%d-summary.json"),Attack));
            if(Attack%2==0){++Attack;Tap(PC,EKeys::C);Next(150);}else{Tap(PC,EKeys::C);Next(151);}break;
        case 150:
            if(!ReadyDraft(D))break;SetDraft(PC,VectorB());Test->TestEqual(TEXT("Applied B remains equal cost"),Comparison(D),FString(TEXT("same-cost")));Click(PC,100,418);CheckA(D);Next(10);break;
        case 151:
            if(!ReadyDraft(D))break;Click(PC,720,418);Test->TestEqual(TEXT("Clear A via product button"),Comparison(D),FString(TEXT("no-reference")));Click(PC,520,418);Click(PC,300,418);
            D->HandleKey(EKeys::H);ClickBuild(PC,Attack<2?0:3);Test->TestTrue(TEXT("Preset preserves pinned A"),D->StatReference.Profile().IsValid());
            if(Attack==1){++Attack;Tap(PC,EKeys::F4);Next(1);}else{Tap(PC,EKeys::F12);Next(152);}break;
        case 152:
            Test->TestEqual(TEXT("Exercise clears A"),Comparison(D),FString(TEXT("no-reference")));Test->TestFalse(TEXT("Fixed exercise pin rejected"),D->PinStatsReference());return true;
        }
        return false;
    }
private:
    TArray<int32> VectorA() const{return Attack<2?TArray<int32>{24,15,1,1,18,1}:TArray<int32>{1,1,15,24,18,1};}
    TArray<int32> VectorB() const{return Attack<2?TArray<int32>{1,24,15,1,1,18}:TArray<int32>{1,1,24,18,15,1};}
    bool ReadyDraft(UDuelSceneComponent* D)
    {if(D->IsEditingStats()&&Parse(D->StatDraftSnapshot()).IsValid())return true;Test->AddError(TEXT("Expected open stat editor after engine input tick: ")+D->Status);Capture(D,TEXT("draft-not-open"));Next(99,1);return false;}
    void SetDraft(AForestController* PC,const TArray<int32>& Wanted)
    {const TCHAR* N[]={TEXT("str"),TEXT("agi"),TEXT("vit"),TEXT("int"),TEXT("dex"),TEXT("luk")};for(int32 Pass=0;Pass<2;++Pass)for(int32 I=0;I<6;++I){const int32 At=Parse(PC->Duel->StatDraftSnapshot())->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("stats"))->GetNumberField(N[I]);const int32 Delta=Pass==0?-1:1;if((Wanted[I]-At)*Delta<=0)continue;for(int32 K=0;K<FMath::Abs(Wanted[I]-At);++K)Step(PC,I,Delta);}for(int32 I=0;I<6;++I)Test->TestEqual(TEXT("HUD exact desired stat"),Parse(PC->Duel->StatDraftSnapshot())->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("stats"))->GetNumberField(N[I]),double(Wanted[I]));}
    void CheckA(UDuelSceneComponent* D){Test->TestEqual(TEXT("A immutable across draft/cancel/apply/reopen"),Encode(Parse(D->StatComparisonSnapshot())->GetObjectField(TEXT("reference"))),FrozenA);}
    bool Bind(UDuelSceneComponent* D)
    {
        const auto C=Parse(D->Snapshot()),K=D->Session->Skill(TEXT("player"),Attack<2?TEXT("break"):TEXT("frost"));const auto E=C->GetArrayField(TEXT("events"));int32 Start=-1,Launch=-1,Hit=-1;
        for(int32 I=0;I<E.Num();++I){const auto V=E[I]->AsObject();FString S;if(V->GetStringField(TEXT("actorId"))!=TEXT("player")||!V->TryGetStringField(TEXT("skillId"),S)||S!=K->GetStringField(TEXT("id")))continue;const auto T=V->GetStringField(TEXT("type"));if(T==TEXT("cast-started"))Start=I;if(T==TEXT("cast-launched"))Launch=I;if(T==TEXT("damage")&&FCString::Atod(*V->GetStringField(TEXT("detail")))>0)Hit=I;}
        if(Start<0||Launch<0||Hit<0)return false;
        Test->TestEqual(TEXT("Exact issued cast timing"),E[Launch]->AsObject()->GetNumberField(TEXT("at"))-E[Start]->AsObject()->GetNumberField(TEXT("at")),K->GetNumberField(TEXT("castMs")));
        Test->TestEqual(TEXT("Exact actual paid resource"),Resource-D->PublicPlayer()->GetNumberField(TEXT("resource")),K->GetNumberField(TEXT("cost")));
        auto B=MakeShared<FJsonObject>();B->SetObjectField(TEXT("issued"),D->PlayerProfile);B->SetObjectField(TEXT("skill"),K);B->SetNumberField(TEXT("resourceBefore"),Resource);B->SetNumberField(TEXT("resourceAfter"),D->PublicPlayer()->GetNumberField(TEXT("resource")));B->SetNumberField(TEXT("startIndex"),Start);B->SetNumberField(TEXT("launchIndex"),Launch);B->SetNumberField(TEXT("damageIndex"),Hit);Save(Encode(B),*FString::Printf(TEXT("attack-%d-binding.json"),Attack));return true;
    }
    void ClickBuild(AForestController* PC,int32 I){int32 W,H;PC->GetViewportSize(W,H);const double S=FMath::Min(double(W)/1280,double(H)/720);PC->Duel->HandleClick(FVector2D(W*.5+(-387+I*96)*S,H*.5+52*S));}
    void Click(AForestController* PC,double X,double Y){int32 W,H;PC->GetViewportSize(W,H);const double S=FMath::Min(double(W)/1280,double(H)/720);Test->TestTrue(TEXT("Product modal consumes input"),PC->Duel->HandleClick(FVector2D(W*.5+(-450+X)*S,H*.5+(-180+Y)*S)));}
    void Step(AForestController* PC,int32 I,int32 Delta){Click(PC,Delta<0?201:253,125+I*40);}
    static TSharedPtr<FJsonObject> Parse(const FString& S){TSharedPtr<FJsonObject> O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
    static FString Encode(const TSharedPtr<FJsonObject>& O){FString S;FJsonSerializer::Serialize(O.ToSharedRef(),TJsonWriterFactory<>::Create(&S));return S;}
    static FString Comparison(UDuelSceneComponent* D){return Parse(D->StatComparisonSnapshot())->GetStringField(TEXT("status"));}
    static void Tap(AForestController* PC,FKey K){for(const auto E:{IE_Pressed,IE_Released})PC->InputKey(FInputKeyEventArgs(GEngine->GameViewport->Viewport,INPUTDEVICEID_NONE,K,E,E==IE_Pressed?1.f:0.f,false,FPlatformTime::Cycles64()));}
    void Next(int32 P,double Delay=.15){Phase=P;Wait=FPlatformTime::Seconds()+Delay;}
    void Save(const FString& S,const TCHAR* Name){Test->TestTrue(FString(TEXT("Evidence saved: "))+Name,FFileHelper::SaveStringToFile(S,*(Output/Name)));}
    void Capture(UDuelSceneComponent* D,const TCHAR* Name){D->PC->PauseForFocusLoss();CaptureClock=D->Clock();Capturing=true;Save(D->StatComparisonSnapshot(),*(FString(Name)+TEXT("-comparison.json")));if(D->IsRunning()){Save(D->Snapshot(),*(FString(Name)+TEXT("-core.json")));Save(D->TrainingTrace(),*(FString(Name)+TEXT("-trace.json")));}FScreenshotRequest::RequestScreenshot(Output/(FString(Name)+TEXT(".png")),true,false);}
    FAutomationTestBase* Test;double Started,Wait=0,Resource=0;int32 Phase=0,Attack=0;bool Capturing=false;int64 CaptureClock=0;FString Output,FrozenA,Issued,FrozenBeforePause;
};
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FStatComparisonScene,"Runehaven.Scene.StatComparison",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FStatComparisonScene::RunTest(const FString&){AddCommand(new FStatComparisonSceneCommand(this));return true;}
#endif
