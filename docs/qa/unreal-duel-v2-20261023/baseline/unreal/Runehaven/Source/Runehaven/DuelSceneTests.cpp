#include "DuelScene.h"
#include "ForestGame.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Components/CapsuleComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/StaticMesh.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "InputKeyEventArgs.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/AutomationTest.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"
#include "UnrealClient.h"

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FDuelSelectionTest,"Runehaven.Scene.Selection",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FDuelSelectionTest::RunTest(const FString&)
{
    using C=DuelSelection::FCandidate;
    TArray<C> Candidates={{TEXT("b"),100,true,true,true},{TEXT("a"),100,true,true,true},{TEXT("c"),200,true,true,true},
        {TEXT("hidden"),10,true,false,true},{TEXT("dead"),1,false,true,true},{TEXT("offscreen"),2,true,true,false},{TEXT("far"),3001,true,true,true}};
    TestEqual(TEXT("Distance then stable ID"),DuelSelection::Next(Candidates,TEXT(""),3000),FString(TEXT("a")));
    TestEqual(TEXT("Cycle second visible entity"),DuelSelection::Next(Candidates,TEXT("a"),3000),FString(TEXT("b")));
    TestEqual(TEXT("Cycle third visible entity"),DuelSelection::Next(Candidates,TEXT("b"),3000),FString(TEXT("c")));
    TestEqual(TEXT("Cycle wraps"),DuelSelection::Next(Candidates,TEXT("c"),3000),FString(TEXT("a")));
    TestTrue(TEXT("No candidate"),DuelSelection::Next(Candidates,TEXT("c"),99).IsEmpty());
    return true;
}

