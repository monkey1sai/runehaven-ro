#include "DuelScene.h"
#include "ForestGame.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Engine/Engine.h"
#include "InputKeyEventArgs.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/AutomationTest.h"
#include "Misc/CommandLine.h"
#include "UnrealClient.h"

// Dedicated offscreen -game process only. Bindings are observed on later frames.
class FGrowthPauseCommand : public IAutomationLatentCommand
{
public:
    explicit FGrowthPauseCommand(FAutomationTestBase* In):Test(In),Started(FPlatformTime::Seconds()){}
    bool Update() override
    {
        const double Now=FPlatformTime::Seconds();
        if(Now-Started>30){Test->AddError(TEXT("Owned growth world did not become ready"));return true;}
        TArray<UWorld*> Worlds;
        for(const auto& C:GEngine->GetWorldContexts())if(C.WorldType==EWorldType::Game||C.WorldType==EWorldType::PIE)Worlds.Add(C.World());
        if(Worlds.IsEmpty())return false;
        if(Worlds.Num()!=1||Worlds[0]->WorldType!=EWorldType::Game||!Worlds[0]->GetMapName().EndsWith(TEXT("ForestEdge")))
        {Test->AddError(TEXT("Ambiguous or foreign world; no input sent"));return true;}
        auto* PC=Cast<AForestController>(UGameplayStatics::GetPlayerController(Worlds[0],0));
        if(!PC||!PC->Duel||!GEngine->GameViewport||!GEngine->GameViewport->Viewport)return false;
        auto* D=PC->Duel.Get();
        if(PC->GetWorld()!=Worlds[0]||D->GetWorld()!=Worlds[0]||D->PC!=PC){Test->AddError(TEXT("Controller ownership mismatch"));return true;}
        if(Now-Started<3||Now<Wait||GFrameCounter<=SentFrame)return false;
        switch(Phase)
        {
        case 0:PC->Resume();Tap(PC,EKeys::G);Next(1);break;
        case 1:
            if(!Test->TestTrue(TEXT("G opens growth draft"),D->IsEditingStats()&&D->bGrowthDraft))return true;
            for(auto K:{EKeys::R,EKeys::Tab,EKeys::B,EKeys::E})Tap(PC,K);Next(2);break;
        case 2:
            Test->TestTrue(TEXT("Reference pinned through product API"),D->PinStatsReference());
            Draft=D->StatDraftSnapshot();Applied=D->BuildPreviewSnapshot();Reference=D->StatComparisonSnapshot();Enemy=D->GrowthEnemyDraft;AppliedEnemy=D->GrowthEnemyLevel;
            PC->PauseForFocusLoss();
            if(!Test->TestTrue(TEXT("Product pause active"),PC->IsPaused()))return true;
            for(auto K:{EKeys::R,EKeys::Tab,EKeys::B,EKeys::X,EKeys::Q,EKeys::E,EKeys::T,EKeys::G,EKeys::F3})Tap(PC,K);
            Next(3);break;
        case 3:
            Test->TestTrue(TEXT("Remains paused after queued inputs"),PC->IsPaused());
            for(auto K:{EKeys::R,EKeys::Tab,EKeys::B,EKeys::X,EKeys::Q,EKeys::E,EKeys::T,EKeys::G,EKeys::F3})Test->TestFalse(TEXT("Paused growth API rejects"),D->GrowthKey(K));
            Test->TestFalse(TEXT("Paused adjust rejects"),D->AdjustStat(0,1));
            Test->TestFalse(TEXT("Paused Apply rejects"),D->ApplyStats());Test->TestFalse(TEXT("Paused Cancel rejects"),D->CancelStats());
            Test->TestFalse(TEXT("Paused Pin rejects"),D->PinStatsReference());Test->TestFalse(TEXT("Paused Clear rejects"),D->ClearStatsReference());
            D->StartRound();Test->TestFalse(TEXT("Paused StartRound rejects"),D->IsRunning());
            Test->TestEqual(TEXT("Paused complete draft incl stage/job frozen"),D->StatDraftSnapshot(),Draft);
            Test->TestEqual(TEXT("Paused applied frozen"),D->BuildPreviewSnapshot(),Applied);Test->TestEqual(TEXT("Paused reference frozen"),D->StatComparisonSnapshot(),Reference);
            Test->TestEqual(TEXT("Paused enemy draft frozen"),D->GrowthEnemyDraft,Enemy);Test->TestEqual(TEXT("Paused applied enemy frozen"),D->GrowthEnemyLevel,AppliedEnemy);
            Tap(PC,EKeys::Enter);Next(4);break;
        case 4:
            if(!Test->TestFalse(TEXT("Enter resumes product"),PC->IsPaused()))return true;
            Test->TestEqual(TEXT("Resume preserves draft"),D->StatDraftSnapshot(),Draft);Tap(PC,EKeys::E);Next(5);break;
        case 5:
            Test->TestTrue(TEXT("Resume permits legal edit"),D->StatDraftSnapshot()!=Draft);
            Test->TestTrue(TEXT("Cancel after resume succeeds"),D->CancelStats());Test->TestEqual(TEXT("Cancel preserves prior applied"),D->BuildPreviewSnapshot(),Applied);
            Tap(PC,EKeys::M);Next(6);break;
        case 6:
            Test->TestTrue(TEXT("Mage practice selected through input"),D->IsMagePractice());
            Test->TestFalse(TEXT("Mage practice rejects growth API"),D->OpenGrowthEditor());Tap(PC,EKeys::G);Next(7);break;
        case 7:
            Test->TestFalse(TEXT("Mage G does not open growth draft"),D->IsEditingStats());Tap(PC,EKeys::M);Next(8);break;
        case 8:
            Test->TestFalse(TEXT("M exits mage practice"),D->IsMagePractice());Tap(PC,EKeys::F12);Next(9);break;
        case 9:
            Test->TestTrue(TEXT("Fixed exercise selected through input"),D->ExerciseMode>0);
            Test->TestFalse(TEXT("Fixed exercise rejects growth API"),D->OpenGrowthEditor());Tap(PC,EKeys::G);Next(10);break;
        case 10:
            Test->TestFalse(TEXT("Fixed exercise G cannot open growth draft"),D->IsEditingStats());Test->TestFalse(TEXT("Lock checks never start a round"),D->IsRunning());
            Test->AddInfo(TEXT("Owned offscreen game: growth pause/resume and mage/fixed locks verified; bridge Escape not tested"));return true;
        }
        return false;
    }
private:
    void Next(int32 P){Phase=P;SentFrame=GFrameCounter;Wait=FPlatformTime::Seconds()+.15;}
    static void Tap(AForestController* PC,FKey K){for(auto E:{IE_Pressed,IE_Released})PC->InputKey(FInputKeyEventArgs(GEngine->GameViewport->Viewport,INPUTDEVICEID_NONE,K,E,E==IE_Pressed?1.f:0.f,false,FPlatformTime::Cycles64()));}
    FAutomationTestBase* Test;double Started,Wait=0;uint64 SentFrame=0;int32 Phase=0,Enemy=0,AppliedEnemy=0;FString Draft,Applied,Reference;
};
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FGrowthPauseOwnership,"Runehaven.Growth.PauseOwnership",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FGrowthPauseOwnership::RunTest(const FString&)
{
    if(!FParse::Param(FCommandLine::Get(),TEXT("GrowthPauseAcceptance"))){AddError(TEXT("Dedicated GrowthPauseAcceptance process required"));return false;}
    AddCommand(new FGrowthPauseCommand(this));return true;
}
#endif
