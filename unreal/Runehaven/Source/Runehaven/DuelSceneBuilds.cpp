#include "DuelScene.h"
#include "ForestGame.h"

void UDuelSceneComponent::EnsureBuildSelection()
{
    if(Preset<0||Preset>=BuildCount())
    {Preset=3;Status=TEXT("Build selection unavailable - restored INT focus");}
}
bool UDuelSceneComponent::SelectBuild(int32 Index)
{
    if(!PC||PC->IsPaused()||IsRunning()||ExerciseMode>0||IsEditingStats()||bMagePractice||bClassMode)
    {Status=TEXT("Build locked - finish the round and select Free training");return false;}
    EnsureBuildSelection();
    if(Index<0||Index>=BuildCount()){Status=TEXT("Build unavailable - six focus builds remain available");return false;}
    CustomProfile.Reset();Preset=Index;Status=TEXT("Preset selected - custom stats cleared; F3 to start");return true;
}
FString UDuelSceneComponent::BuildPreviewSnapshot() const
{
    const auto P=CustomProfile?CustomProfile:bClassMode?nullptr:BuildBook?BuildBook->Profile(PlayerJob,Preset):nullptr;
    return P?P->SnapshotJson():FString();
}
