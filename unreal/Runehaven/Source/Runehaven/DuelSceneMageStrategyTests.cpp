#include "DuelScene.h"
#include "DuelMageStrategy.h"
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

// Product HUD/input plus optional SetAI. Only placement and legal queued commands are fixtures.
class FMageStrategySceneCommand : public IAutomationLatentCommand
{
public:
    explicit FMageStrategySceneCommand(FAutomationTestBase* T):Test(T),Started(FPlatformTime::Seconds()){FParse::Value(FCommandLine::Get(),TEXT("ReportExportPath="),Output);}
    bool Update()override
    {
        AForestController* PC=nullptr;for(const auto& C:GEngine->GetWorldContexts())if(C.WorldType==EWorldType::Game||C.WorldType==EWorldType::PIE)PC=Cast<AForestController>(UGameplayStatics::GetPlayerController(C.World(),0));if(!PC||!PC->Duel)return false;auto* D=PC->Duel.Get();const double Now=FPlatformTime::Seconds();
        if(Phase==99){if(Now<Wait)return false;PC->Resume();return true;}
        if(Now-Started>150||D->Phase==TEXT("fault")){Test->AddError(FString::Printf(TEXT("Strategy scene phase%d build%d: %s"),Phase,Build,*D->Status));if(D->Session)Capture(D,TEXT("failure"));Phase=99;Wait=Now+1;return false;}
        if(Now<Wait)return false;if(Capturing){Test->TestEqual(TEXT("Paused screenshot freezes clock"),D->Clock(),CaptureAt);PC->Resume();Capturing=false;}
        switch(Phase)
        {
        case 0:if(Now-Started<3)return false;PC->Resume();PC->ResetView();D->SelectBuild(7);Tap(PC,EKeys::C);Next(1);break;
        case 1:
        {
            if(!D->IsEditingStats()){Test->AddError(TEXT("Product editor missing"));return true;}const TArray<int32> Wanted=Build==0?TArray<int32>{1,1,15,24,18,1}:TArray<int32>{1,1,24,18,15,1};const TCHAR* Names[]={TEXT("str"),TEXT("agi"),TEXT("vit"),TEXT("int"),TEXT("dex"),TEXT("luk")};
            for(int32 Pass=0;Pass<2;++Pass)for(int32 I=0;I<6;++I){const int32 At=Parse(D->StatDraftSnapshot())->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("stats"))->GetNumberField(Names[I]);const int32 Delta=Pass==0?-1:1;if((Wanted[I]-At)*Delta<=0)continue;for(int32 K=0;K<FMath::Abs(Wanted[I]-At);++K)Click(PC,Delta<0?201:253,125+I*40);}
            const auto Draft=Parse(D->StatDraftSnapshot());for(int32 I=0;I<6;++I)Test->TestEqual(TEXT("Exact mixed draft"),Draft->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("stats"))->GetNumberField(Names[I]),double(Wanted[I]));Issued=D->StatDraftSnapshot();Click(PC,100,418);Tap(PC,EKeys::F3);Next(2,.3);break;
        }
        case 2:
        {
            Test->TestTrue(TEXT("Actual custom round"),D->IsRunning());Test->TestEqual(TEXT("HUD issued exact"),Encode(D->PlayerProfile),Issued);PC->GetPawn()->SetActorLocation(FVector(0,-300,92));D->Enemy->SetActorLocation(FVector(0,-100,92));FString Error,Data;FFileHelper::LoadFileToString(Data,*(FPaths::ProjectDir()/TEXT("SourceData/mage-strategy-v1.json")));Reserve=FDuelMageStrategy::Load(Data,TEXT("reserve"),Error);Combined=FDuelMageStrategy::Load(Data,TEXT("combined"),Error);
            Test->TestTrue(TEXT("Reserve actual optional API"),D->Session->SetAI(TEXT("player"),EDuelStyle::Aggressive,D->ClassicTactics,true,Reserve));const int64 At=(D->Clock()/100+1)*100;FDuelAction A;A.Key=TEXT("fire");Test->TestTrue(TEXT("Legal visible enemy cast queue"),D->Session->Queue(D->Clock(),TEXT("enemy"),A));A.Type=TEXT("cancel");Test->TestTrue(TEXT("Legal enemy fake cast queue"),D->Session->Queue(At+100,TEXT("enemy"),A));Next(3,.2);break;
        }
        case 3:
            if(!HasReject(D))break;Capture(D,TEXT("stale-interrupt-rejected"));Next(4,.65);break;
        case 4:
            Test->TestTrue(TEXT("Combined actual optional API"),D->Session->SetAI(TEXT("player"),EDuelStyle::Aggressive,D->ClassicTactics,true,Combined));Next(5,.2);break;
        case 5:
            if(!HasMainDuringBurst(D))break;Capture(D,TEXT("burst-main-damage"));Next(6,.65);break;
        case 6:
            if(!Has(D,TEXT("resource-restored")))break;Capture(D,TEXT("strategy-recovery-completed"));Next(7,.65);break;
        case 7:
            Test->TestTrue(TEXT("Classic enemy uses unchanged API"),D->Session->SetAI(TEXT("enemy"),EDuelStyle::Aggressive,D->ClassicTactics,true));AtClock=D->Clock();Next(8,.2);break;
        case 8:
            if(D->IsRunning()&&D->Clock()-AtClock<2500)break;Capture(D,TEXT("classic-opponent"));Next(9,.65);break;
        case 9:Tap(PC,EKeys::F8);Next(10);break;
        case 10:Save(D->FeedbackSnapshot(),TEXT("feedback.json"));if(Build==0){++Build;Tap(PC,EKeys::C);Next(1);}else return true;break;
        }
        return false;
    }
