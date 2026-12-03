#include "ForestGame.h"
#include "UObject/Package.h"
#include "DuelScene.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/InputComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/StaticMesh.h"
#include "EngineUtils.h"
#include "Framework/Application/SlateApplication.h"
#include "InputKeyEventArgs.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "Kismet/GameplayStatics.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "NavigationSystem.h"
#include "NavigationPath.h"
#include "NavigationData.h"
#include "Sound/SoundBase.h"
#include "UObject/ConstructorHelpers.h"

bool UForestEditorLibrary::BuildForestNavigation(UObject* WorldContext)
{
#if WITH_EDITOR
    UWorld* World=WorldContext?WorldContext->GetWorld():nullptr;
    if (!World || World->WorldType!=EWorldType::Editor || World->GetPackage()->GetName()!=TEXT("/Game/Forest/Maps/ForestEdge")) return false;
    auto* Nav=FNavigationSystem::GetCurrent<UNavigationSystemV1>(World);
    if (!Nav) return false;
    Nav->Build(); // This engine API waits for every NavData generator to finish.
    const auto* Data=Nav->GetDefaultNavDataInstance(FNavigationSystem::DontCreate);
    FNavLocation Center;
    return Data && FMath::IsNearlyEqual(Data->GetConfig().AgentRadius,40.f) && FMath::IsNearlyEqual(Data->GetConfig().AgentHeight,180.f)
        && Nav->ProjectPointToNavigation(FVector::ZeroVector,Center,FVector(30,30,150));
#else
    return false;
#endif
}

FVector ForestMovement::ScreenDirection(float Up, float Right, float CameraYaw)
{
    const FRotationMatrix Basis(FRotator(0.f, CameraYaw, 0.f));
    return (Basis.GetUnitAxis(EAxis::X) * Up + Basis.GetUnitAxis(EAxis::Y) * Right)
        .GetClampedToMaxSize(1.f);
}

namespace
{
FVector SteerManualMovement(const AForestCharacter& Character, const FVector& Input,
                           const FVector& PriorDirection, float DeltaSeconds, bool bUseNavigation)
{
    const FVector Start = Character.GetActorLocation();
    const auto* Capsule = Character.GetCapsuleComponent();
    const auto Shape = FCollisionShape::MakeCapsule(Capsule->GetScaledCapsuleRadius(),
                                                   Capsule->GetScaledCapsuleHalfHeight());
    FCollisionQueryParams Query(SCENE_QUERY_STAT(ForestManualMovement), false, &Character);
    auto* World = Character.GetWorld();
    const auto* Navigation = bUseNavigation ? FNavigationSystem::GetCurrent<UNavigationSystemV1>(World) : nullptr;
    const double ProbeTime = FMath::Clamp(static_cast<double>(DeltaSeconds), .02, .05);
    const double ProbeDistance = GetDefault<UForestSettings>()->MoveSpeed * ProbeTime * Input.Size2D();
    const FVector Forward = Input.GetSafeNormal2D();

    auto IsClear = [&](const FVector& Direction)
    {
        const FVector End = Start + Direction * ProbeDistance;
        if (World->SweepTestByChannel(Start, End, FQuat::Identity, ECC_Pawn, Shape, Query))
            return false;
        // The fixed-step combat mover also rejects endpoints off the navigation mesh.
        if (!Navigation) return true;
        FNavLocation Projected;
        return Navigation->ProjectPointToNavigation(End, Projected, FVector(25,25,150))
            && FVector::Dist2D(End, Projected.Location) <= .1;
    };
    if (IsClear(Forward)) return Input;

    const FVector Right = FVector::CrossProduct(FVector::UpVector, Forward);
    const double PreferredSide = FVector::DotProduct(PriorDirection, Right) < -.1 ? -1.0 : 1.0;
    // Try the smallest heading correction first. Bias ties toward the current sliding side.
    for (const double Angle : {30.0, 60.0, 90.0})
    {
        for (const double Side : {PreferredSide, -PreferredSide})
        {
            const FVector Candidate = Forward.RotateAngleAxis(Angle * Side, FVector::UpVector);
            if (IsClear(Candidate)) return Candidate * Input.Size2D();
        }
    }
    return Input; // Let the actual movement sweep advance as far as possible in a tight corner.
}
}

