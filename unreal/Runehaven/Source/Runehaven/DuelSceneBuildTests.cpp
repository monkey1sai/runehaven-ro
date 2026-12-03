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

// Selection uses dispatched UE keys / the player's HUD click handler. Only attack
// fixture placement and optional-data failure injection touch scene internals.
class FBuildSelectionSceneCommand : public IAutomationLatentCommand
{
public:
    explicit FBuildSelectionSceneCommand(FAutomationTestBase* In):Test(In),Started(FPlatformTime::Seconds())
    {FParse::Value(FCommandLine::Get(),TEXT("ReportExportPath="),Output);IFileManager::Get().MakeDirectory(*Output,true);}
    bool Update()override
    {
        const double Now=FPlatformTime::Seconds();AForestController* PC=nullptr;
        for(const auto& C:GEngine->GetWorldContexts())if(C.WorldType==EWorldType::Game||C.WorldType==EWorldType::PIE)PC=Cast<AForestController>(UGameplayStatics::GetPlayerController(C.World(),0));
        if(!PC||!PC->Duel)return false;auto* D=PC->Duel.Get();
        if(Phase==98){if(Now<Wait)return false;PC->Resume();return true;}
        if(CaptureUntil>0){if(Now<CaptureUntil)return false;Test->TestEqual(TEXT("Screenshot clock frozen"),D->Clock(),CaptureClock);PC->Resume();CaptureUntil=0;}
        if(Now-Started>120||D->Phase==TEXT("fault"))return Fail(D,FString::Printf(TEXT("Build scene phase=%d row=%d attack=%d status=%s"),Phase,Row,Attack,*D->Status));
        if(Phase==0&&Now-Started>3)
        {PC->Resume();PC->ResetView();D->HandleKey(EKeys::H);if(!Test->TestEqual(TEXT("Nine optional builds loaded"),D->BuildCount(),9))return Fail(D,D->BuildError);Test->TestFalse(TEXT("Classic remains default"),D->bPressureExperiment);Phase=1;}
        else if(Phase==1)
        {ClickBuild(PC,Row%9);Wait=Now+.13;Phase=2;}
        else if(Phase==2&&Now>Wait)
        {
            Test->TestEqual(TEXT("Clicked tile selects exact index"),D->Preset,Row%9);Test->TestFalse(TEXT("Build click cannot traverse"),PC->IsClickMoving());Test->TestEqual(TEXT("Build click cannot change exercise"),D->ExerciseMode,0);
            auto Record=Parse(D->BuildPreviewSnapshot());if(!Record)return Fail(D,TEXT("Missing issued preview"));Record->SetNumberField(TEXT("selectionIndex"),Row%9);Audit.Add(MakeShared<FJsonValueObject>(Record));
            if(Row==0||Row==6||Row==8||Row==9||Row==15||Row==17)Capture(D,*FString::Printf(TEXT("menu-%02d"),Row));
            ++Row;Phase=Row==9?30:Row==18?31:1;
        }
        else if(Phase==30){Tap(PC,EKeys::F4);Wait=Now+.15;Phase=3;}
        else if(Phase==31){Tap(PC,EKeys::F7);Wait=Now+.15;Phase=4;}
        else if(Phase==3&&Now>Wait){Test->TestEqual(TEXT("Second class changed through F4"),D->PlayerJob,FString(TEXT("swordsman")));Phase=1;}
        else if(Phase==4&&Now>Wait)
        {Test->TestEqual(TEXT("F7 wraps ninth to first"),D->Preset,0);Boundary(PC);GEngine->Exec(PC->GetWorld(),TEXT("r.SetRes 1024x768w"));Wait=Now+1;Phase=5;}
        else if(Phase==5&&Now>Wait)
        {int32 W,H;PC->GetViewportSize(W,H);Test->TestEqual(TEXT("Actual resized width"),W,1024);Test->TestEqual(TEXT("Actual resized height"),H,768);ClickBuild(PC,8);Test->TestEqual(TEXT("Scaled last tile"),D->Preset,8);Boundary(PC);Capture(D,TEXT("scaled-menu"));Phase=6;}
        else if(Phase==6)
        {
            SavedBuilds=D->BuildBook;D->BuildBook.Reset();D->EnsureBuildSelection();Test->TestEqual(TEXT("Optional data loss normalizes mixed selection"),D->Preset,3);Test->TestEqual(TEXT("Six focus fallback"),D->BuildCount(),6);Test->TestTrue(TEXT("No invented fallback preview"),D->BuildPreviewSnapshot().IsEmpty());Test->TestFalse(TEXT("Fallback cannot select mixed"),D->SelectBuild(6));
            Tap(PC,EKeys::F3);Wait=Now+.2;Phase=7;
        }
        else if(Phase==7&&Now>Wait)
        {Test->TestTrue(TEXT("Legacy fallback round starts"),D->IsRunning());Test->TestEqual(TEXT("Fallback is INT40, not all-one"),D->PlayerProfile->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("stats"))->GetNumberField(TEXT("int")),40.);D->BuildBook=SavedBuilds;Tap(PC,EKeys::F8);Wait=Now+.15;Phase=8;}
        else if(Phase==8&&Now>Wait){Tap(PC,EKeys::F12);Wait=Now+.15;Phase=9;}
        else if(Phase==9&&Now>Wait)
        {Test->TestEqual(TEXT("Fixed exercise selected"),D->ExerciseMode,1);Tap(PC,EKeys::F7);D->HandleKey(EKeys::H);ClickBuild(PC,6);Tap(PC,EKeys::F3);Wait=Now+.3;Phase=10;}
        else if(Phase==10&&Now>Wait)
        {Test->TestEqual(TEXT("Fixed exercise retains INT"),D->Preset,3);Test->TestEqual(TEXT("Fixed exercise retains mage"),D->PlayerJob,FString(TEXT("magician")));Capture(D,TEXT("fixed-exercise"));Phase=11;}
        else if(Phase==11)
        {Tap(PC,EKeys::F8);Wait=Now+.15;Phase=12;}
        else if(Phase==12&&Now>Wait)
        {Tap(PC,EKeys::F12);Wait=Now+.15;Phase=13;}
        else if(Phase==13&&Now>Wait)
        {if(D->ExerciseMode>0){Tap(PC,EKeys::F12);Wait=Now+.15;}else{GEngine->Exec(PC->GetWorld(),TEXT("r.SetRes 1280x720w"));Wait=Now+1;Phase=14;}}
        else if(Phase==14&&Now>Wait)
        {
            const FString Job=Attack<2?TEXT("swordsman"):TEXT("magician");
            if(D->PlayerJob!=Job){Tap(PC,EKeys::F4);Wait=Now+.15;return false;}
            if(D->EnemyJob!=TEXT("magician")){Tap(PC,EKeys::F5);Wait=Now+.15;return false;}
            const int32 Indices[]={0,6,3,7};D->HandleKey(EKeys::H);ClickBuild(PC,Indices[Attack]);Before=D->BuildPreviewSnapshot();Tap(PC,EKeys::F3);Wait=Now+.3;Phase=15;
        }
        else if(Phase==15&&Now>Wait)
        {
            if(!Test->TestTrue(TEXT("Selected round starts"),D->IsRunning()))return Fail(D,TEXT("Round not started"));Test->TestEqual(TEXT("Preview and actual issued snapshot identical"),Encode(D->PlayerProfile),Before);
            const auto Index=D->Preset;const auto Job=D->PlayerJob;Tap(PC,EKeys::F7);Tap(PC,EKeys::F4);Test->TestFalse(TEXT("Direct selection locked live"),D->SelectBuild(8));LockedIndex=Index;LockedJob=Job;
            // Fixed setup only, bypasses no combat rule. Actual Tab and 1 follow.
            PC->GetPawn()->SetActorLocation(FVector(0,-300,92));D->Enemy->SetActorLocation(FVector(0,-100,92));Tap(PC,EKeys::Tab);Wait=Now+.2;Phase=16;
        }
        else if(Phase==16&&Now>Wait)
        {Test->TestEqual(TEXT("Live F7 locked"),D->Preset,LockedIndex);Test->TestEqual(TEXT("Live F4 locked"),D->PlayerJob,LockedJob);Test->TestEqual(TEXT("Real target selected"),D->Selected,FString(TEXT("enemy")));Resource=D->PublicPlayer()->GetNumberField(TEXT("resource"));Tap(PC,EKeys::One);Phase=17;}
        else if(Phase==17)
        {
            const auto Core=Parse(D->Snapshot());const auto Skill=D->Session->Skill(TEXT("player"),Attack<2?TEXT("break"):TEXT("frost"));int32 Start=-1,Launch=-1,Damage=-1;
            const auto& Events=Core->GetArrayField(TEXT("events"));for(int32 I=0;I<Events.Num();++I){const auto E=Events[I]->AsObject();FString Id;if(E->GetStringField(TEXT("actorId"))!=TEXT("player")||!E->TryGetStringField(TEXT("skillId"),Id)||Id!=Skill->GetStringField(TEXT("id")))continue;
                const auto Type=E->GetStringField(TEXT("type"));if(Type==TEXT("cast-started"))Start=I;if(Type==TEXT("cast-launched"))Launch=I;if(Type==TEXT("damage")&&FCString::Atod(*E->GetStringField(TEXT("detail")))>0)Damage=I;}
            if(Damage>=0&&Start>=0&&Launch>=0)
            {
                Test->TestEqual(TEXT("Actual resource payment"),Resource-D->PublicPlayer()->GetNumberField(TEXT("resource")),Skill->GetNumberField(TEXT("cost")));Test->TestEqual(TEXT("Actual cast interval"),Events[Launch]->AsObject()->GetNumberField(TEXT("at"))-Events[Start]->AsObject()->GetNumberField(TEXT("at")),Skill->GetNumberField(TEXT("castMs")));
                auto B=MakeShared<FJsonObject>();B->SetObjectField(TEXT("issued"),D->PlayerProfile);B->SetObjectField(TEXT("skill"),Skill);B->SetNumberField(TEXT("startIndex"),Start);B->SetNumberField(TEXT("launchIndex"),Launch);B->SetNumberField(TEXT("damageIndex"),Damage);B->SetNumberField(TEXT("resourceBefore"),Resource);B->SetNumberField(TEXT("resourceAfter"),D->PublicPlayer()->GetNumberField(TEXT("resource")));FFileHelper::SaveStringToFile(Encode(B),*(Output/FString::Printf(TEXT("attack-%d-binding.json"),Attack)));
                Capture(D,*FString::Printf(TEXT("attack-%d"),Attack));Phase=18;
            }
        }
        else if(Phase==18){Tap(PC,EKeys::F8);++Attack;Wait=Now+.2;Phase=Attack<4?14:19;}
        else if(Phase==19&&Now>Wait)
        {auto R=MakeShared<FJsonObject>();R->SetArrayField(TEXT("selections"),Audit);R->SetStringField(TEXT("scope"),TEXT("18 menu selections; four legal attacks, not balance proof; engine input, not OS mouse/audio"));FFileHelper::SaveStringToFile(Encode(R),*(Output/TEXT("selection-audit.json")));Test->TestEqual(TEXT("All 18 menu selections"),Audit.Num(),18);return true;}
        return false;
    }
