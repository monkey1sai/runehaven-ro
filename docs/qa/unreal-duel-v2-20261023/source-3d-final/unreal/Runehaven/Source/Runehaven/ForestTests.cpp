#include "ForestGame.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Camera/PlayerCameraManager.h"
#include "Components/CapsuleComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/StaticMesh.h"
#include "EngineUtils.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/PlayerInput.h"
#include "InputKeyEventArgs.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/AutomationTest.h"
#include "Misc/Paths.h"
#include "UnrealClient.h"

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FForestDirections,"Runehaven.Forest.Directions",EAutomationTestFlags_ApplicationContextMask | EAutomationTestFlags::EngineFilter)
bool FForestDirections::RunTest(const FString&)
{
    for (const float Yaw : {-135.f,-45.f,45.f,135.f})
    {
        const FVector Up = ForestMovement::ScreenDirection(1,0,Yaw);
        const FVector Right = ForestMovement::ScreenDirection(0,1,Yaw);
        TestTrue(TEXT("W perpendicular to D"),FMath::IsNearlyZero(FVector::DotProduct(Up,Right)));
        TestTrue(TEXT("Diagonal has unit speed"),FMath::IsNearlyEqual(ForestMovement::ScreenDirection(1,1,Yaw).Size(),1.));
        TestTrue(TEXT("S reverses W"),ForestMovement::ScreenDirection(-1,0,Yaw).Equals(-Up));
        TestTrue(TEXT("A reverses D"),ForestMovement::ScreenDirection(0,-1,Yaw).Equals(-Right));
        TestTrue(TEXT("No key means no movement"),ForestMovement::ScreenDirection(0,0,Yaw).IsNearlyZero());
    }
    return true;
}