AForestCharacter::AForestCharacter()
{
    PrimaryActorTick.bCanEverTick = true;
    const auto* Settings = GetDefault<UForestSettings>();
    GetCapsuleComponent()->InitCapsuleSize(Settings->CapsuleRadius, Settings->CapsuleHalfHeight);
    GetCharacterMovement()->MaxWalkSpeed = Settings->MoveSpeed;
    GetCharacterMovement()->MaxAcceleration = 8000.f;
    GetCharacterMovement()->BrakingDecelerationWalking = 8000.f;
    GetCharacterMovement()->bOrientRotationToMovement = true;
    GetCharacterMovement()->RotationRate = FRotator(0, 900, 0);
    bUseControllerRotationYaw = false;
    static ConstructorHelpers::FObjectFinder<UStaticMesh> Sphere(TEXT("/Engine/BasicShapes/Sphere.Sphere"));
    static ConstructorHelpers::FObjectFinder<UStaticMesh> Cube(TEXT("/Engine/BasicShapes/Cube.Cube"));
    auto Part = [&](const TCHAR* Name, UStaticMesh* PartMesh, FVector Location, FVector Scale)
    {
        auto* Component = CreateDefaultSubobject<UStaticMeshComponent>(Name);
        Component->SetupAttachment(GetCapsuleComponent());
        Component->SetStaticMesh(PartMesh);
        Component->SetRelativeLocation(Location);
        Component->SetRelativeScale3D(Scale);
        Component->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        return Component;
    };
    Body = Part(TEXT("Coat"), Sphere.Object, FVector(0,0,-2), FVector(.55,.46,.85));
    Head = Part(TEXT("Head"), Sphere.Object, FVector(0,0,64), FVector(.43));
    LeftBoot = Part(TEXT("LeftBoot"), Cube.Object, FVector(5,-14,-68), FVector(.30,.22,.35));
    RightBoot = Part(TEXT("RightBoot"), Cube.Object, FVector(5,14,-68), FVector(.30,.22,.35));
}

void AForestCharacter::BeginPlay()
{
    Super::BeginPlay();
    const TCHAR* Materials[] = {TEXT("/Game/Forest/Materials/M_Coat"), TEXT("/Game/Forest/Materials/M_Skin"), TEXT("/Game/Forest/Materials/M_Boot")};
    UStaticMeshComponent* Parts[] = {Body, Head, LeftBoot, RightBoot};
    for (int32 Index = 0; Index < 4; ++Index)
        if (auto* Material = LoadObject<UMaterialInterface>(nullptr, Materials[FMath::Min(Index,2)]))
            Parts[Index]->SetMaterial(0, Material);
    Footstep = LoadObject<USoundBase>(nullptr, TEXT("/Game/Forest/Audio/S_Footstep"));
}

void AForestCharacter::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);
    const bool bWalking = GetVelocity().SizeSquared2D() > 400.f && GetCharacterMovement()->IsMovingOnGround();
    if (bWalking)
    {
        WalkPhase += DeltaSeconds * 13.f;
        StepClock += DeltaSeconds;
        if (StepClock >= GetDefault<UForestSettings>()->FootstepSeconds)
        {
            StepClock = 0;
            ++FootstepCount;
            if (Footstep) UGameplayStatics::PlaySound2D(this, Footstep, .22f);
        }
    }
    else StepClock = 0;
    const float Swing = bWalking ? FMath::Sin(WalkPhase) * 14.f : 0.f;
    LeftBoot->SetRelativeLocation(FVector(5+Swing,-14,-68));
    RightBoot->SetRelativeLocation(FVector(5-Swing,14,-68));
}

