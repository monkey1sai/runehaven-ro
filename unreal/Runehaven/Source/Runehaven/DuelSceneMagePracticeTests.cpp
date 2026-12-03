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
#include "Serialization/JsonSerializer.h"
#include "UnrealClient.h"

// Real background game, product HUD and dispatched keys. Only arena placement is
// a fixture; authority owns HP, resource, CD, RNG, AI and all result events.
class FMagePracticeSceneCommand : public IAutomationLatentCommand
{
public:
    explicit FMagePracticeSceneCommand(FAutomationTestBase* In):Test(In),Started(FPlatformTime::Seconds()){FParse::Value(FCommandLine::Get(),TEXT("ReportExportPath="),Output);}
    bool Update() override
    {
        AForestController* PC=nullptr;for(const auto& C:GEngine->GetWorldContexts())if(C.WorldType==EWorldType::Game||C.WorldType==EWorldType::PIE)PC=Cast<AForestController>(UGameplayStatics::GetPlayerController(C.World(),0));if(!PC||!PC->Duel)return false;
        auto* D=PC->Duel.Get();const double Now=FPlatformTime::Seconds();if(Phase==99){if(Now<Wait)return false;PC->Resume();return true;}
        if(Now-Started>155||D->Phase==TEXT("fault")){Test->AddError(FString::Printf(TEXT("Mage practice phase%d config%d clock%lld: %s"),Phase,Config,D->Clock(),*D->Status));Capture(D,TEXT("failure"));Phase=99;Wait=Now+1;return false;}
        if(Now<Wait)return false;if(Capturing){Test->TestEqual(TEXT("Capture freezes simulation"),D->Clock(),CaptureClock);PC->Resume();Capturing=false;}
        switch(Phase)
        {
        case 0:
            if(Now-Started<3)return false;PC->Resume();PC->ResetView();Test->TestFalse(TEXT("Default is Free"),D->IsMagePractice());
            PC->PauseForFocusLoss();Test->TestFalse(TEXT("Paused cannot enable"),D->SelectMagePractice(true));PC->Resume();
            Test->TestTrue(TEXT("Old editor opens"),D->OpenStatEditor());Test->TestFalse(TEXT("Draft cannot enable"),D->SelectMagePractice(true));D->CancelStats();D->CycleExercise();Test->TestFalse(TEXT("Exercise cannot enable"),D->SelectMagePractice(true));for(int32 I=0;I<3;++I)D->CycleExercise();
            Click(PC,328,27);Click(PC,60,162);if(!Test->TestTrue(TEXT("HUD enables mode"),D->IsMagePractice()))return true;Capture(D,TEXT("entry"));Next(30,.7);break;
        case 30:Tap(PC,EKeys::B);Next(31);break;
        case 31:Test->TestEqual(TEXT("Keyboard B selects mixed B"),D->MageMixed,1);Tap(PC,EKeys::M);Next(32);break;
        case 32:Test->TestFalse(TEXT("Keyboard M leaves mode"),D->IsMagePractice());Tap(PC,EKeys::M);Next(1);break;
        case 1:
        {
            const int32 Mixed=Config/5,Policy=Config%5;Click(PC,Mixed?210:100,190);
            if(Policy!=D->MagePolicy){Click(PC,350,190);Next(1);break;}
            Test->TestEqual(TEXT("Selected exact mixed"),D->MageMixed,Mixed);const auto BeforeGuards=D->BuildPreviewSnapshot();
            Test->TestFalse(TEXT("Direct preset guarded"),D->SelectBuild(0));Test->TestFalse(TEXT("Direct editor guarded"),D->OpenStatEditor());D->CycleExercise();Test->TestEqual(TEXT("Direct exercise guarded"),D->ExerciseMode,0);
            for(const FKey K:{EKeys::F4,EKeys::F5,EKeys::F7,EKeys::F9,EKeys::F11,EKeys::F12,EKeys::F6,EKeys::F10,EKeys::C})D->HandleKey(K);
            Test->TestEqual(TEXT("Setup guards retain exact issued"),D->BuildPreviewSnapshot(),BeforeGuards);Tap(PC,EKeys::F3);Next(2,.3);break;
        }
        case 2:
        {
            if(!Test->TestTrue(TEXT("Product starts mode"),D->IsRunning()&&D->Session.IsValid()))return true;
            Test->TestTrue(TEXT("Enemy AI starts automatically"),D->bTactical&&D->Session->AIEnabled(TEXT("enemy")));Test->TestFalse(TEXT("Player remains manual"),D->Session->AIEnabled(TEXT("player")));
            const auto O=D->Session->Observation(TEXT("enemy"),*D->ClassicTactics);Test->TestEqual(TEXT("Selected strategy actually bound"),O.MageStrategy,Config%5?FDuelMagePractice::StrategyId(Config%5):FString());
            Test->TestEqual(TEXT("Enemy remains INT40"),D->EnemyProfile->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("stats"))->GetNumberField(TEXT("int")),40.);
            Test->TestFalse(TEXT("Live mode switch rejected"),D->SelectMagePractice(false));Test->TestFalse(TEXT("Live mixed rejected"),D->SelectMageMixed(1));Test->TestFalse(TEXT("Live policy rejected"),D->SelectMagePolicy(0));
            if(Config==9){PC->GetPawn()->SetActorLocation(FVector(0,-300,92));D->Enemy->SetActorLocation(FVector(200,-100,92));Tap(PC,EKeys::Tab);Next(5,.2);}
            else{Tap(PC,EKeys::F8);Next(3);}break;
        }
        case 3:
            if(!Audit(D,TEXT("selection")))return true;
            if(++Config<10){Click(PC,328,27);Next(1);break;}return true;
        case 5:
            if(!Test->TestTrue(TEXT("Visible selected partner"),D->Selected==TEXT("enemy")&&D->PublicEnemy().IsValid()))return true;
            Key(PC,EKeys::D,IE_Pressed);Next(6,.3);break;
        case 6:Key(PC,EKeys::D,IE_Released);Tap(PC,EKeys::R);Next(7,.2);break;
        case 7:
            if(D->SkillBlockReason(TEXT("frost")).IsEmpty()){Tap(PC,EKeys::One);Next(8,.2);}break;
        case 8:
            if(!Has(D,TEXT("damage"),TEXT("player"))){if(D->IsRunning()&&D->SkillBlockReason(TEXT("frost")).IsEmpty()){Tap(PC,EKeys::One);Wait=Now+.2;}break;}Capture(D,TEXT("manual-damage-exchange"));Next(9,.7);break;
        case 9:
            if(!D->IsRunning()){Test->AddError(TEXT("Encounter ended before manual recovery"));return true;}
            if(D->SkillBlockReason(TEXT("recover")).IsEmpty()){Tap(PC,EKeys::Six);Next(10,.2);}break;
        case 10:
            if(!HasRecoveryOutcome(D))break;
            Capture(D,TEXT("manual-recovery-outcome"));Next(11,.7);break;
        case 11:
            if(D->IsRunning()&&D->SkillBlockReason(TEXT("interrupt")).IsEmpty()){Tap(PC,EKeys::Five);Next(12,.2);}else if(!D->IsRunning()){Next(13);}break;
        case 12:
            if(!Has(D,TEXT("interrupted"),TEXT("player"))&&!Has(D,TEXT("interrupt-missed"),TEXT("player")))break;
            Capture(D,TEXT("manual-interrupt-outcome"));Next(13,.7);break;
        case 13:if(D->IsRunning())Tap(PC,EKeys::F8);Next(14);break;
        case 14:
            if(!Audit(D,TEXT("manual")))return true;Tap(PC,EKeys::F1);Next(15);break;
        case 15:
            Test->TestTrue(TEXT("F1 summary"),D->bShowSummary);Test->TestFalse(TEXT("Summary rejects direct mixed"),D->SelectMageMixed(0));Test->TestFalse(TEXT("Summary rejects direct policy"),D->SelectMagePolicy(0));Test->TestFalse(TEXT("Summary rejects direct mode"),D->SelectMagePractice(false));Tap(PC,EKeys::M);Tap(PC,EKeys::B);ClickSummaryPage(PC);if(!Test->TestTrue(TEXT("HUD opens key exchanges"),D->bShowNotes))return true;Frozen=D->NotesSnapshot();Capture(D,TEXT("two-round-recap"));Next(16,.7);break;
        case 16:
            Test->TestTrue(TEXT("Summary dispatched M leaves mode unchanged"),D->IsMagePractice());Test->TestEqual(TEXT("Summary dispatched B leaves mixed unchanged"),D->MageMixed,1);Tap(PC,EKeys::G);Next(17);break;
        case 17:
            Test->TestFalse(TEXT("G page priority preserves strategy"),D->bShowNotes);Test->TestEqual(TEXT("G summary does not cycle strategy"),D->MagePolicy,4);Tap(PC,EKeys::F3);Next(18,.3);break;
        case 18:
            Test->TestTrue(TEXT("Same-setup replay started"),D->IsRunning()&&D->Session->AIEnabled(TEXT("enemy")));Test->TestEqual(TEXT("Replay keeps mixed"),D->MageMixed,1);Test->TestEqual(TEXT("Replay keeps strategy"),D->MagePolicy,4);Test->TestEqual(TEXT("Restart keeps completed history"),D->NotesSnapshot(),Frozen);Tap(PC,EKeys::F8);Next(19);break;
        case 19:
            Test->TestEqual(TEXT("Retain only two"),D->CompletedNotes.Num(),2);Frozen=D->NotesSnapshot();Click(PC,328,27);Click(PC,100,190);Click(PC,350,190);Test->TestEqual(TEXT("Closed notes allow mixed change"),D->MageMixed,0);Test->TestEqual(TEXT("Closed notes allow strategy change"),D->MagePolicy,0);Test->TestEqual(TEXT("New selections cannot relabel history"),D->NotesSnapshot(),Frozen);
            Click(PC,60,162);Test->TestFalse(TEXT("HUD leaves mode"),D->IsMagePractice());Test->TestTrue(TEXT("Free keeps valid mixed profile"),D->HasCustomStats());Test->TestTrue(TEXT("Free editor restored"),D->OpenStatEditor());D->CancelStats();Tap(PC,EKeys::F3);Next(20,.3);break;
        case 20:
            Test->TestTrue(TEXT("Legacy Free round starts"),D->IsRunning());Test->TestFalse(TEXT("Free does not auto enable opponent"),D->Session->AIEnabled(TEXT("enemy")));Tap(PC,EKeys::F8);Next(21);break;
        case 21:Save(D->NotesSnapshot(),TEXT("final-notes.json"));Save(D->FeedbackSnapshot(),TEXT("final-feedback.json"));Save(Log,TEXT("input-log.txt"));return true;
        }
        return false;
    }