private:
    static TSharedPtr<FJsonObject> Parse(const FString& S){TSharedPtr<FJsonObject> O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
    static FString Encode(const TSharedPtr<FJsonObject>& O){FString S;FJsonSerializer::Serialize(O.ToSharedRef(),TJsonWriterFactory<>::Create(&S));return S;}
    bool Has(UDuelSceneComponent* D,const TCHAR* Type){const auto Core=Parse(D->Snapshot());for(const auto& V:Core->GetArrayField(TEXT("events"))){const auto E=V->AsObject();if(E->GetStringField(TEXT("actorId"))==TEXT("player")&&E->GetStringField(TEXT("type"))==Type)return true;}return false;}
    bool HasReject(UDuelSceneComponent* D){TArray<TSharedPtr<FJsonValue>> Trace;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(D->TrainingTrace()),Trace);for(const auto& V:Trace){auto E=V->AsObject();if(E->GetStringField(TEXT("kind"))==TEXT("ai-reject")){Test->TestEqual(TEXT("Stale public cast rejection"),E->GetStringField(TEXT("rejection")),FString(TEXT("visible-cast-changed")));return true;}}return false;}
    bool HasMainDuringBurst(UDuelSceneComponent* D){const auto Core=Parse(D->Snapshot());int64 Until=-1;for(const auto& V:Core->GetArrayField(TEXT("events"))){auto E=V->AsObject();if(E->GetStringField(TEXT("actorId"))!=TEXT("player"))continue;FString Id;E->TryGetStringField(TEXT("skillId"),Id);if(E->GetStringField(TEXT("type"))==TEXT("cast-launched")&&Id==D->Session->Skill(TEXT("player"),TEXT("burst"))->GetStringField(TEXT("id")))Until=int64(E->GetNumberField(TEXT("at")))+5000;if(Until>int64(E->GetNumberField(TEXT("at")))&&E->GetStringField(TEXT("type"))==TEXT("damage")&&(Id==D->Session->Skill(TEXT("player"),TEXT("frost"))->GetStringField(TEXT("id"))||Id==D->Session->Skill(TEXT("player"),TEXT("fire"))->GetStringField(TEXT("id"))))return true;}return false;}
    static void Tap(AForestController* PC,FKey K){for(const auto E:{IE_Pressed,IE_Released})PC->InputKey(FInputKeyEventArgs(GEngine->GameViewport->Viewport,INPUTDEVICEID_NONE,K,E,E==IE_Pressed?1.f:0.f,false,FPlatformTime::Cycles64()));}
    void Click(AForestController* PC,double X,double Y){int32 W,H;PC->GetViewportSize(W,H);const double S=FMath::Min(double(W)/1280,double(H)/720);Test->TestTrue(TEXT("Actual product HUD consumes"),PC->Duel->HandleClick(FVector2D(W*.5+(-450+X)*S,H*.5+(-180+Y)*S)));}
    void Next(int32 P,double Delay=.15){Phase=P;Wait=FPlatformTime::Seconds()+Delay;}
    void Save(const FString& S,const TCHAR* Name){Test->TestTrue(TEXT("Evidence saved"),FFileHelper::SaveStringToFile(S,*(Output/FString::Printf(TEXT("build%d-%s"),Build,Name))));}
    void Capture(UDuelSceneComponent* D,const TCHAR* Name){D->PC->PauseForFocusLoss();CaptureAt=D->Clock();Capturing=true;Save(D->Snapshot(),*(FString(Name)+TEXT("-core.json")));Save(D->TrainingTrace(),*(FString(Name)+TEXT("-trace.json")));Save(D->QueryTrace(),*(FString(Name)+TEXT("-queries.json")));Save(Encode(D->PlayerProfile),TEXT("issued.json"));FScreenshotRequest::RequestScreenshot(Output/FString::Printf(TEXT("build%d-%s.png"),Build,Name),true,false);}
    FAutomationTestBase* Test;double Started,Wait=0;int32 Phase=0,Build=0;int64 CaptureAt=0,AtClock=0;bool Capturing=false;FString Output,Issued;TSharedPtr<const FDuelMageStrategy> Reserve,Combined;
};
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FMageStrategyScene,"Runehaven.Scene.MageStrategy",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FMageStrategyScene::RunTest(const FString&){AddCommand(new FMageStrategySceneCommand(this));return true;}
#endif
