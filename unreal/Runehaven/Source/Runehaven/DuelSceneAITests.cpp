#include "DuelScene.h"
#include "ForestGame.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "InputKeyEventArgs.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/AutomationTest.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"
#include "UnrealClient.h"

class FSceneAICommand : public IAutomationLatentCommand
{
public:
    explicit FSceneAICommand(FAutomationTestBase* In,bool OnlyNav=false):Test(In),Started(FPlatformTime::Seconds()),NavOnly(OnlyNav){}
    bool Update() override
    {
        const double Now=FPlatformTime::Seconds();AForestController* PC=nullptr;
        for(const auto& C:GEngine->GetWorldContexts())if(C.WorldType==EWorldType::Game||C.WorldType==EWorldType::PIE)PC=Cast<AForestController>(UGameplayStatics::GetPlayerController(C.World(),0));
        if(!PC||!PC->Duel)return false;auto* D=PC->Duel.Get();
        if(Now-Started>150){Test->AddError(FString::Printf(TEXT("AI scene timeout phase=%d bout=%d"),Phase,Bout));return true;}
        if(Phase>0&&D->Phase==TEXT("fault")){Test->AddError(D->Status);return true;}
        if(PC->IsPaused()&&Phase>0&&Phase!=3&&Phase!=6)
        {Test->AddError(TEXT("Unexpected AI scene pause: ")+D->Status);return true;}
        if(Phase==0&&Now-Started>3)
        {PC->Resume();if(D->IsRunning())D->HandleKey(EKeys::F8);PC->ResetView();OldStyle=D->AIStyle;Tap(PC,EKeys::F9);Phase=10;AtWall=Now;}
        else if(Phase>=10&&Phase<=12&&Now-AtWall>.15)
        {Test->TestTrue(TEXT("Actual F9 input cycles style"),int32(D->AIStyle)==(int32(OldStyle)+Phase-9)%3);Test->TestFalse(TEXT("F9 has no screenshot side effect"),FScreenshotRequest::IsScreenshotRequested());if(Phase<12){Tap(PC,EKeys::F9);++Phase;AtWall=Now;}else{D->PlayerJob=D->EnemyJob=TEXT("magician");D->Preset=3;D->StartRound();Phase=1;}}
        else if(Phase==1&&D->Clock()>400)
        {
            PC->GetPawn()->SetActorLocation(FVector(100,100,92));D->Enemy->SetActorLocation(FVector(600,100,92));
            Test->TestFalse(TEXT("Training pillar blocks actual LOS"),D->CanSeeEnemy());Test->TestFalse(TEXT("AI receives no hidden actor DTO"),D->Session->Observation(TEXT("enemy"),*D->Tactics).Enemy.IsSet());
            const auto Across=D->MoveActor(TEXT("enemy"),{-500,0},false);Test->TestTrue(TEXT("Direct swept move cannot cross pillar"),Across.IsSet()&&Across->X>430);Test->TestTrue(TEXT("Preview never moves actor"),FVector2D(D->Enemy->GetActorLocation()).Equals({600,100}));
            D->Enemy->SetActorLocation(FVector(1000000,1000000,100));const auto OffMesh=D->MoveActor(TEXT("enemy"),{10,0},false);Test->TestTrue(TEXT("Off-mesh start cannot move"),OffMesh.IsSet()&&OffMesh->Equals({1000000,1000000}));D->Enemy->SetActorLocation(FVector(600,100,92));
            PC->GetPawn()->SetActorLocation(FVector(0,-300,92));const auto Route=D->RouteActor(TEXT("enemy"),{100,100});Test->TestTrue(TEXT("Actual NavMesh routes around pillar"),Route.Num()>=3);
            FDuelAction Move;Move.Type=TEXT("move");Move.Direction={-1,0};Move.Destination=FVector2D(100,100);const auto Result=Decode(D->Session->Execute(TEXT("enemy"),Move));Test->TestTrue(TEXT("Navigation command accepted"),Result->GetBoolField(TEXT("ok")));AtClock=D->Clock();Phase=2;
        }
        else if(Phase==2&&D->Clock()-AtClock>2500)
        {
            Test->AddInfo(TEXT("Navigation final position: ")+D->Enemy->GetActorLocation().ToString());FFileHelper::SaveStringToFile(D->TrainingTrace(),*(FPaths::ProjectSavedDir()/TEXT("AITactics-Nav.json")));
            Test->TestTrue(TEXT("Capsule actually reaches opposite pillar side"),FVector2D(D->Enemy->GetActorLocation()).Equals({100,100},25));
            if(NavOnly){D->HandleKey(EKeys::F8);return true;}
            Tap(PC,EKeys::F10);AtWall=Now;Phase=22;
        }
        else if(Phase==22&&Now-AtWall>.15){if(!Test->TestTrue(TEXT("F10 input enables tactics"),D->bTactical))return true;AtClock=D->Clock();Phase=21;}
        else if(Phase==21&&D->Session->PendingAI(TEXT("enemy")))
        {Pending=*D->Session->PendingAI(TEXT("enemy"));PC->PauseForFocusLoss();AtClock=D->Clock();AtWall=Now;Phase=3;}
        else if(Phase==3&&Now-AtWall>.4)
        {
            Test->TestEqual(TEXT("Paused AI clock frozen"),D->Clock(),AtClock);Test->TestTrue(TEXT("Paused pending retained"),D->Session->PendingAI(TEXT("enemy")).IsSet());
            if(D->Session->PendingAI(TEXT("enemy")))Test->TestEqual(TEXT("Paused due deadline unchanged"),D->Session->PendingAI(TEXT("enemy"))->Due,Pending.Due);
            PC->Resume();D->HandleKey(EKeys::F6);Test->TestTrue(TEXT("Fixed practice enabled"),D->bDrill);Test->TestFalse(TEXT("Fixed practice excludes tactics"),D->bTactical||D->Session->AIEnabled(TEXT("enemy")));
            D->HandleKey(EKeys::F10);Test->TestTrue(TEXT("Tactical mode enabled again"),D->bTactical);Test->TestFalse(TEXT("Tactics excludes fixed practice"),D->bDrill);D->HandleKey(EKeys::F8);Phase=4;
        }
        else if(Phase==4)
        {
            D->EnemyJob=Bout<3?TEXT("magician"):TEXT("swordsman");D->PlayerJob=Bout<3?TEXT("swordsman"):TEXT("magician");D->Preset=Bout<3?0:3;
            D->AIStyle=EDuelStyle(Bout%3);D->StartRound();if(!D->IsRunning()){Test->AddError(D->Status);return true;}D->CycleTarget();D->HandleKey(EKeys::F10);Test->TestTrue(TEXT("QA player uses same legal AI adapter"),D->Session->SetAI(TEXT("player"),EDuelStyle::Aggressive,D->Tactics,true));Phase=5;Captured=false;
        }
        else if(Phase==5)
        {
            if(!Captured&&D->Clock()>6500){PC->PauseForFocusLoss();const FString Name=FString::Printf(TEXT("AITactics-%d.png"),Bout);FScreenshotRequest::RequestScreenshot(FPaths::ProjectSavedDir()/TEXT("Screenshots")/Name,true,false);CaptureUntil=Now+1;Captured=true;Phase=6;return false;}
            if((D->Clock()>=12000||!D->IsRunning())&&Now>CaptureUntil+.3)
            {
                const auto View=Decode(D->Snapshot());int32 Damage=0;for(const auto& V:View->GetArrayField(TEXT("events")))if(V->AsObject()->GetStringField(TEXT("type"))==TEXT("damage"))++Damage;
                Test->TestTrue(TEXT("Live bout produces legal damage"),Damage>0);Test->TestTrue(TEXT("Live bout records AI decisions"),D->TrainingTrace().Contains(TEXT("ai-execute")));Test->TestTrue(TEXT("Live bout has no training fault"),D->Session->Fault().IsEmpty());
                auto Evidence=MakeShared<FJsonObject>();Evidence->SetObjectField(TEXT("core"),View);Evidence->SetObjectField(TEXT("rng"),Decode(D->RngSnapshot()));Evidence->SetStringField(TEXT("style"),FDuelTactics::Name(D->AIStyle));Evidence->SetStringField(TEXT("enemyJob"),D->EnemyJob);Evidence->SetNumberField(TEXT("clock"),D->Clock());Evidence->SetStringField(TEXT("policy"),D->Tactics->Version()+(D->Tactics->PressurePolicy()?TEXT("-experimental"):TEXT("")));
                TArray<TSharedPtr<FJsonValue>> Trace;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(D->TrainingTrace()),Trace);Evidence->SetArrayField(TEXT("training"),Trace);FString Json;FJsonSerializer::Serialize(Evidence,TJsonWriterFactory<>::Create(&Json));FFileHelper::SaveStringToFile(Json,*(FPaths::ProjectSavedDir()/FString::Printf(TEXT("AITactics-%d.json"),Bout)));
                D->HandleKey(EKeys::F8);Test->TestFalse(TEXT("End clears enemy brain"),D->Session->AIEnabled(TEXT("enemy")));Test->TestFalse(TEXT("End clears player pending"),D->Session->PendingAI(TEXT("player")).IsSet());
                if(++Bout==6){if(D->bPressureExperiment)Tap(PC,EKeys::F11);Phase=77;AtWall=Now;return false;}Phase=4;
            }
        }
        else if(Phase==6&&Now>CaptureUntil){PC->Resume();Phase=5;}
        else if(Phase==77&&Now-AtWall>.2){Test->TestTrue(TEXT("End-of-round native F11 returns to Classic"),!D->bPressureExperiment&&D->Tactics&&!D->Tactics->PressurePolicy());Test->AddInfo(TEXT("Six visible UE scripted bouts; real navigation, rules and observations. Not human OS / audible-output acceptance."));return true;}
        return false;
    }
