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

// Engine input / actual product HUD handlers. Only fixed attack placement and
// optional-data failure injection use internals; HP, resource and CDs are untouched.
class FCustomStatsSceneCommand : public IAutomationLatentCommand
{
public:
    explicit FCustomStatsSceneCommand(FAutomationTestBase* In):Test(In),Started(FPlatformTime::Seconds())
    {FParse::Value(FCommandLine::Get(),TEXT("ReportExportPath="),Output);IFileManager::Get().MakeDirectory(*Output,true);}
    bool Update()override
    {
        const double Now=FPlatformTime::Seconds();AForestController* PC=nullptr;
        for(const auto& C:GEngine->GetWorldContexts())if(C.WorldType==EWorldType::Game||C.WorldType==EWorldType::PIE)PC=Cast<AForestController>(UGameplayStatics::GetPlayerController(C.World(),0));
        if(!PC||!PC->Duel)return false;auto* D=PC->Duel.Get();
        if(Phase==98){if(Now<Wait)return false;PC->Resume();return true;}
        if(CaptureUntil>0){if(Now<CaptureUntil)return false;Test->TestEqual(TEXT("Capture freezes combat clock"),D->Clock(),CaptureClock);PC->Resume();CaptureUntil=0;}
        if(Now-Started>180||D->Phase==TEXT("fault"))return Fail(D,FString::Printf(TEXT("Custom phase %d attack %d: %s"),Phase,Attack,*D->Status));
        if(Now<Wait)return false;
        switch(Phase)
        {
        case 0:
            if(Now-Started<3)return false;PC->Resume();PC->ResetView();D->HandleKey(EKeys::H);ViewMode=GEngine->GameViewport->ViewModeIndex;Tap(PC,EKeys::F4);Next(1);break;
        case 1:
            Test->TestEqual(TEXT("Sword selected via F4"),D->PlayerJob,FString(TEXT("swordsman")));ClickBuild(PC,3);Seed=D->BuildPreviewSnapshot();Tap(PC,EKeys::C);Next(2);break;
        case 2:
            if(!Test->TestTrue(TEXT("Dispatched C opens editor"),D->IsEditingStats()))return Fail(D,TEXT("C editor not opened"));
            Step(PC,0,1);Step(PC,0,1);Full=D->StatDraftSnapshot();Test->TestEqual(TEXT("Full live ledger139"),Parse(Full)->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("ledger"))->GetNumberField(TEXT("spent")),139.);
            Step(PC,0,1);Step(PC,3,1);Test->TestEqual(TEXT("Overbudget HUD clicks preserve draft"),D->StatDraftSnapshot(),Full);Test->TestEqual(TEXT("Draft does not affect applied preview"),D->BuildPreviewSnapshot(),Seed);Capture(D,TEXT("budget-rejected"));Phase=3;break;
        case 3:Tap(PC,EKeys::C);Next(4);break;
        case 4:
            Test->TestFalse(TEXT("C cancels draft"),D->IsEditingStats());Test->TestFalse(TEXT("Seed cancel never applies custom"),D->HasCustomStats());Test->TestEqual(TEXT("Seed cancel preserves preview"),D->BuildPreviewSnapshot(),Seed);
            ClickBuild(PC,6);Open(PC);Next(5);break;
        case 5:
            if(!D->IsEditingStats())return Fail(D,TEXT("HUD editor not opened"));
            ExerciseRows(PC);Step(PC,0,-1);Step(PC,1,-1);Step(PC,2,1);Step(PC,3,1);Step(PC,4,-1);Step(PC,5,1);DraftA=D->StatDraftSnapshot();
            Test->TestEqual(TEXT("Six edits spent132"),Parse(DraftA)->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("ledger"))->GetNumberField(TEXT("spent")),132.);
            for(const auto K:{EKeys::F3,EKeys::F4,EKeys::F5,EKeys::F7,EKeys::F9,EKeys::F11,EKeys::F12,EKeys::F1})Tap(PC,K);
            D->StartRound();Test->TestFalse(TEXT("Direct preset API locked"),D->SelectBuild(0));D->CycleExercise();Tap(PC,EKeys::Escape);Next(6);break;
        case 6:
            Test->TestTrue(TEXT("Esc pauses editor"),PC->IsPaused());Test->TestFalse(TEXT("Paused Adjust refused"),D->AdjustStat(0,1));Test->TestFalse(TEXT("Paused Apply refused"),D->ApplyStats());Test->TestFalse(TEXT("Paused Cancel refused"),D->CancelStats());
            Test->TestEqual(TEXT("All lock paths preserve draft"),D->StatDraftSnapshot(),DraftA);Test->TestEqual(TEXT("Modal class locked"),D->PlayerJob,FString(TEXT("swordsman")));Test->TestEqual(TEXT("Modal exercise locked"),D->ExerciseMode,0);Test->TestFalse(TEXT("Modal never started round"),D->IsRunning());Tap(PC,EKeys::Enter);Next(7);break;
        case 7:
            Test->TestFalse(TEXT("Enter resumes"),PC->IsPaused());Test->TestEqual(TEXT("C preserved viewmode"),int32(GEngine->GameViewport->ViewModeIndex),ViewMode);Capture(D,TEXT("sword-editor-1280"));Phase=8;break;
        case 8:Apply(PC);Test->TestEqual(TEXT("Apply exact draft"),D->BuildPreviewSnapshot(),DraftA);Open(PC);Step(PC,5,1);Cancel(PC);Test->TestEqual(TEXT("Existing custom cancel exact"),D->BuildPreviewSnapshot(),DraftA);GEngine->Exec(PC->GetWorld(),TEXT("r.SetRes 1024x768w"));Next(9,1);break;
        case 9:
            {int32 W,H;PC->GetViewportSize(W,H);Test->TestEqual(TEXT("Actual width1024"),W,1024);Test->TestEqual(TEXT("Actual height768"),H,768);}Open(PC);ExerciseRows(PC);
            for(const auto O:{FVector2D(0,0),FVector2D(900,466),FVector2D(440,440),FVector2D(-80,-120),FVector2D(700,0)})Click(PC,O.X,O.Y);
            Test->TestEqual(TEXT("Scaled blank/edges preserve draft"),D->StatDraftSnapshot(),DraftA);Test->TestFalse(TEXT("Modal world clicks cannot traverse"),PC->IsClickMoving());Origin=PC->GetPawn()->GetActorLocation();Key(PC,EKeys::W,IE_Pressed);Next(10,.3);break;
        case 10:
            Key(PC,EKeys::W,IE_Released);Test->TestTrue(TEXT("WASD blocked while editing"),FVector::Dist2D(Origin,PC->GetPawn()->GetActorLocation())<.1);Capture(D,TEXT("sword-editor-1024"));Phase=11;break;
        case 11:
            Apply(PC);Open(PC);Step(PC,5,1);Cancel(PC);Test->TestEqual(TEXT("Scaled Apply and Cancel preserve applied"),D->BuildPreviewSnapshot(),DraftA);GEngine->Exec(PC->GetWorld(),TEXT("r.SetRes 1280x720w"));Next(14,1);break;
        case 14:Before=D->BuildPreviewSnapshot();Tap(PC,EKeys::F3);Next(15,.3);break;
        case 15:
            if(!D->IsRunning())return Fail(D,TEXT("Custom round did not start"));Test->TestTrue(TEXT("Custom remains active"),D->HasCustomStats());Test->TestEqual(TEXT("Complete preview equals actual issued"),Encode(D->PlayerProfile),Before);
            Tap(PC,EKeys::C);Test->TestFalse(TEXT("Live direct editor refused"),D->OpenStatEditor());Test->TestFalse(TEXT("Live adjustment refused"),D->AdjustStat(0,1));
            PC->GetPawn()->SetActorLocation(FVector(0,-300,92));D->Enemy->SetActorLocation(FVector(0,-100,92));Tap(PC,EKeys::Tab);Next(16,.2);break;
        case 16:
            Test->TestFalse(TEXT("Live C cannot open"),D->IsEditingStats());Test->TestEqual(TEXT("Legal selected enemy"),D->Selected,FString(TEXT("enemy")));Resource=D->PublicPlayer()->GetNumberField(TEXT("resource"));Tap(PC,EKeys::One);Next(17,.1);break;
        case 17:
            if(BindAttack(D)){Capture(D,*FString::Printf(TEXT("attack-%d"),Attack));Phase=18;}break;
        case 18:Tap(PC,EKeys::F8);Next(19);break;
        case 19:
            {
                const auto H=Parse(D->FeedbackSnapshot()),Last=H->GetArrayField(TEXT("rounds")).Last()->AsObject();
                Test->TestEqual(TEXT("Notes label custom"),Last->GetObjectField(TEXT("context"))->GetStringField(TEXT("build")),FString(TEXT("custom")));Test->TestEqual(TEXT("Notes frozen issued exact"),Encode(Last->GetObjectField(TEXT("issued"))),Before);Save(D->FeedbackSnapshot(),*FString::Printf(TEXT("attack-%d-summary.json"),Attack));
                if(Attack==1||Attack==3)
                {
                    Test->TestTrue(TEXT("One changed stat compares different"),H->GetStringField(TEXT("comparison")).StartsWith(TEXT("Different setup")));
                    const auto Previous=H->GetArrayField(TEXT("rounds"))[0]->AsObject()->GetObjectField(TEXT("issued"))->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("stats")),Current=Last->GetObjectField(TEXT("issued"))->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("stats"));int32 Changes=0;
                    for(const auto* N:{TEXT("str"),TEXT("agi"),TEXT("vit"),TEXT("int"),TEXT("dex"),TEXT("luk")})Changes+=Previous->GetNumberField(N)!=Current->GetNumberField(N);Test->TestEqual(TEXT("Exactly one base stat differs"),Changes,1);
                }
                History=D->FeedbackSnapshot();
                if(Attack==0){Tap(PC,EKeys::F3);Next(30,.3);}
                else if(Attack==1){Tap(PC,EKeys::F4);Next(40);}
                else if(Attack==2){D->HandleKey(EKeys::H);Open(PC);Step(PC,3,-1);Apply(PC);++Attack;Next(14);}
                else{D->HandleKey(EKeys::H);ClickBuild(PC,3);Test->TestFalse(TEXT("Preset clears custom"),D->HasCustomStats());Test->TestEqual(TEXT("Preset does not mutate notes"),D->FeedbackSnapshot(),History);Next(50);}
            }break;
        case 30:
            Test->TestTrue(TEXT("Same custom replay starts"),D->IsRunning());Test->TestEqual(TEXT("Replay exact custom"),Encode(D->PlayerProfile),Before);Tap(PC,EKeys::F8);Next(31);break;
        case 31:
            Test->TestTrue(TEXT("Same custom equality"),Parse(D->FeedbackSnapshot())->GetStringField(TEXT("comparison")).StartsWith(TEXT("Same setup")));Save(D->FeedbackSnapshot(),TEXT("same-custom-summary.json"));History=D->FeedbackSnapshot();D->HandleKey(EKeys::H);Open(PC);Step(PC,0,1);Test->TestEqual(TEXT("Draft leaves notes immutable"),D->FeedbackSnapshot(),History);Cancel(PC);Test->TestEqual(TEXT("Cancel leaves custom immutable"),D->BuildPreviewSnapshot(),Before);Open(PC);Step(PC,0,1);Apply(PC);Test->TestEqual(TEXT("Apply leaves notes immutable"),D->FeedbackSnapshot(),History);++Attack;Next(14);break;
        case 40:
            Test->TestFalse(TEXT("Class change clears custom"),D->HasCustomStats());Test->TestEqual(TEXT("Mage chosen"),D->PlayerJob,FString(TEXT("magician")));ClickBuild(PC,7);Open(PC);Step(PC,2,-1);Step(PC,3,1);Step(PC,1,1);Capture(D,TEXT("mage-editor"));Phase=41;break;
        case 41:Apply(PC);++Attack;Next(14);break;
        case 50:
            {
                const auto Rules=D->ProfileRules;D->ProfileRules.Reset();Test->TestFalse(TEXT("No rules cannot edit"),D->OpenStatEditor());D->ProfileRules=Rules;
                const auto Builds=D->BuildBook;D->BuildBook.Reset();Test->TestFalse(TEXT("No seed cannot edit"),D->OpenStatEditor());D->BuildBook=Builds;
                Open(PC);Apply(PC);Test->TestTrue(TEXT("Custom before exercise"),D->HasCustomStats());Tap(PC,EKeys::F12);Next(51);
            }break;
        case 51:
            Test->TestEqual(TEXT("Fixed exercise selected"),D->ExerciseMode,1);Test->TestFalse(TEXT("Exercise clears custom"),D->HasCustomStats());Test->TestFalse(TEXT("Fixed editor refused"),D->OpenStatEditor());Tap(PC,EKeys::C);Tap(PC,EKeys::F3);Next(52,.3);break;
        case 52:
            Test->TestTrue(TEXT("Fixed round starts"),D->IsRunning());Test->TestEqual(TEXT("Fixed INT40 still issued"),D->PlayerProfile->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("stats"))->GetNumberField(TEXT("int")),40.);Test->TestFalse(TEXT("No fixed draft"),D->IsEditingStats());Capture(D,TEXT("fixed-locked"));Phase=53;break;
        case 53:Tap(PC,EKeys::F8);Next(54);break;
        case 54:
            Test->TestEqual(TEXT("Four custom attacks"),Attack,3);Test->TestEqual(TEXT("Fixed exercise preserves Free history"),D->FeedbackSnapshot(),History);Test->TestEqual(TEXT("C did not change renderer"),int32(GEngine->GameViewport->ViewModeIndex),ViewMode);return true;
        }
        return false;
    }
