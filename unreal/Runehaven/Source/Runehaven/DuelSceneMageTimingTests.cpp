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

// Native queued keys + product HUD. Enemy script uses normal paid commands;
// placement is the only world fixture. No health/resource/cooldown/RNG writes.
class FMageTimingSceneCommand : public IAutomationLatentCommand
{
public:
    explicit FMageTimingSceneCommand(FAutomationTestBase* T):Test(T),Started(FPlatformTime::Seconds())
    {FParse::Value(FCommandLine::Get(),TEXT("ReportExportPath="),Output);IFileManager::Get().MakeDirectory(*Output,true);}
    bool Update()override
    {
        AForestController* PC=nullptr;for(const auto& C:GEngine->GetWorldContexts())if(C.WorldType==EWorldType::Game||C.WorldType==EWorldType::PIE)PC=Cast<AForestController>(UGameplayStatics::GetPlayerController(C.World(),0));if(!PC||!PC->Duel)return false;auto* D=PC->Duel.Get();const double Now=FPlatformTime::Seconds();
        if(Phase==99){if(Now<Wait)return false;PC->Resume();return true;}
        if(Now-Started>90||D->Phase==TEXT("fault")){Test->AddError(FString::Printf(TEXT("Mage timing phase%d: %s"),Phase,*D->Status));Capture(D,TEXT("failure"));Phase=99;Wait=Now+1;return false;}
        if(Now<Wait)return false;if(Capturing){Test->TestEqual(TEXT("Capture freezes combat clock"),D->Clock(),CaptureClock);PC->Resume();Capturing=false;}
        switch(Phase)
        {
        case 0:
            if(Now-Started<3)return false;PC->Resume();PC->ResetView();Test->TestEqual(TEXT("Default player mage"),D->PlayerJob,FString(TEXT("magician")));Test->TestEqual(TEXT("Default enemy mage"),D->EnemyJob,FString(TEXT("magician")));D->SelectBuild(7);Tap(PC,EKeys::C);Next(1);break;
        case 1:
        {
            if(!D->IsEditingStats()){Test->AddError(TEXT("Expected product editor after queued C"));return true;}
            const TArray<int32> Wanted=Build==0?TArray<int32>{1,1,15,24,18,1}:TArray<int32>{1,1,24,18,15,1};const TCHAR* Names[]={TEXT("str"),TEXT("agi"),TEXT("vit"),TEXT("int"),TEXT("dex"),TEXT("luk")};
            for(int32 Pass=0;Pass<2;++Pass)for(int32 I=0;I<6;++I){const int32 At=Parse(D->StatDraftSnapshot())->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("stats"))->GetNumberField(Names[I]);const int32 Delta=Pass==0?-1:1;if((Wanted[I]-At)*Delta<=0)continue;for(int32 K=0;K<FMath::Abs(Wanted[I]-At);++K)Click(PC,Delta<0?201:253,125+I*40);}
            const auto Draft=Parse(D->StatDraftSnapshot());for(int32 I=0;I<6;++I)Test->TestEqual(TEXT("Exact requested mixed stat"),Draft->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("stats"))->GetNumberField(Names[I]),double(Wanted[I]));Test->TestEqual(TEXT("Custom same cost135"),Draft->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("ledger"))->GetNumberField(TEXT("spent")),135.);Issued=D->StatDraftSnapshot();Click(PC,100,418);Tap(PC,EKeys::F3);Next(2,.3);break;
        }
        case 2:
            Test->TestTrue(TEXT("Custom Free real round"),D->IsRunning());Test->TestEqual(TEXT("Applied issued profile exact"),Encode(D->PlayerProfile),Issued);PC->GetPawn()->SetActorLocation(FVector(0,-300,92));D->Enemy->SetActorLocation(FVector(0,-100,92));Tap(PC,EKeys::Tab);Tap(PC,EKeys::R);Next(3,.25);break;
        case 3:
            Cap=D->PlayerProfile->GetNumberField(TEXT("resourceMax"));Test->TestEqual(TEXT("Real hotkey paid burst100"),D->PublicPlayer()->GetNumberField(TEXT("resource")),Cap-100);Tap(PC,EKeys::Six);Next(4,.15);break;
        case 4:
            Test->TestTrue(TEXT("Real recovery cast visible"),!D->PublicPlayer()->TryGetField(TEXT("cast"))->IsNull());Capture(D,TEXT("recover-casting"));Next(5,.65);break;
        case 5:
            if(!Has(D,TEXT("player"),TEXT("resource-restored")))break;Test->TestEqual(TEXT("Recovery restored actual missing100"),D->PublicPlayer()->GetNumberField(TEXT("resource")),Cap);Capture(D,TEXT("recover-completed"));Next(6,.65);break;
        case 6:
        {
            FDuelAction A;A.Key=TEXT("burst");D->Session->Queue(D->Clock()+20,TEXT("enemy"),A);A.Key=TEXT("recover");D->Session->Queue(D->Clock()+200,TEXT("enemy"),A);Next(7,.3);break;
        }
        case 7:
            if(D->PublicEnemy()->TryGetField(TEXT("cast"))->IsNull())break;Test->TestTrue(TEXT("Enemy recovery is visible"),D->bEnemyVisible);BeforeInterrupt=D->PublicPlayer()->GetNumberField(TEXT("resource"));Tap(PC,EKeys::Five);Next(8,.15);break;
        case 8:
            if(!Has(D,TEXT("player"),TEXT("interrupted")))break;Test->TestEqual(TEXT("Successful interrupt exact paid100"),D->PublicPlayer()->GetNumberField(TEXT("resource")),BeforeInterrupt-100);Test->TestFalse(TEXT("Interrupted enemy recovery did not complete"),Has(D,TEXT("enemy"),TEXT("resource-restored")));Test->TestEqual(TEXT("Enemy arcane lock from actual interruption"),D->Session->CastBlockReason(TEXT("enemy"),TEXT("recover")),FString(TEXT("school-locked")));Capture(D,TEXT("interrupt-success"));Next(9,.65);break;
        case 9:Tap(PC,EKeys::One);Next(10,.2);break;
        case 10:
            if(!BindCounter(D))break;Capture(D,TEXT("counter-damage"));Next(11,.65);break;
        case 11:
            Tap(PC,EKeys::F8);Next(12);break;
        case 12:
            Save(D->FeedbackSnapshot(),TEXT("feedback.json"));if(Build==0){++Build;Tap(PC,EKeys::C);Next(1);}else return true;break;
        }
        return false;
    }