AForestController::AForestController()
{
    Duel=CreateDefaultSubobject<UDuelSceneComponent>(TEXT("DuelScene"));
    bShowMouseCursor = true;
    bAutoManageActiveCameraTarget = false;
    bShouldPerformFullTickWhenPaused = true;
}

void AForestController::BeginPlay()
{
    Super::BeginPlay();
    for (TActorIterator<ACameraActor> It(GetWorld()); It; ++It)
        if (It->ActorHasTag(TEXT("ForestCamera"))) { ForestCamera = *It; break; }
    if (ForestCamera && GetPawn())
    {
        CameraOffset = ForestCamera->GetActorLocation() - GetPawn()->GetActorLocation();
        InitialCameraOffset = CameraOffset;
        InitialCameraRotation = ForestCamera->GetActorRotation();
        SetViewTarget(ForestCamera);
    }
    for (TActorIterator<AStaticMeshActor> It(GetWorld()); It; ++It)
        if (It->ActorHasTag(TEXT("ForestTree")))
        {
            auto* Mesh = It->GetStaticMeshComponent();
            for (int32 Slot=0; Slot<Mesh->GetNumMaterials(); ++Slot)
                if (Mesh->GetMaterial(Slot) && Mesh->GetMaterial(Slot)->GetName().Contains(TEXT("Foliage")))
                {
                    Trees.Add(Mesh);
                    Leaves.Add(Mesh->CreateDynamicMaterialInstance(Slot));
                    break;
                }
        }
    FInputModeGameAndUI InputMode;
    InputMode.SetHideCursorDuringCapture(false);
    InputMode.SetLockMouseToViewportBehavior(EMouseLockMode::LockOnCapture);
    SetInputMode(InputMode);
    if (auto* Viewport = GetWorld()->GetGameViewport())
        Viewport->SetMouseCaptureMode(EMouseCaptureMode::CaptureDuringMouseDown);
}

void AForestController::SetupInputComponent()
{
    Super::SetupInputComponent();
    InputComponent->BindAxis(TEXT("MoveUp"), this, &AForestController::MoveUp);
    InputComponent->BindAxis(TEXT("MoveRight"), this, &AForestController::MoveRight);
    InputComponent->BindAxis(TEXT("Orbit"), this, &AForestController::Orbit);
    InputComponent->BindAxis(TEXT("Zoom"), this, &AForestController::Zoom);
    InputComponent->BindAction(TEXT("ClickMove"), IE_Pressed, this, &AForestController::ClickGround).bExecuteWhenPaused = true;
    InputComponent->BindAction(TEXT("OrbitHold"), IE_Pressed, this, &AForestController::BeginOrbit);
    InputComponent->BindAction(TEXT("OrbitHold"), IE_Released, this, &AForestController::EndOrbit).bExecuteWhenPaused = true;
    InputComponent->BindAction(TEXT("ResetView"), IE_Pressed, this, &AForestController::ResetView);
    InputComponent->BindAction(TEXT("Pause"), IE_Pressed, this, &AForestController::TogglePause).bExecuteWhenPaused = true;
    InputComponent->BindAction(TEXT("Resume"), IE_Pressed, this, &AForestController::Resume).bExecuteWhenPaused = true;
    InputComponent->BindAction(TEXT("ToggleLight"), IE_Pressed, this, &AForestController::ToggleLight).bExecuteWhenPaused = true;
    Duel->BindInput(InputComponent);
}

