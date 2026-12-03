#include "DuelScene.h"
#include "DuelClassesNative.h"
#include "DuelRules.h"
#include "FirstRegionProgress.h"
#include "ForestGame.h"
#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/StaticMesh.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"

namespace
{
constexpr double AttackRangeCm=240;
constexpr int32 AttackRecoveryMs=3200;
const FKey SlotKeys[]={EKeys::One,EKeys::Two,EKeys::Three,EKeys::Four,EKeys::Five};

FString EncodeFirstRegionJson(const TSharedRef<FJsonObject>& Object)
{
    FString Json;
    FJsonSerializer::Serialize(Object,TJsonWriterFactory<>::Create(&Json));
    return Json;
}

FString FirstRegionProfileInput(const FString& Job, const TCHAR* Primary, int32 Power, int32 Vitality)
{
    auto Input=MakeShared<FJsonObject>();
    auto Stats=MakeShared<FJsonObject>();
    Input->SetStringField(TEXT("job"),Job);
    Input->SetNumberField(TEXT("baseLevel"),10);
    Input->SetNumberField(TEXT("jobLevel"),10);
    for(const TCHAR* Stat:{TEXT("str"),TEXT("agi"),TEXT("vit"),TEXT("int"),TEXT("dex"),TEXT("luk")})
        Stats->SetNumberField(Stat,FCString::Strcmp(Stat,Primary)==0?Power:FCString::Strcmp(Stat,TEXT("vit"))==0?Vitality:1);
    Input->SetObjectField(TEXT("stats"),Stats);
    return EncodeFirstRegionJson(Input);
}
}

void UDuelSceneComponent::InitFirstRegion()
{
    FirstRegionPath=FFirstRegionProgress::DefaultPath();
#if WITH_DEV_AUTOMATION_TESTS
    FString AcceptanceId;
    if(FParse::Value(FCommandLine::Get(),TEXT("FirstRegionAcceptance="),AcceptanceId))
    {
        FGuid Id;
        FirstRegionPath=FGuid::Parse(AcceptanceId,Id)&&Id.IsValid()
            ? FPaths::ProjectSavedDir()/TEXT("Automation/FirstRegion")/Id.ToString(EGuidFormats::Digits)/TEXT("Progress.json")
            : FString();
    }
#endif
    if(!FParse::Param(FCommandLine::Get(),TEXT("RunehavenTraining")))SetFirstRegionMode(true);
}

void UDuelSceneComponent::SetFirstRegionMode(bool bEnabled)
{
    if(bEnabled==bFirstRegion||IsRunning()||IsEditingStats()||bFirstRegionRewardPending)return;
    PC->ClearCombatInput();
    OnPause();
    if(Enemy){Enemy->Destroy();Enemy=nullptr;}
    if(PlayerPet){PlayerPet->Destroy();PlayerPet=nullptr;}
    if(EnemyPet){EnemyPet->Destroy();EnemyPet=nullptr;}
    Session.Reset();View.Reset();PlayerProfile.Reset();EnemyProfile.Reset();
    Skills.Reset();OrderedPlayerSkills.Reset();Selected.Reset();
    bEnemyVisible=bAutoAttack=bDrill=bTactical=false;
    FirstRegionJob.Reset();FirstRegionOutcome.Reset();FirstRegionSequence=FirstRegionEnemyAttacks=0;
    if(auto* Pawn=Cast<AForestCharacter>(PC->GetPawn()))
    {
        Pawn->GetCharacterMovement()->StopMovementImmediately();
        Pawn->GetCharacterMovement()->SetComponentTickEnabled(true);
        Pawn->Body->SetRelativeScale3D(FVector(.55,.46,.85));
        Pawn->Body->SetRelativeRotation(FRotator::ZeroRotator);
    }
    bFirstRegion=bEnabled;
    TrainingPanel=ETrainingPanel::None;
    Phase=TEXT("ready");
    if(!bEnabled)
    {
        PlayerJob=TrainingPlayerJob;
        Status=TEXT("Choose a class and start training");
        FirstRegionProgress.Reset();
        return;
    }
    TrainingPlayerJob=PlayerJob;
    FString Error;
    if(!FirstRegionPath.IsEmpty())FirstRegionProgress=FFirstRegionProgress::Open(FirstRegionPath,Error);
    else Error=TEXT("Invalid first-region save path");
    Status=FirstRegionProgress?TEXT("Choose a class to create or resume your character"):TEXT("Save unavailable: ")+Error;
}

const FFirstRegionCharacter* UDuelSceneComponent::FirstRegionCharacter() const
{
    return FirstRegionProgress?FirstRegionProgress->Character(FirstRegionJob):nullptr;
}

