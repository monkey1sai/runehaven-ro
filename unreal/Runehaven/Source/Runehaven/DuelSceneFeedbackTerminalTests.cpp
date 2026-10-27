#include "DuelScene.h"
#include "ForestGame.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/AutomationTest.h"
#include "Serialization/JsonSerializer.h"

// Deterministic scene adapter fixtures, not visible/natural play. Uses unmodified
// issued profiles, legal attacks and the real Tick routing across the time limit.
class FFeedbackTerminalCommand : public IAutomationLatentCommand
{
public:
    explicit FFeedbackTerminalCommand(FAutomationTestBase* In):Test(In),Started(FPlatformTime::Seconds()){}
    bool Update() override
    {
        AForestController* PC=nullptr;for(const auto& C:GEngine->GetWorldContexts())if(C.WorldType==EWorldType::Game||C.WorldType==EWorldType::PIE)PC=Cast<AForestController>(UGameplayStatics::GetPlayerController(C.World(),0));
        if(!PC||!PC->Duel||FPlatformTime::Seconds()-Started<3)return false;
        auto* D=PC->Duel.Get();PC->Resume();FString Error;
        D->StartRound();if(!Test->TestTrue(TEXT("Timeout fixture starts"),D->IsRunning()))return true;
        FDuelAction AtLimit;AtLimit.Key=TEXT("guard");AtLimit.Target=TEXT("player");Test->TestTrue(TEXT("Queue deadline command fixture"),D->Session->Queue(120000,TEXT("player"),AtLimit));
        Test->TestTrue(TEXT("Advance timeout fixture"),D->Session->AdvanceTo(119999,Error));Tick(D);
        Test->TestEqual(TEXT("Actual Tick routes timeout"),Last(D)->GetStringField(TEXT("outcome")),FString(TEXT("timeout")));
        Test->TestEqual(TEXT("Queued command at limit is not executed"),D->Session->Core().EventCount(),0);
        for(const bool OwnVictory:{false,true})
        {
            D->PlayerJob=OwnVictory?TEXT("swordsman"):TEXT("magician");D->EnemyJob=OwnVictory?TEXT("magician"):TEXT("swordsman");D->Preset=OwnVictory?0:3;D->StartRound();
            if(!Test->TestTrue(TEXT("Deadline death fixture starts"),D->IsRunning()))return true;
            PC->GetPawn()->SetActorLocation(FVector(0,-300,92));D->Enemy->SetActorLocation(FVector(0,-100,92));
            auto Mirror=Make(D,false,Error);if(!Test->TestTrue(TEXT("Issued mirror"),bool(Mirror)))return true;
            const FString Actor=OwnVictory?TEXT("player"):TEXT("enemy"),Target=OwnVictory?TEXT("enemy"):TEXT("player");
            FDuelAction A;A.Key=TEXT("basic");A.Target=Target;const int64 Interval=Mirror->Skill(Actor,TEXT("basic"))->GetNumberField(TEXT("cooldownMs"));int32 Count=0;
            for(;Count<40&&!Mirror->Ended();++Count){Mirror->AdvanceTo(Count*Interval,Error);Mirror->Execute(Actor,A);}
            if(!Test->TestTrue(TEXT("Legal basic sequence reaches death"),Mirror->Ended()&&Count>0))return true;
            for(int32 I=0;I<Count;++I)Test->TestTrue(TEXT("Queue legal pre-limit sequence"),D->Session->Queue(119999-(Count-1-I)*Interval,Actor,A));
            Test->TestTrue(TEXT("Advance before final hit"),D->Session->AdvanceTo(119998,Error));Test->TestFalse(TEXT("No premature terminal"),D->Session->Ended());Tick(D);
            const auto R=Last(D);Test->TestEqual(TEXT("Earlier lethal is not replaced by timeout"),R->GetStringField(TEXT("outcome")),FString(OwnVictory?TEXT("victory"):TEXT("defeated")));Test->TestEqual(TEXT("Exact last legal lethal time"),R->GetNumberField(TEXT("durationMs")),119999.);
            const auto Raw=Parse(D->Snapshot());bool FinalHit=false;for(const auto& V:Raw->GetArrayField(TEXT("events"))){const auto E=V->AsObject();if(E->GetStringField(TEXT("type"))==TEXT("damage")&&E->GetNumberField(TEXT("at"))==119999)FinalHit=true;}Test->TestTrue(TEXT("Actual last damage timestamp"),FinalHit);
            if(OwnVictory)Test->TestTrue(TEXT("Last damage batch observed before completion"),R->GetObjectField(TEXT("metrics"))->GetNumberField(TEXT("damage"))>0);
            Test->TestEqual(TEXT("Limit terminal recorded only once"),D->FeedbackHistory.Count(),2);
        }
        const FString Frozen=D->FeedbackSnapshot();D->StartRound();D->Session=Make(D,true,Error);if(!Test->TestTrue(TEXT("Fault fixture created"),bool(D->Session)))return true;
        FDuelAction Move;Move.Type=TEXT("move");Move.Direction={1,0};D->Session->Queue(20,TEXT("player"),Move);Test->TestFalse(TEXT("Real invalid geometry faults training"),D->Session->AdvanceTo(20,Error));D->Refresh();
        Test->TestEqual(TEXT("Fault phase preserved"),D->Phase,FString(TEXT("fault")));Test->TestEqual(TEXT("Fault never appends completed history"),D->FeedbackSnapshot(),Frozen);PC->Resume();return true;
    }
private:
    static void Tick(UDuelSceneComponent* D){D->AccumulatorMs=0;D->bFirstFrame=false;D->ClockReadyFrame=0;D->LastWallTime=FPlatformTime::Seconds();D->TickComponent(.02f,LEVELTICK_All,nullptr);}
    static TSharedPtr<FJsonObject> Parse(const FString& S){TSharedPtr<FJsonObject> O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
    static FString Encode(const TSharedPtr<FJsonObject>& O){FString S;FJsonSerializer::Serialize(O.ToSharedRef(),TJsonWriterFactory<>::Create(&S));return S;}
    static TSharedPtr<FJsonObject> Last(UDuelSceneComponent* D){return Parse(D->FeedbackSnapshot())->GetArrayField(TEXT("rounds")).Last()->AsObject();}
    static TUniquePtr<FDuelTraining> Make(UDuelSceneComponent* D,bool Fault,FString& Error)
    {
        const auto* Rules=LoadObject<UDuelRulesDataAsset>(nullptr,TEXT("/Game/Rules/DA_DuelRules2A.DA_DuelRules2A"));const auto* Attack=LoadObject<UDuelAttackDataAsset>(nullptr,TEXT("/Game/Rules/DA_DuelAttackV2.DA_DuelAttackV2"));const auto Book=FDuelRuleBook::Load(Rules->CatalogJson,Error);
        auto Issue=[&](const TSharedPtr<FJsonObject>& P,const FString& Id){const auto Profile=P->GetObjectField(TEXT("profile"));auto Input=MakeShared<FJsonObject>();Input->SetStringField(TEXT("job"),Profile->GetStringField(TEXT("job")));Input->SetObjectField(TEXT("stats"),Profile->GetObjectField(TEXT("stats")));return Book->CreateProfile(Encode(Input),Id,Error);};
        FDuelArena G;G.Position=[](const FString& A){return A==TEXT("player")?FVector2D(0,-300):FVector2D(0,-100);};G.LineOfSight=[](const FString&,const FString&){return true;};G.Move=[Fault](const FString&,FVector2D,bool)->TOptional<FVector2D>{return Fault?TOptional<FVector2D>():TOptional<FVector2D>(FVector2D::ZeroVector);};
        return FDuelTraining::Create(Rules->CatalogJson,Attack->AttackJson,Issue(D->PlayerProfile,TEXT("player")),Issue(D->EnemyProfile,TEXT("enemy")),MoveTemp(G),Error);
    }
    FAutomationTestBase* Test;double Started;
};
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FFeedbackTerminals,"Runehaven.Feedback.SceneTerminals",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FFeedbackTerminals::RunTest(const FString&){AddCommand(new FFeedbackTerminalCommand(this));return true;}
#endif
