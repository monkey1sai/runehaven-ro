#include "DuelScene.h"
#include "ForestGame.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/AutomationTest.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "UnrealClient.h"

class FSceneV2Command : public IAutomationLatentCommand
{
public:
    explicit FSceneV2Command(FAutomationTestBase* In):Test(In),Started(FPlatformTime::Seconds()){}
    bool Update() override
    {
        const double Now=FPlatformTime::Seconds();AForestController* PC=nullptr;
        for(const auto& C:GEngine->GetWorldContexts())if(C.WorldType==EWorldType::Game||C.WorldType==EWorldType::PIE)PC=Cast<AForestController>(UGameplayStatics::GetPlayerController(C.World(),0));
        if(!PC||!PC->Duel)return false;auto* D=PC->Duel.Get();
        if(Now-Started>60){Test->AddError(TEXT("V2 scene timed out"));return true;}
        if(PC->IsPaused()&&Phase>0)
        {if(Now>CaptureUntil){Test->AddError(TEXT("Unexpected V2 pause: ")+D->Status);return true;}PC->Resume();return false;}
        if(Phase==0&&Now-Started>3)
        {
            PC->Resume();if(D->IsRunning())D->HandleKey(EKeys::F8);PC->ResetView();D->PlayerJob=D->EnemyJob=TEXT("swordsman");D->Preset=4;D->StartRound();Phase=1;
        }
        else if(Phase==1&&D->Clock()>300)
        {
            PC->GetPawn()->SetActorLocation(FVector(0,250,92));const auto Before=D->RuleFacing(TEXT("player"));D->CycleTarget();Test->TestTrue(TEXT("Selection does not rotate rule facing"),Before.Equals(D->RuleFacing(TEXT("player"))));
            D->HandleKey(EKeys::T);PC->PauseForFocusLoss();Test->TestFalse(TEXT("Paused unexecuted enable agrees with core"),D->bAutoAttack);PC->Resume();D->HandleKey(EKeys::T);Phase=2;
        }
        else if(Phase==2&&D->Session->AutoEnabled(TEXT("player")))
        {
            D->HandleKey(EKeys::T);PC->PauseForFocusLoss();Test->TestTrue(TEXT("Paused unexecuted disable agrees with core"),D->bAutoAttack);PC->Resume();D->HandleKey(EKeys::T);Phase=3;
        }
        else if(Phase==3&&!D->Session->AutoEnabled(TEXT("player")))
        {Test->TestFalse(TEXT("Disable accepted after resume"),D->bAutoAttack);NextAttack=D->Clock();Phase=4;}
        else if(Phase==4)
        {
            if(!D->IsRunning()){Test->AddError(TEXT("V2 round ended before avoidance evidence: ")+D->Status);return true;}
            if(D->Clock()>=NextAttack&&Attacks<13){Test->TestTrue(TEXT("Legal partner basic"),D->Issue(TEXT("enemy"),TEXT("basic")).IsEmpty());++Attacks;NextAttack=D->Clock()+1500;}
            if(!Dodge&&D->Feedback.Contains(TEXT("You: DODGE"))){Dodge=true;Shot(TEXT("V2Dodge.png"));CaptureUntil=Now+1;}
            if(!Parry&&D->Feedback.Contains(TEXT("You: PARRY"))){Parry=true;Shot(TEXT("V2Parry.png"));CaptureUntil=Now+1;}
            if(Attacks>=13&&D->Clock()>NextAttack-1000&&Now>CaptureUntil+.3)
            {
                Test->TestTrue(TEXT("Fixed seed produces visible dodge"),Dodge);Test->TestTrue(TEXT("Fixed seed produces visible parry"),Parry);
                Test->TestTrue(TEXT("Avoidance sound requests present"),D->SoundRequests>0);
                FFileHelper::SaveStringToFile(D->Snapshot(),*(FPaths::ProjectSavedDir()/TEXT("V2SceneSnapshot.json")));FFileHelper::SaveStringToFile(D->Session->AttackTrace(),*(FPaths::ProjectSavedDir()/TEXT("V2SceneAttacks.json")));FFileHelper::SaveStringToFile(D->TrainingTrace(),*(FPaths::ProjectSavedDir()/TEXT("V2SceneTraining.json")));
                Test->AddInfo(TEXT("Visible UE scripted avoidance and pause controls; no natural OS or audible-output claim"));D->HandleKey(EKeys::F8);return true;
            }
        }
        return false;
    }
private:
    void Shot(const TCHAR* Name){FScreenshotRequest::RequestScreenshot(FPaths::ProjectSavedDir()/TEXT("Screenshots")/Name,true,false);}
    FAutomationTestBase* Test;double Started,CaptureUntil=0;int32 Phase=0,Attacks=0;int64 NextAttack=0;bool Dodge=false,Parry=false;
};
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FSceneV2,"Runehaven.Scene.V2",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FSceneV2::RunTest(const FString&){AddCommand(new FSceneV2Command(this));return true;}
#endif