bool UDuelSceneComponent::FirstRegionKey(FKey Key)
{
    if(!bFirstRegion)
    {
        if(Key!=EKeys::X||IsRunning()||IsEditingStats())return false;
        SetFirstRegionMode(true);
        return true;
    }
    if(IsRunning())
    {
        if(Key==EKeys::F8){Finish(TEXT("Withdrew to camp"),TEXT("withdrawn"));return true;}
        return Key!=EKeys::Tab&&Key!=EKeys::T&&Key!=EKeys::X&&Key!=EKeys::Q&&Key!=EKeys::E&&Key!=EKeys::R&&
            Key!=EKeys::One&&Key!=EKeys::Two&&Key!=EKeys::Three&&Key!=EKeys::Four&&Key!=EKeys::Five&&Key!=EKeys::Six;
    }
    if(bFirstRegionRewardPending)
    {
        if(Key==EKeys::F3&&!bFirstRegionRewardSuperseded)SaveFirstRegionReward();
        if(Key==EKeys::B&&bFirstRegionRewardSuperseded)
        {
            FString Error;
            auto Latest=FFirstRegionProgress::Open(FirstRegionPath,Error);
            if(!Latest){Status=TEXT("Could not load latest characters: ")+Error;return true;}
            FirstRegionProgress=MoveTemp(Latest);
            bFirstRegionRewardPending=bFirstRegionRewardSuperseded=false;
            FirstRegionJob.Reset();FirstRegionOutcome.Reset();PlayerProfile.Reset();
            FirstRegionSequence=FirstRegionEnemyAttacks=0;
            Phase=TEXT("ready");
            Status=TEXT("Previous encounter closed. Latest saved characters loaded.");
        }
        return true;
    }
    if(Key==EKeys::X){SetFirstRegionMode(false);return true;}
    FString Error;
    if(FirstRegionJob.IsEmpty())
    {
        for(int32 Index=0;Index<UE_ARRAY_COUNT(SlotKeys);++Index)
        {
            if(Key!=SlotKeys[Index])continue;
            if(!FirstRegionProgress&&!FirstRegionPath.IsEmpty())FirstRegionProgress=FFirstRegionProgress::Open(FirstRegionPath,Error);
            if(!FirstRegionProgress){Status=TEXT("Save unavailable: ")+(Error.IsEmpty()?FString(TEXT("Invalid first-region save path")):Error);return true;}
            const FString& Job=DuelClassesV1::Jobs()[Index];
            const bool bExisting=FirstRegionProgress->Character(Job)!=nullptr;
            if(!bExisting&&!FirstRegionProgress->Create(Job,Error)){Status=TEXT("Could not create character: ")+Error;return true;}
            FirstRegionJob=Job;
            FirstRegionOutcome.Reset();FirstRegionSequence=FirstRegionEnemyAttacks=0;
            PlayerProfile.Reset();
            Phase=TEXT("ready");
            Status=bExisting?TEXT("Character resumed"):TEXT("Character created and saved");
            return true;
        }
        if(Key==EKeys::M||Key==EKeys::C||Key==EKeys::G||Key==EKeys::R||Key==EKeys::F3||Key==EKeys::F4||
            Key==EKeys::F5||Key==EKeys::F7||Key==EKeys::F9||Key==EKeys::F11||Key==EKeys::F12)
        {
            SetFirstRegionMode(false);
            return false;
        }
        return true;
    }
    if(Key==EKeys::B)
    {
        FirstRegionJob.Reset();FirstRegionOutcome.Reset();PlayerProfile.Reset();
        FirstRegionSequence=FirstRegionEnemyAttacks=0;
        Phase=TEXT("ready");Status=TEXT("Choose a class to create or resume your character");
    }
    else if(Key==EKeys::F3)StartRound();
    else if(Key==EKeys::E)Status=FirstRegionProgress->Equip(FirstRegionJob,Error)?TEXT("Briar Band equipped and saved"):Error;
    else if(Key==EKeys::G)Status=FirstRegionProgress->Upgrade(FirstRegionJob,Error)?TEXT("Briar Band upgraded and saved"):Error;
    return true;
}