private:
    static TSharedPtr<FJsonObject> Parse(const FString& S){TSharedPtr<FJsonObject> O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
    bool Has(UDuelSceneComponent* D,const TCHAR* Type,const TCHAR* Actor){const auto O=Parse(D->Snapshot());if(!O)return false;for(const auto& V:O->GetArrayField(TEXT("events"))){auto E=V->AsObject();if(E->GetStringField(TEXT("type"))==Type&&E->GetStringField(TEXT("actorId"))==Actor)return true;}return false;}
    bool HasRecoveryOutcome(UDuelSceneComponent* D){const auto O=Parse(D->Snapshot());if(!O)return false;const auto Id=D->Session->Skill(TEXT("player"),TEXT("recover"))->GetStringField(TEXT("id"));for(const auto& V:O->GetArrayField(TEXT("events"))){auto E=V->AsObject();FString Skill;E->TryGetStringField(TEXT("skillId"),Skill);const auto Type=E->GetStringField(TEXT("type"));if(Skill==Id&&(Type==TEXT("resource-restored")||Type==TEXT("cast-cancelled")))return true;}return false;}
    bool Audit(UDuelSceneComponent* D,const TCHAR* Name)
    {
        if(!Test->TestTrue(TEXT("Round completed notes available"),!D->IsRunning()&&!D->CompletedNotes.IsEmpty()))return false;
        const auto R=Parse(D->CompletedNotes.Last()),C=R->GetObjectField(TEXT("context"));Test->TestTrue(TEXT("Valid passive recap"),R->GetBoolField(TEXT("valid")));Test->TestEqual(TEXT("Frozen selected strategy"),C->GetStringField(TEXT("mageStrategy")),FDuelMagePractice::StrategyId(Config%5));Test->TestEqual(TEXT("Frozen selected mixed"),C->GetStringField(TEXT("mixed")),FString(Config/5?TEXT("custom-b"):TEXT("custom-a")));
        Save(D->Snapshot(),*(FString(Name)+TEXT("-core.json")));Save(D->TrainingTrace(),*(FString(Name)+TEXT("-trace.json")));Save(D->NotesSnapshot(),*(FString(Name)+TEXT("-notes.json")));Save(D->MagePracticeSnapshot(),*(FString(Name)+TEXT("-setup.json")));return true;
    }
    void Key(AForestController* PC,FKey K,EInputEvent E){Log+=FString::Printf(TEXT("config%d key %s %d\n"),Config,*K.ToString(),int32(E));PC->InputKey(FInputKeyEventArgs(GEngine->GameViewport->Viewport,INPUTDEVICEID_NONE,K,E,E==IE_Pressed?1.f:0.f,false,FPlatformTime::Cycles64()));}
    void Tap(AForestController* PC,FKey K){Key(PC,K,IE_Pressed);Key(PC,K,IE_Released);}
    void Click(AForestController* PC,double X,double Y){int32 W,H;PC->GetViewportSize(W,H);const double S=FMath::Min(double(W)/1280,double(H)/720);Log+=FString::Printf(TEXT("config%d hud %.0f %.0f\n"),Config,X,Y);Test->TestTrue(TEXT("Product HUD consumes click"),PC->Duel->HandleClick(FVector2D(X*S,Y*S)));Test->TestFalse(TEXT("HUD cannot start world move"),PC->IsClickMoving());}
    void ClickSummaryPage(AForestController* PC){int32 W,H;PC->GetViewportSize(W,H);const double S=FMath::Min(double(W)/1280,double(H)/720);Test->TestTrue(TEXT("Recap page HUD"),PC->Duel->HandleClick(FVector2D(W*.5-320*S,H*.5+10*S)));}
    void Next(int32 P,double Delay=.15){Phase=P;Wait=FPlatformTime::Seconds()+Delay;}
    void Save(const FString& S,const TCHAR* Name){Test->TestTrue(TEXT("QA export"),FFileHelper::SaveStringToFile(S,*(Output/FString::Printf(TEXT("config%d-%s"),Config,Name))));}
    void Capture(UDuelSceneComponent* D,const TCHAR* Name){D->PC->PauseForFocusLoss();CaptureClock=D->Clock();Capturing=true;Save(D->Snapshot(),*(FString(Name)+TEXT("-core.json")));Save(D->TrainingTrace(),*(FString(Name)+TEXT("-trace.json")));Save(D->NotesSnapshot(),*(FString(Name)+TEXT("-notes.json")));Save(D->BuildPreviewSnapshot(),TEXT("issued.json"));Save(Log,TEXT("input-log.txt"));FScreenshotRequest::RequestScreenshot(Output/FString::Printf(TEXT("config%d-%s.png"),Config,Name),true,false);}
    FAutomationTestBase* Test;double Started,Wait=0;int32 Phase=0,Config=0;int64 CaptureClock=0;bool Capturing=false;FString Output,Frozen,Log;
};
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FMagePracticeScene,"Runehaven.Scene.MagePractice",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FMagePracticeScene::RunTest(const FString&){AddCommand(new FMagePracticeSceneCommand(this));return true;}
#endif