void AForestController::PlayerTick(float DeltaSeconds)
{
    Super::PlayerTick(DeltaSeconds);
    if(Duel&&Duel->IsRunning())return; // Duel scheduler owns movement at 20 ms boundaries.
    if(APawn* Controlled=GetPawn())Controlled->AddMovementInput(GetCombatMoveIntent(DeltaSeconds));
}
FVector AForestController::GetCombatMoveIntent(float DeltaSeconds)
{
    FVector Intent=FVector::ZeroVector;
    APawn* ControlledPawn = GetPawn();
    if (!ControlledPawn || !ForestCamera) return Intent;
    if (Duel && !Duel->AllowsMovement()) { StopTraversal(); return Intent; }
    if (!IsPaused())
    {
        const FVector Manual = ForestMovement::ScreenDirection(UpAxis,RightAxis,ForestCamera->GetActorRotation().Yaw);
        if (!Manual.IsNearlyZero())
        {
            if (IsClickMoving()) CancelPath(TEXT("WASD control"));
            const auto* Character = Cast<AForestCharacter>(ControlledPawn);
            Intent = Character
                ? SteerManualMovement(*Character, Manual, LastMoveDirection, DeltaSeconds, Duel && Duel->IsRunning())
                : Manual;
            LastMoveDirection = Intent;
        }
        else if (IsClickMoving())
        {
            if (!MovePath || !MovePath->IsValid() || MovePath->IsPartial())
                CancelPath(TEXT("Route changed - click again"));
            else
            {
                const FVector Position = ControlledPawn->GetActorLocation();
                const bool bFinal = PathIndex == MovePoints.Num()-1;
                const float Tolerance = bFinal ? GetDefault<UForestSettings>()->ArrivalRadius : 5.f;
                if (FVector::Dist2D(Position,MovePoints[PathIndex]) <= Tolerance)
                {
                    ++PathIndex;
                    if (!IsClickMoving()) CancelPath(TEXT("Arrived"));
                }
                if (IsClickMoving())
                {
                    const FVector Delta = MovePoints[PathIndex]-Position;
                    LastMoveDirection=Delta.GetSafeNormal2D();
                    Intent=Delta.GetSafeNormal2D()*FMath::Min(1.f,Delta.Size2D()/FMath::Max(1.f,GetDefault<UForestSettings>()->MoveSpeed*DeltaSeconds));
                    StuckSeconds += DeltaSeconds;
                    if (FVector::Dist2D(Position,ProgressPosition) >= 10.f)
                    { ProgressPosition=Position; StuckSeconds=0.f; }
                    if (StuckSeconds >= 1.f) CancelPath(TEXT("Route blocked - click again"));
                }
            }
        }
    }
    return Intent;
}

void AForestController::UpdateCameraManager(float DeltaSeconds)
{
    APawn* ControlledPawn = GetPawn();
    if (!ControlledPawn || !ForestCamera) { Super::UpdateCameraManager(DeltaSeconds); return; }
    // Engine updates camera managers after movement; input remains in PlayerTick.
    ForestCamera->SetActorLocation(ControlledPawn->GetActorLocation() + CameraOffset);
    const FVector Start = ControlledPawn->GetActorLocation() + FVector(0,0,40);
    const FVector End = ForestCamera->GetActorLocation();
    FadedCanopies = 0;
    for (int32 Index=0; Index<Trees.Num(); ++Index)
    {
        const FBox Bounds = Trees[Index]->Bounds.GetBox();
        // A canopy can block the view even though only its trunk blocks movement.
        const bool bOccludes = FMath::LineBoxIntersection(Bounds,Start,End,End-Start);
        Leaves[Index]->SetScalarParameterValue(TEXT("LeafOpacity"), bOccludes ? GetDefault<UForestSettings>()->OccludedLeafOpacity : 1.f);
        if (bOccludes) ++FadedCanopies;
    }
    Super::UpdateCameraManager(DeltaSeconds);
}

void AForestController::ClickGround()
{
    float X, Y;
    if (GetMousePosition(X,Y))
    {
        MoveAtScreenPosition(FVector2D(X,Y));
    }
}

