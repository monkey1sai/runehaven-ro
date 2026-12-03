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

// Rendered game process: legal dispatched UE keys and the player's HUD click handler.
// No health/resource/CD writes; QA exports are separate from the memory-only product.
class FFeedbackSceneCommand : public IAutomationLatentCommand
{
public:
    explicit FFeedbackSceneCommand(FAutomationTestBase* In):Test(In),Started(FPlatformTime::Seconds())
    {FParse::Value(FCommandLine::Get(),TEXT("ReportExportPath="),Output);IFileManager::Get().MakeDirectory(*Output,true);}
    bool Update() override
    {
        const double Now=FPlatformTime::Seconds();AForestController* PC=nullptr;
        for(const auto& C:GEngine->GetWorldContexts())if(C.WorldType==EWorldType::Game||C.WorldType==EWorldType::PIE)PC=Cast<AForestController>(UGameplayStatics::GetPlayerController(C.World(),0));
        if(!PC||!PC->Duel)return false;auto* D=PC->Duel.Get();
        if(Phase==98){if(Now<Wait)return false;PC->Resume();return true;}
        if(CaptureUntil>0){if(Now<CaptureUntil)return false;Test->TestEqual(TEXT("Feedback capture freezes clock"),D->Clock(),CaptureClock);PC->Resume();CaptureUntil=0;}
        if(Now-Started>100||D->Phase==TEXT("fault"))return Fail(D,FString::Printf(TEXT("Feedback phase %d spend %d clock %lld: %s"),Phase,Spend,D->Clock(),*D->Status));
        if(Phase==0&&Now-Started>3){PC->Resume();PC->ResetView();ViewMode=GEngine->GameViewport->ViewModeIndex;Test->TestTrue(TEXT("Initial scene is not wireframe"),ViewMode!=int32(VMI_Wireframe));Tap(PC,EKeys::F1);Test->TestFalse(TEXT("No history cannot open notes"),D->bShowSummary);Tap(PC,EKeys::F3);Wait=Now+.3;Phase=1;}
        else if(Phase==1&&Now>Wait){Test->TestTrue(TEXT("Free round starts"),D->IsRunning());Tap(PC,EKeys::Tab);Tap(PC,EKeys::F6);Tap(PC,EKeys::F1);Wait=Now+.2;Phase=2;}
        else if(Phase==2&&Now>Wait)
        {
            Test->TestFalse(TEXT("F1 cannot open live notes"),D->bShowSummary);Test->TestEqual(TEXT("Live F1 preserves scene rendering mode"),int32(GEngine->GameViewport->ViewModeIndex),ViewMode);const auto E=D->PublicEnemy();
            if(E){const auto Cast=E->TryGetField(TEXT("cast"));if(Cast&&!Cast->IsNull()){Tap(PC,EKeys::Five);Wait=Now+.2;Phase=3;}}
        }
        else if(Phase==3&&Now>Wait){Tap(PC,EKeys::F6);Tap(PC,EKeys::One);Phase=4;}
        else if(Phase==4&&Has(D,TEXT("damage")))
        {Test->TestTrue(TEXT("Real interrupt authority event"),Has(D,TEXT("interrupted")));Capture(D,TEXT("interrupt-and-counter"));Phase=5;}
        else if(Phase==5){Tap(PC,EKeys::F8);Wait=Now+.2;Phase=6;}
        else if(Phase==6&&Now>Wait)
        {
            Audit(D,TEXT("round-one"));const auto R=Last(D),M=R->GetObjectField(TEXT("metrics"));
            Test->TestEqual(TEXT("First own success"),M->GetNumberField(TEXT("interrupts")),1.);Test->TestTrue(TEXT("First observed damage"),M->GetNumberField(TEXT("damage"))>0);Test->TestEqual(TEXT("First manual stop"),R->GetStringField(TEXT("outcome")),FString(TEXT("stopped")));
            D->HandleKey(EKeys::H);ClickSummary(PC);Test->TestTrue(TEXT("HUD opens notes"),D->bShowSummary);Capture(D,TEXT("one-round-notes"));Phase=7;
        }
        else if(Phase==7)
        {
            Tap(PC,EKeys::F1);Wait=Now+.2;Phase=70;
        }
        else if(Phase==70&&Now>Wait){Test->TestFalse(TEXT("Dispatched F1 closes notes"),D->bShowSummary);Test->TestEqual(TEXT("F1 close preserves rendering mode"),int32(GEngine->GameViewport->ViewModeIndex),ViewMode);ClickBuild(PC,0);Tap(PC,EKeys::F3);Wait=Now+.3;Phase=8;}
        else if(Phase==8&&Now>Wait)
        {Test->TestFalse(TEXT("Start closes notes"),D->bShowSummary);Test->TestEqual(TEXT("Closed notes preserve scene rendering mode"),int32(GEngine->GameViewport->ViewModeIndex),ViewMode);Test->TestEqual(TEXT("Start retains previous result"),D->FeedbackHistory.Count(),1);Tap(PC,EKeys::Tab);Wait=Now+.2;Phase=9;}
        else if(Phase==9&&Now>Wait)
        {
            const TCHAR* Keys[]={TEXT("interrupt"),TEXT("shift"),TEXT("burst"),TEXT("control"),TEXT("fire"),TEXT("frost")};
            const FKey Inputs[]={EKeys::Five,EKeys::E,EKeys::R,EKeys::Four,EKeys::Two,EKeys::One};
            if(Spend<6&&D->SkillBlockReason(Keys[Spend]).IsEmpty()){Tap(PC,Inputs[Spend++]);Wait=Now+.2;}
            if(Spend==6&&D->SkillBlockReason(TEXT("frost"))==TEXT("resource"))
            {Test->TestTrue(TEXT("Actual own resource below attack cost"),D->PublicPlayer()->GetNumberField(TEXT("resource"))<150);Capture(D,TEXT("resource-limited"));Phase=10;}
        }
        else if(Phase==10){Tap(PC,EKeys::F8);Wait=Now+.2;Phase=11;}
        else if(Phase==11&&Now>Wait)
        {
            Audit(D,TEXT("round-two"));Test->TestEqual(TEXT("Two completed rounds"),D->FeedbackHistory.Count(),2);
            const auto R=Last(D),M=R->GetObjectField(TEXT("metrics"));Test->TestEqual(TEXT("Real empty interrupt"),M->GetNumberField(TEXT("emptyInterrupts")),1.);Test->TestEqual(TEXT("Second is STR issued profile"),R->GetObjectField(TEXT("issued"))->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("stats"))->GetNumberField(TEXT("str")),40.);
            Test->TestTrue(TEXT("Different setup explicit"),Parse(D->FeedbackSnapshot())->GetStringField(TEXT("comparison")).StartsWith(TEXT("Different setup")));Tap(PC,EKeys::F1);Wait=Now+.2;Phase=110;
        }
        else if(Phase==110&&Now>Wait){Test->TestTrue(TEXT("F1 dispatched before capturing two notes"),D->bShowSummary);Test->TestEqual(TEXT("F1 notes preserve scene rendering mode"),int32(GEngine->GameViewport->ViewModeIndex),ViewMode);Capture(D,TEXT("two-round-notes"));Phase=12;}
        else if(Phase==12){GEngine->Exec(PC->GetWorld(),TEXT("r.SetRes 1024x768w"));Wait=Now+1;Phase=13;}
        else if(Phase==13&&Now>Wait)
        {
            int32 W,H;PC->GetViewportSize(W,H);Test->TestEqual(TEXT("Second actual width"),W,1024);Test->TestEqual(TEXT("Second actual height"),H,768);
            const double S=FMath::Min(double(W)/1280,double(H)/720);const auto Index=D->Preset;const auto Before=D->FeedbackSnapshot();
            Test->TestTrue(TEXT("Summary blank consumes click"),D->HandleClick(FVector2D(W*.5,H*.5+175*S)));Test->TestEqual(TEXT("Summary blank preserves profile"),D->Preset,Index);Test->TestEqual(TEXT("Summary blank preserves history"),D->FeedbackSnapshot(),Before);Test->TestFalse(TEXT("Summary cannot traverse"),PC->IsClickMoving());
            ClickSummary(PC);Test->TestFalse(TEXT("Scaled close works"),D->bShowSummary);D->HandleKey(EKeys::H);ClickSummary(PC);Test->TestTrue(TEXT("Scaled open works"),D->bShowSummary);Capture(D,TEXT("scaled-notes"));Phase=14;
        }
        else if(Phase==14){Tap(PC,EKeys::F3);Wait=Now+.3;Phase=15;}
        else if(Phase==15&&Now>Wait)
        {Test->TestTrue(TEXT("Replay from notes starts"),D->IsRunning());Test->TestFalse(TEXT("Replay hides notes"),D->bShowSummary);Test->TestEqual(TEXT("Replay not counted until finish"),D->FeedbackHistory.Count(),2);Tap(PC,EKeys::F8);Wait=Now+.2;Phase=16;}
        else if(Phase==16&&Now>Wait)
        {
            Test->TestEqual(TEXT("Third complete evicts oldest only"),D->FeedbackHistory.Count(),2);const auto H=Parse(D->FeedbackSnapshot());Test->TestTrue(TEXT("Same setup still warns actions differ"),H->GetStringField(TEXT("comparison")).StartsWith(TEXT("Same setup")));Frozen=D->FeedbackSnapshot();Tap(PC,EKeys::F12);Tap(PC,EKeys::F1);Wait=Now+.2;Phase=17;
        }
        else if(Phase==17&&Now>Wait){Test->TestFalse(TEXT("Fixed exercise cannot show Free notes"),D->bShowSummary);Tap(PC,EKeys::F3);Wait=Now+.3;Phase=18;}
        else if(Phase==18&&Now>Wait){Tap(PC,EKeys::F8);Wait=Now+.2;Phase=19;}
        else if(Phase==19&&Now>Wait)
        {Test->TestEqual(TEXT("Exercise leaves Free history byte identical"),D->FeedbackSnapshot(),Frozen);FFileHelper::SaveStringToFile(Frozen,*(Output/TEXT("history-after-third.json")));GEngine->Exec(PC->GetWorld(),TEXT("r.SetRes 1280x720w"));return true;}
        return false;
    }