bool UDuelSceneComponent::IssueFirstRegionProfiles(TSharedPtr<const FDuelProfile>& Player,TSharedPtr<const FDuelProfile>& Monster,FString& EnemyCatalog,FString& Error) const
{
    const auto* Character=FirstRegionCharacter();
    if(!Character||!ClassRules){Error=TEXT("Character or class rules unavailable");return false;}
    const auto Bonuses=Character->CombatModifiers();
    const TCHAR* Primary=FirstRegionJob==TEXT("necromancer")||FirstRegionJob==TEXT("druid")?TEXT("int"):TEXT("str");
    Player=ClassRules->CreateProfile(FirstRegionProfileInput(FirstRegionJob,Primary,15+5*Bonuses.GearStatBonus,6+Bonuses.LevelStatBonus),TEXT("player"),Error);
    if(!Player)return false;

    TSharedPtr<FJsonObject> Catalog;
    if(!GrowthRules||!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(GrowthCatalog),Catalog)||!Catalog)
    {Error=TEXT("Briarback rules unavailable");return false;}
    const auto Job=Catalog->GetObjectField(TEXT("jobs"))->GetObjectField(TEXT("swordsman"));
    for(const auto& Value:Job->GetArrayField(TEXT("kit")))
    {
        const auto Row=Value->AsObject();
        if(Row->GetStringField(TEXT("key"))!=TEXT("break"))continue;
        const auto Attack=Row->GetObjectField(TEXT("template"));
        Row->SetNumberField(TEXT("baseCastMs"),1100);
        Row->SetNumberField(TEXT("damageCoefficient"),1.05);
        Attack->SetStringField(TEXT("name"),TEXT("Briar Gore"));
        Attack->SetNumberField(TEXT("range"),AttackRangeCm*10);
        Attack->SetNumberField(TEXT("cost"),0);
        Attack->SetNumberField(TEXT("cooldownMs"),AttackRecoveryMs);
        Attack->SetBoolField(TEXT("interruptible"),true);
    }
    EnemyCatalog=EncodeFirstRegionJson(Catalog.ToSharedRef());
    const auto EnemyRules=FDuelRuleBook::Load(EnemyCatalog,Error);
    if(!EnemyRules)return false;
    Monster=EnemyRules->CreateProfile(FirstRegionProfileInput(TEXT("swordsman"),TEXT("str"),12,4),TEXT("enemy"),Error);
    return Monster.IsValid();
}

const TCHAR* UDuelSceneComponent::FirstRegionEnemyName(){return TEXT("Briarback");}

void UDuelSceneComponent::StartFirstRegionEnemy(UMaterialInterface* Pulse)
{
    FirstRegionSequence=FirstRegionCharacter()->NextEncounterSequence();
    FirstRegionOutcome.Reset();
    FirstRegionEnemyAttacks=0;
    NextFirstRegionAttack=1300;
    Enemy->Tags.Add(TEXT("FirstRegion.Briarback"));
    Enemy->Body->SetRelativeLocation(FVector(0,0,-27));
    Enemy->Body->SetRelativeScale3D(FVector(1.04,.65,.52));
    Enemy->Head->SetRelativeLocation(FVector(49,0,-21));
    Enemy->Head->SetRelativeScale3D(FVector(.48,.45,.34));
    if(Pulse)Enemy->Head->SetMaterial(0,Pulse);
    Enemy->LeftBoot->SetRelativeLocation(FVector(31,-20,-68));
    Enemy->RightBoot->SetRelativeLocation(FVector(31,20,-68));
    if(auto* Cone=LoadObject<UStaticMesh>(nullptr,TEXT("/Engine/BasicShapes/Cone.Cone")))
    {
        for(int32 Index=0;Index<3;++Index)
        {
            auto* Spike=NewObject<UStaticMeshComponent>(Enemy);
            Enemy->AddInstanceComponent(Spike);
            Spike->SetupAttachment(Enemy->GetRootComponent());
            Spike->SetCollisionEnabled(ECollisionEnabled::NoCollision);
            Spike->SetCanEverAffectNavigation(false);
            Spike->SetStaticMesh(Cone);
            Spike->SetRelativeLocation(FVector(22-28*Index,0,10-4*Index));
            Spike->SetRelativeScale3D(FVector(.32,.32,.64-.12*Index));
            Spike->SetRelativeRotation(FRotator(-27,0,0));
            Spike->RegisterComponent();
            if(Pulse)Spike->SetMaterial(0,Pulse);
            if(auto* Tint=Spike->CreateDynamicMaterialInstance(0))Tint->SetVectorParameterValue(TEXT("BaseColor"),FLinearColor(.52f,.74f,.15f));
        }
    }
    if(auto* Tint=Enemy->Head->CreateDynamicMaterialInstance(0))Tint->SetVectorParameterValue(TEXT("BaseColor"),FLinearColor(.61f,.27f,.06f));
    Session->SetTarget(TEXT("enemy"),TEXT("player"));
    Status=TEXT("Briarback approaches. Tab or click to target it.");
}

FVector2D UDuelSceneComponent::FirstRegionEnemyMovement() const
{
    const auto State=Session->Actor(TEXT("enemy"));
    if(const auto Cast=State->TryGetField(TEXT("cast"));Cast&&!Cast->IsNull())return FVector2D::ZeroVector;
    const FVector2D Delta(PC->GetPawn()->GetActorLocation()-Enemy->GetActorLocation());
    if(Delta.Size()<=AttackRangeCm-15&&HasLineOfSight(Enemy,PC->GetPawn()))return FVector2D::ZeroVector;
    return Delta.GetSafeNormal()*.65;
}