private:
    void ClickBuild(AForestController* PC,int32 I){int32 W,H;PC->GetViewportSize(W,H);const double S=FMath::Min(double(W)/1280,double(H)/720);Test->TestTrue(TEXT("Build tile consumes HUD click"),PC->Duel->HandleClick(FVector2D(W*.5-450*S+(63+I*96)*S,H*.5+52*S)));}
    void Boundary(AForestController* PC){int32 W,H;PC->GetViewportSize(W,H);const double S=FMath::Min(double(W)/1280,double(H)/720);auto* D=PC->Duel.Get();const auto Index=D->Preset;const auto Style=D->AIStyle;
        for(const auto P:{FVector2D(W*.5-450*S,H*.5-100*S),FVector2D(W*.5+450*S,H*.5+240*S),FVector2D(W*.5,H*.5+72*S)})Test->TestTrue(TEXT("Card edge/blank consumes click"),D->HandleClick(P));
        Test->TestEqual(TEXT("Blank leaves build"),D->Preset,Index);Test->TestTrue(TEXT("Blank leaves AI"),D->AIStyle==Style);Test->TestEqual(TEXT("Blank leaves exercise"),D->ExerciseMode,0);Test->TestFalse(TEXT("Blank cannot traverse"),PC->IsClickMoving());}
    void Capture(UDuelSceneComponent* D,const TCHAR* Name){D->PC->PauseForFocusLoss();CaptureClock=D->Clock();CaptureUntil=FPlatformTime::Seconds()+.65;const auto Base=Output/Name;if(D->IsRunning()){FFileHelper::SaveStringToFile(D->Snapshot(),*(Base+TEXT("-core.json")));FFileHelper::SaveStringToFile(D->TrainingTrace(),*(Base+TEXT("-trace.json")));}FFileHelper::SaveStringToFile(D->BuildPreviewSnapshot(),*(Base+TEXT("-preview.json")));FScreenshotRequest::RequestScreenshot(Base+TEXT(".png"),true,false);}
    bool Fail(UDuelSceneComponent* D,const FString& Why){Test->AddError(Why);Capture(D,TEXT("failure"));Phase=98;Wait=FPlatformTime::Seconds()+1;return false;}
    static TSharedPtr<FJsonObject> Parse(const FString& S){TSharedPtr<FJsonObject> O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
    static FString Encode(const TSharedPtr<FJsonObject>& O){FString S;FJsonSerializer::Serialize(O.ToSharedRef(),TJsonWriterFactory<>::Create(&S));return S;}
    static void Tap(AForestController* PC,FKey K){for(const auto E:{IE_Pressed,IE_Released})PC->InputKey(FInputKeyEventArgs(GEngine->GameViewport->Viewport,INPUTDEVICEID_NONE,K,E,E==IE_Pressed?1.f:0.f,false,FPlatformTime::Cycles64()));}
    FAutomationTestBase* Test;double Started,Wait=0,CaptureUntil=0,Resource=0;int32 Phase=0,Row=0,Attack=0,LockedIndex=0;int64 CaptureClock=0;FString Output,Before,LockedJob;TArray<TSharedPtr<FJsonValue>> Audit;TSharedPtr<const FDuelBuildBook> SavedBuilds;
};
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FBuildScene,"Runehaven.Scene.BuildSelection",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FBuildScene::RunTest(const FString&){AddCommand(new FBuildSelectionSceneCommand(this));return true;}
#endif
