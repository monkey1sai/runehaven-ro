#include "DuelScene.h"
#include "RunehavenHudLanguage.h"
#include "DuelCombat.h"
#include "DuelRules.h"
#include "FirstRegionProgress.h"
#include "ForestGame.h"
#include "Components/CapsuleComponent.h"
#include "Components/AudioComponent.h"
#include "Components/InputComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/World.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/StaticMesh.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "Kismet/GameplayStatics.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/ScopeExit.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "NavigationSystem.h"
#include "NavigationPath.h"
#include "NavMesh/RecastNavMesh.h"
#include "NavMesh/NavMeshPath.h"
#include "Serialization/JsonSerializer.h"
#include "Sound/SoundWaveProcedural.h"
#include "TimerManager.h"
#include <cmath>

namespace SceneData
{
using Obj=TSharedPtr<FJsonObject>;
Obj Parse(const FString& S){Obj O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
FString Encode(const Obj& O){FString S;FJsonSerializer::Serialize(O.ToSharedRef(),TJsonWriterFactory<>::Create(&S));return S;}
FString Text(const Obj& O,const TCHAR* K){return O?O->GetStringField(K):FString();}
double Number(const Obj& O,const TCHAR* K){return O?O->GetNumberField(K):0;}
Obj Actor(const Obj& View,const FString& Id)
{if(View)for(const auto& V:View->GetArrayField(TEXT("actors")))if(Text(V->AsObject(),TEXT("id"))==Id)return V->AsObject();return {};}
bool Controlled(const Obj& A)
{if(A)for(const auto& V:A->GetArrayField(TEXT("auras")))if(Text(V->AsObject(),TEXT("kind"))==TEXT("control"))return true;return false;}
const TCHAR* Stats[]={TEXT("str"),TEXT("agi"),TEXT("vit"),TEXT("int"),TEXT("dex"),TEXT("luk")};
}

FString DuelSelection::Next(const TArray<FCandidate>& Candidates,const FString& Current,double Range)
{
    TArray<FCandidate> Valid;
    for(const auto& C:Candidates)if(C.Alive&&C.Visible&&C.OnScreen&&FMath::IsFinite(C.Distance)&&C.Distance<=Range&&C.Distance>=0)Valid.Add(C);
    Valid.Sort([](const auto& A,const auto& B){return A.Distance==B.Distance?A.Id<B.Id:A.Distance<B.Distance;});
    if(Valid.IsEmpty())return {};
    const int32 Index=Valid.IndexOfByPredicate([&](const auto& C){return C.Id==Current;});return Valid[(Index+1)%Valid.Num()].Id;
}

UDuelSceneComponent::UDuelSceneComponent()
{
    PrimaryComponentTick.bCanEverTick=true;
    PrimaryComponentTick.TickGroup=TG_PostPhysics;
}
UDuelSceneComponent::~UDuelSceneComponent()=default;
void UDuelSceneComponent::BeginPlay()
{
    Super::BeginPlay();PC=Cast<AForestController>(GetOwner());
    AddTickPrerequisiteActor(GetOwner());LastWallTime=FPlatformTime::Seconds();
    FString Templates,Metadata,RuleError;
    const auto* RulesAsset=LoadObject<UDuelRulesDataAsset>(nullptr,TEXT("/Game/Rules/DA_DuelRules2A.DA_DuelRules2A"));
    const auto Rules=RulesAsset?FDuelRuleBook::Load(RulesAsset->CatalogJson,RuleError):nullptr;
    ProfileRules=Rules;
    if(FFileHelper::LoadFileToString(GrowthCatalog,*(FPaths::ProjectDir()/TEXT("SourceData/growth-catalog.json"))))GrowthRules=FDuelRuleBook::Load(GrowthCatalog,RuleError);
    if(FFileHelper::LoadFileToString(ClassCatalog,*(FPaths::ProjectDir()/TEXT("SourceData/classes-catalog.json"))))ClassRules=FDuelRuleBook::Load(ClassCatalog,RuleError);
    FFileHelper::LoadFileToString(Templates,*(FPaths::ProjectDir()/TEXT("SourceData/comparison-v1.json")));
    FFileHelper::LoadFileToString(Metadata,*(FPaths::ProjectDir()/TEXT("SourceData/builds-v1.json")));
    if(Rules)BuildBook=FDuelBuildBook::Load(Templates,Metadata,*Rules,BuildError);else BuildError=TEXT("Rules unavailable: ")+RuleError;
    EnsureBuildSelection();
    FString ExerciseJson,ExerciseError;
    if(FFileHelper::LoadFileToString(ExerciseJson,*(FPaths::ProjectDir()/TEXT("SourceData/exercises-v1.json"))))ExerciseBook=FDuelExerciseBook::Load(ExerciseJson,ExerciseError);
    FString TacticsJson,Error;
    const auto* Classic=LoadObject<UDuelTacticsDataAsset>(nullptr,TEXT("/Game/Rules/DA_DuelTacticsV1.DA_DuelTacticsV1"));
    ClassicSource=Classic?Classic->TacticsJson:FString();ClassicTactics=Classic?FDuelTactics::Load(ClassicSource,Error):nullptr;
    if(ClassicTactics&&ClassicTactics->PressurePolicy())ClassicTactics.Reset();
    FFileHelper::LoadFileToString(TacticsJson,*(FPaths::ProjectDir()/TEXT("SourceData/tactics-v4.json")));
    PressureSource=TacticsJson;PressureTactics=FDuelTactics::Load(PressureSource,Error);
    if(PressureTactics&&PressureTactics->Version()!=TEXT("RH-UE-TACTICS-v4"))PressureTactics.Reset();
    Tactics=ClassicTactics;
    FFileHelper::LoadFileToString(PracticeSource,*(FPaths::ProjectDir()/TEXT("SourceData/custom-comparison-v1.json")));
    FFileHelper::LoadFileToString(MageSource,*(FPaths::ProjectDir()/TEXT("SourceData/mage-strategy-v1.json")));
    if(ProfileRules)MagePracticeBook=FDuelMagePractice::Load(PracticeSource,MageSource,*ProfileRules,PracticeError);
    if(!Tactics){Status=TEXT("Tactics data unavailable: ")+Error;return;}
    TrainingPillar=GetWorld()->SpawnActor<AStaticMeshActor>();
    if(!TrainingPillar){Status=TEXT("Training pillar unavailable");return;}
    auto* Mesh=TrainingPillar->GetStaticMeshComponent();Mesh->SetMobility(EComponentMobility::Movable);
    Mesh->SetStaticMesh(LoadObject<UStaticMesh>(nullptr,TEXT("/Engine/BasicShapes/Cube.Cube")));Mesh->SetCollisionProfileName(TEXT("BlockAll"));Mesh->SetCanEverAffectNavigation(true);
    TrainingPillar->SetActorLocation(FVector(Tactics->Points(TEXT("pillar"))[0],150));TrainingPillar->SetActorScale3D(FVector(Tactics->Number(TEXT("pillarHalfCm"))/50,Tactics->Number(TEXT("pillarHalfCm"))/50,3));
    InitFirstRegion();
}
void UDuelSceneComponent::BindInput(UInputComponent* Input)
{
    for(const FKey Key:{EKeys::M,EKeys::B,EKeys::G,EKeys::C,EKeys::F1,EKeys::F3,EKeys::F4,EKeys::F5,EKeys::F6,EKeys::F7,EKeys::F8,EKeys::F9,EKeys::F10,EKeys::F11,EKeys::F12,EKeys::Tab,EKeys::X,EKeys::T,
        EKeys::One,EKeys::Two,EKeys::Three,EKeys::Four,EKeys::Five,EKeys::Six,EKeys::Q,EKeys::E,EKeys::R,EKeys::H,EKeys::L,EKeys::V})
        Input->BindKey(Key,IE_Pressed,this,&UDuelSceneComponent::HandleKey).bExecuteWhenPaused=true;
}
void UDuelSceneComponent::HandleKey(FKey Key)
{
    ++ReceivedInputs;
    if(Key==EKeys::L){FRunehavenHudLanguage::Toggle();return;}
    if(!PC||PC->IsPaused()){Status=TEXT("Paused - Enter to resume");return;}
    if(Key==EKeys::V){bHudHidden=!bHudHidden;return;}
    if(bHudHidden&&(!IsRunning()||Key==EKeys::H))return;
    if(Key==EKeys::H&&!IsEditingStats()&&!bShowSummary&&(!bFirstRegion||IsRunning()))
    {ToggleTrainingPanel(IsRunning()?ETrainingPanel::Help:ETrainingPanel::Setup);return;}
    if(FirstRegionKey(Key))return;
    if(IsEditingStats()){if(bGrowthDraft){const bool OK=GrowthKey(Key);TraceGrowth((OK?TEXT("accepted:"):TEXT("rejected:"))+Key.GetFName().ToString());return;}if(Key==EKeys::C)CancelStats();else Status=TEXT("Apply or Cancel the stat draft first");return;}
    if(Key==EKeys::R&&!IsRunning()&&ExerciseMode==0&&!bMagePractice)
    {
        if(!ClassRules){Status=TEXT("Class catalog unavailable");return;}bClassMode=!bClassMode;CustomProfile.Reset();StatReference.Clear();bShowSummary=false;PlayerJob=bClassMode?TEXT("barbarian"):TEXT("magician");
        Status=bClassMode?TEXT("Five-class training: G to choose class and stats"):TEXT("Growth training selected");return;
    }
    if(Key==EKeys::G&&bShowSummary&&!IsRunning()&&ExerciseMode==0){bShowNotes=!bShowNotes;return;}
    if(bClassMode&&(Key==EKeys::M||Key==EKeys::B||Key==EKeys::C||Key==EKeys::F4||Key==EKeys::F7||Key==EKeys::F12)){Status=TEXT("Five-class mode: G edits class and stats; R exits between rounds");return;}
    if(Key==EKeys::M){SelectMagePractice(!bMagePractice);return;}
    if(Key==EKeys::B){SelectMageMixed((MageMixed+1)%2);return;}
    if(Key==EKeys::G){if(bMagePractice)SelectMagePolicy((MagePolicy+1)%5);else {OpenGrowthEditor();TraceGrowth(TEXT("open"));}return;}
    if(bMagePractice&&(Key==EKeys::C||Key==EKeys::F4||Key==EKeys::F5||Key==EKeys::F6||Key==EKeys::F7||Key==EKeys::F9||Key==EKeys::F10||Key==EKeys::F11||Key==EKeys::F12))
    {Status=TEXT("Mage duel setup locked. Finish the round; M returns to Free training.");return;}
    if(Key==EKeys::C){OpenStatEditor();return;}
    if(Key==EKeys::F1)
    {if(!IsRunning()&&ExerciseMode==0&&FeedbackHistory.Count()>0){bShowSummary=!bShowSummary;bShowNotes=false;}return;}
    if(Key==EKeys::F12){CycleExercise();return;}
    if(ExerciseMode>0&&(Key==EKeys::F4||Key==EKeys::F5||Key==EKeys::F7||Key==EKeys::F9||Key==EKeys::F11||Key==EKeys::F6||Key==EKeys::F10))
    {Status=TEXT("Fixed exercise setup - F12 selects Free training between rounds");return;}
    if(Key==EKeys::F3){StartRound();return;}
    if(Key==EKeys::F11)
    {
        if(IsRunning()){Status=TEXT("Finish this round before changing tactics");return;}
        const auto Next=bPressureExperiment?ClassicTactics:PressureTactics;
        if(!Next){Status=TEXT("Selected tactics data unavailable");return;}
        bPressureExperiment=!bPressureExperiment;Tactics=Next;
        Status=bPressureExperiment?TEXT("Escape v4 experiment - balance not approved"):TEXT("Classic tactics selected");return;
    }
    if(Key==EKeys::F4||Key==EKeys::F5||Key==EKeys::F7||Key==EKeys::F9)
    {
        if(IsRunning()){Status=TEXT("Finish this round before changing your build");return;}
        if(Key==EKeys::F4){CustomProfile.Reset();StatReference.Clear();PlayerJob=PlayerJob==TEXT("magician")?TEXT("swordsman"):TEXT("magician");}
        if(Key==EKeys::F5)EnemyJob=EnemyJob==TEXT("magician")?TEXT("swordsman"):TEXT("magician");
        if(Key==EKeys::F7){EnsureBuildSelection();SelectBuild((Preset+1)%BuildCount());return;}
        if(Key==EKeys::F9)AIStyle=EDuelStyle((int32(AIStyle)+1)%3);
        Status=Key==EKeys::F4?TEXT("Class changed - custom stats cleared; F3 to start"):TEXT("Setup selected - F3 to start");return;
    }
    if(!IsRunning()){Status=TEXT("F3 to start a training round");return;}
    if(Key==EKeys::Tab){CycleTarget();return;}
    if(Key==EKeys::F8){Finish(Exercise.Active()?TEXT("Exercise stopped - F3 replay / F12 choose"):TEXT("Training stopped - change your build or press F3"));return;}
    if(Key==EKeys::F10)
    {if(!Session->SetAI(TEXT("enemy"),AIStyle,Tactics,!bTactical)){Status=TEXT("Tactical AI unavailable");return;}bTactical=!bTactical;bDrill=false;RoundFeedback.Mode(Clock(),bTactical,bDrill);Status=bTactical?TEXT("Tactical partner: ")+FDuelTactics::Name(AIStyle):TEXT("Tactical partner off");return;}
    if(Key==EKeys::F6){if(bTactical){Session->SetAI(TEXT("enemy"),AIStyle,Tactics,false);bTactical=false;}bDrill=!bDrill;NextDrill=Clock()+1000;RoundFeedback.Mode(Clock(),bTactical,bDrill);Status=bDrill?TEXT("Partner will repeat a fixed attack"):TEXT("Partner practice attacks off");return;}
    if(Key==EKeys::X)
    {
        FDuelAction A;A.Type=TEXT("cancel");Session->Queue((Clock()/20+1)*20,TEXT("player"),A);Status=TEXT("Queued: cancel");return;
    }
    if(Key==EKeys::T)
    {
        bAutoAttack=!bAutoAttack;
        FDuelAction A;A.Type=TEXT("auto");A.Enabled=bAutoAttack;Session->Queue((Clock()/20+1)*20,TEXT("player"),A);
        Status=bAutoAttack?TEXT("Auto attack armed - waiting for a legal target"):TEXT("Auto attack off");return;
    }
    const TArray<FKey> Digits={EKeys::One,EKeys::Two,EKeys::Three,EKeys::Four,EKeys::Five,EKeys::Six};
    const int32 Digit=Digits.IndexOfByKey(Key);
    UseHotkey(Digit>=0?FString::FromInt(Digit+1):Key.GetFName().ToString().ToLower());
}
void UDuelSceneComponent::StartRound()
{
    if(!PC||PC->IsPaused()||IsRunning()||IsEditingStats()){Status=TEXT("Cannot start an active, paused or editing round");return;}
    if(bFirstRegion&&(FirstRegionJob.IsEmpty()||bFirstRegionRewardPending))return;
    EnsureBuildSelection();
    if(!bFirstRegion&&bMagePractice&&(!MagePracticeBook||!FDuelMagePractice::Eligible(PlayerJob,EnemyJob,AIStyle,Tactics?Tactics->Version():FString())||bPressureExperiment||ExerciseMode!=0||CustomProfile!=MagePracticeBook->Profile(MageMixed)))
    {Status=TEXT("Mage duel setup invalid - leave and reselect M mode");return;}
    auto* Pawn=Cast<AForestCharacter>(PC->GetPawn());if(!Pawn){Status=TEXT("Player unavailable");return;}
    const auto* Settings=GetDefault<UDuelSceneSettings>();
    const auto* Practice=bFirstRegion?nullptr:ExerciseDefinition();
    if(!bFirstRegion&&ExerciseMode>0&&!Practice){Status=TEXT("Exercise data unavailable - F12 returns to Free training");return;}
    if(Practice){CustomProfile.Reset();StatReference.Clear();PlayerJob=TEXT("magician");EnemyJob=Practice->EnemyJob;Preset=3;}
    const FVector PlayerSpawn=Practice?FVector(Practice->PlayerSpawn,Settings->PlayerSpawn.Z):Settings->PlayerSpawn;
    const FVector EnemySpawn=bFirstRegion?FVector(0,150,Settings->EnemySpawn.Z):Practice?FVector(Practice->EnemySpawn,Settings->EnemySpawn.Z):Settings->EnemySpawn;
    if(!Tactics||!TrainingPillar||Tactics->Number(TEXT("visionCm"))!=Settings->VisionCm||!Tactics->Points(TEXT("playerSpawn"))[0].Equals(FVector2D(Settings->PlayerSpawn))||!Tactics->Points(TEXT("enemySpawn"))[0].Equals(FVector2D(Settings->EnemySpawn)))
    {Phase=TEXT("fault");Status=TEXT("Training arena / tactics configuration mismatch");return;}
    if(Settings->StepMs!=20||Settings->LimitMs!=120000||Settings->StallMs<20||Settings->DrillMs<20||Settings->VisionCm<=0||Settings->ShiftCm<=0)
    {Phase=TEXT("fault");Status=TEXT("Invalid scene settings");return;}
    const auto* Asset=LoadObject<UDuelRulesDataAsset>(nullptr,TEXT("/Game/Rules/DA_DuelRules2A.DA_DuelRules2A"));FString Error;
    const bool Growth=!bFirstRegion&&(bClassMode||IsGrowthApplied());
    const FString RoundCatalog=UsesFiveClassKit()?ClassCatalog:Growth?GrowthCatalog:Asset?Asset->CatalogJson:FString();
    const auto Book=FDuelRuleBook::Load(RoundCatalog,Error);
    if(!Book){Phase=TEXT("fault");Status=TEXT("Rules unavailable: ")+Error;return;}
    auto ProfileInput=[&](const FString& Job,int32 Focus)
    {
        auto O=MakeShared<FJsonObject>(),Stats=MakeShared<FJsonObject>();O->SetStringField(TEXT("job"),Job);
        for(int32 I=0;I<6;++I)Stats->SetNumberField(SceneData::Stats[I],I==Focus?(Growth?25:40):1);
        if(Growth){O->SetNumberField(TEXT("baseLevel"),GrowthEnemyLevel);O->SetNumberField(TEXT("jobLevel"),10);}
        O->SetObjectField(TEXT("stats"),Stats);return SceneData::Encode(O);
    };
    TSharedPtr<const FDuelProfile> P,E;
    FString EnemyCatalog;
    if(bFirstRegion)
    {
        if(!IssueFirstRegionProfiles(P,E,EnemyCatalog,Error)){Phase=TEXT("fault");Status=Error;return;}
        PlayerJob=FirstRegionJob;
    }
    else
    {
        if(bClassMode&&!CustomProfile){Status=TEXT("Press G to choose class and apply stats first");return;}
        P=CustomProfile?CustomProfile:BuildBook?BuildBook->Profile(PlayerJob,Preset):Book->CreateProfile(ProfileInput(PlayerJob,Preset),TEXT("player"),Error);
        const auto EnemyBook=bClassMode?GrowthRules:Book;
        E=EnemyBook?EnemyBook->CreateProfile(ProfileInput(EnemyJob,EnemyJob==TEXT("swordsman")?0:3),TEXT("enemy"),Error):nullptr;
        if(bClassMode)EnemyCatalog=GrowthCatalog;
    }
    const auto* Attack=LoadObject<UDuelAttackDataAsset>(nullptr,TEXT("/Game/Rules/DA_DuelAttackV2.DA_DuelAttackV2"));
    if(!P||!E||!Attack){Phase=TEXT("fault");Status=TEXT("V2 profiles / rules unavailable: ")+Error;return;}
    PC->ClearCombatInput();OnPause();
    if(PlayerPet){PlayerPet->Destroy();PlayerPet=nullptr;}if(EnemyPet){EnemyPet->Destroy();EnemyPet=nullptr;}
    if(Enemy){Enemy->Destroy();Enemy=nullptr;}
    FActorSpawnParameters Spawn;Spawn.SpawnCollisionHandlingOverride=ESpawnActorCollisionHandlingMethod::AdjustIfPossibleButDontSpawnIfColliding;
    Enemy=GetWorld()->SpawnActor<AForestCharacter>(AForestCharacter::StaticClass(),EnemySpawn,FRotator::ZeroRotator,Spawn);
    if(!Enemy){Phase=TEXT("fault");Status=bFirstRegion?TEXT("Briarback spawn is blocked"):TEXT("Training spawn is blocked");return;}
    Enemy->GetCapsuleComponent()->SetCollisionResponseToChannel(ECC_Pawn,ECR_Block);
    Enemy->GetCapsuleComponent()->SetCollisionResponseToChannel(ECC_Visibility,ECR_Block);
    Pawn->GetCapsuleComponent()->SetCollisionResponseToChannel(ECC_Pawn,ECR_Block);
    Enemy->GetCapsuleComponent()->SetCanEverAffectNavigation(false);
    if((Practice&&FVector::Dist2D(Enemy->GetActorLocation(),EnemySpawn)>.1)||!Pawn->TeleportTo(PlayerSpawn,FRotator::ZeroRotator,false,false))
    {Enemy->Destroy();Enemy=nullptr;Phase=TEXT("fault");Status=TEXT("Player spawn is blocked");return;}
    FDuelArena Arena;
    Arena.Position=[this](const FString& A){const AActor* Actor=A==TEXT("player")?PC->GetPawn():A==TEXT("enemy")?Enemy.Get():A==TEXT("player_pet")?PlayerPet.Get():A==TEXT("enemy_pet")?EnemyPet.Get():nullptr;return Actor?FVector2D(Actor->GetActorLocation()):FVector2D(NAN,NAN);};
    Arena.Move=[this](const FString& A,FVector2D D,bool Commit){return MoveActor(A,D,Commit);};
    Arena.LineOfSight=[this](const FString& A,const FString& T){const APawn* Source=A==TEXT("player")?PC->GetPawn():A==TEXT("enemy")?Enemy.Get():A==TEXT("player_pet")?PlayerPet.Get():A==TEXT("enemy_pet")?EnemyPet.Get():nullptr;const APawn* Target=T==TEXT("player")?PC->GetPawn():T==TEXT("enemy")?Enemy.Get():T==TEXT("player_pet")?PlayerPet.Get():T==TEXT("enemy_pet")?EnemyPet.Get():nullptr;return Source&&Target&&HasLineOfSight(Source,Target);};
    Arena.Route=[this](const FString& A,FVector2D Goal){return RouteActor(A,Goal);};
    auto NewSession=FDuelTraining::Create(RoundCatalog,Attack->AttackJson,P,E,MoveTemp(Arena),Error,1,EnemyCatalog);
    if(!NewSession){if(bFirstRegion){Enemy->Destroy();Enemy=nullptr;}Phase=TEXT("fault");Status=Error;return;}
    for(auto* Character:{Pawn,Enemy.Get()}){Character->GetCharacterMovement()->StopMovementImmediately();Character->GetCharacterMovement()->SetComponentTickEnabled(false);Character->ConsumeMovementInputVector();}
    Session=MoveTemp(NewSession);PlayerProfile=SceneData::Parse(P->SnapshotJson());EnemyProfile=SceneData::Parse(E->SnapshotJson());
    Exercise=FDuelExercise();if(Practice)Exercise.Start(*ExerciseBook,*Practice,FVector2D(Pawn->GetActorLocation()));
    if(!bFirstRegion)BeginFeedback(RoundCatalog,Attack->AttackJson);
    EventVisibility.Reset();Session->Core().ObserveEvents([this](int32 Index,const FString& A,const FString& T){const bool Visible=(A!=TEXT("enemy")&&T!=TEXT("enemy"))||CanSeeEnemy();EventVisibility.Add(Index,Visible);if(!bFirstRegion){ObserveFeedback(Index,Visible);ObserveExercise(Index);}});
    Skills.Reset();OrderedPlayerSkills.Reset();
    for(const auto Profile:{PlayerProfile,EnemyProfile})for(const auto& V:Profile->GetArrayField(TEXT("skills")))
    {auto S=V->AsObject();Skills.Add(SceneData::Text(S,TEXT("id")),S);if(Profile==PlayerProfile)OrderedPlayerSkills.Add(S);}
    auto* Pulse=LoadObject<UMaterialInterface>(nullptr,TEXT("/Game/Rules/M_DuelPulse"));
    if(Pulse){Pawn->Body->SetMaterial(0,Pulse);Enemy->Body->SetMaterial(0,Pulse);}
    PlayerTint=Pawn->Body->CreateDynamicMaterialInstance(0);EnemyTint=Enemy->Body->CreateDynamicMaterialInstance(0);
    Session->MovementInput=[this](const FString& A,int64)->TOptional<FVector2D>{auto* Character=A==TEXT("player")?Cast<AForestCharacter>(PC->GetPawn()):Enemy.Get();Character->GetCharacterMovement()->Velocity=FVector::ZeroVector;if(bFirstRegion&&A==TEXT("enemy"))return FirstRegionEnemyMovement();if(A!=TEXT("player")||Session->AIEnabled(A))return {};return FVector2D(PC->GetCombatMoveIntent(.02f));};
    Session->CommandResult=[this](const FString& A,const FDuelAction& Action,const FString& Json)
    {if(A!=TEXT("player"))return;const auto R=SceneData::Parse(Json);const bool OK=R->GetBoolField(TEXT("ok"));
     if(Action.Type==TEXT("cast")&&Action.Key==TEXT("shift"))Exercise.ShiftResult(Clock(),OK,FVector2D(PC->GetPawn()->GetActorLocation()));
     Exercise.Command(Clock(),Action.Key,OK?FString():R->GetStringField(TEXT("reason")));
     Status=OK?TEXT("Accepted: ")+(Action.Key.IsEmpty()?Action.Type:SkillLabel(Action.Key)):TEXT("Rejected: ")+R->GetStringField(TEXT("reason"));};
    Session->ObserveAI=[this](int64 At)
    {if(bFirstRegion){ObserveFirstRegionEnemy(At);return;}
     if(const auto* D=ExerciseDefinition())
     {if(!Exercise.Finished())for(const auto& Step:D->Steps)if(At%D->PeriodMs==Step.At)Issue(TEXT("enemy"),Step.Key);}
     else if(bDrill&&At>=NextDrill){const FString Why=Issue(TEXT("enemy"),EnemyJob==TEXT("magician")?TEXT("frost"):TEXT("break"));if(Why==TEXT("resource"))Issue(TEXT("enemy"),TEXT("recover"));NextDrill=At+GetDefault<UDuelSceneSettings>()->DrillMs;}};
    AccumulatorMs=0;EventCursor=0;NextDrill=0;bAutoAttack=bDrill=bTactical=false;bFirstFrame=true;
    PlayerFlash=EnemyFlash=PlayerAvoid=EnemyAvoid=0;FeedbackAge=0;Feedback.Reset();Selected.Reset();
    TrainingPanel=ETrainingPanel::None;
    bShowSummary=bShowNotes=false;Phase=TEXT("running");Status=Practice?Practice->Hint:FString(TEXT("Tab / click selects - F10 tactical AI, F6 fixed practice"));
    if(bFirstRegion)StartFirstRegionEnemy(Pulse);
    else if(bMagePractice)
    {
        if(!Session->SetAI(TEXT("enemy"),AIStyle,ClassicTactics,true,MagePracticeBook->Strategy(MagePolicy)))
        {Phase=TEXT("fault");Status=TEXT("Mage opponent could not start");Session->End();PC->PauseForFocusLoss();return;}
        bTactical=true;RoundFeedback.Mode(Clock(),true,false);Status=TEXT("Mage duel: you control your mage; partner strategy ")+FDuelMagePractice::StrategyId(MagePolicy);
    }
    if(Growth)
    {
        if(!Session->SetAI(TEXT("enemy"),AIStyle,Tactics,true)){Phase=TEXT("fault");Status=TEXT("Growth partner unavailable");Session->End();return;}
        bTactical=true;RoundFeedback.Mode(Clock(),true,false);Status=TEXT("Growth study: partner active; Tab select / F8 stop");
    }
    ClockReadyFrame=GFrameCounter+1;LastWallTime=FPlatformTime::Seconds();
    Refresh();if(Growth)TraceGrowth(TEXT("start"));
}
bool UDuelSceneComponent::HasLineOfSight(const AActor* A,const AActor* B) const
{
    if(!A||!B)return false;
    FCollisionQueryParams Params(SCENE_QUERY_STAT(DuelLOS),false);Params.AddIgnoredActor(A);Params.AddIgnoredActor(B);
    FHitResult Hit;return !GetWorld()->LineTraceSingleByChannel(Hit,A->GetActorLocation()+FVector(0,0,20),B->GetActorLocation()+FVector(0,0,20),ECC_Visibility,Params);
}
bool UDuelSceneComponent::CanSeeEnemy() const
{
    const APawn* Pawn=PC?PC->GetPawn():nullptr;
    return Enemy&&Pawn&&(!Session||Session->Core().Visible(TEXT("enemy")))&&FVector::Dist2D(Pawn->GetActorLocation(),Enemy->GetActorLocation())<=GetDefault<UDuelSceneSettings>()->VisionCm&&HasLineOfSight(Pawn,Enemy);
}
FString UDuelSceneComponent::Issue(const FString& Actor,const FString& Key)
{
    const double Started=FPlatformTime::Seconds();
    ON_SCOPE_EXIT {const double Ms=(FPlatformTime::Seconds()-Started)*1000;if(Ms>25)UE_LOG(LogTemp,Display,TEXT("Duel slow command %s/%s: %.3fms frame=%llu"),*Actor,*Key,Ms,GFrameCounter);};
    if(!IsRunning()||!Session||PC->IsPaused())return TEXT("not-running");
    const FString Id=TEXT("rh:duel/v1/")+Actor+TEXT("/")+Key;
    auto* S=Skills.Find(Id);if(!S)return TEXT("skill");
    FString Target=Actor;
    if(SceneData::Text(*S,TEXT("target"))==TEXT("enemy"))
    {Target=Actor==TEXT("player")?Selected:TEXT("player");if(Target.IsEmpty())return TEXT("Select a target first");}
    FDuelAction Action;Action.Key=Key;Action.Target=Target;
    const auto R=SceneData::Parse(Session->Execute(Actor,Action));
    return R->GetBoolField(TEXT("ok"))?FString():R->GetStringField(TEXT("reason"));
}
void UDuelSceneComponent::UseHotkey(const FString& Key)
{
    if(!IsRunning()||PC->IsPaused())return;
    for(const auto& S:OrderedPlayerSkills)if(SceneData::Text(S,TEXT("hotkey"))==Key)
    {if(SceneData::Text(S,TEXT("target"))==TEXT("enemy")&&Selected.IsEmpty()){Status=TEXT("Select a target first");return;}FDuelAction A;A.Key=SceneData::Text(S,TEXT("key"));A.Target=Selected;Session->Queue((Clock()/20+1)*20,TEXT("player"),A);Status=TEXT("Queued: ")+SkillLabel(A.Key);return;}
}
void UDuelSceneComponent::CycleTarget()
{
    if(!IsRunning()||PC->IsPaused()||!Enemy)return;
    Refresh();FVector2D Point;int32 W,H;PC->GetViewportSize(W,H);
    const bool OnScreen=PC->ProjectWorldLocationToScreen(Enemy->GetActorLocation(),Point)&&Point.X>=0&&Point.Y>=0&&Point.X<W&&Point.Y<H;
    const auto E=SceneData::Actor(View,TEXT("enemy"));
    TArray<DuelSelection::FCandidate> Candidates={{TEXT("enemy"),FVector::Dist2D(PC->GetPawn()->GetActorLocation(),Enemy->GetActorLocation()),SceneData::Number(E,TEXT("health"))>0,bEnemyVisible,OnScreen}};
    if(UsesFiveClassKit()&&EnemyPet){const auto P=SceneData::Actor(View,TEXT("enemy_pet"));const bool PetScreen=PC->ProjectWorldLocationToScreen(EnemyPet->GetActorLocation(),Point)&&Point.X>=0&&Point.Y>=0&&Point.X<W&&Point.Y<H;const bool Visible=Session->Core().Visible(TEXT("enemy_pet"))&&HasLineOfSight(PC->GetPawn(),EnemyPet);Candidates.Add({TEXT("enemy_pet"),FVector::Dist2D(PC->GetPawn()->GetActorLocation(),EnemyPet->GetActorLocation()),P&&SceneData::Number(P,TEXT("health"))>0,Visible,PetScreen});}
    Selected=DuelSelection::Next(Candidates,Selected,GetDefault<UDuelSceneSettings>()->VisionCm);
    Session->SetTarget(TEXT("player"),Selected);
    Status=Selected.IsEmpty()?TEXT("No visible target in range"):bFirstRegion?TEXT("Briarback selected"):TEXT("Training partner selected");
}
void UDuelSceneComponent::Refresh()
{
    if(!Session)return;View=SceneData::Parse(Session->Core().Snapshot(false));
    const auto P=SceneData::Actor(View,TEXT("player")),E=SceneData::Actor(View,TEXT("enemy"));
    bEnemyVisible=CanSeeEnemy()&&SceneData::Number(E,TEXT("health"))>0;
    if(Enemy)Enemy->SetActorHiddenInGame(!bEnemyVisible);
    if(!Session->Fault().IsEmpty()){if(bFirstRegion){Finish(Session->Fault(),TEXT("fault"));return;}Phase=TEXT("fault");Status=Session->Fault();bAutoAttack=bDrill=false;PC->StopTraversal();PC->PauseForFocusLoss();return;}
    if(SceneData::Number(E,TEXT("health"))<=0||SceneData::Number(P,TEXT("health"))<=0)Finish(SceneData::Number(P,TEXT("health"))<=0?TEXT("Defeated - F3 for a new round"):TEXT("Training complete - F3 for a new round"),SceneData::Number(P,TEXT("health"))<=0?TEXT("defeated"):TEXT("victory"));
}
void UDuelSceneComponent::Finish(const FString& Why,const FString& Outcome)
{
    if(!IsRunning())return;
    if(!bFirstRegion&&Session&&ExerciseMode==0&&Session->Fault().IsEmpty())
    {
        FeedbackHistory.Add(RoundFeedback,Outcome,Clock(),Session->Actor(TEXT("player"))->GetNumberField(TEXT("resource")));
        const FString Notes=RoundNotes.Complete(Outcome,Clock());if(!Notes.IsEmpty()){CompletedNotes.Add(Notes);if(CompletedNotes.Num()>2)CompletedNotes.RemoveAt(0);}
    }
    if(!bFirstRegion&&IsGrowthApplied())TraceGrowth(TEXT("finish"));
    Exercise.Stop(Clock(),Why);Phase=TEXT("ended");Status=Exercise.Active()?(Exercise.Passed()?TEXT("PASS: "):TEXT("INCOMPLETE: "))+Exercise.Reason():Why;bAutoAttack=bDrill=bTactical=false;Selected.Reset();PC->ClearCombatInput();if(Session)Session->End();
    if(PlayerPet){PlayerPet->Destroy();PlayerPet=nullptr;}if(EnemyPet){EnemyPet->Destroy();EnemyPet=nullptr;}
    // Ended training has no movement. Keep its fixed-step pose; re-enabling frame
    // physics here would settle the capsule after death and move a frozen actor.
    for(auto* Character:{Cast<AForestCharacter>(PC->GetPawn()),Enemy.Get()})if(Character){Character->GetCharacterMovement()->StopMovementImmediately();Character->GetCharacterMovement()->SetComponentTickEnabled(false);}
    if(bFirstRegion)FinishFirstRegion(Outcome);
}
void UDuelSceneComponent::OnPause()
{bFirstFrame=true;ClockReadyFrame=GFrameCounter+1;LastWallTime=FPlatformTime::Seconds();if(Session){Session->ClearPlayerInput();Session->StopMovement();bAutoAttack=Session->AutoEnabled(TEXT("player"));}for(auto Sound:ActiveSounds)if(Sound.IsValid())Sound->Stop();ActiveSounds.Reset();}
bool UDuelSceneComponent::AllowsMovement() const
{
    if(IsEditingStats()||(bFirstRegion&&!IsRunning()))return false;
    if(Phase==TEXT("ready"))return true;
    if(!IsRunning()||!Session)return false;const auto P=Session->Core().DefenseState(TEXT("player"));return P.Alive&&!P.Controlled&&Session->Core().MovementMultiplier(TEXT("player"))>0;
}
void UDuelSceneComponent::TickComponent(float Delta,ELevelTick Tick,FActorComponentTickFunction* Fn)
{
    Super::TickComponent(Delta,Tick,Fn);const double Wall=FPlatformTime::Seconds(),Elapsed=Wall-LastWallTime;LastWallTime=Wall;
    if(!PC||!IsRunning()||PC->IsPaused())return;
    // The next engine Delta still contains synchronous initialization/pause time.
    // Establish a fresh frame boundary before admitting any combat time.
    if(GFrameCounter<=ClockReadyFrame){bFirstFrame=false;return;}
    if(bFirstFrame){bFirstFrame=false;return;}
    const auto* S=GetDefault<UDuelSceneSettings>();
    if(!FMath::IsFinite(Delta)||Delta<0||Delta*1000>S->StallMs||Elapsed*1000>S->StallMs||AccumulatorMs+Delta*1000>S->StallMs)
    {UE_LOG(LogTemp,Display,TEXT("Duel frame stall: delta=%.3fms wall=%.3fms clock=%lld"),Delta*1000,Elapsed*1000,Clock());PC->PauseForFocusLoss();Status=TEXT("Frame stall - paused safely. Enter to continue");return;}
    AccumulatorMs+=double(Delta)*1000;FeedbackAge+=Delta;
    PlayerFlash=FMath::Max(0.f,PlayerFlash-Delta);EnemyFlash=FMath::Max(0.f,EnemyFlash-Delta);
    if(auto* Character=Cast<AForestCharacter>(PC->GetPawn()))
    {const auto State=Session->Actor(TEXT("player"));const bool Bear=UsesFiveClassKit()&&State&&State->HasField(TEXT("classState"))&&State->GetObjectField(TEXT("classState"))->GetStringField(TEXT("form"))==TEXT("bear");Character->Body->SetRelativeScale3D(Bear?FVector(.8,.72,.65):FVector(.55,.46,.85));}
    if(PlayerTint)PlayerTint->SetVectorParameterValue(TEXT("BaseColor"),PlayerFlash>0?FLinearColor(2,2,2):FLinearColor(.12f,.45f,.55f));
    if(EnemyTint)EnemyTint->SetVectorParameterValue(TEXT("BaseColor"),EnemyFlash>0?FLinearColor(2,2,2):bFirstRegion?FLinearColor(.42f,.16f,.035f):FLinearColor(.7f,.22f,.12f));
    PlayerAvoid=FMath::Max(0.f,PlayerAvoid-Delta);EnemyAvoid=FMath::Max(0.f,EnemyAvoid-Delta);
    for(const FString A:{TEXT("player"),TEXT("enemy")})
    {
        auto* Character=A==TEXT("player")?Cast<AForestCharacter>(PC->GetPawn()):Enemy.Get();const auto Facing=Session->Facing(A);
        Character->SetActorRotation(FVector(Facing,0).Rotation());
        const float Age=A==TEXT("player")?PlayerAvoid:EnemyAvoid;const bool Parry=A==TEXT("player")?PlayerParry:EnemyParry;
        // Mesh-only lean: no capsule displacement, camera impulse, or gameplay pause.
        Character->Body->SetRelativeRotation(FRotator(0,0,Age>0?FMath::Sin(Age/.22f*PI)*(Parry?12:-22):0));
    }
    const int64 Advance=FMath::FloorToInt64(AccumulatorMs);if(Advance<=0)return;AccumulatorMs-=Advance;FString Error;
    const int64 Limit=Exercise.Active()?Exercise.Limit():S->LimitMs;
    if(!Session->AdvanceTo(FMath::Min<int64>(Limit,Clock()+Advance),Error)){if(bFirstRegion){Finish(TEXT("Encounter error: ")+Error,TEXT("fault"));return;}Exercise.Stop(Clock(),TEXT("Runtime fault: ")+Error);Phase=TEXT("fault");Status=Error;PC->StopTraversal();PC->PauseForFocusLoss();return;}
    Exercise.Advance(Clock());Refresh();ConsumeEvents();
    if(IsRunning()&&UsesFiveClassKit())
    {
        for(const FString Owner:{TEXT("player"),TEXT("enemy")})
        {
            auto& Pet=Owner==TEXT("player")?PlayerPet:EnemyPet;const auto State=Session->Actor(Owner+TEXT("_pet"));const bool Alive=State&&State->GetNumberField(TEXT("health"))>0;
            if(!Alive){if(Pet){Pet->Destroy();Pet=nullptr;}continue;}
            if(!Pet){const AActor* Master=Owner==TEXT("player")?PC->GetPawn():Enemy.Get();FActorSpawnParameters Spawn;Spawn.SpawnCollisionHandlingOverride=ESpawnActorCollisionHandlingMethod::AdjustIfPossibleButDontSpawnIfColliding;Pet=GetWorld()->SpawnActor<AForestCharacter>(AForestCharacter::StaticClass(),Master->GetActorLocation()+FVector(100,0,0),FRotator::ZeroRotator,Spawn);if(Pet){Pet->GetCharacterMovement()->SetComponentTickEnabled(false);Pet->SetActorScale3D(FVector(.7));Pet->Body->SetRelativeScale3D(FVector(.32,.25,.6));if(auto* Tint=Pet->Body->CreateDynamicMaterialInstance(0))Tint->SetVectorParameterValue(TEXT("BaseColor"),FLinearColor(.75,.75,.62));}}
        }
    }
    if(Exercise.Finished()&&IsRunning())Finish(Exercise.Reason());
    if(!AllowsMovement())PC->StopTraversal();if(Clock()>=Limit)Finish(TEXT("Time limit - F3 for a new round"),TEXT("timeout"));
}
void UDuelSceneComponent::ConsumeEvents()
{
    if(!Session)return;FString Error;TArray<TSharedPtr<FJsonValue>> Events;int32 VisibleIndex=EventCursor;
    FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Session->Core().EventsSince(EventCursor,Error)),Events);EventCursor=Session->Core().EventCount();
    for(const auto& V:Events)
    {
        const auto E=V->AsObject();const FString Type=SceneData::Text(E,TEXT("type")),Actor=SceneData::Text(E,TEXT("actorId"));
        FString Target,Skill,Detail;E->TryGetStringField(TEXT("targetId"),Target);E->TryGetStringField(TEXT("skillId"),Skill);E->TryGetStringField(TEXT("detail"),Detail);
        // Public feedback never exposes a hidden opponent through text, flash or audio.
        // Geometry remains authoritative for the terminal damage/death batch too.
        // Refresh hides a dead model, but must not hide its visible final hit.
        const bool Visible=EventVisibility.FindRef(VisibleIndex);EventVisibility.Remove(VisibleIndex++);if(!Visible)continue;
        if(Type==TEXT("damage")){if(Target==TEXT("player"))PlayerFlash=.14f;else EnemyFlash=.14f;Tone(Actor==TEXT("player")?660:220);}
        else if(Type==TEXT("attack-dodged")||Type==TEXT("attack-parried"))
        {const bool Parry=Type==TEXT("attack-parried");if(Target==TEXT("player")){PlayerAvoid=.22f;PlayerParry=Parry;}else{EnemyAvoid=.22f;EnemyParry=Parry;}Tone(Parry?1100:550);}
        else if(Type==TEXT("cast-started"))Tone(440);
        else if(Type==TEXT("modifier-applied"))Tone(880);
        else if(Type==TEXT("control-applied")||Type==TEXT("interrupted"))Tone(330);
        const TCHAR* Opponent=bFirstRegion?TEXT("Briarback: "):TEXT("Partner: ");
        if(Type!=TEXT("cast-launched"))
        {Feedback=(Actor==TEXT("player")?TEXT("You: "):bFirstRegion&&Actor==TEXT("player_pet")?TEXT("Skeleton: "):Opponent)+Type+(Detail.IsEmpty()?TEXT(""):TEXT("  ")+Detail);FeedbackAge=0;}
        if(Type==TEXT("attack-dodged")||Type==TEXT("attack-parried"))Feedback=FString(Target==TEXT("player")?TEXT("You: "):Opponent)+(Type==TEXT("attack-parried")?TEXT("PARRY - attack blocked"):TEXT("DODGE - attack avoided"));
        if(IsRunning()&&Type==TEXT("cast-failed")&&Actor==TEXT("player"))Status=TEXT("Cast failed: ")+Detail;
    }
}
void UDuelSceneComponent::Tone(float Frequency)
{
    ++SoundRequests;
    auto* Sound=NewObject<USoundWaveProcedural>(this);Sound->SetSampleRate(22050);Sound->NumChannels=1;Sound->Duration=.09f;Sound->bLooping=false;
    TArray<int16> PCM;PCM.SetNum(1984);
    for(int32 I=0;I<PCM.Num();++I)PCM[I]=int16(FMath::Sin(2*PI*Frequency*I/22050)*4000*(1-double(I)/PCM.Num()));
    Sound->QueueAudio(reinterpret_cast<const uint8*>(PCM.GetData()),PCM.Num()*sizeof(int16));
    if(auto* Audio=UGameplayStatics::SpawnSound2D(this,Sound,.35f))
    {
        ActiveSounds.RemoveAll([](auto P){return !P.IsValid();});ActiveSounds.Add(Audio);
        FTimerHandle Handle;TWeakObjectPtr<UAudioComponent> Weak=Audio;
        GetWorld()->GetTimerManager().SetTimer(Handle,[Weak](){if(Weak.IsValid())Weak->Stop();},.12f,false);
    }
}
TArray<FVector2D> UDuelSceneComponent::RouteActor(const FString& Actor,FVector2D Goal) const
{
    const auto* A=Actor==TEXT("player")?Cast<AForestCharacter>(PC->GetPawn()):Enemy.Get();const auto* Nav=FNavigationSystem::GetCurrent<UNavigationSystemV1>(GetWorld());
    if(!A||!Nav||Goal.ContainsNaN()||!Tactics||FMath::Abs(Goal.X)>Tactics->Number(TEXT("boundaryCm"))||FMath::Abs(Goal.Y)>Tactics->Number(TEXT("boundaryCm")))return {};
    FNavLocation End;if(!Nav->ProjectPointToNavigation(FVector(Goal,0),End,FVector(25,25,150))||FVector2D::Distance(Goal,FVector2D(End.Location))>25)return {};
    auto* Path=UNavigationSystemV1::FindPathToLocationSynchronously(GetWorld(),A->GetNavAgentLocation(),End.Location);
    if(!Path||!Path->IsValid()||Path->IsPartial())return {};
    const auto Native=Path->GetPath();auto* Mesh=Native.IsValid()?Native->CastPath<FNavMeshPath>():nullptr;
    if(!Mesh||Mesh->GetPathPoints().Num()<2)return {};
    const auto First=Mesh->GetPathPoints()[0].Location,Last=Mesh->GetPathPoints().Last().Location;
    // Keep the true endpoints; give intermediate funnel corners an inward margin.
    // Following the exact outer polygon edge can fail strict Detour containment.
    Mesh->OffsetFromCorners(5.0);
    if(!Mesh->GetPathPoints()[0].Location.Equals(First)||!Mesh->GetPathPoints().Last().Location.Equals(Last))return {};
    TArray<FVector2D> Points;for(const auto& P:Mesh->GetPathPoints()){if(P.Location.ContainsNaN())return {};Points.Add(FVector2D(P.Location));}return Points;
}
TOptional<FVector2D> UDuelSceneComponent::MoveActor(const FString& Actor,FVector2D Delta,bool Commit)
{
    auto* A=Actor==TEXT("player")?Cast<AForestCharacter>(PC->GetPawn()):Actor==TEXT("enemy")?Enemy.Get():Actor==TEXT("player_pet")?PlayerPet.Get():Actor==TEXT("enemy_pet")?EnemyPet.Get():nullptr;if(!A||Delta.ContainsNaN())return {};
    const FVector Start=A->GetActorLocation();FVector End=Start+FVector(Delta,0);
    FCollisionQueryParams Params(SCENE_QUERY_STAT(DuelShift),false);Params.AddIgnoredActor(A);FHitResult Hit;
    auto Blocked=[&](const TCHAR* Reason)->TOptional<FVector2D>
    {if(Commit&&!Delta.IsNearlyZero()&&Clock()%1000==0)UE_LOG(LogTemp,Display,TEXT("Duel move blocked %s %s start=%s end=%s hit=%s time=%.4f penetrating=%d"),*Actor,Reason,*Start.ToString(),*End.ToString(),*GetNameSafe(Hit.GetActor()),Hit.Time,int32(Hit.bStartPenetrating));return FVector2D(Start);};
    const auto Shape=FCollisionShape::MakeCapsule(A->GetCapsuleComponent()->GetScaledCapsuleRadius(),A->GetCapsuleComponent()->GetScaledCapsuleHalfHeight());
    if(GetWorld()->SweepSingleByChannel(Hit,Start,End,FQuat::Identity,ECC_Pawn,Shape,Params))End=FMath::Lerp(Start,End,FMath::Max(0.f,Hit.Time-.01f));
    if(!Delta.IsNearlyZero()&&FVector::Dist2D(Start,End)<.001)return Blocked(TEXT("capsule-sweep"));
    const auto* Nav=FNavigationSystem::GetCurrent<UNavigationSystemV1>(GetWorld());FNavLocation Ground;
    if(!Nav)return {};
    const auto* Data=Cast<ARecastNavMesh>(Nav->GetDefaultNavDataInstance());FNavLocation From;
    // Funnel corners lie on polygon boundaries. Carry the projected start polygon
    // into the raycast instead of asking the strict containment query to find it again.
    // Projection must preserve XY; it cannot teleport an off-mesh point onto a path.
    if(!Data||!Nav->ProjectPointToNavigation(A->GetNavAgentLocation(),From,FVector(25,25,150),Data)||!From.NodeRef||FVector::Dist2D(Start,From.Location)>.1)return Blocked(TEXT("nav-start"));
    if(!Nav->ProjectPointToNavigation(End,Ground,FVector(25,25,150),Data)||FVector::Dist2D(End,Ground.Location)>.1)return Blocked(TEXT("nav-project"));
    auto ReachesEnd=[&](NavNodeRef Node)
    {FVector NavHit;const bool HitRay=ARecastNavMesh::NavMeshRaycast(Data,Node,From.Location,Ground.Location,NavHit,Data->GetDefaultQueryFilter(),A);if(Commit&&Clock()%1000==0&&HitRay)UE_LOG(LogTemp,Display,TEXT("Duel candidate ray node=%llu from=%s ground=%s hit=%s"),uint64(Node),*From.Location.ToString(),*Ground.Location.ToString(),*NavHit.ToString());return !NavHit.ContainsNaN()&&!HitRay;};
    if(!ReachesEnd(From.NodeRef))
    {
        // Projection chooses one polygon. On a shared edge that may be the wrong
        // side for this ray. Only polygons touching the exact same 3D start qualify.
        TArray<FNavPoly> Polys;Data->GetPolysInBox(FBox(From.Location-FVector(1),From.Location+FVector(1)),Polys,Data->GetDefaultQueryFilter(),A);
        Polys.Sort([](const auto& L,const auto& R){return L.Ref<R.Ref;});bool Clear=false;TSet<NavNodeRef> Seen;Seen.Add(From.NodeRef);
        for(const auto& Poly:Polys)
        {if(!Poly.Ref||Seen.Contains(Poly.Ref))continue;Seen.Add(Poly.Ref);FVector Closest=FVector::ZeroVector;const bool Valid=Data->GetClosestPointOnPoly(Poly.Ref,From.Location,Closest)&&!Closest.ContainsNaN();if(Valid&&Closest.Equals(From.Location,1.e-4)&&ReachesEnd(Poly.Ref)){Clear=true;break;}}
        if(!Clear)return Blocked(TEXT("nav-ray"));
    }
    End.Z=Ground.Location.Z+A->GetCapsuleComponent()->GetScaledCapsuleHalfHeight()+2;
    if(Commit){A->SetActorLocation(End,true,&Hit);A->GetCharacterMovement()->Velocity=(A->GetActorLocation()-Start)/.02f;return FVector2D(A->GetActorLocation());}
    return FVector2D(End);
}
FString UDuelSceneComponent::Snapshot() const{return Session?Session->Core().Snapshot():TEXT("{}");}
FString UDuelSceneComponent::RngSnapshot() const{return Session?Session->RngSnapshot():TEXT("{}");}
FString UDuelSceneComponent::QueryTrace() const{return Session?Session->Core().EligibilityTrace():TEXT("[]");}
FString UDuelSceneComponent::TrainingTrace() const{return Session?Session->Trace():TEXT("[]");}
FVector2D UDuelSceneComponent::RuleFacing(const FString& A) const{return Session?Session->Facing(A):FVector2D::ZeroVector;}
int64 UDuelSceneComponent::Clock() const{return Session?Session->Core().Time():0;}
TSharedPtr<FJsonObject> UDuelSceneComponent::PublicPlayer() const
{const auto P=SceneData::Actor(View,TEXT("player"));return P?SceneData::Parse(SceneData::Encode(P)):nullptr;}
TSharedPtr<FJsonObject> UDuelSceneComponent::PublicEnemy() const
{
    if(!bEnemyVisible)return {};const auto E=SceneData::Actor(View,TEXT("enemy"));if(!E)return {};
    auto Public=MakeShared<FJsonObject>();Public->SetNumberField(TEXT("healthRatio"),SceneData::Number(E,TEXT("health"))/EnemyProfile->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("quantities"))->GetNumberField(TEXT("health")));
    Public->SetField(TEXT("cast"),E->TryGetField(TEXT("cast")));Public->SetArrayField(TEXT("auras"),E->GetArrayField(TEXT("auras")));const TArray<TSharedPtr<FJsonValue>>* ClassAuras=nullptr;if(E->TryGetArrayField(TEXT("classAuras"),ClassAuras))Public->SetArrayField(TEXT("classAuras"),*ClassAuras);return SceneData::Parse(SceneData::Encode(Public));
}
TArray<TSharedPtr<FJsonObject>> UDuelSceneComponent::PlayerSkills() const{return OrderedPlayerSkills;}
FString UDuelSceneComponent::SkillBlockReason(const FString& Key) const
{
    if(PC&&PC->IsPaused())return TEXT("paused");
    return IsRunning()&&Session?Session->CastBlockReason(TEXT("player"),Key,Selected):TEXT("ended");
}
FString UDuelSceneComponent::SkillStatus(const FString& Key) const
{return SkillStatusLabel(SkillBlockReason(Key));}
FString UDuelSceneComponent::SkillStatusLabel(const FString& Reason)
{
    static const TMap<FString,FString> Labels={{TEXT("target"),TEXT("No target")},{TEXT("range"),TEXT("Range")},{TEXT("line-of-sight"),TEXT("No LOS")},{TEXT("moving"),TEXT("Moving")},{TEXT("resource"),TEXT("Resource")},{TEXT("resource-full"),TEXT("Full")},{TEXT("controlled"),TEXT("Controlled")},{TEXT("school-locked"),TEXT("School lock")},{TEXT("casting"),TEXT("Casting")},{TEXT("cooldown"),TEXT("Cooldown")},{TEXT("category-cooldown"),TEXT("Shared CD")},{TEXT("gcd"),TEXT("GCD")},{TEXT("paused"),TEXT("Paused")},{TEXT("path-blocked"),TEXT("Blocked")},{TEXT("ended"),TEXT("Ended")}};
    return Reason.IsEmpty()?FString(TEXT("Ready")):Labels.Contains(Reason)?Labels[Reason]:FString(TEXT("Unavailable"));
}
double UDuelSceneComponent::SkillReadyIn(const TSharedPtr<FJsonObject>& S) const
{
    const auto P=PublicPlayer();if(!P)return 0;double End=0;P->GetObjectField(TEXT("cooldowns"))->TryGetNumberField(S->GetStringField(TEXT("id")),End);
    if(S->GetNumberField(TEXT("gcdMs"))>0)End=FMath::Max(End,P->GetNumberField(TEXT("gcdUntil")));return FMath::Max(0.0,End-Clock());
}
FString UDuelSceneComponent::SkillLabel(const FString& K) const
{
    const TMap<FString,FString> Names={{TEXT("break"),TEXT("Strike")},{TEXT("frost"),TEXT("Frost")},{TEXT("fire"),TEXT("Fire")},{TEXT("guard"),TEXT("Guard")},{TEXT("control"),TEXT("Stun")},{TEXT("interrupt"),TEXT("Interrupt")},{TEXT("recover"),TEXT("Recover")},{TEXT("release"),TEXT("Release")},{TEXT("shift"),TEXT("Shift")},{TEXT("burst"),TEXT("Burst")},{TEXT("basic"),TEXT("Auto")}};
    const auto* Label=Names.Find(K);return Label?*Label:K;
}
