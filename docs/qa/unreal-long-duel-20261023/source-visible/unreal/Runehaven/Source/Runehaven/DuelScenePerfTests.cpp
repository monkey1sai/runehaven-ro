#include "DuelScene.h"
#include "ForestGame.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/AutomationTest.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"
#include "UnrealClient.h"

// Continuous lawful bouts: deaths and normal restarts remain in the measured frames.
// No healing, immortal actors, skipped transition frames, focus or FPS exemptions.
class FTacticalPerfCommand : public IAutomationLatentCommand
{
public:
    explicit FTacticalPerfCommand(FAutomationTestBase* T):Test(T),Started(FPlatformTime::Seconds()),ReportFile(FPaths::ProjectSavedDir()/FString::Printf(TEXT("TacticalPerformance-%s.json"),*FGuid::NewGuid().ToString(EGuidFormats::Digits))){}
    bool Update()override
    {
        const double Now=FPlatformTime::Seconds();AForestController* PC=nullptr;
        for(const auto& C:GEngine->GetWorldContexts())if(C.WorldType==EWorldType::Game||C.WorldType==EWorldType::PIE)PC=Cast<AForestController>(UGameplayStatics::GetPlayerController(C.World(),0));
        if(Now-Started>100)return Failure(PC?PC->Duel.Get():nullptr,Now,TEXT("timeout"));
        if(!PC||!PC->Duel)return false;auto* D=PC->Duel.Get();
        if(Phase==0){if(Now-Started<2)return false;PC->Resume();if(D->IsRunning())D->HandleKey(EKeys::F8);if(!NewRound(D))return Failure(D,Now,TEXT("initial-round-failed: ")+D->Status);Warmup=Now;Phase=1;return false;}
        if(Phase==3){if(Now-Last>.5){D->HandleKey(EKeys::F8);return true;}return false;}
        if(PC->IsPaused()||D->Phase==TEXT("fault")||!D->Session||!D->Session->Fault().IsEmpty())return Failure(D,Now,TEXT("pause-or-fault: ")+D->Status);
        if(Phase==1&&Now-Warmup>=10){Phase=2;At=Last=Now;return false;}
        if(Phase==2){Samples.Add((Now-Last)*1000);Last=Now;if(GEngine->GameViewport->Viewport->HasFocus())++Focused;
            if(Now-At>=60){RecordRound(D,false);Save(D,Now,TEXT("complete"));PC->PauseForFocusLoss();FScreenshotRequest::RequestScreenshot(FPaths::ProjectSavedDir()/TEXT("Screenshots/TacticalPerformance.png"),true,false);Phase=3;Last=Now;return false;}}
        if(!D->IsRunning())
        {const bool Normal=D->Phase==TEXT("ended")&&(!D->Session->Core().DefenseState(TEXT("player")).Alive||!D->Session->Core().DefenseState(TEXT("enemy")).Alive||D->Clock()>=GetDefault<UDuelSceneSettings>()->LimitMs);
            if(!Normal)return Failure(D,Now,TEXT("unexpected-end"));RecordRound(D,true);if(!NewRound(D))return Failure(D,Now,TEXT("restart-failed: ")+D->Status);}return false;
    }
private:
    friend class FTacticalFailureEvidence;
    bool Failure(UDuelSceneComponent* D,double Now,const FString& Why)
    {if(D&&D->Session&&Round>0&&RecordedRound!=Round)RecordRound(D,false);Test->AddError(TEXT("Tactical performance incomplete: ")+Why);Save(D,Now,Why);return true;}
    bool NewRound(UDuelSceneComponent* D)
    {RoundStart=FPlatformTime::Seconds();RoundWarmup=Phase<2;D->HandleKey(EKeys::F8);D->PlayerJob=TEXT("swordsman");D->EnemyJob=TEXT("magician");D->Preset=0;D->AIStyle=EDuelStyle(Round%3);D->StartRound();if(!D->IsRunning())return false;D->HandleKey(EKeys::F10);if(!D->bTactical||!D->Session->SetAI(TEXT("player"),EDuelStyle::Aggressive,D->Tactics,true))return false;++Round;return true;}
    void RecordRound(UDuelSceneComponent* D,bool Finished)
    {auto O=MakeShared<FJsonObject>();O->SetNumberField(TEXT("round"),Round);O->SetStringField(TEXT("enemyStyle"),FDuelTactics::Name(D->AIStyle));O->SetNumberField(TEXT("clockMs"),D->Clock());O->SetBoolField(TEXT("normalEnd"),Finished);O->SetBoolField(TEXT("includesWarmup"),RoundWarmup);O->SetNumberField(TEXT("startWallSeconds"),RoundStart-Started);O->SetNumberField(TEXT("endWallSeconds"),FPlatformTime::Seconds()-Started);O->SetStringField(TEXT("reason"),D->Status);TSharedPtr<FJsonObject> Core;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(D->Snapshot()),Core);O->SetObjectField(TEXT("core"),Core);Rounds.Add(MakeShared<FJsonValueObject>(O));RecordedRound=Round;}
    void Save(UDuelSceneComponent*,double Now,const FString& Status)
    {
        auto O=MakeShared<FJsonObject>();const auto Size=GEngine&&GEngine->GameViewport&&GEngine->GameViewport->Viewport?GEngine->GameViewport->Viewport->GetSizeXY():FIntPoint::ZeroValue;O->SetNumberField(TEXT("width"),Size.X);O->SetNumberField(TEXT("height"),Size.Y);O->SetStringField(TEXT("status"),Status);O->SetNumberField(TEXT("elapsedWallSeconds"),Now-Started);O->SetStringField(TEXT("scope"),TEXT("10s warmup + 60s visible scripted continuous legal AI bouts, restarts included; not manual OS/audio"));
        O->SetNumberField(TEXT("frames"),Samples.Num());O->SetNumberField(TEXT("focusedFrames"),Focused);O->SetArrayField(TEXT("bouts"),Rounds);TArray<TSharedPtr<FJsonValue>> Raw;double Total=0;for(double V:Samples){Total+=V;Raw.Add(MakeShared<FJsonValueNumber>(V));}O->SetArrayField(TEXT("frameMs"),Raw);auto Sorted=Samples;Sorted.Sort();const double FPS=Total>0?Samples.Num()*1000/Total:0,P95=Sorted.IsEmpty()?0:Sorted[FMath::CeilToInt(Sorted.Num()*.95)-1];
        O->SetNumberField(TEXT("sampleSeconds"),Total/1000);O->SetNumberField(TEXT("fps"),FPS);O->SetNumberField(TEXT("p95Ms"),P95);const bool Pass=Status==TEXT("complete")&&Total>=60000&&Size.X==1920&&Size.Y==1080&&FPS>=60&&P95<=20&&Focused==Samples.Num();O->SetBoolField(TEXT("passed"),Pass);
        FString Json;FJsonSerializer::Serialize(O,TJsonWriterFactory<>::Create(&Json));if(!FFileHelper::SaveStringToFile(Json,*ReportFile))Test->AddError(TEXT("Cannot save tactical performance"));Test->AddInfo(TEXT("Tactical performance evidence: ")+ReportFile);Test->AddInfo(FString::Printf(TEXT("Continuous AI sample: %d frames %.6f FPS p95 %.6f ms focus %d; %d rounds"),Samples.Num(),FPS,P95,Focused,Round));Test->TestTrue(TEXT("Strict 1080p continuous tactical performance"),Pass);
    }
    FAutomationTestBase* Test;double Started,Warmup=0,At=0,Last=0,RoundStart=0;FString ReportFile;int Phase=0,Round=0,Focused=0,RecordedRound=0;bool RoundWarmup=false;TArray<double> Samples;TArray<TSharedPtr<FJsonValue>> Rounds;
};
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FTacticalFailureEvidence,"Runehaven.Comparison.PerformanceFailureEvidence",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FTacticalFailureEvidence::RunTest(const FString&)
{AddExpectedError(TEXT("Tactical performance incomplete: qa-missing-scene"),EAutomationExpectedErrorFlags::Contains,1);AddExpectedError(TEXT("Strict 1080p continuous tactical performance"),EAutomationExpectedErrorFlags::Contains,1);FTacticalPerfCommand C(this);C.Samples={16,17,22};C.Failure(nullptr,FPlatformTime::Seconds(),TEXT("qa-missing-scene"));FString Text;TestTrue(TEXT("Failure report exists"),FFileHelper::LoadFileToString(Text,*C.ReportFile));TSharedPtr<FJsonObject> O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text),O);if(!O)return false;TestEqual(TEXT("Failure retains partial frames"),O->GetArrayField(TEXT("frameMs")).Num(),3);TestEqual(TEXT("Failure retains reason"),O->GetStringField(TEXT("status")),FString(TEXT("qa-missing-scene")));TestFalse(TEXT("Incomplete cannot pass"),O->GetBoolField(TEXT("passed")));return true;}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FTacticalPerformance,"Runehaven.Scene.TacticalPerformance",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FTacticalPerformance::RunTest(const FString&){AddCommand(new FTacticalPerfCommand(this));return true;}
#endif
