#include "DuelScene.h"
#include "ForestGame.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Engine/Engine.h"
#include "HAL/PlatformProcess.h"
#include "InputKeyEventArgs.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/AutomationTest.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"
#include "UnrealClient.h"

namespace FirstRegionJourneyTest
{
using FObject = TSharedPtr<FJsonObject>;
FObject Parse(const FString& Json)
{
    FObject Object;
    FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Json), Object);
    return Object;
}
FObject Child(const FObject& Object, const TCHAR* Field)
{
    const FObject* Value = nullptr;
    return Object && Object->TryGetObjectField(Field, Value) ? *Value : nullptr;
}
const TCHAR* Jobs[] = {TEXT("barbarian"), TEXT("paladin"), TEXT("assassin"), TEXT("necromancer"), TEXT("druid")};
const FKey JobKeys[] = {EKeys::One, EKeys::Two, EKeys::Three, EKeys::Four, EKeys::Five};
enum class EStep { Select, CheckSlot, ReturnToSelector, Start, Fight, Equip, CheckEquipment, Withdraw, CheckWithdrawal };

// One invocation per OS process. The receipt is test evidence only; gameplay
// never reads it. Both legs load/save exclusively through the product UI.
class FJourney final : public IAutomationLatentCommand
{
public:
    FJourney(FAutomationTestBase* InTest, const FString& Id, bool Resume)
        : Test(InTest), Directory(FPaths::ProjectSavedDir()/TEXT("Automation/FirstRegion")/Id),
          bResume(Resume), Started(FPlatformTime::Seconds()) {}

