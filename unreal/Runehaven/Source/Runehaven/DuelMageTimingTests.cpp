#include "DuelTraining.h"
#include "DuelRules.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Dom/JsonObject.h"
#include "Misc/AutomationTest.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"

namespace MageTimingTest
{
using Obj=TSharedPtr<FJsonObject>;
Obj Parse(const FString& S){Obj O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
FString Load(const TCHAR* Name){FString S;FFileHelper::LoadFileToString(S,*(FPaths::ProjectDir()/TEXT("SourceData")/Name));return S;}
FString Encode(const Obj& O){FString S;FJsonSerializer::Serialize(O.ToSharedRef(),TJsonWriterFactory<>::Create(&S));return S;}
FDuelAction Cast(const TCHAR* Key){FDuelAction A;A.Key=Key;return A;}
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FMageTimingBoundaries,"Runehaven.Balance.MageTimingBoundaries",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FMageTimingBoundaries::RunTest(const FString&)
{
    using namespace MageTimingTest;FString Error,Output;FParse::Value(FCommandLine::Get(),TEXT("ReportExportPath="),Output);
    const FString Catalog=Load(TEXT("catalog.json")),Attack=Load(TEXT("attack-v2.json"));const auto Book=FDuelRuleBook::Load(Catalog,Error);if(!TestTrue(TEXT("RuleBook"),Book.IsValid()))return false;
    const auto Builds=Parse(Load(TEXT("custom-comparison-v1.json")))->GetObjectField(TEXT("customBuilds"))->GetArrayField(TEXT("magician"));
    for(int32 Build=0;Build<3;++Build)for(int32 Mode=0;Mode<6;++Mode)
    {
        auto Input=MakeShared<FJsonObject>(),Stats=MakeShared<FJsonObject>();const TCHAR* Names[]={TEXT("str"),TEXT("agi"),TEXT("vit"),TEXT("int"),TEXT("dex"),TEXT("luk")};
        for(int32 I=0;I<6;++I)Stats->SetNumberField(Names[I],Builds[Build]->AsObject()->GetArrayField(TEXT("stats"))[I]->AsNumber());Input->SetStringField(TEXT("job"),TEXT("magician"));Input->SetObjectField(TEXT("stats"),Stats);
        const auto P=Book->CreateProfile(Encode(Input),TEXT("player"),Error),E=Book->CreateProfile(Encode(Input),TEXT("enemy"),Error);if(!TestTrue(TEXT("Issued profiles"),P&&E))return false;
        FDuelArena Arena;Arena.Position=[](const FString& A){return A==TEXT("player")?FVector2D(0,0):FVector2D(0,200);};Arena.Move=[](const FString&,FVector2D D,bool)->TOptional<FVector2D>{return D;};Arena.LineOfSight=[](const FString&,const FString&){return true;};
        auto S=FDuelTraining::Create(Catalog,Attack,P,E,Arena,Error,7);if(!TestTrue(TEXT("Training"),bool(S)))return false;
        S->SetTarget(TEXT("player"),TEXT("enemy"));S->SetTarget(TEXT("enemy"),TEXT("player"));
        const auto Recover=S->Skill(TEXT("player"),TEXT("recover"));const int64 Start=1000,End=Start+int64(Recover->GetNumberField(TEXT("castMs")));
        const double Cap=S->Profile(TEXT("player"))->GetNumberField(TEXT("resourceMax")),Drain=S->Skill(TEXT("player"),TEXT("burst"))->GetNumberField(TEXT("cost")),InterruptCost=S->Skill(TEXT("enemy"),TEXT("interrupt"))->GetNumberField(TEXT("cost"));
        TestEqual(TEXT("Full resource recovery rejected"),Parse(S->Execute(TEXT("player"),Cast(TEXT("recover"))))->GetStringField(TEXT("reason")),FString(TEXT("resource-full")));
        TestTrue(TEXT("Normal utility drains resource"),Parse(S->Execute(TEXT("player"),Cast(TEXT("burst"))))->GetBoolField(TEXT("ok")));
        TestTrue(TEXT("Recovery queued"),S->Queue(Start,TEXT("player"),Cast(TEXT("recover"))));
        const int64 InterruptAt=Mode==0?Start-1:Mode==1?End-1:Mode==2?End:End+1;
        if(Mode<4)TestTrue(TEXT("Interrupt queued"),S->Queue(InterruptAt,TEXT("enemy"),Cast(TEXT("interrupt"))));
        if(Mode==5){FDuelAction Move;Move.Type=TEXT("move");Move.Direction={1,0};TestTrue(TEXT("Move cancellation queued"),S->Queue(End-1,TEXT("player"),Move));}
        TestTrue(TEXT("Advance exact boundary"),S->AdvanceTo(End+1,Error));TestTrue(TEXT("No fault"),S->Fault().IsEmpty());
        const bool Interrupted=Mode==1||Mode==2,Cancelled=Mode==5,Completed=!Interrupted&&!Cancelled;
        TestEqual(TEXT("Recovery payment and cap"),S->Actor(TEXT("player"))->GetNumberField(TEXT("resource")),Completed?Cap:Cap-Drain);
        const auto Core=Parse(S->Core().Snapshot());int32 Restored=0,Success=0,Missed=0;for(const auto& V:Core->GetArrayField(TEXT("events")))
        {const auto O=V->AsObject();const auto Type=O->GetStringField(TEXT("type"));if(Type==TEXT("resource-restored")){++Restored;TestEqual(TEXT("Actual recovery clipped to missing amount"),FCString::Atod(*O->GetStringField(TEXT("detail"))),Drain);}if(Type==TEXT("interrupted"))++Success;if(Type==TEXT("interrupt-missed"))++Missed;}
        TestEqual(TEXT("Completed recovery only"),Restored,Completed?1:0);TestEqual(TEXT("Inside or exact deadline succeeds"),Success,Interrupted?1:0);TestEqual(TEXT("Early and late are empty interrupts"),Missed,Mode==0||Mode==3?1:0);
        if(Mode<4){TestEqual(TEXT("Empty and successful interrupts pay same exact cost"),S->Actor(TEXT("enemy"))->GetNumberField(TEXT("resource")),Cap-InterruptCost);TestEqual(TEXT("Interrupt cooldown applies even when empty"),S->Core().OwnBlockReason(TEXT("enemy"),S->Skill(TEXT("enemy"),TEXT("interrupt"))->GetStringField(TEXT("id"))),FString(TEXT("cooldown")));}
        if(Interrupted){TestEqual(TEXT("Recovery arcane school locked"),S->CastBlockReason(TEXT("player"),TEXT("recover")),FString(TEXT("school-locked")));TestEqual(TEXT("Other school remains legal"),S->CastBlockReason(TEXT("player"),TEXT("frost")),FString());TestTrue(TEXT("Other school actual cast accepted"),Parse(S->Execute(TEXT("player"),Cast(TEXT("frost"))))->GetBoolField(TEXT("ok")));}
        if(Cancelled)TestTrue(TEXT("Movement cancelled without recovery"),S->Actor(TEXT("player"))->TryGetField(TEXT("cast"))->IsNull());
        if(!Output.IsEmpty())
        {auto O=MakeShared<FJsonObject>();O->SetStringField(TEXT("build"),Builds[Build]->AsObject()->GetStringField(TEXT("id")));O->SetNumberField(TEXT("mode"),Mode);O->SetNumberField(TEXT("recoverStart"),Start);O->SetNumberField(TEXT("recoverEnd"),End);O->SetNumberField(TEXT("interruptAt"),InterruptAt);O->SetObjectField(TEXT("issued"),S->Profile(TEXT("player")));O->SetObjectField(TEXT("core"),Parse(S->Core().Snapshot()));TestTrue(TEXT("Timing evidence retained"),FFileHelper::SaveStringToFile(Encode(O),*(Output/FString::Printf(TEXT("timing-%d-%d.json"),Build,Mode))));}
    }
    return true;
}
#endif
