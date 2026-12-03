#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "InputCoreTypes.h"
#include "DuelCombat.h"
#include "DuelTraining.h"
#include "DuelExercise.h"
#include "DuelBuilds.h"
#include "DuelFeedback.h"
#include "DuelStatDraft.h"
#include "DuelMagePractice.h"
#include "DuelRoundNotes.h"
#include "FirstRegionProgress.h"
#include "DuelScene.generated.h"

class AForestController;
class AForestCharacter;
class AForestHUD;
class FJsonObject;
class UInputComponent;
class UMaterialInstanceDynamic;
class UMaterialInterface;
class UAudioComponent;
class AStaticMeshActor;

UCLASS(Config=Game,DefaultConfig)
class UDuelSceneSettings : public UObject
{
    GENERATED_BODY()
public:
    UPROPERTY(Config) int32 StepMs=20;
    UPROPERTY(Config) int32 LimitMs=120000;
    UPROPERTY(Config) int32 StallMs=250;
    UPROPERTY(Config) int32 DrillMs=4000;
    UPROPERTY(Config) float VisionCm=3000;
    UPROPERTY(Config) float ShiftCm=400;
    UPROPERTY(Config) FVector PlayerSpawn=FVector(0,-300,100);
    UPROPERTY(Config) FVector EnemySpawn=FVector(0,500,100);
};

namespace DuelSelection
{
    struct FCandidate { FString Id;double Distance=0;bool Alive=false,Visible=false,OnScreen=false; };
    FString Next(const TArray<FCandidate>& Candidates,const FString& Current,double Range);
}

