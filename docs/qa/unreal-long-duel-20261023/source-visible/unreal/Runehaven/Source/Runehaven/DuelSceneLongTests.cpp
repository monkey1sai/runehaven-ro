#include "DuelScene.h"
#include "ForestGame.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "HAL/FileManager.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/AutomationTest.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"
#include "UnrealClient.h"

// Native visible acceptance. No HP/resource writes, no fabricated time advances.
class FLongDuelCommand : public IAutomationLatentCommand
{
    using Obj=TSharedPtr<FJsonObject>;using Val=TSharedPtr<FJsonValue>;
public:
    explicit FLongDuelCommand(FAutomationTestBase* In):Test(In),Started(FPlatformTime::Seconds())
    {Out=FPaths::ProjectSavedDir()/TEXT("LongDuels")/FGuid::NewGuid().ToString(EGuidFormats::Digits);IFileManager::Get().MakeDirectory(*Out,true);}
    bool Update() override
    {
        const double Now=FPlatformTime::Seconds();AForestController* PC=nullptr;
        for(const auto& C:GEngine->GetWorldContexts())if(C.WorldType==EWorldType::Game||C.WorldType==EWorldType::PIE)PC=Cast<AForestController>(UGameplayStatics::GetPlayerController(C.World(),0));
        auto* D=PC?PC->Duel.Get():nullptr;
        if(Now-Started>900)return Fail(D,TEXT("Visible six-bout timeout"));
        if(!D)return false;
        if(Phase==0)
        {
            if(Now-Started<3)return false;PC->Resume();if(D->IsRunning())D->HandleKey(EKeys::F8);PC->ResetView();Phase=1;
        }
        if(Phase==1)
        {
            D->PlayerJob=Bout<3?TEXT("magician"):TEXT("swordsman");D->EnemyJob=TEXT("magician");D->Preset=Bout<3?3:0;D->AIStyle=EDuelStyle(Bout%3);
            D->StartRound();if(!D->IsRunning())return Fail(D,D->Status);D->CycleTarget();D->HandleKey(EKeys::F10);
            if(!D->bTactical||!D->Session->AIEnabled(TEXT("enemy")))return Fail(D,TEXT("Enemy AI setup failed"));
            if(!D->Session->SetAI(TEXT("player"),EDuelStyle::Aggressive,D->Tactics,true))return Fail(D,TEXT("Player AI setup failed"));
            Pauses.Reset();NextCapture=30000;RoundStarted=Now;Capture(PC,D,Now,TEXT("start"),false);return false;
        }
        if(Phase==3)
        {
            if(Now-CaptureAt<1)return false;
            if(!PC->IsPaused()||D->Clock()!=CaptureClock)return Fail(D,TEXT("Screenshot pause did not freeze clock"));
            if(!IFileManager::Get().FileExists(*CaptureFile))return Fail(D,TEXT("Screenshot missing: ")+CaptureFile);
            auto Pause=MakeShared<FJsonObject>();Pause->SetNumberField(TEXT("clock"),D->Clock());Pause->SetNumberField(TEXT("wallSeconds"),Now-CaptureAt);Pause->SetStringField(TEXT("screenshot"),FPaths::GetCleanFilename(CaptureFile));Pauses.Add(MakeShared<FJsonValueObject>(Pause));
            if(FinalCapture)
            {
                if(!Save(D,TEXT("complete")))return true;
                const auto Core=Parse(D->Snapshot());int32 Damage=0;for(const auto& V:Core->GetArrayField(TEXT("events")))if(V->AsObject()->GetStringField(TEXT("type"))==TEXT("damage"))++Damage;
                Test->TestTrue(TEXT("Long visible bout has damage"),Damage>0);
                Test->TestTrue(TEXT("Normal terminal state"),D->Phase==TEXT("ended")&&(D->Clock()==120000||!D->Session->Core().DefenseState(TEXT("player")).Alive||!D->Session->Core().DefenseState(TEXT("enemy")).Alive));
                Test->TestTrue(TEXT("No session fault"),D->Session->Fault().IsEmpty());
                Test->AddInfo(FString::Printf(TEXT("Visible bout %d retained at %lldms: %s"),Bout,D->Clock(),*Out));
                if(++Bout==6)return true;PC->Resume();Phase=1;return false;
            }
            PC->Resume();if(PC->IsPaused())return Fail(D,TEXT("Resume failed"));Phase=2;return false;
        }
        if(PC->IsPaused()||D->Phase==TEXT("fault")||!D->Session||!D->Session->Fault().IsEmpty())return Fail(D,TEXT("Unexpected pause / fault: ")+D->Status);
        if(Phase==2)
        {
            if(!D->IsRunning()){Capture(PC,D,Now,TEXT("result"),true);return false;}
            if(D->Clock()>=NextCapture&&NextCapture<=60000){const FString Label=FString::Printf(TEXT("%lldms"),NextCapture);NextCapture+=30000;Capture(PC,D,Now,Label,false);}
        }
        return false;
    }
private:
    static Obj Parse(const FString& S){Obj O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
    static void Array(const Obj& O,const TCHAR* Key,const FString& S){TArray<Val> A;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),A);O->SetArrayField(Key,A);}
    void Capture(AForestController* PC,UDuelSceneComponent* D,double Now,const FString& Label,bool Final)
    {CaptureClock=D->Clock();PC->PauseForFocusLoss();CaptureFile=Out/FString::Printf(TEXT("bout-%d-%s.png"),Bout,*Label);FScreenshotRequest::RequestScreenshot(CaptureFile,true,false);CaptureAt=Now;FinalCapture=Final;Phase=3;}
    bool Save(UDuelSceneComponent* D,const FString& Result)
    {
        auto O=MakeShared<FJsonObject>();O->SetStringField(TEXT("result"),Result);O->SetNumberField(TEXT("bout"),Bout);O->SetNumberField(TEXT("wallSeconds"),FPlatformTime::Seconds()-RoundStarted);O->SetArrayField(TEXT("screenshotPauses"),Pauses);
        if(D){O->SetStringField(TEXT("phase"),D->Phase);O->SetStringField(TEXT("status"),D->Status);O->SetStringField(TEXT("style"),FDuelTactics::Name(D->AIStyle));O->SetStringField(TEXT("playerJob"),D->PlayerJob);O->SetStringField(TEXT("enemyJob"),D->EnemyJob);
            if(D->Session){O->SetObjectField(TEXT("core"),Parse(D->Snapshot()));O->SetObjectField(TEXT("rng"),Parse(D->RngSnapshot()));O->SetObjectField(TEXT("playerIssued"),D->Session->Profile(TEXT("player")));O->SetObjectField(TEXT("enemyIssued"),D->Session->Profile(TEXT("enemy")));Array(O,TEXT("training"),D->TrainingTrace());Array(O,TEXT("attack"),D->Session->AttackTrace());Array(O,TEXT("eligibility"),D->QueryTrace());}}
        FString Json;FJsonSerializer::Serialize(O,TJsonWriterFactory<>::Create(&Json));const bool OK=FFileHelper::SaveStringToFile(Json,*(Out/FString::Printf(TEXT("bout-%d.json"),Bout)));if(!OK)Test->AddError(TEXT("Cannot save long duel: ")+Out);return OK;
    }
    bool Fail(UDuelSceneComponent* D,const FString& Why){Save(D,Why);Test->AddError(Why);return true;}
    FAutomationTestBase* Test;double Started,RoundStarted=0,CaptureAt=0;int32 Phase=0,Bout=0;int64 NextCapture=30000,CaptureClock=0;bool FinalCapture=false;FString Out,CaptureFile;TArray<Val> Pauses;
};
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FSceneLongDuels,"Runehaven.Scene.LongDuels",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FSceneLongDuels::RunTest(const FString&){AddCommand(new FLongDuelCommand(this));return true;}
#endif
