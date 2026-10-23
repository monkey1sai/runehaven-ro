#pragma once

#include "CoreMinimal.h"
#include "Engine/GameViewportClient.h"
#include "GameFramework/Character.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/HUD.h"
#include "GameFramework/PlayerController.h"
#include "Kismet/BlueprintFunctionLibrary.h"
#include "ForestGame.generated.h"

class ACameraActor;
class UMaterialInstanceDynamic;
class USoundBase;
class UStaticMeshComponent;
class UNavigationPath;
class UDuelSceneComponent;

UCLASS()
class UForestEditorLibrary : public UBlueprintFunctionLibrary
{
    GENERATED_BODY()
public:
    // Python's NavigationSystem API does not expose the synchronous build operation.
    UFUNCTION(BlueprintCallable, Category="Forest Editor")
    static bool BuildForestNavigation(UObject* WorldContext);
};

UCLASS(Config=Game, DefaultConfig)
class UForestSettings : public UObject
{
    GENERATED_BODY()
public:
    UPROPERTY(Config) float MoveSpeed = 500.f;
    UPROPERTY(Config) float CapsuleRadius = 40.f;
    UPROPERTY(Config) float CapsuleHalfHeight = 90.f;
    UPROPERTY(Config) float FootstepSeconds = .34f;
    UPROPERTY(Config) float OccludedLeafOpacity = .18f;
    UPROPERTY(Config) float OrbitDegreesPerPixel = .25f;
    UPROPERTY(Config) float ZoomStep = 200.f;
    UPROPERTY(Config) float MinViewWidth = 1600.f;
    UPROPERTY(Config) float MaxViewWidth = 4800.f;
    UPROPERTY(Config) float ArrivalRadius = 20.f;
};

// Shared by live input and the deterministic direction tests.
namespace ForestMovement
{
    FVector ScreenDirection(float Up, float Right, float CameraYaw);
}

UCLASS()
class AForestCharacter : public ACharacter
{
    GENERATED_BODY()
public:
    AForestCharacter();
    virtual void BeginPlay() override;
    virtual void Tick(float DeltaSeconds) override;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Body;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Head;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> LeftBoot;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> RightBoot;
    int32 FootstepCount = 0;
private:
    UPROPERTY() TObjectPtr<USoundBase> Footstep;
    float StepClock = 0.f;
    float WalkPhase = 0.f;
};

UCLASS()
class AForestController : public APlayerController
{
    GENERATED_BODY()
public:
    AForestController();
    virtual void BeginPlay() override;
    virtual void SetupInputComponent() override;
    virtual void PlayerTick(float DeltaSeconds) override;
    virtual void UpdateCameraManager(float DeltaSeconds) override;
    void PauseForFocusLoss();
    void TogglePause();
    void Resume();
    void ToggleLight();
    bool IsLightEnabled() const { return bLightEnabled; }
    // Screen-space entry shared by the real cursor click and engine acceptance.
    bool MoveAtScreenPosition(FVector2D Screen);
    bool IsClickMoving() const { return PathIndex < MovePoints.Num(); }
    bool IsOrbiting() const { return bOrbiting; }
    FVector GetMoveDestination() const { return MovePoints.IsEmpty() ? FVector::ZeroVector : MovePoints.Last(); }
    int32 GetPathPointCount() const { return MovePoints.Num(); }
    FString GetMoveStatus() const { return MoveStatus; }
    void ResetView();
    int32 FadedCanopies = 0;
    int32 PauseCount = 0;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UDuelSceneComponent> Duel;
    bool HasMoveIntent() const { return FMath::Abs(UpAxis)+FMath::Abs(RightAxis)>.01f || IsClickMoving(); }
    FVector GetCombatMoveIntent(float StepSeconds);
    void StopTraversal() { CancelPath(TEXT("Stopped")); }
    void ClearCombatInput() { ClearMovement(); LastMoveDirection=FVector::ForwardVector; }
    FVector LastMoveDirection=FVector::ForwardVector;
private:
    void MoveUp(float Value) { UpAxis = Value; }
    void MoveRight(float Value) { RightAxis = Value; }
    void ClearMovement();
    void PauseForest();
    void ClickGround();
    void BeginOrbit();
    void EndOrbit();
    void Orbit(float Pixels);
    void Zoom(float Steps);
    void CancelPath(const TCHAR* Reason);
    UPROPERTY() TObjectPtr<ACameraActor> ForestCamera;
    UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Trees;
    UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> Leaves;
    FVector CameraOffset = FVector::ZeroVector;
    FVector InitialCameraOffset = FVector::ZeroVector;
    FRotator InitialCameraRotation;
    UPROPERTY() TObjectPtr<UNavigationPath> MovePath;
    TArray<FVector> MovePoints;
    int32 PathIndex = 0;
    FVector ProgressPosition = FVector::ZeroVector;
    float StuckSeconds = 0.f;
    FString MoveStatus = TEXT("Ready");
    bool bOrbiting = false;
    float UpAxis = 0.f;
    float RightAxis = 0.f;
    bool bLightEnabled = true;
};

UCLASS()
class UForestViewportClient : public UGameViewportClient
{
    GENERATED_BODY()
public:
    virtual bool InputKey(const FInputKeyEventArgs& EventArgs) override;
    virtual void LostFocus(FViewport* InViewport) override;
};

UCLASS()
class AForestHUD : public AHUD
{
    GENERATED_BODY()
public:
    virtual void DrawHUD() override;
    UCanvas* GameCanvas() const { return Canvas; }
};

UCLASS()
class AForestGameMode : public AGameModeBase
{
    GENERATED_BODY()
public:
    AForestGameMode();
};
