#include "DuelScene.h"
#include "ForestGame.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "InputKeyEventArgs.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/AutomationTest.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"
#include "UnrealClient.h"

// Fixed fixtures use real UE LOS/Nav and legal skills. Only setup teleports actors.
// AI decisions are never scripted, deadlines/resources/rules are never rewritten.
class FCounterWindowSceneCommand : public IAutomationLatentCommand
{
public:
    explicit FCounterWindowSceneCommand(FAutomationTestBase* In):Test(In),Started(FPlatformTime::Seconds())
    {FParse::Value(FCommandLine::Get(),TEXT("ReportExportPath="),Output);}
    bool Update()override
    {
        const double Now=FPlatformTime::Seconds();AForestController* PC=nullptr;
        for(const auto& C:GEngine->GetWorldContexts())if(C.WorldType==EWorldType::Game||C.WorldType==EWorldType::PIE)PC=Cast<AForestController>(UGameplayStatics::GetPlayerController(C.World(),0));
        if(!PC||!PC->Duel)return false;auto* D=PC->Duel.Get();
        if(Phase==98){if(Now<Wait)return false;Restore(PC);return true;}
        if(CaptureUntil>0){if(Now<CaptureUntil)return false;Test->TestEqual(TEXT("Counter screenshot freezes clock"),D->Clock(),CaptureClock);PC->Resume();CaptureUntil=0;}
        if(Now-Started>85||D->Phase==TEXT("fault"))return Fail(D,FString::Printf(TEXT("Counter scene phase=%d spend=%d clock=%lld status=%s"),Phase,Spend,D->Clock(),*D->Status));
        if(Phase==0&&Now-Started>3)
        {Restore(PC);PC->ResetView();Test->TestFalse(TEXT("Classic startup retained"),D->bPressureExperiment);Tap(PC,EKeys::F11);Wait=Now+.2;Phase=1;}
        else if(Phase==1&&Now>Wait)
        {D->PlayerJob=TEXT("swordsman");D->EnemyJob=TEXT("magician");D->Preset=0;Tap(PC,EKeys::F3);Wait=Now+.3;Phase=2;}
        else if(Phase==2&&Now>Wait)
        {if(!Test->TestTrue(TEXT("Counter scene is v4"),D->Tactics->Version()==TEXT("RH-UE-TACTICS-v4")))return Fail(D,TEXT("v4 fixture unavailable"));Attach(D);Tap(PC,EKeys::Tab);Tap(PC,EKeys::F10);Phase=3;}
        else if(Phase==3)
        {
            const auto Core=Parse(D->Snapshot());int32 Control=-1;int64 At=0;
            const auto& Events=Core->GetArrayField(TEXT("events"));
            for(int32 I=0;I<Events.Num();++I){const auto E=Events[I]->AsObject();if(E->GetStringField(TEXT("actorId"))!=TEXT("enemy"))continue;
                if(Control<0&&(E->GetStringField(TEXT("type"))==TEXT("control-applied")||E->GetStringField(TEXT("type"))==TEXT("interrupted"))){Control=I;At=int64(E->GetNumberField(TEXT("at")));}
            }
            if(Control>=0)for(const auto* Key:{TEXT("frost"),TEXT("fire")})if(auto Match=Binding(D,Key,TEXT("pressure-counter-damage"),TEXT("damage"),Control,At+5000))
            {Match->SetNumberField(TEXT("controlIndex"),Control);Matches->SetObjectField(TEXT("counter"),Match);Capture(D,TEXT("ai-counter-success"));Phase=4;break;}
        }
        else if(Phase==4){Tap(PC,EKeys::F8);Tap(PC,EKeys::F3);Wait=Now+.3;Phase=5;}
        else if(Phase==5&&Now>Wait){Attach(D);Tap(PC,EKeys::Tab);Phase=6;}
        else if(Phase==6)
        {
            const TArray<FString> Keys={TEXT("guard"),TEXT("shift"),TEXT("burst"),TEXT("interrupt"),TEXT("control"),TEXT("fire"),TEXT("frost")};
            if(Spend<Keys.Num()&&D->Session->CastBlockReason(TEXT("enemy"),Keys[Spend],TEXT("player")).IsEmpty())
            {FDuelAction A;A.Key=Keys[Spend++];A.Target=TEXT("player");const auto R=Parse(D->Session->Execute(TEXT("enemy"),A));if(!Test->TestTrue(TEXT("Fixture spends through a legal command"),R->GetBoolField(TEXT("ok"))))return Fail(D,TEXT("spend rejected"));}
            if(D->Session->Core().OwnBlockReason(TEXT("enemy"),D->Session->Skill(TEXT("enemy"),TEXT("frost"))->GetStringField(TEXT("id")))==TEXT("resource")&&D->Session->Core().OwnBlockReason(TEXT("enemy"),D->Session->Skill(TEXT("enemy"),TEXT("fire"))->GetStringField(TEXT("id")))==TEXT("resource"))
            {Test->TestTrue(TEXT("Actual paid resource below both main costs"),D->Session->Actor(TEXT("enemy"))->GetNumberField(TEXT("resource"))<150);Capture(D,TEXT("resource-limited"));Phase=7;}
        }
        else if(Phase==7){Tap(PC,EKeys::F10);Phase=8;}
        else if(Phase==8)
        {
            const auto P=D->Session->PendingAI(TEXT("enemy"));
            if(P&&(P->Reason==TEXT("pressure-recovery-cover")||P->Reason==TEXT("pressure-stop-recovery")||P->Reason==TEXT("pressure-recover")))
            {Test->TestEqual(TEXT("Recovery reaction retains original 300ms"),P->Due-P->PerceivedAt,int64(300));Capture(D,TEXT("ai-recovery-wait"));Phase=9;}
        }
        else if(Phase==9)
        {if(auto Match=Binding(D,TEXT("recover"),TEXT("pressure-recover"),TEXT("resource-restored"),-1,120000)){Matches->SetObjectField(TEXT("recovery"),Match);Capture(D,TEXT("ai-recovery-result"));Phase=10;}}
        else if(Phase==10){Tap(PC,EKeys::F8);Tap(PC,EKeys::F3);Wait=Now+.3;Phase=11;}
        else if(Phase==11&&Now>Wait)
        {PC->GetPawn()->SetActorLocation(FVector(100,100,92));D->Enemy->SetActorLocation(FVector(600,100,92));Test->TestFalse(TEXT("Real pillar occludes enemy observation"),D->CanSeeEnemy());Attach(D);Tap(PC,EKeys::F10);Phase=12;}
        else if(Phase==12&&Samples.ContainsByPredicate([](const auto& V){return !V->AsObject()->GetBoolField(TEXT("enemyVisible"));}))
        {Test->TestFalse(TEXT("AI public DTO has no hidden enemy"),D->Session->Observation(TEXT("enemy"),*D->Tactics).Enemy.IsSet());Capture(D,TEXT("geometry-unknown"));Phase=13;}
        else if(Phase==13){PC->GetPawn()->SetActorLocation(FVector(0,-300,92));D->Enemy->SetActorLocation(FVector(0,500,92));Tap(PC,EKeys::Tab);VisibleAfter=D->Clock();Phase=14;}
        else if(Phase==14&&Samples.ContainsByPredicate([this](const auto& V){const auto S=V->AsObject();return S->GetNumberField(TEXT("at"))>VisibleAfter&&S->GetBoolField(TEXT("enemyVisible"));}))
        {Test->TestTrue(TEXT("Actual LOS restored before new observation"),D->CanSeeEnemy());Capture(D,TEXT("geometry-visible"));Phase=15;}
        else if(Phase==15){Restore(PC);if(D->bPressureExperiment)Tap(PC,EKeys::F11);Wait=Now+.2;Phase=16;}
        else if(Phase==16&&Now>Wait){Test->TestFalse(TEXT("Counter test restores Classic"),D->bPressureExperiment);return true;}
        return false;
    }
private:
    TSharedPtr<FJsonObject> Binding(UDuelSceneComponent* D,const TCHAR* Key,const TCHAR* Reason,const TCHAR* Effect,int32 After,int64 End)
    {
        TArray<TSharedPtr<FJsonValue>> Trace;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(D->TrainingTrace()),Trace);const auto Core=Parse(D->Snapshot());const auto& Events=Core->GetArrayField(TEXT("events"));const auto Skill=D->Session->Skill(TEXT("enemy"),Key);const auto Id=Skill->GetStringField(TEXT("id"));
        auto Is=[&](int32 I,const TCHAR* Type){const auto E=Events[I]->AsObject();FString S;return E->GetStringField(TEXT("actorId"))==TEXT("enemy")&&E->GetStringField(TEXT("type"))==Type&&E->TryGetStringField(TEXT("skillId"),S)&&S==Id;};
        for(int32 X=0;X<Trace.Num();++X){const auto E=Trace[X]->AsObject();FString K,R;if(E->GetStringField(TEXT("kind"))!=TEXT("ai-execute")||E->GetStringField(TEXT("actor"))!=TEXT("enemy")||!E->TryGetStringField(TEXT("key"),K)||K!=Key||!E->TryGetStringField(TEXT("reason"),R)||R!=Reason)continue;
            const int64 At=int64(E->GetNumberField(TEXT("at"))),Perceived=int64(E->GetNumberField(TEXT("perceivedAt")));if(E->GetNumberField(TEXT("due"))!=At||At-Perceived!=300)continue;int32 Plan=-1,Command=-1,Start=-1,Launch=-1,Hit=-1;
            for(int32 I=0;I<X;++I){const auto P=Trace[I]->AsObject();FString PK,PR;if(P->GetStringField(TEXT("kind"))==TEXT("ai-plan")&&P->GetStringField(TEXT("actor"))==TEXT("enemy")&&P->TryGetStringField(TEXT("key"),PK)&&PK==Key&&P->TryGetStringField(TEXT("reason"),PR)&&PR==Reason&&P->GetNumberField(TEXT("at"))==Perceived&&P->GetNumberField(TEXT("due"))==At)Plan=I;}
            for(int32 I=X+1;I<Trace.Num();++I){const auto C=Trace[I]->AsObject();if(C->GetNumberField(TEXT("at"))>At)break;FString CK;if(C->GetStringField(TEXT("kind"))==TEXT("command")&&C->GetStringField(TEXT("actor"))==TEXT("enemy")&&C->TryGetStringField(TEXT("key"),CK)&&CK==Key&&C->GetObjectField(TEXT("result"))->GetBoolField(TEXT("ok")))Command=I;}
            for(int32 I=After+1;I<Events.Num();++I){const auto C=Events[I]->AsObject();const auto Time=C->GetNumberField(TEXT("at"));if(Time>End)break;
                if(Is(I,TEXT("cast-started"))&&Time==At)Start=I;
                if(Start>=0&&I>Start&&Is(I,TEXT("cast-launched"))&&Time==At+Skill->GetNumberField(TEXT("castMs")))Launch=I;
                if(Launch>=0&&I>Launch&&Is(I,Effect)&&Time==Events[Launch]->AsObject()->GetNumberField(TEXT("at"))&&C->GetStringField(TEXT("targetId"))==(FString(Effect)==TEXT("damage")?TEXT("player"):TEXT("enemy"))&&FCString::Atod(*C->GetStringField(TEXT("detail")))>0){Hit=I;break;}}
            if(Plan>=0&&Command>=0&&Start>=0&&Launch>=0&&Hit>=0){auto M=MakeShared<FJsonObject>();M->SetStringField(TEXT("key"),Key);M->SetStringField(TEXT("reason"),Reason);M->SetNumberField(TEXT("planIndex"),Plan);M->SetNumberField(TEXT("executeIndex"),X);M->SetNumberField(TEXT("commandIndex"),Command);M->SetNumberField(TEXT("castStartIndex"),Start);M->SetNumberField(TEXT("castLaunchIndex"),Launch);M->SetNumberField(TEXT("effectIndex"),Hit);return M;}
        }return {};
    }
    void Attach(UDuelSceneComponent* D)
    {
        Samples.Reset();Matches=MakeShared<FJsonObject>();D->Session->AIProbe=[this,D](const FString& Actor,const FDuelObservation& O){if(Actor!=TEXT("enemy"))return;
            auto S=MakeShared<FJsonObject>();S->SetNumberField(TEXT("sequence"),Samples.Num());S->SetNumberField(TEXT("at"),O.Now);S->SetNumberField(TEXT("coreCount"),D->Session->Core().EventCount());S->SetNumberField(TEXT("trainingCount"),D->Session->TraceCount());S->SetBoolField(TEXT("enemyVisible"),O.Enemy.IsSet());S->SetNumberField(TEXT("resource"),O.Resource);S->SetStringField(TEXT("policy"),O.PolicyVersion);
            auto Q=MakeShared<FJsonObject>();for(const auto* Key:{TEXT("frost"),TEXT("fire")}){auto K=MakeShared<FJsonObject>();K->SetBoolField(TEXT("ownReady"),O.Skills[Key].Ready);K->SetStringField(TEXT("ownFirstReason"),D->Session->Core().OwnBlockReason(Actor,D->Session->Skill(Actor,Key)->GetStringField(TEXT("id"))));if(O.Enemy)K->SetStringField(TEXT("admissionFirstReason"),D->Session->CastBlockReason(Actor,Key,TEXT("player")));else K->SetField(TEXT("admissionFirstReason"),MakeShared<FJsonValueNull>());Q->SetObjectField(Key,K);}S->SetObjectField(TEXT("skills"),Q);
            if(const auto P=D->Session->PendingAI(Actor)){auto Pending=MakeShared<FJsonObject>();Pending->SetStringField(TEXT("reason"),P->Reason);Pending->SetNumberField(TEXT("due"),P->Due);Pending->SetNumberField(TEXT("perceivedAt"),P->PerceivedAt);S->SetObjectField(TEXT("pending"),Pending);}else S->SetField(TEXT("pending"),MakeShared<FJsonValueNull>());Samples.Add(MakeShared<FJsonValueObject>(S));};
    }
    void Capture(UDuelSceneComponent* D,const TCHAR* Name)
    {D->PC->PauseForFocusLoss();CaptureClock=D->Clock();CaptureUntil=FPlatformTime::Seconds()+.8;const auto Base=Output/Name;FFileHelper::SaveStringToFile(D->Snapshot(),*(Base+TEXT("-core.json")));FFileHelper::SaveStringToFile(D->TrainingTrace(),*(Base+TEXT("-trace.json")));auto O=MakeShared<FJsonObject>();O->SetArrayField(TEXT("samples"),Samples);O->SetObjectField(TEXT("playerIssued"),D->PlayerProfile);O->SetObjectField(TEXT("enemyIssued"),D->EnemyProfile);O->SetStringField(TEXT("policy"),D->Tactics->Version());O->SetStringField(TEXT("selected"),D->Selected);if(Matches)O->SetObjectField(TEXT("bindings"),Matches);FString Json;FJsonSerializer::Serialize(O,TJsonWriterFactory<>::Create(&Json));FFileHelper::SaveStringToFile(Json,*(Base+TEXT("-probes.json")));FScreenshotRequest::RequestScreenshot(Base+TEXT(".png"),true,false);}
    bool Fail(UDuelSceneComponent* D,const FString& Why){Test->AddError(Why);Capture(D,TEXT("failure"));Wait=FPlatformTime::Seconds()+1;Phase=98;return false;}
    static void Restore(AForestController* PC){PC->Resume();auto* D=PC->Duel.Get();if(D->IsRunning())D->HandleKey(EKeys::F8);for(int I=0;D->ExerciseMode>0&&I<3;++I)D->HandleKey(EKeys::F12);}
    static TSharedPtr<FJsonObject> Parse(const FString& S){TSharedPtr<FJsonObject> O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
    static void Tap(AForestController* PC,FKey K){for(const auto E:{IE_Pressed,IE_Released})PC->InputKey(FInputKeyEventArgs(GEngine->GameViewport->Viewport,INPUTDEVICEID_NONE,K,E,E==IE_Pressed?1.f:0.f,false,FPlatformTime::Cycles64()));}
    FAutomationTestBase* Test;double Started,Wait=0,CaptureUntil=0;int32 Phase=0,Spend=0;int64 CaptureClock=0,VisibleAfter=0;FString Output;TArray<TSharedPtr<FJsonValue>> Samples;TSharedPtr<FJsonObject> Matches;
};
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCounterWindowScene,"Runehaven.Scene.CounterWindows",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FCounterWindowScene::RunTest(const FString&){AddCommand(new FCounterWindowSceneCommand(this));return true;}
#endif