    bool Update() override
    {
        const double Now = FPlatformTime::Seconds();
        if (Now - Started > 250) return Fail(TEXT("Timed out during the first-region journey"));
        if (Now < NextInput || !GEngine || !GEngine->GameViewport || !GEngine->GameViewport->Viewport) return false;
        UWorld* World = GEngine->GameViewport->GetWorld();
        if (!World || World->WorldType != EWorldType::Game || !World->GetMapName().EndsWith(TEXT("ForestEdge"))) return false;
        auto* PC = Cast<AForestController>(UGameplayStatics::GetPlayerController(World, 0));
        if (!PC || !PC->Duel || !PC->GetPawn()) return false;
        auto& Scene = *PC->Duel;
        const auto State = Parse(Scene.FirstRegionSnapshot());
        if (!State) return Fail(TEXT("Missing first-region scene state"));
        if (PC->IsPaused()) { Tap(PC, EKeys::Enter); NextInput=Now+.3; return false; }
        const FString Job = Jobs[Slot];
        const auto Character = Child(State, TEXT("character"));
        const FString Mode = State->GetStringField(TEXT("mode"));

        switch (Step)
        {
        case EStep::Select:
            if (Mode != TEXT("selector")) return Fail(TEXT("Formal entry did not show the five slots: ") + Mode);
            Tap(PC, JobKeys[Slot]); Step=EStep::CheckSlot; break;
        case EStep::CheckSlot:
            if (Mode!=TEXT("camp") || !Character || State->GetStringField(TEXT("job"))!=Job)
                return Fail(TEXT("Slot did not select the expected character: ")+Job);
            if (Scene.Status!=(bResume?TEXT("Character resumed"):TEXT("Character created and saved")))
                return Fail(TEXT("Expected the selected slot to report its creation / resume result: ")+Job);
            if (!bResume && Character->GetNumberField(TEXT("victories"))!=0) return Fail(TEXT("Fresh slot had an existing award"));
            if (bResume && (Slot==0 || Slot==3) &&
                (Character->GetNumberField(TEXT("victories"))!=1 || Character->GetNumberField(TEXT("level"))!=2 ||
                 !Character->GetBoolField(TEXT("gearEquipped"))))
                return Fail(TEXT("Saved reward, level or equipped item did not survive restart"));
            if(Slot==0 || Slot==3)
                FScreenshotRequest::RequestScreenshot(Directory/(Job+(bResume?TEXT("-reopened.png"):TEXT("-new.png"))),false,false);
            if (!bResume && Slot==1) { Tap(PC,EKeys::F3); Step=EStep::Withdraw; }
            else if (Slot==0 || Slot==3) Step=EStep::Start;
            else { Tap(PC,EKeys::B); Step=EStep::ReturnToSelector; }
            break;
        case EStep::Start:
            Tap(PC,EKeys::F3); Step=EStep::Fight; bArmed=false; bPetOrdered=false; ActualDamage=0; LiveHealth=0; EnemyHits=0; break;
        case EStep::Withdraw:
            if(!Scene.IsRunning()) return Fail(TEXT("Withdrawal check failed to enter the field"));
            Tap(PC,EKeys::F8); Step=EStep::CheckWithdrawal; break;
        case EStep::CheckWithdrawal:
            if(Mode!=TEXT("camp") || !Character || Character->GetNumberField(TEXT("victories"))!=0 ||
                Character->GetNumberField(TEXT("experience"))!=0 || Character->GetNumberField(TEXT("gearRank"))!=0)
                return Fail(TEXT("Withdrawing paid a reward"));
            Tap(PC,EKeys::B); Step=EStep::ReturnToSelector; break;
        case EStep::Fight:
        {
            if (!Scene.IsRunning() && Mode!=TEXT("camp")) return Fail(TEXT("Cannot enter the encounter: ")+Scene.Status);
            const auto Events = Parse(Scene.Snapshot());
            if (!Events || !Events->HasTypedField<EJson::Array>(TEXT("events"))) return Fail(TEXT("Missing live combat"));
            // Compare ordinary non-critical class skill hits on the same monster, plus the actual spawn HP.
            for (const auto& Entry:Events->GetArrayField(TEXT("events")))
            {
                const auto E=Entry->AsObject();
                if(E->GetStringField(TEXT("type"))!=TEXT("damage")) continue;
                const FString Actor=E->GetStringField(TEXT("actorId"));
                if(Actor==TEXT("enemy") && FCString::Atod(*E->GetStringField(TEXT("detail")))>0) EnemyHits=1;
                if(Actor!=TEXT("player") || E->GetStringField(TEXT("targetId"))!=TEXT("enemy")) continue;
                const FString Skill=E->GetStringField(TEXT("skillId"));
                if(Skill.EndsWith(Slot==0?TEXT("/cleave"):TEXT("/boneSpear")))
                    ActualDamage=FMath::Max(ActualDamage,FCString::Atod(*E->GetStringField(TEXT("detail"))));
            }
            if(Scene.IsRunning())
            {
                if(LiveHealth==0)
                {
                    FScreenshotRequest::RequestScreenshot(Directory/(Job+(bResume?TEXT("-second-battle.png"):TEXT("-first-battle.png"))),false,false);
                    const auto P=Scene.PublicPlayer();
                    const auto Profile=Child(Child(State,TEXT("issued")),TEXT("profile"));
                    const auto Quantities=Child(Profile,TEXT("quantities"));
                    if(!P || !Quantities) return Fail(TEXT("Missing issued player/quantities"));
                    LiveHealth=Quantities->GetNumberField(TEXT("health"));
                    const auto ActualActors=Events->GetArrayField(TEXT("actors"));
                    bool Matches=false;
                    for(const auto& Entry:ActualActors) {
                        const auto A=Entry->AsObject();
                        if(A->GetStringField(TEXT("id"))==TEXT("player"))
                        {
                            double Reconstructed=A->GetNumberField(TEXT("health"));
                            for(const auto& V:Events->GetArrayField(TEXT("events")))
                            {
                                const auto E=V->AsObject();
                                if(E->GetStringField(TEXT("type"))==TEXT("damage") && E->GetStringField(TEXT("targetId"))==TEXT("player"))
                                    Reconstructed+=FCString::Atod(*E->GetStringField(TEXT("detail")));
                            }
                            Matches=Reconstructed==LiveHealth;
                        }
                    }
                    if(!Matches) return Fail(TEXT("Issued health differs from the live actor"));
                }
                if(Scene.Selected.IsEmpty()) Tap(PC,EKeys::Tab);
                if(!bArmed && !Scene.Selected.IsEmpty()) { Tap(PC,EKeys::T); bArmed=true; }
                if(Slot==3 && ActualDamage>0 && !bPetOrdered)
                {
                    if(!Scene.PlayerPet) Tap(PC,EKeys::Three);
                    else { Tap(PC,EKeys::Four); bPetOrdered=true; }
                }
                else Tap(PC,EKeys::One);
                if(Slot==0 && Scene.Clock()<6000) Tap(PC,EKeys::Three);
                return WaitFor(Now+.25);
            }
            if(!Character || State->GetStringField(TEXT("outcome"))!=TEXT("victory") ||
                Character->GetNumberField(TEXT("experience"))!=(bResume?200:100) ||
                Character->GetNumberField(TEXT("victories"))!=(bResume?2:1) ||
                ActualDamage<=0 || LiveHealth<=0 || !EnemyHits)
                return Fail(FString::Printf(TEXT("%s did not finish a rewarded fight: %s; damage %.0f HP %.0f enemy hit %d"),*Job,*Scene.Status,ActualDamage,LiveHealth,EnemyHits));
            const FString File=Directory/(Job+TEXT("-combat-proof.json"));
            if (!bResume)
            {
                const FString Receipt=FString::Printf(TEXT("{\"pid\":%u,\"health\":%.0f,\"damage\":%.0f}"),FPlatformProcess::GetCurrentProcessId(),LiveHealth,ActualDamage);
                if(!FFileHelper::SaveStringToFile(Receipt,*File)) return Fail(TEXT("Cannot save comparison evidence"));
                Step=EStep::Equip;
            }
            else
            {
                FString Text;
                const auto Before=FFileHelper::LoadFileToString(Text,*File)?Parse(Text):nullptr;
                if(!Before || Before->GetNumberField(TEXT("pid"))==FPlatformProcess::GetCurrentProcessId() ||
                   LiveHealth<=Before->GetNumberField(TEXT("health")) || ActualDamage<=Before->GetNumberField(TEXT("damage")))
                    return Fail(TEXT("Expected increased live HP and hit damage in the new process: ")+Job);
                Test->AddInfo(FString::Printf(TEXT("%s new PID %u, HP %.0f -> %.0f, matched skill damage %.0f -> %.0f"),
                    *Job,FPlatformProcess::GetCurrentProcessId(),Before->GetNumberField(TEXT("health")),LiveHealth,Before->GetNumberField(TEXT("damage")),ActualDamage));
                Tap(PC,EKeys::B); Step=EStep::ReturnToSelector;
            }
            break;
        }
        case EStep::Equip:
            Tap(PC,EKeys::E); Step=EStep::CheckEquipment; break;
        case EStep::CheckEquipment:
            if (!Character || !Character->GetBoolField(TEXT("gearEquipped")) || Character->GetNumberField(TEXT("level"))!=2)
                return Fail(TEXT("First victory did not produce an equippable reward and level up"));
            Tap(PC,EKeys::B); Step=EStep::ReturnToSelector; break;
        case EStep::ReturnToSelector:
            if(Mode!=TEXT("selector")) return Fail(TEXT("Cannot return to slots"));
            if(++Slot==UE_ARRAY_COUNT(Jobs)) return true;
            Step=EStep::Select; break;
        }
        return WaitFor(Now+.18);
    }
private:
    bool Fail(const FString& Reason) { Test->AddError(Reason); return true; }
    bool WaitFor(double Time) { NextInput=Time; return false; }
    static void Tap(AForestController* PC,FKey Key)
    {
        for(auto Event:{IE_Pressed,IE_Released})
            PC->InputKey(FInputKeyEventArgs(GEngine->GameViewport->Viewport,INPUTDEVICEID_NONE,Key,Event,
                Event==IE_Pressed?1.f:0.f,false,FPlatformTime::Cycles64()));
    }
    FAutomationTestBase* Test;
    FString Directory;
    bool bResume=false,bArmed=false,bPetOrdered=false;
    double Started=0,NextInput=0,ActualDamage=0,LiveHealth=0;
    int32 Slot=0,EnemyHits=0;
    EStep Step=EStep::Select;
};
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FFirstRegionProcessJourney,"Runehaven.FirstRegion.Journey",EAutomationTestFlags::ClientContext|EAutomationTestFlags::EngineFilter)
bool FFirstRegionProcessJourney::RunTest(const FString&)
{
    FString Id; FGuid Guid;
    if(!FParse::Value(FCommandLine::Get(),TEXT("FirstRegionAcceptance="),Id) || !FGuid::ParseExact(Id,EGuidFormats::DigitsWithHyphens,Guid))
    { AddError(TEXT("Requires isolated FirstRegionAcceptance GUID and dedicated -game process")); return false; }
    AddCommand(new FirstRegionJourneyTest::FJourney(this,Guid.ToString(EGuidFormats::Digits),FParse::Param(FCommandLine::Get(),TEXT("FirstRegionResume"))));
    return true;
}
#endif