class FForestLiveCommand : public IAutomationLatentCommand
{
public:
    explicit FForestLiveCommand(FAutomationTestBase* InTest) : Test(InTest), StartTime(FPlatformTime::Seconds()) {}
    virtual bool Update() override
    {
        UWorld* World = nullptr;
        for (const auto& Context : GEngine->GetWorldContexts())
            if (Context.WorldType == EWorldType::Game || Context.WorldType == EWorldType::PIE) { World=Context.World(); break; }
        auto* PC = World ? Cast<AForestController>(UGameplayStatics::GetPlayerController(World,0)) : nullptr;
        auto* Player = PC ? Cast<AForestCharacter>(PC->GetPawn()) : nullptr;
        if (!Player)
        {
            if (FPlatformTime::Seconds()-StartTime > 30) { Test->AddError(TEXT("No live forest player in 30 seconds")); return true; }
            return false;
        }
        const double Now = FPlatformTime::Seconds();
        auto Key = [&](FKey Input, EInputEvent Event) { PC->InputKey(FInputKeyEventArgs(GEngine->GameViewport->Viewport,INPUTDEVICEID_NONE,Input,Event,Event==IE_Pressed?1.f:0.f,false,FPlatformTime::Cycles64())); };
        auto Next = [&]() { ++Phase; PhaseTime=Now; };
        if (Phase==0)
        {
            Test->TestEqual(TEXT("Character max walk speed"),Player->GetCharacterMovement()->MaxWalkSpeed,500.f);
            Test->TestEqual(TEXT("Collision capsule radius"),Player->GetCapsuleComponent()->GetUnscaledCapsuleRadius(),40.f);
            PC->Resume(); Player->SetActorLocation(FVector(0,0,100));
            CameraRotation = PC->GetViewTarget()->GetActorRotation();
            ViewModeBefore=GEngine->GameViewport->ViewModeIndex;
            Next();
        }
        else if (Phase==1 && Now-PhaseTime>.5)
        {
            CameraOffset = PC->GetViewTarget()->GetActorLocation()-Player->GetActorLocation();
            const auto& View=PC->PlayerCameraManager->GetCameraCacheView();
            Test->AddInfo(FString::Printf(TEXT("Camera location=%s rotation=%s OrthoWidth=%.1f Projection=%d"),*View.Location.ToString(),*View.Rotation.ToString(),View.OrthoWidth,int32(View.ProjectionMode)));
            Test->TestEqual(TEXT("Actual camera is orthographic"),int32(View.ProjectionMode),int32(ECameraProjectionMode::Orthographic));
            Test->TestEqual(TEXT("Actual camera width 32 m"),View.OrthoWidth,3200.f);
            FVector2D ScreenA,ScreenB;
            PC->ProjectWorldLocationToScreen(Player->GetActorLocation(),ScreenA);
            PC->ProjectWorldLocationToScreen(Player->GetActorLocation()+ForestMovement::ScreenDirection(0,1,CameraRotation.Yaw)*100,ScreenB);
            const float ExpectedPixels=GEngine->GameViewport->Viewport->GetSizeXY().X/32.f;
            Test->TestTrue(TEXT("32 m is horizontal view width"),FMath::Abs((ScreenB-ScreenA).Size()-ExpectedPixels)<1.f);
            Origin=Player->GetActorLocation(); WorldTime=World->GetTimeSeconds();
            Key(EKeys::W,IE_Pressed); Next();
        }
        else if (Phase==2 && Now-PhaseTime>.6)
        {
            Key(EKeys::W,IE_Released);
            const FVector Travel=Player->GetActorLocation()-Origin;
            const float Duration=World->GetTimeSeconds()-WorldTime;
            CardinalSpeed=Travel.Size2D()/Duration;
            Test->AddInfo(FString::Printf(TEXT("Cardinal speed %.2f cm/s, duration %.3f s"),CardinalSpeed,Duration));
            Test->TestTrue(TEXT("W moves 400-510 cm/s including acceleration"),CardinalSpeed>400 && CardinalSpeed<510);
            Test->TestTrue(TEXT("W follows screen-up projection"),FVector::DotProduct(Travel.GetSafeNormal2D(),ForestMovement::ScreenDirection(1,0,CameraRotation.Yaw))>.99);
            Test->TestTrue(TEXT("Camera follows within the same frame"),(PC->GetViewTarget()->GetActorLocation()-Player->GetActorLocation()).Equals(CameraOffset,.1f));
            PC->Resume(); Player->SetActorLocation(FVector(0,0,100)); Next();
        }
        else if (Phase==3 && Now-PhaseTime>.3)
        {
            Origin=Player->GetActorLocation(); WorldTime=World->GetTimeSeconds();
            Key(EKeys::W,IE_Pressed); Key(EKeys::D,IE_Pressed); Next();
        }
        else if (Phase==4 && Now-PhaseTime>.6)
        {
            Key(EKeys::W,IE_Released); Key(EKeys::D,IE_Released);
            const float DiagonalSpeed=(Player->GetActorLocation()-Origin).Size2D()/(World->GetTimeSeconds()-WorldTime);
            Test->AddInfo(FString::Printf(TEXT("Diagonal speed %.2f cm/s; footsteps %d"),DiagonalSpeed,Player->FootstepCount));
            Test->TestTrue(TEXT("Diagonal speed matches cardinal"),FMath::Abs(DiagonalSpeed/CardinalSpeed-1)<.12);
            Test->TestTrue(TEXT("Fixed camera rotation"),PC->GetViewTarget()->GetActorRotation().Equals(CameraRotation,.01f));
            Test->TestTrue(TEXT("Movement triggers footstep events"),Player->FootstepCount>0);
            PC->Resume(); Player->SetActorLocation(FVector(0,0,100)); Key(EKeys::W,IE_Pressed); Next();
        }
        else if (Phase==5 && Now-PhaseTime>.2)
        {
            GEngine->GameViewport->LostFocus(GEngine->GameViewport->Viewport);
            Origin=Player->GetActorLocation();
            Test->TestTrue(TEXT("Focus loss pauses"),PC->IsPaused());
            Test->TestTrue(TEXT("Focus loss clears velocity"),Player->GetVelocity().IsNearlyZero());
            Next();
        }
        else if (Phase==6 && Now-PhaseTime>.3)
        {
            Test->TestTrue(TEXT("No paused drift"),Player->GetActorLocation().Equals(Origin,.1f));
            GEngine->GameViewport->ReceivedFocus(GEngine->GameViewport->Viewport);
            Test->TestTrue(TEXT("Focus return stays paused"),PC->IsPaused());
            Key(EKeys::Enter,IE_Pressed); Key(EKeys::Enter,IE_Released); Next();
        }
        else if (Phase==7 && Now-PhaseTime>.3)
        {
            Test->TestFalse(TEXT("Enter resumes through real input binding"),PC->IsPaused());
            Test->TestTrue(TEXT("Held key is flushed on resume"),Player->GetActorLocation().Equals(Origin,2.f));
            const bool LightBefore=PC->IsLightEnabled(); Key(EKeys::F2,IE_Pressed); Key(EKeys::F2,IE_Released);
            ExpectedLight=!LightBefore; Next();
        }
        else if (Phase==8 && Now-PhaseTime>.1)
        {
            Test->TestEqual(TEXT("F2 toggles flow"),PC->IsLightEnabled(),ExpectedLight);
            Test->TestEqual(TEXT("F2 preserves lit rendering mode"),GEngine->GameViewport->ViewModeIndex,ViewModeBefore);
            TSet<FString> BlockedModules;
            int32 Walls=0, FlowActors=0;
            bool bFlowHiddenCorrect=true;
            for (TActorIterator<AStaticMeshActor> It(World); It; ++It)
            {
                const FString Label=It->GetActorNameOrLabel();
                if (It->ActorHasTag(TEXT("ForestFlow"))) { ++FlowActors; bFlowHiddenCorrect &= It->IsHidden()!=ExpectedLight; }
                const bool Tree=It->ActorHasTag(TEXT("ForestTree"));
                const bool Rock=Label.StartsWith(TEXT("SM_Rock"));
                const bool Wall=Label.StartsWith(TEXT("ForestBoundary"));
                if (!(Tree || Rock || Wall)) continue;
                FVector Target=It->GetActorLocation(); Target.Z=92;
                for (int32 Direction=0; Direction<8; ++Direction)
                {
                    const float Angle=Direction*PI/4;
                    const auto Extent=It->GetStaticMeshComponent()->Bounds.BoxExtent;
                    const float Radius=Wall?300.f:FMath::Max(Extent.X,Extent.Y)+100.f;
                    Player->SetActorLocation(Target+FVector(FMath::Cos(Angle),FMath::Sin(Angle),0)*Radius);
                    FHitResult Hit;
                    Player->AddActorWorldOffset(Target-Player->GetActorLocation(),true,&Hit);
                    // Require this target to block; an earlier obstacle is not proof for it.
                    if (Hit.bBlockingHit && Hit.GetActor()==*It)
                    {
                        if(Wall) ++Walls;
                        else BlockedModules.Add(It->GetStaticMeshComponent()->GetStaticMesh()->GetName());
                        break;
                    }
                }
            }
            for (const TCHAR* Module : {TEXT("SM_Oak_01"),TEXT("SM_Oak_02"),TEXT("SM_Oak_03"),TEXT("SM_Rock_01"),TEXT("SM_Rock_02")})
                Test->TestTrue(FString::Printf(TEXT("Actual capsule sweep blocks %s"),Module),BlockedModules.Contains(Module));
            Test->TestEqual(TEXT("All four boundaries block capsule"),Walls,4);
            Test->TestTrue(TEXT("F2 actually hides decorative actors"),FlowActors>0 && bFlowHiddenCorrect);
            Test->AddInfo(FString::Printf(TEXT("Collision variants %d; boundaries %d; flow actors %d"),BlockedModules.Num(),Walls,FlowActors));
            bool bCanopyFades=false;
            for (TActorIterator<AStaticMeshActor> It(World); It; ++It)
                if(It->ActorHasTag(TEXT("ForestTree")))
                {
                    FVector Position=It->GetActorLocation()-CameraOffset.GetSafeNormal2D()*180;
                    Position.Z=92;
                    Player->SetActorLocation(Position);
                    PC->UpdateCameraManager(0);
                    if(PC->FadedCanopies>0) { bCanopyFades=true; break; }
                }
            Test->TestTrue(TEXT("Canopy view occlusion activates leaf fading"),bCanopyFades);
            if (!PC->IsLightEnabled()) PC->ToggleLight();
            Next();
        }
        else if (Phase==9 && Now-PhaseTime>.5)
        {
            FScreenshotRequest::RequestScreenshot(FPaths::ProjectSavedDir()/TEXT("Screenshots/ForestCanopy.png"),true,false);
            Next();
        }
        else if (Phase==10 && Now-PhaseTime>.5)
        {
            PC->Resume(); Player->SetActorLocation(FVector(0,0,100));
            Next();
        }
        else if (Phase==11 && Now-PhaseTime>2)
        {
            FScreenshotRequest::RequestScreenshot(FPaths::ProjectSavedDir()/TEXT("Screenshots/ForestAcceptance.png"),true,false);
            Next();
        }
        else if (Phase==12 && Now-PhaseTime>2)
        {
            // Exclude the screenshot readback and its immediate frame stall from idle timing.
            LastSample=Now;
            Next();
        }
        else if (Phase==13)
        {
            FrameMilliseconds.Add((Now-LastSample)*1000); LastSample=Now;
            if(GEngine->GameViewport->Viewport->HasFocus()) ++FocusedSamples;
            if(Now-PhaseTime>60)
            {
                FrameMilliseconds.Sort();
                double Total=0; for(double Value:FrameMilliseconds) Total+=Value;
                const double Mean=Total/FrameMilliseconds.Num();
                const int32 P95=FMath::Clamp(FMath::CeilToInt(FrameMilliseconds.Num()*.95)-1,0,FrameMilliseconds.Num()-1);
                Test->AddInfo(FString::Printf(TEXT("Rendered idle sample: %d frames, mean %.2f ms (%.1f FPS), p95 %.2f ms, focused %d/%d. Synthetic test; not manual comfort/audio proof."),FrameMilliseconds.Num(),Mean,1000/Mean,FrameMilliseconds[P95],FocusedSamples,FrameMilliseconds.Num()));
                return true;
            }
        }
        if (Now-StartTime>120) { Test->AddError(TEXT("Live test timed out")); return true; }
        return false;
    }
private:
    FAutomationTestBase* Test;
    int32 Phase=0;
    double StartTime=0, PhaseTime=0;
    FVector Origin=FVector::ZeroVector;
    FVector CameraOffset=FVector::ZeroVector;
    FRotator CameraRotation=FRotator::ZeroRotator;
    float CardinalSpeed=0, WorldTime=0;
    double LastSample=0;
    TArray<double> FrameMilliseconds;
    int32 FocusedSamples=0;
    int32 ViewModeBefore=0;
    bool ExpectedLight=false;
};

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FForestLive,"Runehaven.Forest.LiveTraversal",EAutomationTestFlags::ClientContext | EAutomationTestFlags::EngineFilter)
bool FForestLive::RunTest(const FString&)
{
    AddCommand(new FForestLiveCommand(this));
    return true;
}
#endif
