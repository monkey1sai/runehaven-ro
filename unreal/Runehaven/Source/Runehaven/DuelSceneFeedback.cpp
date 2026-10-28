#include "DuelScene.h"
#include "ForestGame.h"
#include "Dom/JsonObject.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"

namespace SceneFeedback
{
FString Encode(const TSharedPtr<FJsonObject>& O){FString S;FJsonSerializer::Serialize(O.ToSharedRef(),TJsonWriterFactory<>::Create(&S));return S;}
TSharedPtr<FJsonObject> Parse(const FString& S){TSharedPtr<FJsonObject> O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
}
void UDuelSceneComponent::BeginFeedback(const FString& Rules,const FString& Attack)
{
    RoundFeedback=FDuelFeedback();RoundNotes=FDuelRoundNotes();if(ExerciseMode!=0)return;
    const auto* S=GetDefault<UDuelSceneSettings>();auto C=MakeShared<FJsonObject>();
    C->SetStringField(TEXT("playerJob"),PlayerJob);C->SetStringField(TEXT("enemyJob"),EnemyJob);C->SetStringField(TEXT("style"),FDuelTactics::Name(AIStyle));
    const TCHAR* Focus[]={TEXT("STR"),TEXT("AGI"),TEXT("VIT"),TEXT("INT"),TEXT("DEX"),TEXT("LUK")};
    C->SetStringField(TEXT("build"),CustomProfile?FString(TEXT("custom")):BuildBook?BuildBook->Get(Preset)->Id:FString(TEXT("legacy-"))+Focus[FMath::Clamp(Preset,0,5)]);
    if(bMagePractice){C->SetStringField(TEXT("mode"),TEXT("mage-duel"));C->SetStringField(TEXT("mageStrategy"),FDuelMagePractice::StrategyId(MagePolicy));C->SetStringField(TEXT("mixed"),MageMixed==0?TEXT("custom-a"):TEXT("custom-b"));C->SetStringField(TEXT("enemyBuild"),TEXT("INT40"));}
    if(IsGrowthApplied())
    {
        const auto P=PlayerProfile->GetObjectField(TEXT("profile"));
        C->SetStringField(TEXT("mode"),bClassMode?TEXT("classes-v1"):TEXT("growth-study"));C->SetStringField(TEXT("sourceDigest"),P->GetStringField(TEXT("sourceDigest")));if(bClassMode)C->SetStringField(TEXT("enemySourceDigest"),EnemyProfile->GetObjectField(TEXT("profile"))->GetStringField(TEXT("sourceDigest")));
        C->SetNumberField(TEXT("playerBaseLevel"),P->GetNumberField(TEXT("baseLevel")));C->SetNumberField(TEXT("enemyBaseLevel"),GrowthEnemyLevel);C->SetNumberField(TEXT("jobLevel"),10);
        C->SetStringField(TEXT("enemyBuild"),TEXT("focus25"));C->SetNumberField(TEXT("enemySpent"),66);
    }
    C->SetStringField(TEXT("rules"),SceneFeedback::Parse(Rules)->GetStringField(TEXT("version")));C->SetStringField(TEXT("attack"),SceneFeedback::Parse(Attack)->GetStringField(TEXT("version")));C->SetStringField(TEXT("policy"),Tactics->Version());
    C->SetNumberField(TEXT("seed"),1);C->SetNumberField(TEXT("limitMs"),S->LimitMs);C->SetNumberField(TEXT("stepMs"),S->StepMs);C->SetNumberField(TEXT("stallMs"),S->StallMs);C->SetNumberField(TEXT("visionCm"),S->VisionCm);C->SetNumberField(TEXT("shiftCm"),S->ShiftCm);C->SetNumberField(TEXT("drillMs"),S->DrillMs);
    C->SetStringField(TEXT("map"),GetWorld()->GetMapName());C->SetStringField(TEXT("playerSpawn"),S->PlayerSpawn.ToString());C->SetStringField(TEXT("enemySpawn"),S->EnemySpawn.ToString());C->SetStringField(TEXT("pillar"),TrainingPillar->GetActorTransform().ToString());
    // Free spawns may legally adjust around the previous pawn pose. Compare the
    // actual starting positions as well as the configured spawn request.
    for(const FString Id:{TEXT("player"),TEXT("enemy")})
    {const auto V=Id==TEXT("player")?PC->GetPawn()->GetActorLocation():Enemy->GetActorLocation();auto P=MakeShared<FJsonObject>();P->SetNumberField(TEXT("x"),V.X);P->SetNumberField(TEXT("y"),V.Y);P->SetNumberField(TEXT("z"),V.Z);C->SetObjectField(Id+TEXT("ActualSpawn"),P);}
    // Exact frozen content is only a private equality key, never opponent telemetry.
    RoundFeedback.Begin(SceneFeedback::Encode(C),SceneFeedback::Encode(PlayerProfile),Rules+TEXT("\n")+Attack+TEXT("\n")+(bPressureExperiment?PressureSource:ClassicSource)+(bMagePractice?TEXT("\n")+MageSource+TEXT("\n")+PracticeSource:FString()),Session->Actor(TEXT("player"))->GetNumberField(TEXT("resource")));
    RoundNotes.Begin(SceneFeedback::Encode(C),SceneFeedback::Encode(PlayerProfile));
}
void UDuelSceneComponent::ObserveFeedback(int32 Index,bool Visible)
{
    if(!RoundFeedback.Active()||!Session)return;
    FString Error;TArray<TSharedPtr<FJsonValue>> Events;
    TSharedPtr<FJsonObject> E;
    if(FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Session->Core().EventsSince(Index,Error)),Events)&&Events.Num()==1)E=Events[0]->AsObject();
    else {RoundFeedback.Invalidate();RoundNotes.Invalidate();}
    RoundFeedback.Observe(Index,Clock(),FDuelFeedback::PublicEvent(E,Visible),Session->Actor(TEXT("player"))->GetNumberField(TEXT("resource")));
    RoundNotes.Observe(Index,Clock(),FDuelRoundNotes::PublicEvent(E,Visible));
}