private:
    static TSharedPtr<FJsonObject> Parse(const FString& S){TSharedPtr<FJsonObject> O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
    static FString Encode(const TSharedPtr<FJsonObject>& O){FString S;FJsonSerializer::Serialize(O.ToSharedRef(),TJsonWriterFactory<>::Create(&S));return S;}
    bool Has(UDuelSceneComponent* D,const TCHAR* Actor,const TCHAR* Type){const auto Core=Parse(D->Snapshot());for(const auto& V:Core->GetArrayField(TEXT("events"))){const auto E=V->AsObject();if(E->GetStringField(TEXT("actorId"))==Actor&&E->GetStringField(TEXT("type"))==Type)return true;}return false;}
    bool BindCounter(UDuelSceneComponent* D)
    {
        const auto Events=Parse(D->Snapshot())->GetArrayField(TEXT("events"));const auto Skill=D->Session->Skill(TEXT("player"),TEXT("frost"));int32 Interrupt=-1,Start=-1,Launch=-1,Hit=-1;
        for(int32 I=0;I<Events.Num();++I){const auto E=Events[I]->AsObject();if(E->GetStringField(TEXT("actorId"))!=TEXT("player"))continue;const auto Type=E->GetStringField(TEXT("type"));if(Type==TEXT("interrupted"))Interrupt=I;FString Id;if(!E->TryGetStringField(TEXT("skillId"),Id)||Id!=Skill->GetStringField(TEXT("id")))continue;if(Type==TEXT("cast-started"))Start=I;if(Type==TEXT("cast-launched"))Launch=I;if(Type==TEXT("damage"))Hit=I;}
        if(Hit<0)return false;Test->TestTrue(TEXT("Counter then actual frost event order"),Interrupt>=0&&Interrupt<Start&&Start<Launch&&Launch<Hit);if(Interrupt<0||Start<0||Launch<0)return true;
        Test->TestEqual(TEXT("Counter damage target"),Events[Hit]->AsObject()->GetStringField(TEXT("targetId")),FString(TEXT("enemy")));Test->TestTrue(TEXT("Positive damage within5s counter window"),FCString::Atod(*Events[Hit]->AsObject()->GetStringField(TEXT("detail")))>0&&Events[Hit]->AsObject()->GetNumberField(TEXT("at"))-Events[Interrupt]->AsObject()->GetNumberField(TEXT("at"))<=5000);
        Test->TestEqual(TEXT("Exact issued frost cast duration"),Events[Launch]->AsObject()->GetNumberField(TEXT("at"))-Events[Start]->AsObject()->GetNumberField(TEXT("at")),Skill->GetNumberField(TEXT("castMs")));auto B=MakeShared<FJsonObject>();B->SetNumberField(TEXT("interruptIndex"),Interrupt);B->SetNumberField(TEXT("startIndex"),Start);B->SetNumberField(TEXT("launchIndex"),Launch);B->SetNumberField(TEXT("damageIndex"),Hit);B->SetObjectField(TEXT("skill"),Skill);Save(Encode(B),TEXT("counter-binding.json"));return true;
    }
    void Click(AForestController* PC,double X,double Y){int32 W,H;PC->GetViewportSize(W,H);const double S=FMath::Min(double(W)/1280,double(H)/720);Test->TestTrue(TEXT("Product HUD consumes"),PC->Duel->HandleClick(FVector2D(W*.5+(-450+X)*S,H*.5+(-180+Y)*S)));}
    static void Tap(AForestController* PC,FKey K){for(const auto E:{IE_Pressed,IE_Released})PC->InputKey(FInputKeyEventArgs(GEngine->GameViewport->Viewport,INPUTDEVICEID_NONE,K,E,E==IE_Pressed?1.f:0.f,false,FPlatformTime::Cycles64()));}
    void Next(int32 P,double Delay=.15){Phase=P;Wait=FPlatformTime::Seconds()+Delay;}
    void Save(const FString& S,const TCHAR* Name){Test->TestTrue(TEXT("Evidence saved"),FFileHelper::SaveStringToFile(S,*(Output/FString::Printf(TEXT("build%d-%s"),Build,Name))));}
    void Capture(UDuelSceneComponent* D,const TCHAR* Name){D->PC->PauseForFocusLoss();CaptureClock=D->Clock();Capturing=true;Save(D->Snapshot(),*(FString(Name)+TEXT("-core.json")));Save(D->TrainingTrace(),*(FString(Name)+TEXT("-trace.json")));Save(D->QueryTrace(),*(FString(Name)+TEXT("-queries.json")));Save(Encode(D->PlayerProfile),TEXT("issued.json"));FScreenshotRequest::RequestScreenshot(Output/FString::Printf(TEXT("build%d-%s.png"),Build,Name),true,false);}
    FAutomationTestBase* Test;double Started,Wait=0,Cap=0,BeforeInterrupt=0;int32 Phase=0,Build=0;int64 CaptureClock=0;bool Capturing=false;FString Output,Issued;
};
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FMageTimingScene,"Runehaven.Scene.MageTiming",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FMageTimingScene::RunTest(const FString&){AddCommand(new FMageTimingSceneCommand(this));return true;}
#endif