namespace
{
UNavigationPath* WalkPath(APawn& Pawn,const FVector& Goal)
{
    auto* Path=UNavigationSystemV1::FindPathToLocationSynchronously(&Pawn,Pawn.GetNavAgentLocation(),Goal,&Pawn);
    return Path && Path->IsValid() && !Path->IsPartial() && Path->PathPoints.Num()>=2 ? Path : nullptr;
}

UNavigationPath* ApproachObstacle(APawn& Pawn, UNavigationSystemV1& Nav, const FHitResult& Hit)
{
    auto* Solid=Hit.GetComponent();
    if (!Solid || Solid->GetCollisionResponseToChannel(ECC_Pawn)!=ECR_Block) return nullptr;
    const FVector Feet=Pawn.GetNavAgentLocation();
    const FBox Bounds=Solid->Bounds.GetBox();
    // Flat ground outside the playable area is not an obstacle to approach.
    if (Bounds.Max.Z<Feet.Z+Pawn.GetSimpleCollisionRadius()*.5) return nullptr;
    const float Radius=Pawn.GetSimpleCollisionRadius();
    const float HalfHeight=Pawn.GetSimpleCollisionHalfHeight();
    const FVector Anchor(Hit.ImpactPoint.X,Hit.ImpactPoint.Y,Feet.Z);
    const FVector TowardsPawn=(Feet-Anchor).GetSafeNormal2D(UE_SMALL_NUMBER,FVector::ForwardVector);
    TArray<FVector> Candidates;
    // Sample the clicked footprint, with the pawn-facing side first for equal distances.
    const double Reach=FMath::Clamp(Bounds.GetExtent().Size2D()+Radius*2,Radius*3.,Radius*10.);
    for (double Ring=0;Ring<=Reach+Radius;Ring+=Radius)
    {
        const int32 Count=Ring>0?12:1;
        for (int32 I=0;I<Count;++I)
        {
            const FVector Sample=Anchor+TowardsPawn.RotateAngleAxis(360.*I/Count,FVector::UpVector)*Ring;
            FNavLocation Ground;
            if (!Nav.ProjectPointToNavigation(Sample,Ground,FVector(Radius,Radius,HalfHeight))) continue;
            if (Candidates.ContainsByPredicate([&](const FVector& P){return P.Equals(Ground.Location,2.);})) continue;
            Candidates.Add(Ground.Location);
        }
    }
    Candidates.StableSort([&](const FVector& A,const FVector& B){
        return FVector::DistSquared2D(A,Anchor)<FVector::DistSquared2D(B,Anchor);
    });
    const FVector Lift(0,0,HalfHeight+2);
    const auto Capsule=FCollisionShape::MakeCapsule(Radius,HalfHeight);
    for (const FVector& Candidate:Candidates)
    {
        // Movable scenery can occupy a baked navigation polygon (e.g. the training pillar).
        FHitResult Block;
        if (Solid->SweepComponent(Block,Candidate+Lift,Candidate+Lift+FVector(0,0,1),FQuat::Identity,Capsule)) continue;
        auto* Path=WalkPath(Pawn,Candidate);
        if (!Path) continue;
        bool bClear=true;
        for (int32 I=1;I<Path->PathPoints.Num();++I)
            if (Solid->SweepComponent(Block,Path->PathPoints[I-1]+Lift,Path->PathPoints[I]+Lift,FQuat::Identity,Capsule))
            {bClear=false;break;}
        if (bClear) return Path;
    }
    return nullptr;
}
}

bool AForestController::MoveAtScreenPosition(FVector2D Screen)
{
    if (bOrbiting || !GetPawn()) return false;
    if (Duel && Duel->HandleClick(Screen)) return false;
    if (IsPaused()) return false;
    if (Duel && !Duel->AllowsMovement()) return false;
    // The informational HUD owns its rectangle; clicks there must not move.
    if (!Duel && Screen.X >= 24 && Screen.X <= 540 && Screen.Y >= 24 && Screen.Y <= 170) return false;
    int32 Width, Height; GetViewportSize(Width,Height);
    if (!FMath::IsFinite(Screen.X) || !FMath::IsFinite(Screen.Y) || Screen.X<0 || Screen.Y<0 || Screen.X>=Width || Screen.Y>=Height) return false;
    FHitResult Hit;
    if (!GetHitResultAtScreenPosition(Screen,ECC_Visibility,false,Hit)) return false;
    auto* Nav = FNavigationSystem::GetCurrent<UNavigationSystemV1>(GetWorld());
    FNavLocation Destination;
    if (!Nav) return false;
    UNavigationPath* NewPath=nullptr;
    if (Hit.ImpactNormal.Z>=.7f && Nav->ProjectPointToNavigation(Hit.ImpactPoint,Destination,FVector(30,30,60))
        && FVector::Dist2D(Destination.Location,Hit.ImpactPoint)<=30.f && FMath::Abs(Destination.Location.Z-Hit.ImpactPoint.Z)<=30.f)
        NewPath=WalkPath(*GetPawn(),Destination.Location);
    if (!NewPath) NewPath=ApproachObstacle(*GetPawn(),*Nav,Hit);
    if (!NewPath)
    {
        if (!IsClickMoving()) MoveStatus=TEXT("Destination unreachable");
        return false;
    }
    MovePath=NewPath;
    MovePoints=MovePath->PathPoints; PathIndex=1;
    ProgressPosition=GetPawn()->GetActorLocation(); StuckSeconds=0.f;
    MoveStatus=TEXT("Moving to marker");
    return true;
}

