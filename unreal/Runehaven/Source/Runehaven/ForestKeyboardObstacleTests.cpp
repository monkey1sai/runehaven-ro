#include "ForestGame.h"

#if WITH_DEV_AUTOMATION_TESTS
#include "DuelScene.h"
#include "Components/BoxComponent.h"
#include "Components/CapsuleComponent.h"
#include "Engine/Engine.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "InputKeyEventArgs.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/AutomationTest.h"
#include "NavigationSystem.h"
#include "UnrealClient.h"

namespace
{
class FForestKeyboardObstacleCommand final : public IAutomationLatentCommand
{
public:
    explicit FForestKeyboardObstacleCommand(FAutomationTestBase& InTest) : Test(InTest) {}

    bool Update() override
    {
        const double Now = FPlatformTime::Seconds();
        if (Now-Started>45)
        {
            Test.AddError(TEXT("Keyboard collision test timed out"));
            return true;
        }
        UGameViewportClient* Viewport = GEngine ? GEngine->GameViewport.Get() : nullptr;
        auto* World = Viewport ? Viewport->GetWorld() : nullptr;
        auto* PC = World ? Cast<AForestController>(UGameplayStatics::GetPlayerController(World,0)) : nullptr;
        auto* Pawn = PC ? Cast<AForestCharacter>(PC->GetPawn()) : nullptr;
        if (!Pawn || !PC->Duel || !Viewport->Viewport || !PC->GetViewTarget()
            || UNavigationSystemV1::IsNavigationBeingBuiltOrLocked(World)) return false;

        auto Press = [&](EInputEvent Event)
        {
            PC->InputKey(FInputKeyEventArgs(Viewport->Viewport,INPUTDEVICEID_NONE,EKeys::W,Event,
                Event==IE_Pressed?1.f:0.f,false,FPlatformTime::Cycles64()));
        };

        if (Phase==0 || Phase==2)
        {
            PC->Resume();
            PC->ResetView();
            if (Phase==2)
            {
                PC->Duel->StartRound();
                if (!Test.TestTrue(TEXT("Training round started"),PC->Duel->IsRunning())) return true;
            }
            else if (!Test.TestTrue(TEXT("Run with -RunehavenTraining"),PC->Duel->AllowsMovement()))
                return true;

            PC->UpdateCameraManager(0);
            Origin = Pawn->GetActorLocation();
            Forward = ForestMovement::ScreenDirection(1,0,PC->GetViewTarget()->GetActorRotation().Yaw);
            Right = FVector::CrossProduct(FVector::UpVector,Forward);
            ObstacleCenter = Origin+Forward*150;
            Obstacle = World->SpawnActor<AActor>();
            auto* Box = NewObject<UBoxComponent>(Obstacle.Get());
            Obstacle->SetRootComponent(Box);
            Box->SetBoxExtent(FVector(40,54,110));
            Box->SetCollisionProfileName(TEXT("BlockAll"));
            Box->CanCharacterStepUpOn = ECB_No;
            Box->SetCanEverAffectNavigation(false);
            Box->RegisterComponent();
            Obstacle->SetActorLocationAndRotation(ObstacleCenter,Forward.Rotation());
            const auto* Capsule = Pawn->GetCapsuleComponent();
            const auto Shape = FCollisionShape::MakeCapsule(Capsule->GetScaledCapsuleRadius(),Capsule->GetScaledCapsuleHalfHeight());
            FCollisionQueryParams Query(SCENE_QUERY_STAT(KeyboardObstacleTest),false,Pawn);
            FHitResult Hit;
            const bool bBlocked = World->SweepSingleByChannel(Hit,Origin,ObstacleCenter,
                FQuat::Identity,ECC_Pawn,Shape,Query);
            if (!Test.TestTrue(TEXT("Straight W would collide with the test blocker"),bBlocked&&Hit.GetActor()==Obstacle.Get()))
            {
                Obstacle->Destroy();
                return true;
            }
            PeakSide = 0;
            PhaseAt = Now;
            Press(IE_Pressed);
            ++Phase;
            return false;
        }

        const FVector FromCenter = Pawn->GetActorLocation()-ObstacleCenter;
        const double ForwardDistance = FVector::DotProduct(FromCenter,Forward);
        const double SideDistance = FMath::Abs(FVector::DotProduct(FromCenter,Right));
        PeakSide = FMath::Max(PeakSide,SideDistance);
        if (FMath::Abs(ForwardDistance)<39 && SideDistance<53)
        {
            Press(IE_Released);
            Obstacle->Destroy();
            Test.AddError(TEXT("Character entered the solid blocker"));
            return true;
        }
        if (ForwardDistance<60 && Now-PhaseAt<3) return false;

        Press(IE_Released);
        PC->ClearCombatInput();
        Obstacle->Destroy();
        const TCHAR* Context = Phase==1 ? TEXT("Exploration") : TEXT("Combat");
        Test.AddInfo(FString::Printf(TEXT("%s moved %.1f cm past blocker center after %.1f cm of lateral steering"),
            Context,ForwardDistance,PeakSide));
        Test.TestTrue(FString(Context)+TEXT(" redirected and passed the blocker"),ForwardDistance>=60&&PeakSide>=70);
        if (Phase==3)
        {
            PC->Duel->HandleKey(EKeys::F8);
            // Leaving and re-entering training restores the free-walking scene for subsequent tests.
            PC->Duel->HandleKey(EKeys::X);
            PC->Duel->HandleKey(EKeys::X);
            return true;
        }
        ++Phase;
        return false;
    }

private:
    FAutomationTestBase& Test;
    const double Started = FPlatformTime::Seconds();
    double PhaseAt = 0;
    double PeakSide = 0;
    int32 Phase = 0;
    FVector Origin, Forward, Right, ObstacleCenter;
    TWeakObjectPtr<AActor> Obstacle;
};
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FForestKeyboardObstacle, "Runehaven.Forest.KeyboardObstacle",
    EAutomationTestFlags::ClientContext | EAutomationTestFlags::EngineFilter)

bool FForestKeyboardObstacle::RunTest(const FString& Parameters)
{
    ADD_LATENT_AUTOMATION_COMMAND(FForestKeyboardObstacleCommand(*this));
    return true;
}
#endif
