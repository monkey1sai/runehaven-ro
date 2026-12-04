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

// Engine-dispatched keys and the same screen click handler as the player. No stat/CD writes.
class FExerciseSceneCommand : public IAutomationLatentCommand
{
public:
    explicit FExerciseSceneCommand(FAutomationTestBase* In):Test(In),Started(FPlatformTime::Seconds())
    {if(!FParse::Value(FCommandLine::Get(),TEXT("ReportExportPath="),Output))Output=FPaths::ProjectSavedDir()/TEXT("ExerciseAcceptance");IFileManager::Get().MakeDirectory(*Output,true);}
    bool Update() override
    {
        const double Now=FPlatformTime::Seconds();AForestController* PC=nullptr;
        for(const auto& C:GEngine->GetWorldContexts())if(C.WorldType==EWorldType::Game||C.WorldType==EWorldType::PIE)PC=Cast<AForestController>(UGameplayStatics::GetPlayerController(C.World(),0));
        if(!PC||!PC->Duel)return false;auto* D=PC->Duel.Get();
        if(Phase==98){if(Now<Wait)return false;Restore(PC);return true;}
        if(Now-Started>95||D->Phase==TEXT("fault"))return Fail(D,*FString::Printf(TEXT("Exercise acceptance failed phase=%d mode=%d clock=%lld paused=%d selected=%s status=%s"),Phase,D->ExerciseMode,D->Clock(),PC->IsPaused(),*D->Selected,*D->Status));
        if(Phase==0&&Now-Started>3)
        {Restore(PC);PC->ResetView();if(!Test->TestNotNull(TEXT("Optional exercise data loaded"),D->ExerciseBook.Get()))return true;Tap(PC,EKeys::F12);Wait=Now+.2;Phase=1;}
        else if(Phase==1&&Now>Wait)
        {Test->TestEqual(TEXT("Native mode selection"),D->ExerciseMode,1);Tap(PC,EKeys::F3);Phase=2;}
        else if(Phase==2&&D->Clock()>200)
        {Tap(PC,EKeys::Tab);Tap(PC,EKeys::F7);Tap(PC,EKeys::F10);Tap(PC,EKeys::F12);Wait=Now+.2;Phase=3;}
        else if(Phase==3&&Now>Wait)
        {Test->TestEqual(TEXT("Fixed build protected"),D->Preset,3);Test->TestFalse(TEXT("Exercise cannot enable tactical AI"),D->bTactical);Test->TestEqual(TEXT("Cannot switch live exercise"),D->ExerciseMode,1);Tap(PC,EKeys::Five);Wait=Now+.25;Phase=4;}
        else if(Phase==4&&Now>Wait)
        {Test->TestFalse(TEXT("Empty interrupt did not pass"),D->Exercise.Passed());Tap(PC,EKeys::F8);Wait=Now+.2;Phase=5;}
        else if(Phase==5&&Now>Wait)
        {Test->TestTrue(TEXT("Stop is incomplete"),D->Exercise.Finished()&&!D->Exercise.Passed());Capture(D,TEXT("incomplete"));Wait=Now+.6;Phase=6;}
        else if(Phase==6&&Now>Wait){Tap(PC,EKeys::F3);Wait=Now+.3;Phase=7;}
        else if(Phase==7&&Now>Wait)
        {Test->TestFalse(TEXT("Replay resets summary"),D->Exercise.Finished());PC->PauseForFocusLoss();PausedClock=D->Clock();Wait=Now+.6;Phase=8;}
        else if(Phase==8&&Now>Wait)
        {Test->TestEqual(TEXT("Pause freezes clock"),D->Clock(),PausedClock);PC->Resume();Tap(PC,EKeys::Tab);Phase=9;}
        else if(Phase==9)
        {const auto Cast=D->Session->Observation(TEXT("enemy"),*D->Tactics).Cast;if(Cast&&Cast->Key==TEXT("recover")){Test->TestEqual(TEXT("Selection processed before interrupt"),D->Selected,FString(TEXT("enemy")));Tap(PC,EKeys::Five);Phase=10;}}
        else if(Phase==10&&D->Exercise.Finished())
        {Test->TestTrue(TEXT("Real recovery interrupt succeeds"),D->Exercise.Passed());Capture(D,TEXT("interrupt-result"));Wait=Now+.7;Phase=11;}
        else if(Phase==11&&Now>Wait){Tap(PC,EKeys::F12);Wait=Now+.2;Phase=12;}
        else if(Phase==12&&Now>Wait){Test->TestEqual(TEXT("Escape exercise selected"),D->ExerciseMode,2);Tap(PC,EKeys::F3);Wait=Now+.3;Phase=13;}
        else if(Phase==13&&Now>Wait)
        {Tap(PC,EKeys::Tab);if(!Move(PC,FVector(0,-490,5)))return Fail(D,TEXT("Escape ground click failed"));Phase=14;}
        else if(Phase==14&&!PC->IsClickMoving())
        {Test->TestTrue(TEXT("Actually moved away before shift"),PC->GetPawn()->GetActorLocation().Y< -400);Tap(PC,EKeys::E);Phase=15;}
        else if(Phase==15&&D->SkillStatus(TEXT("frost"))==TEXT("Ready"))
        {Tap(PC,EKeys::One);Phase=16;}
        else if(Phase==16&&D->Exercise.Finished())
        {Test->TestTrue(TEXT("Actual shift plus damage succeeds"),D->Exercise.Passed());Capture(D,TEXT("escape-result"));Wait=Now+.7;Phase=17;}
        else if(Phase==17&&Now>Wait){Tap(PC,EKeys::F12);Wait=Now+.2;Phase=18;}
        else if(Phase==18&&Now>Wait){Test->TestEqual(TEXT("Cover exercise selected"),D->ExerciseMode,3);Tap(PC,EKeys::F3);Wait=Now+.3;Phase=19;}
        else if(Phase==19&&Now>Wait)
        {Tap(PC,EKeys::Three);if(!Move(PC,FVector(434,300,5)))return Fail(D,TEXT("Cover ground click failed"));Phase=20;}
        else if(Phase==20&&!PC->IsClickMoving()&&D->SkillStatus(TEXT("recover"))==TEXT("Ready"))
        {Test->TestTrue(TEXT("Actual cover movement exceeds 100cm"),FVector2D::Distance(FVector2D(PC->GetPawn()->GetActorLocation()),FVector2D(500,100))>=100);Test->TestFalse(TEXT("Actual pillar blocks LOS"),D->CanSeeEnemy());Tap(PC,EKeys::Six);Phase=21;}
        else if(Phase==21&&D->Exercise.Finished())
        {Test->TestTrue(TEXT("Actual covered recovery succeeds"),D->Exercise.Passed());Capture(D,TEXT("cover-result"));Wait=Now+.7;Phase=22;}
        else if(Phase==22&&Now>Wait)
        {int32 W,H;PC->GetViewportSize(W,H);const double Scale=FMath::Min(double(W)/1280,double(H)/720);const auto Before=PC->GetPawn()->GetActorLocation();D->HandleClick(FVector2D(453*Scale,27*Scale));Test->TestTrue(TEXT("Mode HUD consumes screen click"),D->HandleClick(FVector2D(W-200*Scale,190*Scale)));Test->TestEqual(TEXT("HUD click selected free mode"),D->ExerciseMode,0);Test->TestFalse(TEXT("HUD click cannot start traversal"),PC->IsClickMoving());Test->TestTrue(TEXT("HUD click did not move actor"),Before.Equals(PC->GetPawn()->GetActorLocation()));Tap(PC,EKeys::F3);Wait=Now+.4;Phase=23;}
        else if(Phase==23&&Now>Wait)
        {Test->TestTrue(TEXT("Free training still runs"),D->IsRunning());Test->TestFalse(TEXT("Free mode has no exercise observer state"),D->Exercise.Active());Tap(PC,EKeys::F8);GEngine->Exec(PC->GetWorld(),TEXT("r.SetRes 1024x768w"));Wait=Now+1;Phase=24;}
        else if(Phase==24&&Now>Wait)
        {int32 W,H;PC->GetViewportSize(W,H);const double Scale=FMath::Min(double(W)/1280,double(H)/720);D->HandleClick(FVector2D(453*Scale,27*Scale));Test->TestTrue(TEXT("Scaled HUD consumes selection click"),D->HandleClick(FVector2D(W-200*Scale,190*Scale)));Test->TestEqual(TEXT("Scaled click selects exercise"),D->ExerciseMode,1);Capture(D,TEXT("scaled-selection"));Wait=Now+.7;Phase=25;}
        else if(Phase==25&&Now>Wait)
        {Restore(PC);GEngine->Exec(PC->GetWorld(),TEXT("r.SetRes 1280x720w"));return true;}
        return false;
    }
private:
    bool Move(AForestController* PC,FVector Goal){FVector2D Screen;return PC->ProjectWorldLocationToScreen(Goal,Screen)&&PC->MoveAtScreenPosition(Screen);}
    void Restore(AForestController* PC){PC->Resume();auto* D=PC->Duel.Get();if(D->IsRunning())D->HandleKey(EKeys::F8);for(int I=0;D->ExerciseMode>0&&I<3;++I)D->HandleKey(EKeys::F12);Test->TestEqual(TEXT("Fixture restored to Free through mode handler"),D->ExerciseMode,0);}
    bool Fail(UDuelSceneComponent* D,const TCHAR* Why){Test->AddError(Why);Capture(D,TEXT("failure"));Wait=FPlatformTime::Seconds()+.4;Phase=98;return false;}
    void Capture(UDuelSceneComponent* D,const TCHAR* Name)
    {const FString Base=Output/(TEXT("exercise-")+FString(Name));FFileHelper::SaveStringToFile(D->ExerciseSnapshot(),*(Base+TEXT("-summary.json")));FFileHelper::SaveStringToFile(D->Snapshot(),*(Base+TEXT("-core.json")));FFileHelper::SaveStringToFile(D->TrainingTrace(),*(Base+TEXT("-trace.json")));FScreenshotRequest::RequestScreenshot(Base+TEXT(".png"),true,false);}
    static void Tap(AForestController* PC,FKey K){for(const auto Event:{IE_Pressed,IE_Released})PC->InputKey(FInputKeyEventArgs(GEngine->GameViewport->Viewport,INPUTDEVICEID_NONE,K,Event,Event==IE_Pressed?1.f:0.f,false,FPlatformTime::Cycles64()));}
    FAutomationTestBase* Test;double Started,Wait=0;int32 Phase=0;int64 PausedClock=0;FString Output;
};
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FSceneExerciseTest,"Runehaven.Scene.Exercises",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FSceneExerciseTest::RunTest(const FString&){AddCommand(new FExerciseSceneCommand(this));return true;}
#endif