private:
    static void Tap(AForestController* PC,FKey K){for(const auto Event:{IE_Pressed,IE_Released})PC->InputKey(FInputKeyEventArgs(GEngine->GameViewport->Viewport,INPUTDEVICEID_NONE,K,Event,Event==IE_Pressed?1.f:0.f,false,FPlatformTime::Cycles64()));}
    static TSharedPtr<FJsonObject> Decode(const FString& S){TSharedPtr<FJsonObject> O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
    FAutomationTestBase* Test;double Started,AtWall=0,CaptureUntil=0;int64 AtClock=0;int32 Phase=0,Bout=0;bool Captured=false;FDuelDecision Pending;EDuelStyle OldStyle=EDuelStyle::Aggressive;bool NavOnly=false;
};
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FSceneTacticalAI,"Runehaven.Scene.TacticalAI",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FSceneTacticalAI::RunTest(const FString&){AddCommand(new FSceneAICommand(this));return true;}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FSceneTrainingNav,"Runehaven.Scene.TrainingNavigation",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FSceneTrainingNav::RunTest(const FString&){AddCommand(new FSceneAICommand(this,true));return true;}
class FMageStatusCommand : public IAutomationLatentCommand
{
public:
    explicit FMageStatusCommand(FAutomationTestBase* In):Test(In),Started(FPlatformTime::Seconds()){}
    bool Update() override
    {
        const double Now=FPlatformTime::Seconds();AForestController* PC=nullptr;
        for(const auto& C:GEngine->GetWorldContexts())if(C.WorldType==EWorldType::Game||C.WorldType==EWorldType::PIE)PC=Cast<AForestController>(UGameplayStatics::GetPlayerController(C.World(),0));
        if(!PC||!PC->Duel)return false;auto* D=PC->Duel.Get();
        if(CaptureResumeAt>0){if(Now<CaptureResumeAt)return false;Test->TestEqual(TEXT("Mage screenshot preserves paused clock"),D->Clock(),CaptureClock);Test->AddInfo(FString::Printf(TEXT("Resume after MageStatus screenshot at %lld"),CaptureClock));PC->Resume();CaptureResumeAt=0;}
        if(Now-Started>70){Test->AddError(FString::Printf(TEXT("Mage status timeout phase=%d spend=%d status=%s"),Phase,Spend,*D->Status));return true;}
        if(Phase>0&&D->Phase==TEXT("fault")){Test->AddError(D->Status);return true;}
        if(Phase==0&&Now-Started>3){PC->Resume();if(D->IsRunning())D->HandleKey(EKeys::F8);PC->ResetView();
            Test->TestTrue(TEXT("Classic policy is the startup default"),D->Tactics&&!D->Tactics->PressurePolicy()&&!D->bPressureExperiment);
            Tap(PC,EKeys::F11);Wait=Now+.2;Phase=30;}
        else if(Phase==30&&Now>Wait){Test->TestTrue(TEXT("Native F11 opts into experimental pressure"),D->bPressureExperiment&&D->Tactics&&D->Tactics->PressurePolicy());D->PlayerJob=TEXT("magician");D->EnemyJob=TEXT("swordsman");D->Preset=1;D->StartRound();Tap(PC,EKeys::F11);Phase=1;}
        else if(Phase==1&&D->Clock()>400)
        {
            Test->TestTrue(TEXT("Live scene loads v4 policy"),D->Tactics&&D->Tactics->Version()==TEXT("RH-UE-TACTICS-v4"));
            Test->TestTrue(TEXT("Cannot change policy during a live round"),D->bPressureExperiment);
            Test->TestEqual(TEXT("HUD has no target instead of ready"),D->SkillStatus(TEXT("frost")),FString(TEXT("No target")));
            Test->TestEqual(TEXT("Full resource cannot recover"),D->SkillStatus(TEXT("recover")),FString(TEXT("Full")));
            Capture(D,TEXT("no-target"));Wait=Now+1;Phase=2;
        }
        else if(Phase==2&&Now>Wait)
        {
            Tap(PC,EKeys::Tab);Wait=Now+.2;Phase=20;
        }
        else if(Phase==20&&Now>Wait)
        {
            if(!Test->TestEqual(TEXT("Actual selection restores readiness"),D->SkillStatus(TEXT("frost")),FString(TEXT("Ready"))))return true;
            D->Enemy->SetActorLocation(FVector(0,4000,92));Test->TestEqual(TEXT("Actual distance blocks HUD"),D->SkillStatus(TEXT("frost")),FString(TEXT("Range")));
            PC->GetPawn()->SetActorLocation(FVector(100,100,92));D->Enemy->SetActorLocation(FVector(600,100,92));Test->TestEqual(TEXT("Actual pillar LOS blocks HUD"),D->SkillStatus(TEXT("frost")),FString(TEXT("No LOS")));
            Capture(D,TEXT("no-los"));Wait=Now+1;Phase=3;
        }
        else if(Phase==3&&Now>Wait)
        {PC->GetPawn()->SetActorLocation(FVector(0,-300,92));D->Enemy->SetActorLocation(FVector(0,500,92));Phase=4;}
        else if(Phase==4)
        {
            const TArray<FString> Keys={TEXT("guard"),TEXT("shift"),TEXT("burst"),TEXT("interrupt"),TEXT("control"),TEXT("fire"),TEXT("frost")};
            if(Spend<Keys.Num()&&D->Session->CastBlockReason(TEXT("player"),Keys[Spend]).IsEmpty())
            {const auto Result=D->Issue(TEXT("player"),Keys[Spend++]);Test->TestTrue(TEXT("Resource spent through legal live command"),Result.IsEmpty());}
            if(Spend>0&&D->Session->CastBlockReason(TEXT("player"),TEXT("frost"))==TEXT("resource"))
            {
                Test->TestEqual(TEXT("HUD displays actual resource rejection"),D->SkillStatus(TEXT("frost")),FString(TEXT("Resource")));
                const auto Before=D->Snapshot(),Rng=D->RngSnapshot(),Trace=D->TrainingTrace(),Queries=D->QueryTrace();
                for(const auto& S:D->PlayerSkills())D->SkillStatus(S->GetStringField(TEXT("key")));
                Test->TestEqual(TEXT("Rendering probes preserve core"),D->Snapshot(),Before);Test->TestEqual(TEXT("Rendering probes preserve RNG"),D->RngSnapshot(),Rng);Test->TestEqual(TEXT("Rendering probes preserve training"),D->TrainingTrace(),Trace);Test->TestEqual(TEXT("Rendering probes preserve eligibility events"),D->QueryTrace(),Queries);
                Capture(D,TEXT("resource"));Wait=Now+1;Phase=5;
            }
        }
        else if(Phase==5&&Now>Wait&&D->Session->CastBlockReason(TEXT("player"),TEXT("recover")).IsEmpty())
        {
            D->Enemy->SetActorLocation(FVector(0,-657,92));PC->GetPawn()->SetActorLocation(FVector(600,100,92));
            Test->TestTrue(TEXT("Historical dot-product goal is actually exposed in UE"),D->CanSeeEnemy());
            PC->GetPawn()->SetActorLocation(FVector(500,100,92));
            Test->TestTrue(TEXT("Live cover uses the actual policy adapter"),D->Session->SetAI(TEXT("player"),EDuelStyle::Aggressive,D->Tactics,true));Phase=50;
        }
        else if(Phase==50)
        {
            const auto O=D->Session->Observation(TEXT("player"),*D->Tactics);
            if(O.Cast&&O.Cast->Key==TEXT("recover"))
            {
                Test->TestFalse(TEXT("Real stopped recovery is occluded in this fixed scenario"),D->CanSeeEnemy());
                Test->TestTrue(TEXT("Recovery actor stopped"),D->Session->Direction(TEXT("player")).IsNearlyZero());
                Test->TestTrue(TEXT("Actual AI cover route executed"),D->TrainingTrace().Contains(TEXT("pressure-recovery-cover")));
                auto Evidence=MakeShared<FJsonObject>();Evidence->SetStringField(TEXT("policy"),D->Tactics->Version());Evidence->SetStringField(TEXT("stoppedPosition"),PC->GetPawn()->GetActorLocation().ToString());Evidence->SetBoolField(TEXT("engineLOS"),D->CanSeeEnemy());Evidence->SetNumberField(TEXT("recoverStartsAt"),O.Cast->StartedAt);
                FString Json;FJsonSerializer::Serialize(Evidence,TJsonWriterFactory<>::Create(&Json));FFileHelper::SaveStringToFile(Json,*(FPaths::ProjectSavedDir()/TEXT("MageStatus-cover-position.json")));
                Capture(D,TEXT("cover-recover"));Phase=6;
            }
        }
        else if(Phase==6&&D->Session->Core().OwnReady(TEXT("player"),D->PlayerSkills()[0]->GetStringField(TEXT("id")))&&!D->Session->Observation(TEXT("player"),*D->Tactics).Cast)
        {
            FFileHelper::SaveStringToFile(D->TrainingTrace(),*(FPaths::ProjectSavedDir()/TEXT("MageStatus-cover-trace.json")));
            Test->TestTrue(TEXT("Live cover recovery restored resource"),D->Snapshot().Contains(TEXT("resource-restored")));
            D->Session->SetAI(TEXT("player"),EDuelStyle::Aggressive,D->Tactics,false);
            PC->GetPawn()->SetActorLocation(FVector(0,-300,92));D->Enemy->SetActorLocation(FVector(0,500,92));D->CycleTarget();
            Test->TestEqual(TEXT("Recovered mana permits a main spell"),D->SkillStatus(TEXT("frost")),FString(TEXT("Ready")));
            Capture(D,TEXT("recovered"));Wait=Now+1;Phase=7;
        }
        else if(Phase==7&&Now>Wait)
        {
            PC->PauseForFocusLoss();Test->TestEqual(TEXT("Pause does not claim ready"),D->SkillStatus(TEXT("frost")),FString(TEXT("Paused")));PC->Resume();
            Tap(PC,EKeys::One);Phase=8;
        }
        else if(Phase==8&&D->Session->Core().DefenseState(TEXT("player")).Casting)
        {Test->TestEqual(TEXT("Real input starts cast and HUD shows busy"),D->SkillStatus(TEXT("fire")),FString(TEXT("Casting")));D->HandleKey(EKeys::F8);return true;}
        return false;
    }
private:
    void Capture(UDuelSceneComponent* D,const TCHAR* Name)
    {
        D->PC->PauseForFocusLoss();CaptureClock=D->Clock();CaptureResumeAt=FPlatformTime::Seconds()+.6;
        const FString Prefix=TEXT("MageStatus-")+FString(Name);
        FFileHelper::SaveStringToFile(D->Snapshot(),*(FPaths::ProjectSavedDir()/(Prefix+TEXT(".json"))));
        FScreenshotRequest::RequestScreenshot(FPaths::ProjectSavedDir()/TEXT("Screenshots")/(Prefix+TEXT(".png")),true,false);
    }
    static void Tap(AForestController* PC,FKey Key){for(const auto Event:{IE_Pressed,IE_Released})PC->InputKey(FInputKeyEventArgs(GEngine->GameViewport->Viewport,INPUTDEVICEID_NONE,Key,Event,Event==IE_Pressed?1.f:0.f,false,FPlatformTime::Cycles64()));}
    FAutomationTestBase* Test;double Started,Wait=0,CaptureResumeAt=0;int Phase=0,Spend=0;int64 CaptureClock=0;
};
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FSceneMageStatus,"Runehaven.Scene.MageStatus",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FSceneMageStatus::RunTest(const FString&){AddCommand(new FMageStatusCommand(this));return true;}
class FEscapeValueCommand : public IAutomationLatentCommand
{
public:
    explicit FEscapeValueCommand(FAutomationTestBase* In):Test(In),Started(FPlatformTime::Seconds()){}
    bool Update() override
    {
        const double Now=FPlatformTime::Seconds();AForestController* PC=nullptr;
        for(const auto& C:GEngine->GetWorldContexts())if(C.WorldType==EWorldType::Game||C.WorldType==EWorldType::PIE)PC=Cast<AForestController>(UGameplayStatics::GetPlayerController(C.World(),0));
        if(!PC||!PC->Duel)return false;auto* D=PC->Duel.Get();
        if(Now-Started>45){Test->AddError(FString::Printf(TEXT("Escape value timeout phase=%d status=%s"),Phase,*D->Status));return Failure(D);}
        if(Phase>0&&D->Phase==TEXT("fault")){Test->AddError(D->Status);return Failure(D);}
        if(Phase==0&&Now-Started>2){PC->Resume();if(D->IsRunning())D->HandleKey(EKeys::F8);PC->ResetView();
            Test->TestFalse(TEXT("Escape test begins with Classic"),D->bPressureExperiment);Tap(PC,EKeys::F11);Wait=Now+.2;Phase=1;}
        else if(Phase==1&&Now>Wait){D->PlayerJob=TEXT("magician");D->EnemyJob=TEXT("swordsman");D->Preset=1;D->StartRound();
            PC->GetPawn()->SetActorLocation(FVector(350,-150,92));D->Enemy->SetActorLocation(FVector(350,-350,92));Wait=Now+.3;Phase=2;}
        else if(Phase==2&&Now>Wait)
        {
            const auto O=D->Session->Observation(TEXT("player"),*D->Tactics);
            Test->TestTrue(TEXT("Pillar check has visible enemy and ready skill"),O.Enemy.IsSet()&&O.Skills[TEXT("shift")].Ready);
            Test->TestFalse(TEXT("Pillar obstructed preview rejected"),O.EscapeDestination.IsSet());Test->TestFalse(TEXT("Pillar obstruction cannot escape"),D->Tactics->EscapeWorthwhile(O));
            auto E=MakeShared<FJsonObject>();E->SetStringField(TEXT("policy"),D->Tactics->Version());E->SetArrayField(TEXT("position"),Point(O.Position));E->SetStringField(TEXT("blockReason"),D->Session->CastBlockReason(TEXT("player"),TEXT("shift")));E->SetBoolField(TEXT("previewPresent"),O.EscapeDestination.IsSet());Save(E,TEXT("EscapeValue-blocked.json"));PC->PauseForFocusLoss();CaptureClock=D->Clock();Capture(TEXT("EscapeValue-blocked.png"));Wait=Now+1;Phase=20;
        }
        else if(Phase==20&&Now>Wait)
        {Test->TestEqual(TEXT("Blocked screenshot preserves paused clock"),D->Clock(),CaptureClock);PC->Resume();PC->GetPawn()->SetActorLocation(FVector(0,-300,92));D->Enemy->SetActorLocation(FVector(350,-300,92));Wait=Now+.3;Phase=21;}
        else if(Phase==21&&Now>Wait)
        {
            const auto Core=D->Snapshot(),Rng=D->RngSnapshot(),Trace=D->TrainingTrace(),Query=D->QueryTrace();
            const auto O=D->Session->Observation(TEXT("player"),*D->Tactics);
            Test->TestTrue(TEXT("Escape experiment loaded"),D->Tactics->EscapePolicy());Test->TestTrue(TEXT("Short preview uses visible enemy"),O.Enemy.IsSet());
            Test->TestTrue(TEXT("Short preview skill is own-ready"),O.Skills[TEXT("shift")].Ready);Test->TestTrue(TEXT("Short preview has sufficient reserve"),O.Resource-O.Skills[TEXT("shift")].Cost>=O.Skills[TEXT("frost")].Cost);
            if(!Test->TestTrue(TEXT("Actual lateral path preview exists"),O.EscapeDestination.IsSet())||!O.Enemy){auto Diagnostic=MakeShared<FJsonObject>();Diagnostic->SetArrayField(TEXT("position"),Point(O.Position));Diagnostic->SetArrayField(TEXT("lastMove"),Point(D->Session->LastMove(TEXT("player"))));Diagnostic->SetStringField(TEXT("reason"),D->Session->CastBlockReason(TEXT("player"),TEXT("shift")));Save(Diagnostic,TEXT("EscapeValue-failure.json"));return Failure(D);}
            const double ShortGain=FVector2D::Distance(*O.EscapeDestination,O.Enemy->Position)-FVector2D::Distance(O.Position,O.Enemy->Position);
            Test->TestTrue(TEXT("Lateral escape yields positive gain below 200cm"),ShortGain>0&&ShortGain<200);
            Test->TestFalse(TEXT("Legal lateral escape is not worthwhile"),D->Tactics->EscapeWorthwhile(O));
            Test->TestEqual(TEXT("Native preview preserves core"),D->Snapshot(),Core);Test->TestEqual(TEXT("Native preview preserves RNG"),D->RngSnapshot(),Rng);
            Test->TestEqual(TEXT("Native preview preserves trace"),D->TrainingTrace(),Trace);Test->TestEqual(TEXT("Native preview preserves queries"),D->QueryTrace(),Query);
            auto E=MakeShared<FJsonObject>();E->SetStringField(TEXT("policy"),D->Tactics->Version());E->SetArrayField(TEXT("position"),Point(O.Position));E->SetArrayField(TEXT("lastMove"),Point(D->Session->LastMove(TEXT("player"))));
            if(O.Enemy)E->SetArrayField(TEXT("enemyPosition"),Point(O.Enemy->Position));if(O.EscapeDestination)E->SetArrayField(TEXT("preview"),Point(*O.EscapeDestination));else E->SetField(TEXT("preview"),MakeShared<FJsonValueNull>());
            E->SetNumberField(TEXT("resource"),O.Resource);E->SetBoolField(TEXT("worthwhile"),D->Tactics->EscapeWorthwhile(O));Save(E,TEXT("EscapeValue-short.json"));PC->PauseForFocusLoss();CaptureClock=D->Clock();Capture(TEXT("EscapeValue-short.png"));Wait=Now+1;Phase=3;
        }
        else if(Phase==3&&Now>Wait)
        {
            Test->TestEqual(TEXT("Short screenshot preserves paused clock"),D->Clock(),CaptureClock);Test->AddInfo(FString::Printf(TEXT("Resume after screenshot: paused=%d clock=%lld status=%s"),PC->IsPaused(),D->Clock(),*D->Status));PC->Resume();
            D->HandleKey(EKeys::F8);if(!Test->TestFalse(TEXT("Old round stopped before replay"),D->IsRunning()))return Failure(D);D->StartRound();if(!Test->TestTrue(TEXT("New escape round started"),D->IsRunning()&&D->Clock()==0))return Failure(D);PC->GetPawn()->SetActorLocation(FVector(0,-300,92));D->Enemy->SetActorLocation(FVector(0,-100,92));D->CycleTarget();
            if(!Test->TestTrue(TEXT("Control cooldown prepared through normal live skill"),D->Issue(TEXT("player"),TEXT("control")).IsEmpty()))return Failure(D);Phase=4;
        }
        else if(Phase==4&&D->Clock()>5100){Test->TestTrue(TEXT("Actual live player AI enabled"),D->Session->SetAI(TEXT("player"),EDuelStyle::Aggressive,D->Tactics,true));Phase=5;}
        else if(Phase==5&&D->TrainingTrace().Contains(TEXT("ai-escape-result")))
        {
            TArray<TSharedPtr<FJsonValue>> Trace;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(D->TrainingTrace()),Trace);bool Found=false;
            for(const auto& V:Trace){const auto E=V->AsObject();if(E->GetStringField(TEXT("kind"))!=TEXT("ai-escape-result"))continue;
                const auto P=[](const TSharedPtr<FJsonObject>& J,const TCHAR* K){const auto& A=J->GetArrayField(K);return FVector2D(A[0]->AsNumber(),A[1]->AsNumber());};
                const auto Enemy=P(E,TEXT("enemyPosition"));const double Gain=FVector2D::Distance(P(E,TEXT("afterPosition")),Enemy)-FVector2D::Distance(P(E,TEXT("beforePosition")),Enemy);
                Test->TestTrue(TEXT("Native escape command succeeded"),E->GetObjectField(TEXT("result"))->GetBoolField(TEXT("ok")));Test->TestTrue(TEXT("Native escape gained at least 200cm"),Gain>=200-.001);
                Test->TestEqual(TEXT("Native escape paid skill cost"),E->GetNumberField(TEXT("resourceBefore"))-E->GetNumberField(TEXT("resourceAfter")),150.0);Test->TestTrue(TEXT("Native escape reserved main damage"),E->GetNumberField(TEXT("resourceAfter"))>=150);
                E->SetNumberField(TEXT("auditedGainCm"),Gain);Save(E,TEXT("EscapeValue-success.json"));Found=true;break;}
            Test->TestTrue(TEXT("Native escape result found"),Found);FFileHelper::SaveStringToFile(D->TrainingTrace(),*(FPaths::ProjectSavedDir()/TEXT("EscapeValue-trace.json")));FFileHelper::SaveStringToFile(D->Snapshot(),*(FPaths::ProjectSavedDir()/TEXT("EscapeValue-core.json")));
            PC->PauseForFocusLoss();Capture(TEXT("EscapeValue-success.png"));Wait=Now+1;Phase=6;
        }
        else if(Phase==6&&Now>Wait){PC->Resume();D->HandleKey(EKeys::F8);Tap(PC,EKeys::F11);Wait=Now+.2;Phase=7;}
        else if(Phase==7&&Now>Wait){Test->TestFalse(TEXT("Escape test restores Classic"),D->bPressureExperiment);return true;}
        return false;
    }