UCLASS()
class UDuelSceneComponent : public UActorComponent
{
    GENERATED_BODY()
public:
    UDuelSceneComponent();
    virtual ~UDuelSceneComponent();
    virtual void BeginPlay() override;
    virtual void TickComponent(float Delta,ELevelTick Tick,FActorComponentTickFunction* Fn) override;
    void BindInput(UInputComponent* Input);
    bool HandleClick(FVector2D Screen); // true means consumed, including blocked HUD actions
    void Draw(AForestHUD& HUD);
    void HandleKey(FKey Key);
    void StartRound();
    void CycleTarget();
    void UseHotkey(const FString& Key);
    void OnPause();
    bool AllowsMovement() const;
    bool IsRunning() const { return Phase==TEXT("running"); }
    FString Phase=TEXT("ready"),Status=TEXT("Choose a class and start training");
    FString PlayerJob=TEXT("magician"),EnemyJob=TEXT("magician"),Selected;
    int32 Preset=3;
    int32 BuildCount() const { return BuildBook?BuildBook->Count():6; }
    bool SelectBuild(int32 Index);
    FString BuildPreviewSnapshot() const;
    bool IsEditingStats() const { return StatDraft.IsValid(); }
    bool HasCustomStats() const { return CustomProfile.IsValid(); }
    bool OpenStatEditor();
    bool OpenGrowthEditor();
    bool IsGrowthApplied() const;
    bool GrowthKey(FKey Key);
    TSharedPtr<const FDuelRuleBook> EditingRules() const;
    bool AdjustStat(int32 Index,int32 Delta);
    bool ApplyStats();
    bool CancelStats();
    bool PinStatsReference();
    bool ClearStatsReference();
    FString StatComparisonSnapshot() const;
    FString StatDraftSnapshot() const { return StatDraft?StatDraft->Profile()->SnapshotJson():FString(); }
    bool bEnemyVisible=false,bAutoAttack=false,bDrill=false;
    EDuelStyle AIStyle=EDuelStyle::Aggressive;
    bool bTactical=false;
    bool bPressureExperiment=false;
    int32 SoundRequests=0,ReceivedInputs=0;
    double FeedbackAge=0;
    FString Feedback;
    UPROPERTY() TObjectPtr<AForestCharacter> Enemy;
    UPROPERTY() TObjectPtr<AForestCharacter> PlayerPet;
    UPROPERTY() TObjectPtr<AForestCharacter> EnemyPet;
    FString Snapshot() const;
    FString RngSnapshot() const;
    FString QueryTrace() const;
    FString TrainingTrace() const;
    FVector2D RuleFacing(const FString& Actor) const;
    int64 Clock() const;
    TSharedPtr<FJsonObject> PublicPlayer() const;
    TSharedPtr<FJsonObject> PublicEnemy() const;
    TArray<TSharedPtr<FJsonObject>> PlayerSkills() const;
    FString SkillLabel(const FString& Key) const;
    double SkillReadyIn(const TSharedPtr<FJsonObject>& Skill) const;
    FString SkillBlockReason(const FString& Key) const;
    FString SkillStatus(const FString& Key) const;
    static FString SkillStatusLabel(const FString& Reason);
    int32 ExerciseMode=0;
    FString ExerciseName() const;
    FString ExerciseHint() const;
    FString ExerciseSnapshot() const{return Exercise.Snapshot();}
    FString FeedbackSnapshot() const{return FeedbackHistory.Snapshot();}
    bool bShowSummary=false;
    bool IsMagePractice() const{return bMagePractice;}
    bool SelectMagePractice(bool Enabled);
    bool SelectMageMixed(int32 Index);
    bool SelectMagePolicy(int32 Index);
    FString MagePracticeSnapshot() const;
    FString NotesSnapshot() const;
    FString FirstRegionSnapshot() const;
private:
    enum class ETrainingPanel { None, Setup, Mage, Exercise, Help };
    ETrainingPanel TrainingPanel = ETrainingPanel::None;
    bool bHudHidden=false;
    int32 VisibilityToolIndex() const;
    void ToggleTrainingPanel(ETrainingPanel Panel);
    friend class FGrowthPauseCommand;
    friend class FSceneTerminalCommand;
    friend class FSceneV2Command;
    friend class FSceneRateCommand;
    friend class FSceneAICommand;
    friend class FTacticalPerfCommand;
    friend class FLongDuelCommand;
    friend class FMageStatusCommand;
    friend class FEscapeValueCommand;
    friend class FExerciseSceneCommand;
    friend class FCounterWindowSceneCommand;
    friend class FBuildSelectionSceneCommand;
    friend class FFeedbackSceneCommand;
    friend class FFeedbackTerminalCommand;
    friend class FCustomStatsSceneCommand;
    friend class FStatComparisonSceneCommand;
    friend class FMageTimingSceneCommand;
    friend class FMageStrategySceneCommand;
    friend class FMagePracticeSceneCommand;
    bool MageSetupUnlocked() const;
    bool bFirstRegion=false,bFirstRegionRewardPending=false;
    bool bFirstRegionRewardSuperseded=false;
    FString FirstRegionJob,FirstRegionOutcome,FirstRegionPath,TrainingPlayerJob;
    TUniquePtr<FFirstRegionProgress> FirstRegionProgress;
    int32 FirstRegionSequence=0,FirstRegionEnemyAttacks=0;
    int64 NextFirstRegionAttack=0;
    bool UsesFiveClassKit() const {return bClassMode||bFirstRegion;}
    void InitFirstRegion();
    void SetFirstRegionMode(bool bEnabled);
    bool FirstRegionKey(FKey Key);
    bool FirstRegionClick(FVector2D Screen,FVector2D Size);
    void DrawFirstRegion(AForestHUD& HUD);
    const FFirstRegionCharacter* FirstRegionCharacter() const;
    bool IssueFirstRegionProfiles(TSharedPtr<const FDuelProfile>& Player,TSharedPtr<const FDuelProfile>& Monster,FString& EnemyCatalog,FString& Error) const;
    void StartFirstRegionEnemy(UMaterialInterface* Pulse);
    void ObserveFirstRegionEnemy(int64 At);
    FVector2D FirstRegionEnemyMovement() const;
    void FinishFirstRegion(const FString& Outcome);
    void SaveFirstRegionReward();
    static const TCHAR* FirstRegionEnemyName();
    bool bMagePractice=false,bShowNotes=false;
    int32 MageMixed=0,MagePolicy=0;
    FString MageSource,PracticeSource,PracticeError;
    TSharedPtr<const FDuelMagePractice> MagePracticeBook;
    FDuelRoundNotes RoundNotes;
    TArray<FString> CompletedNotes;
    void DrawStatEditor(AForestHUD& HUD);
    void DrawMagePractice(AForestHUD& HUD);
    void DrawRoundNotes(AForestHUD& HUD);
    bool StatEditorClick(FVector2D Screen,FVector2D Size);
    TSharedPtr<const FDuelRuleBook> ProfileRules,GrowthRules,ClassRules;
    FString GrowthCatalog,ClassCatalog;
    bool bGrowthDraft=false,bClassMode=false;
    int32 GrowthStat=0,GrowthEnemyLevel=10,GrowthEnemyDraft=10;
    TSharedPtr<const FDuelProfile> CustomProfile;
    TUniquePtr<FDuelStatDraft> StatDraft;
    FDuelStatReference StatReference;
    void TraceGrowth(const FString& Event) const;
    void BeginFeedback(const FString& Rules,const FString& Attack);
    void ObserveFeedback(int32 Index,bool Visible);
    FDuelFeedback RoundFeedback;
    FDuelFeedbackHistory FeedbackHistory;
    void EnsureBuildSelection();
    TSharedPtr<const FDuelBuildBook> BuildBook;
    FString BuildError;
    const FDuelExerciseDefinition* ExerciseDefinition() const;
    void ObserveExercise(int32 Index);
    void CycleExercise();
    TSharedPtr<const FDuelExerciseBook> ExerciseBook;
    FDuelExercise Exercise;
    FString Issue(const FString& Actor,const FString& Key);
    void Refresh();
    void ConsumeEvents();
    void Finish(const FString& Why,const FString& Outcome=TEXT("stopped"));
    TOptional<FVector2D> MoveActor(const FString& Actor,FVector2D Delta,bool Commit);
    TArray<FVector2D> RouteActor(const FString& Actor,FVector2D Goal) const;
    void Tone(float Frequency);
    bool CanSeeEnemy() const;
    bool HasLineOfSight(const AActor* A,const AActor* B) const;
    bool HudClick(FVector2D Screen,FVector2D Size);
    UPROPERTY() TObjectPtr<AForestController> PC;
    UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> EnemyTint;
    UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> PlayerTint;
    UPROPERTY() TObjectPtr<AStaticMeshActor> TrainingPillar;
    TSharedPtr<const FDuelTactics> Tactics;
    TSharedPtr<const FDuelTactics> ClassicTactics,PressureTactics;
    FString ClassicSource,PressureSource;
    TArray<TWeakObjectPtr<UAudioComponent>> ActiveSounds;
    TUniquePtr<FDuelTraining> Session;
    TSharedPtr<FJsonObject> View,PlayerProfile,EnemyProfile;
    TMap<FString,TSharedPtr<FJsonObject>> Skills;
    TArray<TSharedPtr<FJsonObject>> OrderedPlayerSkills;
    double AccumulatorMs=0;
    double LastWallTime=0;
    uint64 ClockReadyFrame=0;
    int64 NextDrill=0;
    int32 EventCursor=0;
    bool bFirstFrame=false;
    float PlayerFlash=0,EnemyFlash=0;
    float PlayerAvoid=0,EnemyAvoid=0;
    bool PlayerParry=false,EnemyParry=false;
    TMap<int32,bool> EventVisibility;
};