private:
    void Next(int32 P,double Delay=.15){Phase=P;Wait=FPlatformTime::Seconds()+Delay;}
    void Click(AForestController* PC,double X,double Y){int32 W,H;PC->GetViewportSize(W,H);const double S=FMath::Min(double(W)/1280,double(H)/720);Test->TestTrue(TEXT("Modal HUD consumes click"),PC->Duel->HandleClick(FVector2D(W*.5+(-450+X)*S,H*.5+(-180+Y)*S)));}
    void Step(AForestController* PC,int32 I,int32 Delta){Click(PC,Delta<0?201:253,125+I*40);}
    void Apply(AForestController* PC){Click(PC,100,418);}
    void Cancel(AForestController* PC){Click(PC,300,418);}
    void Open(AForestController* PC){int32 W,H;PC->GetViewportSize(W,H);const double S=FMath::Min(double(W)/1280,double(H)/720);Test->TestTrue(TEXT("Ready Custom button consumes"),PC->Duel->HandleClick(FVector2D(W*.5+290*S,H*.5-41*S)));}
    void ClickBuild(AForestController* PC,int32 I){int32 W,H;PC->GetViewportSize(W,H);const double S=FMath::Min(double(W)/1280,double(H)/720);PC->Duel->HandleClick(FVector2D(W*.5+(-387+I*96)*S,H*.5+52*S));}
    void ExerciseRows(AForestController* PC){const auto BeforeRows=PC->Duel->StatDraftSnapshot();for(int32 I=0;I<6;++I){const TCHAR* Names[]={TEXT("str"),TEXT("agi"),TEXT("vit"),TEXT("int"),TEXT("dex"),TEXT("luk")};const double N=Parse(PC->Duel->StatDraftSnapshot())->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("stats"))->GetNumberField(Names[I]);const int32 First=N>1?-1:1;Step(PC,I,First);Step(PC,I,-First);}Test->TestEqual(TEXT("Six pairs reverse exactly"),PC->Duel->StatDraftSnapshot(),BeforeRows);}
    bool BindAttack(UDuelSceneComponent* D)
    {
        const auto Core=Parse(D->Snapshot()),Skill=D->Session->Skill(TEXT("player"),Attack<2?TEXT("break"):TEXT("frost"));const auto& Events=Core->GetArrayField(TEXT("events"));int32 Start=-1,Launch=-1,Hit=-1;
        for(int32 I=0;I<Events.Num();++I){const auto E=Events[I]->AsObject();FString Id;if(E->GetStringField(TEXT("actorId"))!=TEXT("player")||!E->TryGetStringField(TEXT("skillId"),Id)||Id!=Skill->GetStringField(TEXT("id")))continue;const auto T=E->GetStringField(TEXT("type"));if(T==TEXT("cast-started"))Start=I;if(T==TEXT("cast-launched"))Launch=I;if(T==TEXT("damage")&&FCString::Atod(*E->GetStringField(TEXT("detail")))>0)Hit=I;}
        if(Start<0||Launch<0||Hit<0)return false;
        Test->TestEqual(TEXT("Actual cost exact issued"),Resource-D->PublicPlayer()->GetNumberField(TEXT("resource")),Skill->GetNumberField(TEXT("cost")));Test->TestEqual(TEXT("Actual cast exact issued"),Events[Launch]->AsObject()->GetNumberField(TEXT("at"))-Events[Start]->AsObject()->GetNumberField(TEXT("at")),Skill->GetNumberField(TEXT("castMs")));
        auto B=MakeShared<FJsonObject>();B->SetObjectField(TEXT("issued"),D->PlayerProfile);B->SetObjectField(TEXT("skill"),Skill);B->SetNumberField(TEXT("startIndex"),Start);B->SetNumberField(TEXT("launchIndex"),Launch);B->SetNumberField(TEXT("damageIndex"),Hit);B->SetNumberField(TEXT("resourceBefore"),Resource);B->SetNumberField(TEXT("resourceAfter"),D->PublicPlayer()->GetNumberField(TEXT("resource")));Save(Encode(B),*FString::Printf(TEXT("attack-%d-binding.json"),Attack));return true;
    }
    void Save(const FString& S,const TCHAR* N){FFileHelper::SaveStringToFile(S,*(Output/N));}
    void Capture(UDuelSceneComponent* D,const TCHAR* Name){D->PC->PauseForFocusLoss();CaptureClock=D->Clock();CaptureUntil=FPlatformTime::Seconds()+.65;const auto B=Output/Name;if(D->IsRunning()){Save(D->Snapshot(),*(FString(Name)+TEXT("-core.json")));Save(D->TrainingTrace(),*(FString(Name)+TEXT("-trace.json")));}Save(D->BuildPreviewSnapshot(),*(FString(Name)+TEXT("-preview.json")));Save(D->StatDraftSnapshot(),*(FString(Name)+TEXT("-draft.json")));FScreenshotRequest::RequestScreenshot(B+TEXT(".png"),true,false);}
    bool Fail(UDuelSceneComponent* D,const FString& S){Test->AddError(S);Capture(D,TEXT("failure"));Next(98,1);return false;}
    static TSharedPtr<FJsonObject> Parse(const FString& S){TSharedPtr<FJsonObject> O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
    static FString Encode(const TSharedPtr<FJsonObject>& O){FString S;FJsonSerializer::Serialize(O.ToSharedRef(),TJsonWriterFactory<>::Create(&S));return S;}
    static void Key(AForestController* PC,FKey K,EInputEvent E){PC->InputKey(FInputKeyEventArgs(GEngine->GameViewport->Viewport,INPUTDEVICEID_NONE,K,E,E==IE_Pressed?1.f:0.f,false,FPlatformTime::Cycles64()));}
    static void Tap(AForestController* PC,FKey K){Key(PC,K,IE_Pressed);Key(PC,K,IE_Released);}
    FAutomationTestBase* Test;double Started,Wait=0,CaptureUntil=0,Resource=0;int32 Phase=0,Attack=0,ViewMode=0;int64 CaptureClock=0;FVector Origin;FString Output,Seed,Full,DraftA,Before,History;
};
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCustomStatsScene,"Runehaven.Scene.CustomStats",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FCustomStatsScene::RunTest(const FString&){AddCommand(new FCustomStatsSceneCommand(this));return true;}
#endif