void AForestController::CancelPath(const TCHAR* Reason)
{
    MovePath=nullptr; MovePoints.Reset(); PathIndex=0; StuckSeconds=0;
    MoveStatus=Reason;
    if (auto* ForestPawn = Cast<ACharacter>(GetPawn()))
    {
        ForestPawn->ConsumeMovementInputVector();
        ForestPawn->GetCharacterMovement()->StopMovementImmediately();
    }
}
void AForestController::BeginOrbit() { if (!IsPaused()) bOrbiting=true; }
void AForestController::EndOrbit()
{
    if (bOrbiting && FSlateApplication::IsInitialized()) FSlateApplication::Get().ReleaseAllPointerCapture();
    bOrbiting=false;
}
void AForestController::Orbit(float Pixels)
{
    if (!bOrbiting || IsPaused() || !ForestCamera || !FMath::IsFinite(Pixels)) return;
    const float Delta=Pixels*GetDefault<UForestSettings>()->OrbitDegreesPerPixel;
    CameraOffset=CameraOffset.RotateAngleAxis(Delta,FVector::UpVector);
    FRotator Rotation=ForestCamera->GetActorRotation();
    Rotation.Yaw=FRotator::NormalizeAxis(Rotation.Yaw+Delta);
    ForestCamera->SetActorRotation(Rotation);
}
void AForestController::Zoom(float Steps)
{
    if (IsPaused() || !ForestCamera || !FMath::IsFinite(Steps) || FMath::IsNearlyZero(Steps)) return;
    const auto* Settings=GetDefault<UForestSettings>();
    auto* Camera=ForestCamera->GetCameraComponent();
    Camera->SetOrthoWidth(FMath::Clamp(Camera->OrthoWidth-Steps*Settings->ZoomStep,Settings->MinViewWidth,Settings->MaxViewWidth));
}
void AForestController::ResetView()
{
    if (IsPaused() || !ForestCamera) return;
    CameraOffset=InitialCameraOffset;
    ForestCamera->SetActorRotation(InitialCameraRotation);
    ForestCamera->GetCameraComponent()->SetOrthoWidth(3200.f);
}

void AForestController::ClearMovement()
{
    CancelPath(TEXT("Ready")); EndOrbit();
    UpAxis = RightAxis = 0;
    FlushPressedKeys();
    if (auto* ForestPawn = Cast<ACharacter>(GetPawn()))
    {
        ForestPawn->ConsumeMovementInputVector();
        ForestPawn->GetCharacterMovement()->StopMovementImmediately();
    }
}
void AForestController::PauseForest() { ClearMovement(); if (Duel) Duel->OnPause(); if (!IsPaused()) { ++PauseCount; SetPause(true); } }
void AForestController::PauseForFocusLoss() { PauseForest(); }
void AForestController::TogglePause() { if (IsPaused()) Resume(); else PauseForest(); }
void AForestController::Resume()
{
    ClearMovement(); if (Duel) Duel->OnPause(); SetPause(false);
    if (Duel && !IsPaused() && Duel->IsRunning() && (Duel->Status.StartsWith(TEXT("Frame stall")) || Duel->Status.StartsWith(TEXT("Paused"))))
        Duel->Status=TEXT("Resumed - cooldowns and resources preserved");
}
void AForestController::ToggleLight()
{
    bLightEnabled = !bLightEnabled;
    for (TActorIterator<AActor> It(GetWorld()); It; ++It)
        if (It->ActorHasTag(TEXT("ForestFlow"))) It->SetActorHiddenInGame(!bLightEnabled);
}