private:
    static TArray<TSharedPtr<FJsonValue>> Point(FVector2D P){return {MakeShared<FJsonValueNumber>(P.X),MakeShared<FJsonValueNumber>(P.Y)};}
    static bool Failure(UDuelSceneComponent* D){D->PC->Resume();if(D->IsRunning())D->HandleKey(EKeys::F8);if(D->bPressureExperiment)D->HandleKey(EKeys::F11);return true;}
    static void Save(const TSharedPtr<FJsonObject>& E,const TCHAR* Name){FString S;FJsonSerializer::Serialize(E,TJsonWriterFactory<>::Create(&S));FFileHelper::SaveStringToFile(S,*(FPaths::ProjectSavedDir()/Name));}
    static void Capture(const TCHAR* Name){FScreenshotRequest::RequestScreenshot(FPaths::ProjectSavedDir()/TEXT("Screenshots")/Name,true,false);}
    static void Tap(AForestController* PC,FKey K){for(const auto Event:{IE_Pressed,IE_Released})PC->InputKey(FInputKeyEventArgs(GEngine->GameViewport->Viewport,INPUTDEVICEID_NONE,K,Event,Event==IE_Pressed?1.f:0.f,false,FPlatformTime::Cycles64()));}
    FAutomationTestBase* Test;double Started,Wait=0;int Phase=0;int64 CaptureClock=0;
};
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FSceneEscapeValue,"Runehaven.Scene.EscapeValue",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FSceneEscapeValue::RunTest(const FString&){AddCommand(new FEscapeValueCommand(this));return true;}
#endif