private:
    void Audit(UDuelSceneComponent* D,const TCHAR* Name)
    {
        const auto R=Last(D),M=R->GetObjectField(TEXT("metrics")),Raw=Parse(D->Snapshot());double Paid=0,Restored=0,Damage=0,Interrupts=0,Empty=0;
        for(const auto& V:Raw->GetArrayField(TEXT("events"))){const auto E=V->AsObject();if(E->GetStringField(TEXT("actorId"))!=TEXT("player"))continue;const auto Type=E->GetStringField(TEXT("type"));if(Type==TEXT("cast-launched"))Paid+=D->Skills[E->GetStringField(TEXT("skillId"))]->GetNumberField(TEXT("cost"));if(Type==TEXT("resource-restored"))Restored+=FCString::Atod(*E->GetStringField(TEXT("detail")));if(Type==TEXT("damage"))Damage+=FCString::Atod(*E->GetStringField(TEXT("detail")));if(Type==TEXT("interrupted"))++Interrupts;if(Type==TEXT("interrupt-missed"))++Empty;}
        Test->TestEqual(TEXT("Summary vs raw paid"),M->GetNumberField(TEXT("paid")),Paid);Test->TestEqual(TEXT("Summary vs raw restored"),M->GetNumberField(TEXT("restored")),Restored);Test->TestEqual(TEXT("Visible fixture raw damage"),M->GetNumberField(TEXT("damage")),Damage);Test->TestEqual(TEXT("Raw successful interrupt"),M->GetNumberField(TEXT("interrupts")),Interrupts);Test->TestEqual(TEXT("Raw empty interrupt"),M->GetNumberField(TEXT("emptyInterrupts")),Empty);
        Test->TestEqual(TEXT("Own resource reconciles"),M->GetNumberField(TEXT("resourceStart"))-Paid+Restored,M->GetNumberField(TEXT("resourceEnd")));
        const auto Base=Output/Name;FFileHelper::SaveStringToFile(D->FeedbackSnapshot(),*(Base+TEXT("-summary.json")));FFileHelper::SaveStringToFile(D->Snapshot(),*(Base+TEXT("-core.json")));FFileHelper::SaveStringToFile(D->TrainingTrace(),*(Base+TEXT("-trace.json")));
    }
    bool Has(UDuelSceneComponent* D,const TCHAR* Type){const auto Core=Parse(D->Snapshot());for(const auto& V:Core->GetArrayField(TEXT("events"))){const auto E=V->AsObject();if(E->GetStringField(TEXT("actorId"))==TEXT("player")&&E->GetStringField(TEXT("type"))==Type)return true;}return false;}
    void ClickSummary(AForestController* PC){int32 W,H;PC->GetViewportSize(W,H);const double S=FMath::Min(double(W)/1280,double(H)/720);Test->TestTrue(TEXT("Notes button consumes"),PC->Duel->HandleClick(FVector2D(W*.5+290*S,H*.5-77*S)));}
    void ClickBuild(AForestController* PC,int32 I){int32 W,H;PC->GetViewportSize(W,H);const double S=FMath::Min(double(W)/1280,double(H)/720);Test->TestTrue(TEXT("Build tile consumes"),PC->Duel->HandleClick(FVector2D(W*.5+(-387+I*96)*S,H*.5+52*S)));}
    void Capture(UDuelSceneComponent* D,const TCHAR* Name){D->PC->PauseForFocusLoss();CaptureClock=D->Clock();CaptureUntil=FPlatformTime::Seconds()+.65;const auto Base=Output/Name;FFileHelper::SaveStringToFile(D->FeedbackSnapshot(),*(Base+TEXT("-history.json")));FScreenshotRequest::RequestScreenshot(Base+TEXT(".png"),true,false);}
    bool Fail(UDuelSceneComponent* D,const FString& Why){Test->AddError(Why);Capture(D,TEXT("failure"));Phase=98;Wait=FPlatformTime::Seconds()+1;return false;}
    static TSharedPtr<FJsonObject> Parse(const FString& S){TSharedPtr<FJsonObject> O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
    static TSharedPtr<FJsonObject> Last(UDuelSceneComponent* D){return Parse(D->FeedbackSnapshot())->GetArrayField(TEXT("rounds")).Last()->AsObject();}
    static void Tap(AForestController* PC,FKey K){for(const auto E:{IE_Pressed,IE_Released})PC->InputKey(FInputKeyEventArgs(GEngine->GameViewport->Viewport,INPUTDEVICEID_NONE,K,E,E==IE_Pressed?1.f:0.f,false,FPlatformTime::Cycles64()));}
    FAutomationTestBase* Test;double Started,Wait=0,CaptureUntil=0;int32 Phase=0,Spend=0,ViewMode=0;int64 CaptureClock=0;FString Output,Frozen;
};
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FFeedbackScene,"Runehaven.Scene.Feedback",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FFeedbackScene::RunTest(const FString&){AddCommand(new FFeedbackSceneCommand(this));return true;}
#endif
