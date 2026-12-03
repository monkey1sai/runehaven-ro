#include "DuelScene.h"
#include "ForestGame.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/StaticMesh.h"
#include "InputKeyEventArgs.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/AutomationTest.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"
#include "UnrealClient.h"

namespace Acceptance
{
AForestController* Controller()
{for(const auto& C:GEngine->GetWorldContexts())if(C.WorldType==EWorldType::Game||C.WorldType==EWorldType::PIE)return Cast<AForestController>(UGameplayStatics::GetPlayerController(C.World(),0));return nullptr;}
void Key(AForestController* PC,FKey K,EInputEvent E)
{PC->InputKey(FInputKeyEventArgs(GEngine->GameViewport->Viewport,INPUTDEVICEID_NONE,K,E,E==IE_Pressed?1.f:0.f,false,FPlatformTime::Cycles64()));}
void Tap(AForestController* PC,FKey K){Key(PC,K,IE_Pressed);Key(PC,K,IE_Released);}
TSharedPtr<FJsonObject> Decode(const FString& S)
{TSharedPtr<FJsonObject> O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
double Health(UDuelSceneComponent* D,const FString& Id)
{const auto O=Decode(D->Snapshot());for(const auto& V:O->GetArrayField(TEXT("actors")))if(V->AsObject()->GetStringField(TEXT("id"))==Id)return V->AsObject()->GetNumberField(TEXT("health"));return -1;}
void Setup(UDuelSceneComponent* D,const FString& Job,int32 Focus)
{if(D->IsRunning())D->HandleKey(EKeys::F8);if(D->PlayerJob!=Job)D->HandleKey(EKeys::F4);if(D->EnemyJob!=TEXT("magician"))D->HandleKey(EKeys::F5);for(int I=0;I<6&&D->Preset!=Focus;++I)D->HandleKey(EKeys::F7);D->HandleKey(EKeys::F3);}
}

// Test-owned opponent commands use the same private adapter, never direct HP writes.
class FSceneTerminalCommand : public IAutomationLatentCommand
{
public:
    explicit FSceneTerminalCommand(FAutomationTestBase* In):Test(In),Started(FPlatformTime::Seconds()){}
    ~FSceneTerminalCommand(){if(auto* PC=Acceptance::Controller())Acceptance::Key(PC,EKeys::W,IE_Released);}
    bool Update() override
    {
        using namespace Acceptance;const double Now=FPlatformTime::Seconds();auto* PC=Controller();auto* D=PC?PC->Duel.Get():nullptr;if(!D)return false;
        if(Now-Started>180){Test->AddError(FString::Printf(TEXT("Terminal test timeout phase %d"),Phase));return true;}
        if(PC->IsPaused()&&Phase>0){Test->AddError(TEXT("Terminal test paused: ")+D->Status);return true;}
        auto Next=[&](){++Phase;At=Now;};
        if(Phase==0){PC->Resume();PC->ResetView();Setup(D,TEXT("swordsman"),0);Next();}
        else if(Phase==1&&D->Clock()>300)
        {PC->GetPawn()->SetActorLocation(FVector(0,250,92));D->CycleTarget();Test->TestTrue(TEXT("QA opponent control uses legal adapter"),D->Issue(TEXT("enemy"),TEXT("control")).IsEmpty());Phase=20;At=Now;}
        else if(Phase==20)
        {
            const auto P=D->PublicPlayer();const bool Controlled=P->GetArrayField(TEXT("auras")).ContainsByPredicate([](const auto& V){return V->AsObject()->GetStringField(TEXT("kind"))==TEXT("control");});
            if(Controlled){Origin=PC->GetPawn()->GetActorLocation();Key(PC,EKeys::W,IE_Pressed);Phase=2;At=Now;}
            else if(Now-At>3){Test->AddError(TEXT("Opponent control failed to land"));return true;}
        }
        else if(Phase==2&&Now-At>.4)
        {Key(PC,EKeys::W,IE_Released);Test->TestFalse(TEXT("Controlled actor cannot move"),D->AllowsMovement());Test->TestTrue(TEXT("Controlled WASD holds position"),PC->GetPawn()->GetActorLocation().Equals(Origin,2));Tap(PC,EKeys::Q);Next();}
        else if(Phase==3&&Now-At>.3)
        {Test->TestTrue(TEXT("Release restores movement permission"),D->AllowsMovement());Tap(PC,EKeys::T);NextAction=0;Next();}
        else if(Phase==4)
        {
            if(D->IsRunning())
            {
                // Stop auto before the final hit; the legal instant Strike must retain terminal status.
                if(Health(D,TEXT("enemy"))<500&&D->bAutoAttack)D->HandleKey(EKeys::T);
                if(D->Clock()>=NextAction)
                {
                    SoundsBefore=D->SoundRequests;
                    const auto P=D->PublicPlayer();
                    if(P->GetNumberField(TEXT("resource"))<200)D->UseHotkey(TEXT("5"));else D->UseHotkey(TEXT("1"));
                    NextAction=D->Clock()+200;
                }
            }
            else
            {
                Test->TestEqual(TEXT("Enemy actually reaches zero through core"),Health(D,TEXT("enemy")),0.0);
                Test->TestTrue(TEXT("Visible lethal damage emits sound"),D->SoundRequests>SoundsBefore);
                Test->TestTrue(TEXT("Visible death feedback retained"),D->Feedback.Contains(TEXT("death")));
                Test->TestTrue(TEXT("Instant lethal status not replaced by Accepted"),D->Status.StartsWith(TEXT("Training complete")));
                Test->TestTrue(TEXT("Death clears selection"),D->Selected.IsEmpty());Test->TestFalse(TEXT("Dead enemy model hidden"),D->bEnemyVisible);
                FFileHelper::SaveStringToFile(D->Snapshot(),*(FPaths::ProjectSavedDir()/TEXT("SceneEnemyDeath.json")));Next();
            }
        }
        else if(Phase==5&&Now-At>.2){Setup(D,TEXT("magician"),3);Next();}
        else if(Phase==6&&D->Clock()>300)
        {Test->TestEqual(TEXT("Restart after death resets RNG"),Decode(D->RngSnapshot())->GetNumberField(TEXT("combatCounter")),0.0);D->CycleTarget();D->HandleKey(EKeys::T);D->HandleKey(EKeys::F6);Next();}
        else if(Phase==7&&!D->IsRunning())
        {
            Test->TestEqual(TEXT("Fixed legal partner attacks kill player"),Health(D,TEXT("player")),0.0);
            Test->TestTrue(TEXT("Defeat reason retained"),D->Status.StartsWith(TEXT("Defeated")));
            Test->TestFalse(TEXT("Death disables auto"),D->bAutoAttack);Test->TestFalse(TEXT("Death disables drill"),D->bDrill);
            Test->TestTrue(TEXT("Death clears selected target"),D->Selected.IsEmpty());Test->TestFalse(TEXT("Death denies movement"),D->AllowsMovement());
            Origin=PC->GetPawn()->GetActorLocation();Key(PC,EKeys::W,IE_Pressed);Clock=D->Clock();Next();
        }
        else if(Phase==8&&Now-At>.5)
        {
            Key(PC,EKeys::W,IE_Released);Test->TestTrue(TEXT("Dead WASD holds actual position"),PC->GetPawn()->GetActorLocation().Equals(Origin,2));Test->TestEqual(TEXT("Ended clock stopped"),D->Clock(),Clock);
            FFileHelper::SaveStringToFile(D->Snapshot(),*(FPaths::ProjectSavedDir()/TEXT("ScenePlayerDeath.json")));
            Test->AddInfo(TEXT("Both deaths reached through legal skills; no direct HP writes"));return true;
        }
        return false;
    }
private:
    FAutomationTestBase* Test;int Phase=0,SoundsBefore=0;double Started,At=0;int64 Clock=0,NextAction=0;FVector Origin;
};
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FSceneTerminal,"Runehaven.Scene.Terminal",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FSceneTerminal::RunTest(const FString&){AddCommand(new FSceneTerminalCommand(this));return true;}

class FSceneVisualCommand : public IAutomationLatentCommand
{
public:
    explicit FSceneVisualCommand(FAutomationTestBase* In):Test(In),Started(FPlatformTime::Seconds()){}
    ~FSceneVisualCommand(){if(Blocker.IsValid())Blocker->Destroy();}
    bool Update() override
    {
        using namespace Acceptance;const double Now=FPlatformTime::Seconds();auto* PC=Controller();auto* D=PC?PC->Duel.Get():nullptr;if(!D)return false;
        if(Now-Started>50){Test->AddError(FString::Printf(TEXT("Visual test timeout phase %d"),Phase));return true;}
        auto Next=[&](){++Phase;At=Now;};
        auto Shot=[&](const TCHAR* Name){FScreenshotRequest::RequestScreenshot(FPaths::ProjectSavedDir()/TEXT("Screenshots")/Name,true,false);CaptureUntil=Now+1;};
        if(CheckResume&&!PC->IsPaused()){Test->TestTrue(TEXT("Resume clears stale pause feedback"),D->Status.StartsWith(TEXT("Resumed")));CheckResume=false;}
        if(PC->IsPaused()&&Phase>0&&Phase!=13)
        {
            if(Now>CaptureUntil&&PauseAt==0){Test->AddError(TEXT("Visual paused outside capture: ")+D->Status);return true;}
            if(PauseAt==0){PauseAt=Now;FrozenClock=D->Clock();FrozenSnapshot=D->Snapshot();return false;}
            if(Now-PauseAt<.2)return false;
            Test->TestEqual(TEXT("Capture pause freezes core clock"),D->Clock(),FrozenClock);
            Test->TestEqual(TEXT("Capture pause freezes full state"),D->Snapshot(),FrozenSnapshot);
            Test->AddInfo(TEXT("Capture-window pause observed; frozen state verified, explicit Enter resumes"));Tap(PC,EKeys::Enter);CheckResume=true;PauseAt=0;At=Now;return false;
        }
        if(Phase==0)
        {
            PC->Resume();if(D->IsRunning())D->HandleKey(EKeys::F8);PC->ResetView();
            Blocker=PC->GetWorld()->SpawnActor<AStaticMeshActor>();auto* Mesh=Blocker->GetStaticMeshComponent();Mesh->SetMobility(EComponentMobility::Movable);Mesh->SetStaticMesh(LoadObject<UStaticMesh>(nullptr,TEXT("/Engine/BasicShapes/Cube.Cube")));
            Mesh->SetCollisionProfileName(TEXT("BlockAll"));Mesh->SetCanEverAffectNavigation(false);Blocker->SetActorScale3D(FVector(3,.8,3));Blocker->SetActorLocation(FVector(0,100,-2000));
            Shot(TEXT("ScenePrepare.png"));Next();
        }
        else if(Phase==1&&Now-At>.6){Setup(D,TEXT("magician"),3);Next();}
        else if(Phase==2&&D->Clock()>300){D->CycleTarget();HP=Health(D,TEXT("enemy"));D->UseHotkey(TEXT("1"));Next();}
        else if(Phase==3&&Now-At>.3){Shot(TEXT("SceneCasting.png"));Next();}
        else if(Phase==4&&Health(D,TEXT("enemy"))<HP){Shot(TEXT("SceneImpact.png"));Next();}
        else if(Phase==5&&Now-At>.6){D->UseHotkey(TEXT("3"));D->UseHotkey(TEXT("r"));Next();}
        else if(Phase==6&&Now-At>.3){Test->TestTrue(TEXT("Active guard/burst available to renderer"),D->PublicPlayer()->GetArrayField(TEXT("auras")).Num()>=2);Shot(TEXT("SceneAuras.png"));Next();}
        else if(Phase==7&&Now-At>.6){Blocker->SetActorLocation(FVector(0,100,130));Next();}
        else if(Phase==8&&Now-At>.3){Test->TestFalse(TEXT("Occlusion screenshot hides enemy DTO"),D->PublicEnemy().IsValid());Shot(TEXT("SceneOccluded.png"));Next();}
        else if(Phase==9&&Now-At>.6)
        {Blocker->SetActorLocation(FVector(0,100,-2000));Key(PC,EKeys::W,IE_Pressed);Phase=90;At=Now;}
        else if(Phase==90&&Now-At>.2){Key(PC,EKeys::W,IE_Released);Phase=91;At=Now;}
        else if(Phase==91&&Now-At>.1)
        {PC->GetPawn()->SetActorLocation(FVector(0,0,92));const FVector Dir(D->RuleFacing(TEXT("player")),0);Blocker->SetActorLocation(FVector(0,0,130)+Dir*200);Blocker->SetActorRotation(Dir.Rotation()+FRotator(0,90,0));Origin=PC->GetPawn()->GetActorLocation();D->UseHotkey(TEXT("e"));Phase=10;At=Now;}
        else if(Phase==10&&Now-At>.3)
        {
            const double Distance=FVector::Dist2D(Origin,PC->GetPawn()->GetActorLocation());
            Test->TestTrue(TEXT("Blink capsule stops before obstacle"),Distance>5&&Distance<150);Blocker->SetActorLocation(FVector(0,100,-2000));D->HandleKey(EKeys::F8);D->HandleKey(EKeys::F3);Next();
        }
        else if(Phase==11&&D->Clock()>300)
        {Key(PC,EKeys::W,IE_Pressed);Phase=110;At=Now;}
        else if(Phase==110&&Now-At>.2){Key(PC,EKeys::W,IE_Released);Phase=111;At=Now;}
        else if(Phase==111&&Now-At>.1)
        {PC->GetPawn()->SetActorLocation(FVector(0,0,92));const FVector Dir(D->RuleFacing(TEXT("player")),0);Blocker->SetActorLocation(FVector(0,0,130)+Dir*81);Blocker->SetActorRotation(Dir.Rotation()+FRotator(0,90,0));Resource=D->PublicPlayer()->GetNumberField(TEXT("resource"));Origin=PC->GetPawn()->GetActorLocation();D->UseHotkey(TEXT("e"));Phase=12;At=Now;}
        else if(Phase==12&&Now-At>.3)
        {
            Test->TestTrue(TEXT("Touching obstacle rejects shift"),D->Status.Contains(TEXT("path-blocked")));
            Test->TestEqual(TEXT("Blocked shift has no cost"),D->PublicPlayer()->GetNumberField(TEXT("resource")),Resource);Test->TestTrue(TEXT("Blocked shift stays in place"),PC->GetPawn()->GetActorLocation().Equals(Origin,2));
            for(const auto& Skill:D->PlayerSkills())if(Skill->GetStringField(TEXT("key"))==TEXT("shift"))Test->TestEqual(TEXT("Blocked shift has no cooldown"),D->SkillReadyIn(Skill),0.0);
            Blocker->SetActorLocation(FVector(0,100,-2000));PC->PauseForFocusLoss();PC->ConsoleCommand(TEXT("r.SetRes 960x540w"));Next();
        }
        else if(Phase==13&&Now-At>.5)
        {
            PC->Resume();
            Test->TestEqual(TEXT("Low-resolution viewport"),GEngine->GameViewport->Viewport->GetSizeXY(),FIntPoint(960,540));
            bool Accepted=false;
            for(int X=420;X<=530&&!Accepted;X+=10)for(int Y=130;Y<=160&&!Accepted;Y+=10)Accepted=PC->MoveAtScreenPosition(FVector2D(X,Y));
            Test->TestTrue(TEXT("Uncovered ground in former fixed HUD rectangle is clickable"),Accepted);PC->StopTraversal();
            Test->TestFalse(TEXT("Scaled Controls button consumes click"),PC->MoveAtScreenPosition(FVector2D(150,20)));
            Shot(TEXT("SceneLowResolution.png"));Next();
        }
        else if(Phase==14&&Now-At>.6){D->HandleKey(EKeys::F8);PC->ConsoleCommand(TEXT("r.SetRes 1920x1080w"));return true;}
        return false;
    }
private:
    FAutomationTestBase* Test;int Phase=0;bool CheckResume=false;double Started,At=0,CaptureUntil=0,PauseAt=0,HP=0,Resource=0;int64 FrozenClock=0;FString FrozenSnapshot;FVector Origin;TWeakObjectPtr<AStaticMeshActor> Blocker;
};
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FSceneVisual,"Runehaven.Scene.Visuals",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FSceneVisual::RunTest(const FString&){AddCommand(new FSceneVisualCommand(this));return true;}
#endif