bool UForestViewportClient::InputKey(const FInputKeyEventArgs& EventArgs)
{
    // Slate decides temporary capture immediately after InputKey, before action delegates tick.
    if (EventArgs.Event==IE_Pressed && EventArgs.Key.IsMouseButton())
    {
        const auto* PC=Cast<AForestController>(UGameplayStatics::GetPlayerController(GetWorld(),0));
        SetHideCursorDuringCapture(EventArgs.Key==EKeys::RightMouseButton && PC && !PC->IsPaused());
    }
    return Super::InputKey(EventArgs);
}

void UForestViewportClient::LostFocus(FViewport* InViewport)
{
    Super::LostFocus(InViewport);
    if (auto* Controller = Cast<AForestController>(UGameplayStatics::GetPlayerController(GetWorld(),0)))
        Controller->PauseForFocusLoss();
}

void AForestHUD::DrawHUD()
{
    Super::DrawHUD();
    if (!Canvas) return;
    auto* Controller = Cast<AForestController>(GetOwningPlayerController());
    if (Controller && Controller->Duel) { Controller->Duel->Draw(*this); return; }
    DrawRect(FLinearColor(.02f,.055f,.045f,.88f),24,24,516,146);
    DrawText(TEXT("RUNEHAVEN  /  FOREST EDGE"), FLinearColor(.95f,.86f,.57f),40,36,GEngine->GetMediumFont(),1.f);
    DrawText(TEXT("WASD / Left click  Move    Hold right mouse  Orbit"),FLinearColor::White,40,64,GEngine->GetSmallFont());
    DrawText(TEXT("Wheel  Zoom    Home  Reset view    Esc / Enter  Pause / Resume"),FLinearColor::White,40,86,GEngine->GetSmallFont());
    DrawText(FString::Printf(TEXT("F2  Flow light: %s"),Controller && Controller->IsLightEnabled()?TEXT("ON"):TEXT("OFF")),FLinearColor(.6f,.9f,.82f),40,108,GEngine->GetSmallFont());
    if (Controller)
    {
        DrawText(Controller->GetMoveStatus(),FLinearColor(.95f,.86f,.57f),40,140,GEngine->GetSmallFont());
        if (Controller->IsClickMoving())
        {
            FVector2D Point;
            if (Controller->ProjectWorldLocationToScreen(Controller->GetMoveDestination()+FVector(0,0,5),Point))
            {
                DrawLine(Point.X-10,Point.Y,Point.X+10,Point.Y,FLinearColor(.25f,1,.8f),2);
                DrawLine(Point.X,Point.Y-10,Point.X,Point.Y+10,FLinearColor(.25f,1,.8f),2);
            }
        }
    }
    if (Controller && Controller->IsPaused())
    {
        const float X=Canvas->SizeX*.5f-210, Y=Canvas->SizeY*.5f-55;
        DrawRect(FLinearColor(.02f,.05f,.04f,.94f),X,Y,420,110);
        DrawText(TEXT("PAUSED"),FLinearColor(.95f,.86f,.57f),X+160,Y+18,GEngine->GetMediumFont(),1.3f);
        DrawText(TEXT("Press Enter or Esc to continue"),FLinearColor::White,X+78,Y+65,GEngine->GetSmallFont());
    }
}

AForestGameMode::AForestGameMode()
{
    DefaultPawnClass = AForestCharacter::StaticClass();
    PlayerControllerClass = AForestController::StaticClass();
    HUDClass = AForestHUD::StaticClass();
}
