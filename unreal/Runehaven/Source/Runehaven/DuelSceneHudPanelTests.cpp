#include "DuelScene.h"
#include "ForestGame.h"
#include "RunehavenHudLanguage.h"

#if WITH_DEV_AUTOMATION_TESTS
#include "Engine/Engine.h"
#include "HAL/FileManager.h"
#include "InputKeyEventArgs.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/AutomationTest.h"
#include "Misc/Paths.h"
#include "UnrealClient.h"

namespace
{
class FHudPanelJourney final : public IAutomationLatentCommand
{
public:
    explicit FHudPanelJourney(FAutomationTestBase& InTest)
        : Test(InTest), Directory(FPaths::ProjectSavedDir() / TEXT("Automation/HudPanels") /
              FGuid::NewGuid().ToString(EGuidFormats::Digits)) {}

    ~FHudPanelJourney() override
    {
        if (OriginalChinese.IsSet() && FRunehavenHudLanguage::IsChinese() != OriginalChinese.GetValue())
            FRunehavenHudLanguage::Toggle();
    }

    bool Update() override
    {
        if (FPlatformTime::Seconds() - Started > 35)
        {
            Test.AddError(FString::Printf(TEXT("Timed out in step %d waiting for %s"),
                Step, *PendingScreenshot));
            return true;
        }

        UGameViewportClient* GameViewport = GEngine ? GEngine->GameViewport : nullptr;
        UWorld* World = GameViewport ? GameViewport->GetWorld() : nullptr;
        if (!World || !World->GetMapName().EndsWith(TEXT("ForestEdge"))) return false;
        auto* PC = Cast<AForestController>(UGameplayStatics::GetPlayerController(World, 0));
        if (!PC || !PC->Duel || !PC->GetPawn() || !GameViewport->Viewport) return false;
        if (!PendingScreenshot.IsEmpty())
        {
            if (IFileManager::Get().FileSize(*PendingScreenshot) <= 0) return false;
            PendingScreenshot.Reset();
        }

        auto& Duel = *PC->Duel;
        int32 Width, Height;
        PC->GetViewportSize(Width, Height);
        if (Width <= 0 || Height <= 0) return false;
        const double Scale = FMath::Min(Width / 1280.0, Height / 720.0);
        const FVector2D TrainingCenter(Width * .5, Height * .5 + 25 * Scale);
        const FVector2D MageBody(58 * Scale, 164 * Scale);
        const FVector2D ExerciseBody(Width - 200 * Scale, 191 * Scale);
        const auto ClickTool = [&](int32 Index)
        {
            return Duel.HandleClick(FVector2D((78 + 125 * Index) * Scale, 27 * Scale));
        };
        const auto Tap = [&](FKey Key)
        {
            for (EInputEvent Event : {IE_Pressed, IE_Released})
                PC->InputKey(FInputKeyEventArgs(GameViewport->Viewport, INPUTDEVICEID_NONE, Key, Event,
                    Event == IE_Pressed ? 1.f : 0.f, false, FPlatformTime::Cycles64()));
        };

        switch (Step++)
        {
        case 0:
            PC->Resume();
            OriginalChinese = FRunehavenHudLanguage::IsChinese();
            if (!Test.TestEqual(TEXT("Run in Forest training with -RunehavenTraining"), Duel.Phase, FString(TEXT("ready")))) return true;
            Test.TestFalse(TEXT("Collapsed preparation lets center clicks through"), Duel.HandleClick(TrainingCenter));
            Test.TestFalse(TEXT("Collapsed mage menu has no hit area"), Duel.HandleClick(MageBody));
            Test.TestFalse(TEXT("Collapsed exercises have no hit area"), Duel.HandleClick(ExerciseBody));
            Test.TestTrue(TEXT("Setup button consumes click"), ClickTool(1));
            Test.TestTrue(TEXT("Opened preparation owns panel clicks"), Duel.HandleClick(TrainingCenter));
            if (!FRunehavenHudLanguage::IsChinese()) ClickTool(0);
            Test.TestTrue(TEXT("Language toolbar selects Traditional Chinese"), FRunehavenHudLanguage::IsChinese());
            Test.TestTrue(TEXT("Preparation title is translated"),
                FRunehavenHudLanguage::Text(TEXT("PREPARE YOUR TRAINING")) != TEXT("PREPARE YOUR TRAINING"));
            Capture(TEXT("01-setup-zh-Hant"));
            break;
        case 1:
            Test.TestTrue(TEXT("Mage button consumes click"), ClickTool(2));
            Test.TestFalse(TEXT("Opening mage menu closes preparation"), Duel.HandleClick(TrainingCenter));
            Test.TestFalse(TEXT("Opening mage menu leaves exercises closed"), Duel.HandleClick(ExerciseBody));
            Test.TestTrue(TEXT("Opened mage menu consumes click"), Duel.HandleClick(MageBody));
            Test.TestTrue(TEXT("Opened mage menu still changes training mode"), Duel.IsMagePractice());
            Test.TestTrue(TEXT("Mage menu can switch back to free training"), Duel.HandleClick(MageBody));
            Test.TestTrue(TEXT("Exercises button consumes click"), ClickTool(3));
            Test.TestFalse(TEXT("Opening exercises closes mage menu"), Duel.HandleClick(MageBody));
            Test.TestTrue(TEXT("Opened exercises consumes click"), Duel.HandleClick(ExerciseBody));
            Test.TestEqual(TEXT("Opened exercises still changes selection"), Duel.ExerciseMode, 1);
            Tap(EKeys::H);
            break;
        case 2:
            Test.TestTrue(TEXT("H opens training setup"), Duel.HandleClick(TrainingCenter));
            PC->PauseForFocusLoss();
            Test.TestTrue(TEXT("Pause entered"), PC->IsPaused());
            Capture(TEXT("02-pause-zh-Hant"));
            break;
        case 3:
            Tap(EKeys::L);
            break;
        case 4:
            Test.TestTrue(TEXT("Language key keeps game paused"), PC->IsPaused());
            Test.TestFalse(TEXT("Language key switches to English while paused"), FRunehavenHudLanguage::IsChinese());
            Test.TestFalse(TEXT("Resume button does not initiate traversal"),
                PC->MoveAtScreenPosition(FVector2D(203 * Scale, 27 * Scale)));
            Test.TestFalse(TEXT("Resume button unpauses"), PC->IsPaused());
            Test.TestTrue(TEXT("Setup control remains usable after pause"), Duel.HandleClick(TrainingCenter));
            ClickTool(1);
            Test.TestFalse(TEXT("Closing preparation releases center clicks"), Duel.HandleClick(TrainingCenter));
            Capture(TEXT("03-collapsed-english"));
            break;
        case 5:
            ClickTool(0);
            Test.TestTrue(TEXT("Language button switches back to Traditional Chinese"), FRunehavenHudLanguage::IsChinese());
            ClickTool(1);
            Tap(EKeys::V);
            break;
        case 6:
            Test.TestFalse(TEXT("Hide HUD removes the opened preparation hit area"), Duel.HandleClick(TrainingCenter));
            Capture(TEXT("04-hidden-zh-Hant"));
            break;
        case 7:
            Test.TestTrue(TEXT("Show HUD button is clickable"), ClickTool(1));
            Test.TestTrue(TEXT("Show HUD restores the selected preparation panel"), Duel.HandleClick(TrainingCenter));
            Test.TestTrue(TEXT("Start button is clickable"), ClickTool(5));
            Test.TestTrue(TEXT("Training starts without a preparation panel"), Duel.IsRunning());
            Capture(TEXT("05-active-zh-Hant"));
            break;
        case 8:
            Duel.HandleKey(EKeys::F8);
            return true;
        }
        return false;
    }

private:
    void Capture(const TCHAR* Name)
    {
        IFileManager::Get().MakeDirectory(*Directory, true);
        PendingScreenshot = Directory / (FString(Name) + TEXT(".png"));
        Test.AddInfo(TEXT("HUD screenshot: ") + PendingScreenshot);
        FScreenshotRequest::RequestScreenshot(PendingScreenshot, true, false);
    }

    FAutomationTestBase& Test;
    const FString Directory;
    const double Started = FPlatformTime::Seconds();
    int32 Step = 0;
    FString PendingScreenshot;
    TOptional<bool> OriginalChinese;
};
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FHudPanelSceneTest, "Runehaven.Scene.HudPanels",
    EAutomationTestFlags::ClientContext | EAutomationTestFlags::EngineFilter)

bool FHudPanelSceneTest::RunTest(const FString& Parameters)
{
    ADD_LATENT_AUTOMATION_COMMAND(FHudPanelJourney(*this));
    return true;
}
#endif