void UDuelSceneComponent::ObserveFirstRegionEnemy(int64 At)
{
    if(At<NextFirstRegionAttack||!Session->CastBlockReason(TEXT("enemy"),TEXT("break"),TEXT("player")).IsEmpty())return;
    if(Issue(TEXT("enemy"),TEXT("break")).IsEmpty())
    {
        ++FirstRegionEnemyAttacks;
        NextFirstRegionAttack=At+AttackRecoveryMs;
    }
}

void UDuelSceneComponent::FinishFirstRegion(const FString& Outcome)
{
    FirstRegionOutcome=Outcome;
    bEnemyVisible=false;
    if(Enemy){Enemy->SetActorHiddenInGame(true);Enemy->SetActorEnableCollision(false);}
    if(Outcome==TEXT("victory")&&FirstRegionSequence>0&&Session->Fault().IsEmpty()&&
        !Session->Core().DefenseState(TEXT("enemy")).Alive&&Session->Core().DefenseState(TEXT("player")).Alive)
    {
        bFirstRegionRewardPending=true;
        SaveFirstRegionReward();
        return;
    }
    if(Outcome==TEXT("defeated"))Status=TEXT("Defeated. Camp is ready when you are.");
    else if(Outcome==TEXT("timeout"))Status=TEXT("Time limit reached. Return to the crossing when ready.");
}

void UDuelSceneComponent::SaveFirstRegionReward()
{
    FString Error;
    auto Result=FirstRegionProgress->Reward(FirstRegionJob,FirstRegionSequence,Error);
    if(Result==EFirstRegionReward::Conflict)
    {
        auto Latest=FFirstRegionProgress::Open(FirstRegionPath,Error);
        const auto* LatestSlot=Latest?Latest->Character(FirstRegionJob):nullptr;
        if(Latest&&(!LatestSlot||LatestSlot->NextEncounterSequence()!=FirstRegionSequence))
        {
            bFirstRegionRewardSuperseded=true;
            Status=TEXT("Another save changed this slot's victories. B closes this encounter and loads the latest slots.");
            return;
        }
        if(LatestSlot)
        {
            FirstRegionProgress=MoveTemp(Latest);
            Result=FirstRegionProgress->Reward(FirstRegionJob,FirstRegionSequence,Error);
        }
    }
    bFirstRegionRewardPending=Result==EFirstRegionReward::Failed||Result==EFirstRegionReward::Conflict;
    Status=bFirstRegionRewardPending?TEXT("Victory save failed. F3 to retry. ")+Error:TEXT("Briarback defeated. Expedition rewards saved.");
}

FString UDuelSceneComponent::FirstRegionSnapshot() const
{
    auto Out=MakeShared<FJsonObject>();
    Out->SetStringField(TEXT("mode"),!bFirstRegion?TEXT("training"):IsRunning()?TEXT("encounter"):FirstRegionJob.IsEmpty()?TEXT("selector"):TEXT("camp"));
    Out->SetStringField(TEXT("job"),FirstRegionJob);
    Out->SetStringField(TEXT("outcome"),FirstRegionOutcome);
    Out->SetStringField(TEXT("enemyName"),FirstRegionEnemyName());
    Out->SetNumberField(TEXT("encounterSequence"),FirstRegionSequence);
    Out->SetNumberField(TEXT("enemyAttacks"),FirstRegionEnemyAttacks);
    Out->SetBoolField(TEXT("rewardPending"),bFirstRegionRewardPending);
    Out->SetBoolField(TEXT("rewardSuperseded"),bFirstRegionRewardSuperseded);
    if(const auto* Character=FirstRegionCharacter())
    {
        auto Slot=MakeShared<FJsonObject>();
        Slot->SetNumberField(TEXT("experience"),Character->Experience);
        Slot->SetNumberField(TEXT("victories"),Character->Victories);
        Slot->SetNumberField(TEXT("level"),Character->Level());
        Slot->SetNumberField(TEXT("gearRank"),Character->GearRank);
        Slot->SetBoolField(TEXT("gearEquipped"),Character->bGearEquipped);
        Out->SetObjectField(TEXT("character"),Slot);
    }
    else Out->SetField(TEXT("character"),MakeShared<FJsonValueNull>());
    if(bFirstRegion&&PlayerProfile)Out->SetObjectField(TEXT("issued"),PlayerProfile);
    else Out->SetField(TEXT("issued"),MakeShared<FJsonValueNull>());
    return EncodeFirstRegionJson(Out);
}
