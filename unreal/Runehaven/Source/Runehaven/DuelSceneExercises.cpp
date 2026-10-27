#include "DuelScene.h"
#include "ForestGame.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonSerializer.h"

const FDuelExerciseDefinition* UDuelSceneComponent::ExerciseDefinition() const
{return ExerciseBook&&ExerciseMode>0&&ExerciseBook->Exercises.IsValidIndex(ExerciseMode-1)?&ExerciseBook->Exercises[ExerciseMode-1]:nullptr;}
FString UDuelSceneComponent::ExerciseName() const
{const auto* D=ExerciseDefinition();return D?D->Title:ExerciseMode?TEXT("Unavailable"):TEXT("Free training");}
FString UDuelSceneComponent::ExerciseHint() const
{if(Exercise.Active())return Exercise.Reason();const auto* D=ExerciseDefinition();return D?D->Hint:FString(TEXT("F12 / click here: choose a fixed exercise before starting"));}
void UDuelSceneComponent::CycleExercise()
{
    if(bMagePractice||IsRunning()||IsEditingStats()||!PC||PC->IsPaused()){Status=TEXT("Leave mage duel and finish the round or stat draft before changing exercise");return;}
    if(!ExerciseBook){ExerciseMode=0;Status=TEXT("Exercise data unavailable; Free training remains available");return;}
    ExerciseMode=(ExerciseMode+1)%4;Exercise=FDuelExercise();bShowSummary=false;
    if(const auto* D=ExerciseDefinition()){CustomProfile.Reset();StatReference.Clear();PlayerJob=TEXT("magician");EnemyJob=D->EnemyJob;Preset=3;}
    Status=ExerciseName()+TEXT(" selected - ")+(ExerciseMode?TEXT("custom stats cleared; "):TEXT(""))+TEXT("F3 to start");
}
void UDuelSceneComponent::ObserveExercise(int32 Index)
{
    if(!Exercise.Active()||Exercise.Finished()||!Session||!PC||!PC->GetPawn()||!Enemy)return;
    FString Error;TArray<TSharedPtr<FJsonValue>> Events;
    if(!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Session->Core().EventsSince(Index,Error)),Events)||Events.Num()!=1)return;
    const auto Position=FVector2D(PC->GetPawn()->GetActorLocation());TOptional<FVector2D> Visible;
    if(CanSeeEnemy())Visible=FVector2D(Enemy->GetActorLocation());
    // This callback only observes. Shift launch precedes movement; CommandResult verifies its actual destination.
    Exercise.Event(Events[0]->AsObject(),Index,Position,Visible,HasLineOfSight(PC->GetPawn(),Enemy));
}
