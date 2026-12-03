#include "ForestGame.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Camera/PlayerCameraManager.h"
#include "Components/CapsuleComponent.h"
#include "Engine/Engine.h"
#include "Engine/StaticMeshActor.h"
#include "EngineUtils.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "InputKeyEventArgs.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/AutomationTest.h"
#include "Misc/Paths.h"
#include "NavigationSystem.h"
#include "NavigationPath.h"
#include "NavMesh/RecastNavMesh.h"
#include "Slate/SceneViewport.h"
#include "Widgets/SViewport.h"
#include "UnrealClient.h"

class FForestMouseCommand : public IAutomationLatentCommand
{
public:
    explicit FForestMouseCommand(FAutomationTestBase* InTest):Test(InTest),Started(FPlatformTime::Seconds()) {}
    bool Update() override
    {
        const double Now=FPlatformTime::Seconds();
        UWorld* World=nullptr;
        for (const auto& Context:GEngine->GetWorldContexts())
            if (Context.WorldType==EWorldType::Game || Context.WorldType==EWorldType::PIE) { World=Context.World(); break; }
        auto* PC=World?Cast<AForestController>(UGameplayStatics::GetPlayerController(World,0)):nullptr;
        auto* Pawn=PC?Cast<AForestCharacter>(PC->GetPawn()):nullptr;
        auto* Nav=World?FNavigationSystem::GetCurrent<UNavigationSystemV1>(World):nullptr;
        if (Nav && PC && Now-Started>2 && !bNavReported && !UNavigationSystemV1::IsNavigationBeingBuiltOrLocked(World))
        {
            bNavReported=true;
            FNavLocation Center;
            const bool Projected=Nav->ProjectPointToNavigation(FVector(0,0,0),Center,FVector(30,30,150));
            Test->AddInfo(FString::Printf(TEXT("Nav diagnostic main=%s building=%d center=%d at=%s"),*GetNameSafe(Nav->GetDefaultNavDataInstance()),UNavigationSystemV1::IsNavigationBeingBuiltOrLocked(World),Projected,*Center.Location.ToString()));
            FNavLocation Nearby;
            const bool Broad=Nav->ProjectPointToNavigation(FVector(0,0,0),Nearby,FVector(3000,3000,1000));
            Test->AddInfo(FString::Printf(TEXT("Broad nav projection %d at=%s paused=%d default=%s"),Broad,*Nearby.Location.ToString(),PC->IsPaused(),*Nav->GetDefaultSupportedAgentConfig().Name.ToString()));
            for (TActorIterator<ARecastNavMesh> It(World);It;++It)
            {
                const auto& C=It->GetConfig();
                Test->AddInfo(FString::Printf(TEXT("Nav actor %s config=%s radius=%.1f height=%.1f registered=%d runtime=%d tiles=%d"),*It->GetName(),*C.Name.ToString(),C.AgentRadius,C.AgentHeight,It->IsRegistered(),int32(It->GetRuntimeGenerationMode()),It->GetNavMeshTilesCount()));
                int32 Polys=0; FBox Bounds(ForceInit);
                TArray<FNavTileRef> Tiles; It->GetAllNavMeshTiles(Tiles);
                for (const FNavTileRef TileRef:Tiles)
                {
                    TArray<FNavPoly> Tile; It->GetPolysInTile(TileRef,Tile); Polys+=Tile.Num();
                    if (!Tile.IsEmpty()) Bounds+=It->GetNavMeshTileBounds(TileRef);
                }
                Test->AddInfo(FString::Printf(TEXT("Nav polygons=%d bounds=%s mainEligible=%d"),Polys,*Bounds.ToString(),It->CanBeMainNavData()));
            }
            if (!Projected) { Test->AddError(TEXT("No center navigation after build; see bounded diagnostics")); return true; }
        }
        if (Now-Started>65) { Test->AddError(FString::Printf(TEXT("Mouse test timeout phase %d"),Phase)); return true; }
        if (!Pawn || !Nav || UNavigationSystemV1::IsNavigationBeingBuiltOrLocked(World)) return false;
        auto Key=[&](FKey K,EInputEvent E) { PC->InputKey(FInputKeyEventArgs(GEngine->GameViewport->Viewport,INPUTDEVICEID_NONE,K,E,E==IE_Pressed?1.f:0.f,false,FPlatformTime::Cycles64())); };
        auto Axis=[&](FKey K,float Value) { PC->InputKey(FInputKeyEventArgs(GEngine->GameViewport->Viewport,INPUTDEVICEID_NONE,K,Value,1.f/60,1,FPlatformTime::Cycles64())); };
        auto Next=[&]() { ++Phase; PhaseAt=Now; };
        auto ScreenMove=[&](FVector Point) { FVector2D Screen; PC->ProjectWorldLocationToScreen(Point,Screen); return PC->MoveAtScreenPosition(Screen); };
        auto Width=[&]() { return Cast<ACameraActor>(PC->GetViewTarget())->GetCameraComponent()->OrthoWidth; };
        auto SlateClick=[&](FVector Point,bool Down)
        {
            FVector2D Screen; PC->ProjectWorldLocationToScreen(Point,Screen);
            const auto Widget=GEngine->GameViewport->GetGameViewportWidget();
            const FGeometry Geometry=Widget->GetCachedGeometry();
            const FIntPoint Size=GEngine->GameViewport->Viewport->GetSizeXY();
            const FVector2D Position=Geometry.LocalToAbsolute(Screen*FVector2D(Geometry.GetLocalSize())/FVector2D(Size));
            TSet<FKey> Buttons; if (Down) Buttons.Add(EKeys::LeftMouseButton);
            const FPointerEvent Event(0,Position,Position,Buttons,EKeys::LeftMouseButton,0,FModifierKeysState());
            auto* Viewport=static_cast<FSceneViewport*>(GEngine->GameViewport->Viewport);
            // Dispatch the engine Slate event; do not process the returned platform capture reply.
            if (Down) Viewport->OnMouseButtonDown(Geometry,Event); else Viewport->OnMouseButtonUp(Geometry,Event);
        };
        auto Projection=[&](float Cm)
        {
            FVector2D A,B;
            PC->ProjectWorldLocationToScreen(Pawn->GetActorLocation(),A);
            PC->ProjectWorldLocationToScreen(Pawn->GetActorLocation()+ForestMovement::ScreenDirection(0,1,PC->GetViewTarget()->GetActorRotation().Yaw)*100,B);
            Test->TestTrue(TEXT("Zoom is actual horizontal projection"),FMath::Abs((B-A).Size()-GEngine->GameViewport->Viewport->GetSizeXY().X*100.f/Cm)<1.f);
        };
        if (Phase==0)
        {
            FNavLocation Floor;
            if (!Nav->ProjectPointToNavigation(FVector(0,0,0),Floor,FVector(30,30,150))) return false;
            const auto* Data=Cast<ARecastNavMesh>(Nav->GetDefaultNavDataInstance());
            Test->TestNotNull(TEXT("Actual Recast navigation"),Data);
            if (Data)
            {
                Test->TestEqual(TEXT("Nav radius matches capsule"),Data->GetConfig().AgentRadius,40.f);
                Test->TestEqual(TEXT("Nav height matches capsule"),Data->GetConfig().AgentHeight,180.f);
            }
            PC->Resume(); PC->ResetView(); Pawn->SetActorLocation(Floor.Location+FVector(0,0,92)); Next();
        }
        else if (Phase==1 && Now-PhaseAt>.3)
        {
            InitialRotation=PC->GetViewTarget()->GetActorRotation();
            InitialOffset=PC->GetViewTarget()->GetActorLocation()-Pawn->GetActorLocation();
            // The 3A preparation panel now owns the former +Y click location.
            // Exercise actual uncovered ground through the same Slate input path.
            Goal=FVector(0,-500,0);
            Test->TestFalse(TEXT("Slate left click starts without capture"),GEngine->GameViewport->Viewport->HasMouseCapture());
            SlateClick(Goal,true);
            Next();
        }
        else if (Phase==2 && Now-PhaseAt>2)
        {
            SlateClick(Goal,false);
            Test->TestFalse(TEXT("Click route stops on arrival"),PC->IsClickMoving());
            Test->TestTrue(TEXT("Click reaches destination with capsule movement"),FVector::Dist2D(Pawn->GetActorLocation(),Goal)<25);
            Test->AddInfo(FString::Printf(TEXT("Arrival distance %.2f cm; status %s"),FVector::Dist2D(Pawn->GetActorLocation(),Goal),*PC->GetMoveStatus()));
            Test->TestFalse(TEXT("Outside viewport click rejected"),PC->MoveAtScreenPosition(FVector2D(-20,-20)));
            Test->TestFalse(TEXT("Training Setup button click does not start traversal"),PC->MoveAtScreenPosition(FVector2D(200,27)));
            PC->MoveAtScreenPosition(FVector2D(200,27)); // Close setup before testing world clicks.
            Test->TestTrue(TEXT("Second route accepted"),ScreenMove(FVector(0,-1000,0)));
            Key(EKeys::W,IE_Pressed); Next();
        }
        else if (Phase==3 && Now-PhaseAt>.2)
        {
            Test->TestFalse(TEXT("WASD cancels click route"),PC->IsClickMoving());
            Key(EKeys::W,IE_Released); PC->Resume(); Pawn->SetActorLocation(FVector(0,0,100));
            Axis(EKeys::MouseX,360); Next();
        }
        else if (Phase==4 && Now-PhaseAt>.2)
        {
            Test->TestTrue(TEXT("MouseX without RMB does not orbit"),PC->GetViewTarget()->GetActorRotation().Equals(InitialRotation,.01f));
            Key(EKeys::RightMouseButton,IE_Pressed); Next();
        }
        else if (Phase==5 && Now-PhaseAt>.1)
        {
            Test->TestTrue(TEXT("RMB input binding starts orbit"),PC->IsOrbiting());
            Test->TestFalse(TEXT("RMB blocks left-click movement"),ScreenMove(FVector(0,500,0)));
            Axis(EKeys::MouseX,360); Next();
        }
        else if (Phase==6 && Now-PhaseAt>.2)
        {
            const auto Rot=PC->GetViewTarget()->GetActorRotation();
            Test->AddInfo(FString::Printf(TEXT("Quarter orbit actual %s; initial %s"),*Rot.ToString(),*InitialRotation.ToString()));
            Test->TestTrue(TEXT("360 pixels rotates 90 degrees"),FMath::Abs(FRotator::NormalizeAxis(Rot.Yaw-InitialRotation.Yaw)-90)<.1);
            Test->TestTrue(TEXT("Orbit holds pitch 55 degrees"),FMath::Abs(Rot.Pitch+55)<.01);
            Origin=Pawn->GetActorLocation(); OrbitRotation=Rot;
            Key(EKeys::W,IE_Pressed); Next();
        }
        else if (Phase==7 && Now-PhaseAt>.4)
        {
            Key(EKeys::W,IE_Released);
            Test->TestTrue(TEXT("W follows rotated camera"),FVector::DotProduct((Pawn->GetActorLocation()-Origin).GetSafeNormal2D(),ForestMovement::ScreenDirection(1,0,OrbitRotation.Yaw))>.98);
            Axis(EKeys::MouseX,1080); Next();
        }
        else if (Phase==8 && Now-PhaseAt>.2)
        {
            Test->AddInfo(FString::Printf(TEXT("Full orbit actual %s; offset error %.4f cm"),*PC->GetViewTarget()->GetActorRotation().ToString(),(PC->GetViewTarget()->GetActorLocation()-Pawn->GetActorLocation()-InitialOffset).Size()));
            Test->TestTrue(TEXT("Full 360 orbit returns yaw and pitch"),PC->GetViewTarget()->GetActorRotation().Equals(InitialRotation,.02f));
            Test->TestTrue(TEXT("Orbit preserves centered camera offset"),(PC->GetViewTarget()->GetActorLocation()-Pawn->GetActorLocation()).Equals(InitialOffset,.1f));
            Key(EKeys::RightMouseButton,IE_Released); Next();
        }
        else if (Phase==9 && Now-PhaseAt>.1)
        {
            Test->TestFalse(TEXT("RMB release ends orbit"),PC->IsOrbiting());
            Axis(EKeys::MouseX,720); Axis(EKeys::MouseWheelAxis,100); Next();
        }
        else if (Phase==10 && Now-PhaseAt>.2)
        {
            Test->TestTrue(TEXT("Released mouse does not keep rotating"),PC->GetViewTarget()->GetActorRotation().Equals(InitialRotation,.02f));
            Test->TestEqual(TEXT("Zoom in clamps at 16 m"),Width(),1600.f); Projection(1600);
            FScreenshotRequest::RequestScreenshot(FPaths::ProjectSavedDir()/TEXT("Screenshots/ControlsClose.png"),true,false);
            Phase=100; PhaseAt=Now;
        }
        else if (Phase==100 && Now-PhaseAt>.4)
        {
            Axis(EKeys::MouseWheelAxis,-100); Phase=11; PhaseAt=Now;
        }
        else if (Phase==11 && Now-PhaseAt>.3)
        {
            Test->TestEqual(TEXT("Zoom out clamps at 48 m"),Width(),4800.f); Projection(4800);
            FScreenshotRequest::RequestScreenshot(FPaths::ProjectSavedDir()/TEXT("Screenshots/ControlsWide.png"),true,false);
            Phase=110; PhaseAt=Now;
        }
        else if (Phase==110 && Now-PhaseAt>.4)
        {
            Key(EKeys::Home,IE_Pressed); Key(EKeys::Home,IE_Released); Phase=12; PhaseAt=Now;
        }
        else if (Phase==12 && Now-PhaseAt>.3)
        {
            Test->TestEqual(TEXT("Home resets width"),Width(),3200.f); Projection(3200);
            Test->TestTrue(TEXT("Route before focus loss"),ScreenMove(FVector(0,-500,0)));
            Key(EKeys::RightMouseButton,IE_Pressed); Next();
        }
        else if (Phase==13 && Now-PhaseAt>.1)
        {
            GEngine->GameViewport->LostFocus(GEngine->GameViewport->Viewport);
            Test->TestTrue(TEXT("Lost focus pauses mouse session"),PC->IsPaused());
            Test->TestFalse(TEXT("Lost focus clears route"),PC->IsClickMoving());
            Test->TestFalse(TEXT("Lost focus clears orbit"),PC->IsOrbiting());
            Origin=Pawn->GetActorLocation(); Axis(EKeys::MouseWheelAxis,100);
            Test->TestFalse(TEXT("Paused ground click rejected"),ScreenMove(FVector(0,500,0)));
            Next();
        }
        else if (Phase==14 && Now-PhaseAt>.3)
        {
            Test->TestEqual(TEXT("Paused wheel cannot change width"),Width(),3200.f);
            GEngine->GameViewport->ReceivedFocus(GEngine->GameViewport->Viewport);
            Test->TestTrue(TEXT("Focus return remains paused"),PC->IsPaused());
            Key(EKeys::Enter,IE_Pressed); Key(EKeys::Enter,IE_Released); Next();
        }
        else if (Phase==15 && Now-PhaseAt>.3)
        {
            Test->TestTrue(TEXT("Resume does not continue old route"),Pawn->GetActorLocation().Equals(Origin,2));
            bool Found=false;
            // Discover a real collision-backed detour, not a hand-authored fake path.
            for (TActorIterator<AStaticMeshActor> It(World); It && !Found; ++It)
            {
                if (!It->ActorHasTag(TEXT("ForestTree"))) continue;
                for (int32 Angle=0; Angle<8 && !Found; ++Angle)
                {
                    const FVector Dir=FVector(1,0,0).RotateAngleAxis(Angle*45,FVector::UpVector);
                    FVector A=It->GetActorLocation()+Dir*300, B=It->GetActorLocation()-Dir*300; A.Z=B.Z=0;
                    FNavLocation NA,NB;
                    if (!Nav->ProjectPointToNavigation(A,NA,FVector(30,30,100)) || !Nav->ProjectPointToNavigation(B,NB,FVector(30,30,100))) continue;
                    auto* Route=UNavigationSystemV1::FindPathToLocationSynchronously(World,NA.Location,NB.Location,Pawn);
                    if (!Route || !Route->IsValid() || Route->IsPartial() || Route->PathPoints.Num()<3 || Route->GetPathLength()<FVector::Dist2D(A,B)+25) continue;
                    FHitResult Obstacle; FCollisionQueryParams Query; Query.AddIgnoredActor(Pawn);
                    if (!World->SweepSingleByChannel(Obstacle,NA.Location+FVector(0,0,92),NB.Location+FVector(0,0,92),FQuat::Identity,ECC_Pawn,FCollisionShape::MakeCapsule(40,90),Query)) continue;
                    PC->Resume(); Pawn->SetActorLocation(NA.Location+FVector(0,0,92)); PC->UpdateCameraManager(0);
                    if (!ScreenMove(NB.Location)) continue;
                    if (FVector::Dist2D(PC->GetMoveDestination(),NB.Location)>35) continue;
                    Goal=PC->GetMoveDestination(); Found=true;
                    Test->AddInfo(FString::Printf(TEXT("Detour %s: %d points, %.1f cm, direct sweep blocked by %s"),*It->GetActorNameOrLabel(),PC->GetPathPointCount(),Route->GetPathLength(),*GetNameSafe(Obstacle.GetActor())));
                }
            }
            Test->TestTrue(TEXT("Found actual tree detour through screen click"),Found);
            if (!Found) return true;
            Next();
        }
        else if (Phase==16 && (!PC->IsClickMoving() || Now-PhaseAt>10))
        {
            Test->TestTrue(TEXT("Recast detour reaches target around tree"),FVector::Dist2D(Pawn->GetActorLocation(),Goal)<25);
            Test->TestFalse(TEXT("Detour terminates"),PC->IsClickMoving());
            Test->AddInfo(FString::Printf(TEXT("Detour final distance %.2f cm, status %s"),FVector::Dist2D(Pawn->GetActorLocation(),Goal),*PC->GetMoveStatus()));
            Test->TestFalse(TEXT("Ground outside walls rejected"),ScreenMove(FVector(2200,0,0)));
            PC->Resume(); PC->ResetView(); Pawn->SetActorLocation(FVector(0,0,100)); Next();
        }
        else if (Phase==17 && Now-PhaseAt>.4)
        {
            // Click the face of the real 160 cm wide training pillar.
            const FVector Face(350,100,210);
            FVector2D Pixel; PC->ProjectWorldLocationToScreen(Face,Pixel);
            FHitResult Solid;
            Test->TestTrue(TEXT("Input ray hits elevated pillar"),PC->GetHitResultAtScreenPosition(Pixel,ECC_Visibility,false,Solid) && Solid.ImpactPoint.Z>50);
            Test->TestTrue(TEXT("Stationary click approaches solid scenery"),PC->MoveAtScreenPosition(Pixel));
            Test->TestTrue(TEXT("Open ground still accepts a replacement route"),ScreenMove(FVector(0,-500,0)));
            Origin=Pawn->GetActorLocation();Phase=169;PhaseAt=Now;
        }
        else if (Phase==169 && Now-PhaseAt>.18)
        {
            const FVector Face(350,100,210);
            FVector2D Pixel; PC->ProjectWorldLocationToScreen(Face,Pixel);
            Test->TestTrue(TEXT("Pawn moving before obstacle retarget"),PC->IsClickMoving() && FVector::Dist2D(Origin,Pawn->GetActorLocation())>10);
            Test->TestTrue(TEXT("Obstacle click redirects an active route"),PC->MoveAtScreenPosition(Pixel));
            Goal=PC->GetMoveDestination();
            Test->TestTrue(TEXT("Marker beside the clicked pillar"),FVector::Dist2D(Goal,Face)<220);
            Test->TestFalse(TEXT("Offscreen input is ignored"),PC->MoveAtScreenPosition(FVector2D(-5,-5)));
            Test->TestTrue(TEXT("Invalid click keeps active route"),PC->IsClickMoving() && PC->GetMoveDestination().Equals(Goal));
            Phase=170;PhaseAt=Now;
        }
        else if (Phase==170 && (!PC->IsClickMoving() || Now-PhaseAt>5))
        {
            Test->TestTrue(TEXT("Pawn arrives at obstacle approach marker"),FVector::Dist2D(Pawn->GetActorLocation(),Goal)<25);
            Test->TestTrue(TEXT("Pawn remains outside the pillar footprint"),FMath::Abs(Pawn->GetActorLocation().X-350)>80 || FMath::Abs(Pawn->GetActorLocation().Y-100)>80);
            PC->Resume(); PC->ResetView(); Pawn->SetActorLocation(FVector(0,0,100));
            Phase=171;PhaseAt=Now;
        }
        else if (Phase==171 && Now-PhaseAt>.4)
        {
            Goal=FVector(0,700,0); SlateClick(Goal,true);
            FScreenshotRequest::RequestScreenshot(FPaths::ProjectSavedDir()/TEXT("Screenshots/ControlsMoving.png"),true,false); Phase=18; PhaseAt=Now;
        }
        else if (Phase==18 && Now-PhaseAt>.4)
        {
            Test->TestTrue(TEXT("Slate left click works after RMB and focus release"),PC->IsClickMoving());
            Test->TestFalse(TEXT("Left capture keeps cursor visible"),GEngine->GameViewport->HideCursorDuringCapture());
            SlateClick(Goal,false); PC->Resume(); PC->ResetView(); return true;
        }
        return false;
    }
private:
    FAutomationTestBase* Test;
    int32 Phase=0;
    double Started,PhaseAt=0;
    FVector Goal,Origin,InitialOffset;
    FRotator InitialRotation,OrbitRotation;
    bool bNavReported=false;
};
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FForestMouse,"Runehaven.Forest.MouseControls",EAutomationTestFlags::ClientContext | EAutomationTestFlags::EngineFilter)
bool FForestMouse::RunTest(const FString&) { AddCommand(new FForestMouseCommand(this)); return true; }
#endif
