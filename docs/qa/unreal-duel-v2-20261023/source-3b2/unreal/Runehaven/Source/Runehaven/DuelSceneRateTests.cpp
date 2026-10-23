#include "DuelScene.h"
#include "ForestGame.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/StaticMesh.h"
#include "HAL/IConsoleManager.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/AutomationTest.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"

class FSceneRateCommand : public IAutomationLatentCommand
{
public:
    explicit FSceneRateCommand(FAutomationTestBase* In):Test(In),Started(FPlatformTime::Seconds()){}
    ~FSceneRateCommand(){if(Blocker.IsValid())Blocker->Destroy();if(Controller.IsValid()){Controller->ConsoleCommand(FString::Printf(TEXT("t.MaxFPS %g"),OriginalCap));Controller->ConsoleCommand(FString::Printf(TEXT("r.VSync %d"),OriginalSync));}}
    bool Update() override
    {
        const double Now=FPlatformTime::Seconds();AForestController* PC=Controller.Get();
        if(!PC)for(const auto& C:GEngine->GetWorldContexts())if(C.WorldType==EWorldType::Game||C.WorldType==EWorldType::PIE)PC=Cast<AForestController>(UGameplayStatics::GetPlayerController(C.World(),0));
        if(!PC||!PC->Duel)return false;Controller=PC;auto* D=PC->Duel.Get();
        if(Now-Started>60){Test->AddError(TEXT("Movement rate test timeout"));return true;}
        if(Phase==0)
        {
            OriginalCap=IConsoleManager::Get().FindConsoleVariable(TEXT("t.MaxFPS"))->GetFloat();OriginalSync=IConsoleManager::Get().FindConsoleVariable(TEXT("r.VSync"))->GetInt();
            PC->Resume();if(D->IsRunning())D->HandleKey(EKeys::F8);
            Blocker=PC->GetWorld()->SpawnActor<AStaticMeshActor>();auto* Mesh=Blocker->GetStaticMeshComponent();Mesh->SetMobility(EComponentMobility::Movable);Mesh->SetStaticMesh(LoadObject<UStaticMesh>(nullptr,TEXT("/Engine/BasicShapes/Cube.Cube")));Mesh->SetCollisionProfileName(TEXT("BlockAll"));Mesh->SetCanEverAffectNavigation(false);Blocker->SetActorScale3D(FVector(3,.8,3));Blocker->SetActorLocation(FVector(0,0,-2000));
            PC->ConsoleCommand(TEXT("r.VSync 0"));Phase=1;At=Now;
        }
        if(Phase==1)
        {PC->ConsoleCommand(FString::Printf(TEXT("t.MaxFPS %d"),Rates[Case/3]));At=Now;Phase=2;return false;}
        if(Phase==2&&Now-At>1)
        {
            D->PlayerJob=D->EnemyJob=TEXT("magician");D->StartRound();D->Enemy->SetActorLocation(FVector(1000,1000,92));PC->GetPawn()->SetActorLocation(FVector(0,-300,92));
            D->Session->MovementInput=nullptr;Blocker->SetActorLocation(Case%3==2?FVector(0,-50,130):FVector(0,0,-2000));
            FDuelAction Move;Move.Type=TEXT("move");Move.Direction=Case%3==1?FVector2D(1,1).GetSafeNormal():FVector2D(0,1);D->Session->Queue(20,TEXT("player"),Move);Move.Direction=FVector2D::ZeroVector;D->Session->Queue(420,TEXT("player"),Move);
            Frames=0;At=Now;Phase=3;return false;
        }
        if(Phase==3)
        {
            ++Frames;if(PC->IsPaused()){Test->AddError(TEXT("Movement rate paused: ")+D->Status);return true;}
            if(D->Clock()<450)return false;
            const FVector2D Position(PC->GetPawn()->GetActorLocation());const double Distance=FVector2D::Distance(Position,{0,-300});
            if(Case%3<2)TestTrue(TEXT("Straight/diagonal moves 200 cm in 400 ms"),FMath::IsNearlyEqual(Distance,200.0,.1));else TestTrue(TEXT("Capsule sweep stops at wall"),Distance>5&&Distance<190);
            if(Case<3)Baseline.Add(Position);else TestTrue(TEXT("30/60/144 cap gives same actual nav/collision position"),Baseline[Case%3].Equals(Position,.1));
            auto Row=MakeShared<FJsonObject>();Row->SetNumberField(TEXT("requestedFpsCap"),Rates[Case/3]);Row->SetNumberField(TEXT("observedFps"),Frames/(Now-At));Row->SetNumberField(TEXT("case"),Case%3);Row->SetNumberField(TEXT("distanceCm"),Distance);Row->SetNumberField(TEXT("x"),Position.X);Row->SetNumberField(TEXT("y"),Position.Y);Rows.Add(MakeShared<FJsonValueObject>(Row));
            D->HandleKey(EKeys::F8);++Case;Phase=1;
            if(Case==9){FString Json;FJsonSerializer::Serialize(Rows,TJsonWriterFactory<>::Create(&Json));FFileHelper::SaveStringToFile(Json,*(FPaths::ProjectSavedDir()/TEXT("V2MovementRates.json")));Test->AddInfo(TEXT("Actual engine nav/sweep tested at requested 30/60/144 caps; observed FPS recorded separately, VSync/cap restored"));return true;}
        }
        return false;
    }
private:
    void TestTrue(const TCHAR* Label,bool Result){Test->TestTrue(Label,Result);}
    FAutomationTestBase* Test;TWeakObjectPtr<AForestController> Controller;TWeakObjectPtr<AStaticMeshActor> Blocker;
    double Started,At=0;float OriginalCap=60;int32 OriginalSync=1,Phase=0,Case=0,Frames=0;const int32 Rates[3]={30,60,144};
    TArray<FVector2D> Baseline;TArray<TSharedPtr<FJsonValue>> Rows;
};
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FSceneRates,"Runehaven.Scene.MovementRates",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FSceneRates::RunTest(const FString&){AddCommand(new FSceneRateCommand(this));return true;}
#endif