namespace SceneTests
{
AForestController* Controller()
{
    for(const auto& C:GEngine->GetWorldContexts())if(C.WorldType==EWorldType::Game||C.WorldType==EWorldType::PIE)
        return Cast<AForestController>(UGameplayStatics::GetPlayerController(C.World(),0));return nullptr;
}
void Key(AForestController* PC,FKey K,EInputEvent Event)
{PC->InputKey(FInputKeyEventArgs(GEngine->GameViewport->Viewport,INPUTDEVICEID_NONE,K,Event,Event==IE_Pressed?1.f:0.f,false,FPlatformTime::Cycles64()));}
void Tap(AForestController* PC,FKey K){Key(PC,K,IE_Pressed);Key(PC,K,IE_Released);}
TSharedPtr<FJsonObject> Decode(const FString& S)
{TSharedPtr<FJsonObject> O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
double Health(UDuelSceneComponent* D,const FString& Id)
{const auto Snapshot=Decode(D->Snapshot());for(const auto& V:Snapshot->GetArrayField(TEXT("actors")))if(V->AsObject()->GetStringField(TEXT("id"))==Id)return V->AsObject()->GetNumberField(TEXT("health"));return -1;}
bool Event(UDuelSceneComponent* D,const FString& Type,const FString& Detail=TEXT(""))
{const auto Snapshot=Decode(D->Snapshot());for(const auto& V:Snapshot->GetArrayField(TEXT("events"))){const auto E=V->AsObject();FString Text;E->TryGetStringField(TEXT("detail"),Text);if(E->GetStringField(TEXT("type"))==Type&&(Detail.IsEmpty()||Detail==Text))return true;}return false;}
void Screenshot(const TCHAR* Name){FScreenshotRequest::RequestScreenshot(FPaths::ProjectSavedDir()/TEXT("Screenshots")/Name,true,false);}
}

class FSceneInteractionCommand : public IAutomationLatentCommand
{
public:
    explicit FSceneInteractionCommand(FAutomationTestBase* In):Test(In),Started(FPlatformTime::Seconds()){}
    virtual ~FSceneInteractionCommand(){if(Blocker.IsValid())Blocker->Destroy();if(auto* PC=SceneTests::Controller()){SceneTests::Key(PC,EKeys::W,IE_Released);PC->StopTraversal();}}
    bool Update() override
    {
        using namespace SceneTests;const double Now=FPlatformTime::Seconds();auto* PC=Controller();auto* D=PC?PC->Duel.Get():nullptr;
        auto* Pawn=PC?Cast<AForestCharacter>(PC->GetPawn()):nullptr;
        if(Now-Started>65){Test->AddError(FString::Printf(TEXT("Scene interaction timed out phase %d"),Phase));return true;}
        if(!Pawn||!D)return false;
        auto Next=[&](){++Phase;At=Now;};
        if(PC->IsPaused()&&D->Status.StartsWith(TEXT("Frame stall")))
        {
            Test->AddError(FString::Printf(TEXT("Unexpected stall in phase %d: %s"),Phase,*D->Status));return true;
        }
        if(Phase==0&&Now-Started>3)
        {
            PC->Resume();PC->ResetView();ViewMode=GEngine->GameViewport->ViewModeIndex;
            Blocker=PC->GetWorld()->SpawnActor<AStaticMeshActor>();auto* Mesh=Blocker->GetStaticMeshComponent();Mesh->SetMobility(EComponentMobility::Movable);
            Mesh->SetStaticMesh(LoadObject<UStaticMesh>(nullptr,TEXT("/Engine/BasicShapes/Cube.Cube")));Mesh->SetCollisionProfileName(TEXT("BlockAll"));
            Mesh->SetCanEverAffectNavigation(false); // This fixture tests LOS/capsule sweep, not nav rebuild.
            Blocker->SetActorLocation(FVector(0,100,-2000));Blocker->SetActorScale3D(FVector(3,.8,3));
            Tap(PC,EKeys::F4);Tap(PC,EKeys::F5);Next();
        }
        else if(Phase==1&&Now-At>.3)
        {
            Test->TestEqual(TEXT("F4 switches ready class"),D->PlayerJob,FString(TEXT("swordsman")));
            Test->TestEqual(TEXT("F5 switches ready opponent"),D->EnemyJob,FString(TEXT("swordsman")));
            Test->TestEqual(TEXT("Class shortcuts preserve view mode"),int32(GEngine->GameViewport->ViewModeIndex),ViewMode);
            Tap(PC,EKeys::F4);Tap(PC,EKeys::F5);Next();
        }
        else if(Phase==2&&Now-At>.2){Tap(PC,EKeys::F3);Next();}
        else if(Phase==3&&Now-At>.5)
        {
            if(!Test->TestTrue(TEXT("F3 starts real scene session: ")+D->Status,D->IsRunning()))return true;
            Test->TestEqual(TEXT("F3 preserves view mode"),int32(GEngine->GameViewport->ViewModeIndex),ViewMode);
            Test->TestTrue(TEXT("New session clears selection"),D->Selected.IsEmpty());Resource=D->PublicPlayer()->GetNumberField(TEXT("resource"));Tap(PC,EKeys::One);Next();
        }
        else if(Phase==4&&Now-At>.2)
        {
            Test->TestTrue(TEXT("Missing target explains rejection"),D->Status.Contains(TEXT("Select a target")));
            Test->TestEqual(TEXT("Rejected input costs no resource"),D->PublicPlayer()->GetNumberField(TEXT("resource")),Resource);
            Clock=D->Clock();Tap(PC,EKeys::F3);Tap(PC,EKeys::F4);Tap(PC,EKeys::Tab);Next();
        }
        else if(Phase==5&&Now-At>.2)
        {
            Test->TestTrue(TEXT("Running restart preserves clock"),D->Clock()>=Clock);
            Test->TestEqual(TEXT("Running class change denied"),D->PlayerJob,FString(TEXT("magician")));
            Test->TestEqual(TEXT("Tab selects visible partner"),D->Selected,FString(TEXT("enemy")));
            FVector2D Point;PC->ProjectWorldLocationToScreen(D->Enemy->GetActorLocation(),Point);
            Test->TestTrue(TEXT("Enemy click consumed"),D->HandleClick(Point));Test->TestFalse(TEXT("Selection does not move"),PC->IsClickMoving());
            Tap(PC,EKeys::One);Next();
        }
        else if(Phase==6&&Now-At>.3)
        {
            Test->TestFalse(TEXT("Input starts visible cast"),D->PublicPlayer()->TryGetField(TEXT("cast"))->IsNull());
            Test->TestEqual(TEXT("Cast start does not spend resource"),D->PublicPlayer()->GetNumberField(TEXT("resource")),Resource);
            Phase=60;At=Now;
        }
        else if(Phase==60&&Now-At>.25){PC->PauseForFocusLoss();Clock=D->Clock();Phase=7;At=Now;}
        else if(Phase==7&&Now-At>.4)
        {
            Test->TestEqual(TEXT("Paused scene clock frozen"),D->Clock(),Clock);Test->TestEqual(TEXT("Paused resource frozen"),D->PublicPlayer()->GetNumberField(TEXT("resource")),Resource);
            Test->TestTrue(TEXT("HUD click consumed while paused"),D->HandleClick(FVector2D(500,640)));
            PC->Resume();Key(PC,EKeys::W,IE_Pressed);Next();
        }
        else if(Phase==8&&Now-At>.3)
        {
            Key(PC,EKeys::W,IE_Released);PC->StopTraversal();
            Test->TestTrue(TEXT("Movement cancels core cast"),Event(D,TEXT("cast-cancelled"),TEXT("movement")));
            Test->TestTrue(TEXT("Cast cleared after movement"),D->PublicPlayer()->TryGetField(TEXT("cast"))->IsNull());
            Pawn->SetActorLocation(FVector(0,-300,92));EnemyHP=Health(D,TEXT("enemy"));Next();
        }
        else if(Phase==9&&Now-At>.3){Tap(PC,EKeys::One);Next();}
        else if(Phase==10&&Now-At>2.3)
        {
            Test->TestTrue(TEXT("Completed cast damages partner"),Health(D,TEXT("enemy"))<EnemyHP);
            Test->TestTrue(TEXT("Launch spends resource"),D->PublicPlayer()->GetNumberField(TEXT("resource"))<Resource);
            Test->TestTrue(TEXT("Combat emits sound requests"),D->SoundRequests>0);
            Blocker->SetActorLocation(FVector(0,100,130));Next();
        }
        else if(Phase==11&&Now-At>.3)
        {
            Test->TestFalse(TEXT("Actual geometry hides enemy"),D->bEnemyVisible);Test->TestFalse(TEXT("Hidden public enemy absent"),D->PublicEnemy().IsValid());
            Test->TestTrue(TEXT("Hidden model"),D->Enemy->IsHidden());Test->TestTrue(TEXT("Hidden capsule still collides"),D->Enemy->GetCapsuleComponent()->GetCollisionEnabled()!=ECollisionEnabled::NoCollision);
            Test->TestEqual(TEXT("LOS loss retains selected identity"),D->Selected,FString(TEXT("enemy")));Tap(PC,EKeys::One);Next();
        }
        else if(Phase==12&&Now-At>.3)
        {
            Test->TestTrue(TEXT("LOS rejection feedback: ")+D->Status,D->Status.Contains(TEXT("line-of-sight")));
            Blocker->SetActorLocation(FVector(0,100,-2000));D->Enemy->SetActorLocation(FVector(0,3500,92));Next();
        }
        else if(Phase==13&&Now-At>.3)
        {
            Test->TestFalse(TEXT("Range independently hides enemy"),D->bEnemyVisible);Tap(PC,EKeys::Tab);Next();
        }
        else if(Phase==14&&Now-At>.2)
        {
            Test->TestTrue(TEXT("Tab cannot select hidden far enemy"),D->Selected.IsEmpty());D->Enemy->SetActorLocation(FVector(0,500,92));Next();
        }
        else if(Phase==15&&Now-At>.3){Tap(PC,EKeys::Tab);Next();}
        else if(Phase==16&&Now-At>.2){Resource=D->PublicPlayer()->GetNumberField(TEXT("resource"));Tap(PC,EKeys::One);Next();}
        else if(Phase==17&&Now-At>.3){D->Enemy->SetActorLocation(FVector(0,3500,92));Next();}
        else if(Phase==18&&Now-At>2)
        {
            Test->TestTrue(TEXT("Launch rechecks range"),Event(D,TEXT("cast-failed"),TEXT("range")));
            Test->TestEqual(TEXT("Launch failure spends nothing"),D->PublicPlayer()->GetNumberField(TEXT("resource")),Resource);
            D->Enemy->SetActorLocation(FVector(0,500,92));Tap(PC,EKeys::F6);Next();
        }
        else if(Phase==19&&Now-At>1.4)
        {
            const auto Public=D->PublicEnemy();Test->TestTrue(TEXT("Practice partner starts a real cast"),Public&&!Public->TryGetField(TEXT("cast"))->IsNull());
            Tap(PC,EKeys::Five);Next();
        }
        else if(Phase==20&&Now-At>.3)
        {
            Test->TestTrue(TEXT("Player interrupts practice cast"),Event(D,TEXT("interrupted")));
            Tap(PC,EKeys::F6);Tap(PC,EKeys::Three);Next();
        }
        else if(Phase==21&&Now-At>.3)
        {
            Test->TestTrue(TEXT("Guard applies via core"),Event(D,TEXT("modifier-applied"),TEXT("defense:0.5")));
            const FVector Before=Pawn->GetActorLocation();
            int32 W,H;PC->GetViewportSize(W,H);const double Scale=FMath::Min(W/1280.0,H/720.0);
            Test->TestTrue(TEXT("Skill HUD consumes click"),D->HandleClick(FVector2D((1280-10*88)*.5+4*88+20,720-60)*Scale));
            Test->TestFalse(TEXT("HUD does not start path"),PC->IsClickMoving());Test->TestTrue(TEXT("HUD does not teleport"),Pawn->GetActorLocation().Equals(Before));
            Pawn->SetActorLocation(FVector(0,0,92));PC->LastMoveDirection=FVector(0,-1,0);Origin=Pawn->GetActorLocation();Tap(PC,EKeys::E);Next();
        }
        else if(Phase==22&&Now-At>.3)
        {
            Test->TestTrue(TEXT("Blink moves with accepted launch"),FVector::Dist2D(Pawn->GetActorLocation(),Origin)>300);
            Test->TestTrue(TEXT("Blink bounded by four meters"),FVector::Dist2D(Pawn->GetActorLocation(),Origin)<=401);
            Tap(PC,EKeys::F8);Next();
        }
        else if(Phase==23&&Now-At>.2)
        {
            Test->TestEqual(TEXT("Explicit end transitions"),D->Phase,FString(TEXT("ended")));
            Test->TestTrue(TEXT("End clears selection"),D->Selected.IsEmpty());Test->TestFalse(TEXT("End stops movement"),D->AllowsMovement());
            Tap(PC,EKeys::F4);Key(PC,EKeys::W,IE_Pressed);Next();
        }
        else if(Phase==24&&Now-At>.2){Tap(PC,EKeys::F3);Next();}
        else if(Phase==25&&Now-At>.3)
        {
            Test->TestEqual(TEXT("New round switches to swordsman"),D->PlayerJob,FString(TEXT("swordsman")));
            Test->TestTrue(TEXT("New round resets clock"),D->Clock()<500);
            Test->TestEqual(TEXT("New round resets resource"),D->PublicPlayer()->GetNumberField(TEXT("resource")),1000.0);
            Test->TestEqual(TEXT("New round resets RNG"),Decode(D->RngSnapshot())->GetNumberField(TEXT("combatCounter")),0.0);
            Test->TestFalse(TEXT("New round clears practice loop"),D->bDrill);Tap(PC,EKeys::Tab);Next();
            Test->TestFalse(TEXT("New round clears held movement"),PC->HasMoveIntent());Key(PC,EKeys::W,IE_Released);
        }
        else if(Phase==26&&Now-At>.2){Tap(PC,EKeys::One);Next();}
        else if(Phase==27&&Now-At>.2)
        {
            Test->TestTrue(TEXT("Melee range rejects distant target"),D->Status.Contains(TEXT("range")));
            Origin=Pawn->GetActorLocation();Tap(PC,EKeys::Six);Next();
        }
        else if(Phase==28&&Now-At>.3)
        {
            Test->TestTrue(TEXT("Charge moves toward bound target"),FVector::Dist2D(Pawn->GetActorLocation(),Origin)>300);
            Test->TestTrue(TEXT("Charge bounded"),FVector::Dist2D(Pawn->GetActorLocation(),Origin)<=401);
            Pawn->SetActorLocation(FVector(0,250,92));EnemyHP=Health(D,TEXT("enemy"));Next();
        }
        else if(Phase==29&&Now-At>.2){Tap(PC,EKeys::One);Next();}
        else if(Phase==30&&Now-At>1.6)
        {
            Test->TestTrue(TEXT("Melee strike damages"),Health(D,TEXT("enemy"))<EnemyHP);Tap(PC,EKeys::Four);Next();
        }
        else if(Phase==31&&Now-At>.2)
        {
            Test->TestTrue(TEXT("Sword control applies"),Event(D,TEXT("control-applied"),TEXT("stun:3000")));
            Resource=D->PublicPlayer()->GetNumberField(TEXT("resource"));Tap(PC,EKeys::Five);Next();
        }
        else if(Phase==32&&Now-At>1.5)
        {
            Test->TestTrue(TEXT("Recover restores spent resource"),D->PublicPlayer()->GetNumberField(TEXT("resource"))>Resource);
            Rng=D->RngSnapshot();Tap(PC,EKeys::T);Next();
        }
        else if(Phase==33&&Now-At>.7)
        {Test->TestEqual(TEXT("First auto hit waits full interval"),D->RngSnapshot(),Rng);Next();}
        else if(Phase==34&&Now-At>1)
        {
            Test->TestTrue(TEXT("Legal auto hit consumes RNG"),Decode(D->RngSnapshot())->GetNumberField(TEXT("combatCounter"))>0);
            Tap(PC,EKeys::T);Next();
        }
        else if(Phase==35&&Now-At>.3)
        {
            FFileHelper::SaveStringToFile(D->Snapshot(),*(FPaths::ProjectSavedDir()/TEXT("SceneInteractionSnapshot.json")));
            FFileHelper::SaveStringToFile(D->QueryTrace(),*(FPaths::ProjectSavedDir()/TEXT("SceneInteractionQueries.json")));
            Test->AddInfo(FString::Printf(TEXT("Visible engine scripted interaction: clock %lld ms, inputs %d, sound requests %d; not OS/manual/audio proof"),D->Clock(),D->ReceivedInputs,D->SoundRequests));
            return true;
        }
        return false;
    }
private:
    FAutomationTestBase* Test;int32 Phase=0,ViewMode=0;double Started=0,At=0,Resource=0,EnemyHP=0;int64 Clock=0;FVector Origin;FString Rng;
    TWeakObjectPtr<AStaticMeshActor> Blocker;
};
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FSceneInteraction,"Runehaven.Scene.Interaction",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FSceneInteraction::RunTest(const FString&){AddCommand(new FSceneInteractionCommand(this));return true;}

class FScenePerformanceCommand : public IAutomationLatentCommand
{
public:
    explicit FScenePerformanceCommand(FAutomationTestBase* In):Test(In),Started(FPlatformTime::Seconds()){}
    bool Update() override
    {
        using namespace SceneTests;const double Now=FPlatformTime::Seconds();auto* PC=Controller();auto* D=PC?PC->Duel.Get():nullptr;
        if(Now-Started>100){Test->AddError(TEXT("Combat performance timed out"));return true;}if(!D)return false;
        if(Phase==0&&Now-Started>2)
        {
            PC->Resume();if(D->IsRunning())D->HandleKey(EKeys::F8);
            if(D->PlayerJob!=TEXT("magician"))D->HandleKey(EKeys::F4);
            if(D->EnemyJob!=TEXT("magician"))D->HandleKey(EKeys::F5);
            for(int I=0;I<6&&D->Preset!=2;++I)D->HandleKey(EKeys::F7);
            Tap(PC,EKeys::F3);Phase=1;At=Now;
        }
        else if(Phase==1&&Now-At>10)
        {
            if(!Test->TestTrue(TEXT("Warmup stays running and focused"),D->IsRunning()&&!PC->IsPaused()))return true;
            Tap(PC,EKeys::Tab);Tap(PC,EKeys::F6);Phase=2;At=Last=Now;NextCast=Now+5;NextGuard=Now+1;
        }
        else if(Phase==2)
        {
            Samples.Add((Now-Last)*1000);Last=Now;if(GEngine->GameViewport->Viewport->HasFocus())++Focused;
            if(!D->IsRunning()||PC->IsPaused()){Test->AddError(TEXT("Combat performance stopped early: ")+D->Status);return true;}
            if(Now>=NextCast){Tap(PC,EKeys::One);NextCast=Now+15;}
            if(Now>=NextGuard){Tap(PC,EKeys::Three);NextGuard=Now+25;}
            if(Now-At>=60)
            {
                const auto Size=GEngine->GameViewport->Viewport->GetSizeXY();Samples.Sort();double Total=0;for(double N:Samples)Total+=N;
                const double FPS=Samples.Num()*1000/Total,P95=Samples[FMath::CeilToInt(Samples.Num()*.95)-1];
                auto Report=MakeShared<FJsonObject>();Report->SetNumberField(TEXT("width"),Size.X);Report->SetNumberField(TEXT("height"),Size.Y);Report->SetNumberField(TEXT("frames"),Samples.Num());
                Report->SetNumberField(TEXT("focusedFrames"),Focused);Report->SetNumberField(TEXT("sampleSeconds"),Total/1000);Report->SetNumberField(TEXT("fps"),FPS);Report->SetNumberField(TEXT("p95Ms"),P95);
                Report->SetStringField(TEXT("scope"),TEXT("visible engine scripted combat; no OS/manual claim"));Report->SetBoolField(TEXT("passed"),Size.X==1920&&Size.Y==1080&&FPS>=60&&P95<=20&&Focused==Samples.Num());
                FString Json;FJsonSerializer::Serialize(Report,TJsonWriterFactory<>::Create(&Json));FFileHelper::SaveStringToFile(Json,*(FPaths::ProjectSavedDir()/TEXT("ScenePerformance.json")));
                FFileHelper::SaveStringToFile(D->Snapshot(),*(FPaths::ProjectSavedDir()/TEXT("ScenePerformanceSnapshot.json")));
                Test->AddInfo(FString::Printf(TEXT("Combat sample %dx%d %d frames %.3f FPS p95 %.3f ms focused %d; player HP %.0f enemy HP %.0f"),Size.X,Size.Y,Samples.Num(),FPS,P95,Focused,Health(D,TEXT("player")),Health(D,TEXT("enemy"))));
                Test->TestTrue(TEXT("1080p combat performance and focus target"),Report->GetBoolField(TEXT("passed")));
                Screenshot(TEXT("ScenePerformance.png"));Phase=3;At=Now;
            }
        }
        else if(Phase==3&&Now-At>.3){Tap(PC,EKeys::F8);return true;}
        return false;
    }
private:
    FAutomationTestBase* Test;int32 Phase=0,Focused=0;double Started,At=0,Last=0,NextCast=0,NextGuard=0;TArray<double> Samples;
};
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FScenePerformance,"Runehaven.Scene.Performance",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FScenePerformance::RunTest(const FString&){AddCommand(new FScenePerformanceCommand(this));return true;}
#endif
