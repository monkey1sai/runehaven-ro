#include "DuelRoundNotes.h"
#include "DuelMagePractice.h"
#include "DuelTraining.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Dom/JsonObject.h"
#include "Misc/AutomationTest.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"
namespace NotesTest
{
using Obj=TSharedPtr<FJsonObject>;
Obj Parse(const FString& S){Obj O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
FString Encode(const Obj& O){FString S;FJsonSerializer::Serialize(O.ToSharedRef(),TJsonWriterFactory<>::Create(&S));return S;}
FString Load(const TCHAR* N){FString S;FFileHelper::LoadFileToString(S,*(FPaths::ProjectDir()/TEXT("SourceData")/N));return S;}
const FString Issued=TEXT("{\"skills\":[{\"id\":\"burst\",\"key\":\"burst\",\"effects\":[{\"type\":\"modifier\",\"kind\":\"attack\",\"durationMs\":5000}]},{\"id\":\"frost\",\"key\":\"frost\"},{\"id\":\"interrupt\",\"key\":\"interrupt\"},{\"id\":\"recover\",\"key\":\"recover\"}]}");
Obj Event(int64 At,const TCHAR* Type,const TCHAR* Skill=TEXT("frost"),const TCHAR* Actor=TEXT("player"),const TCHAR* Target=TEXT("enemy"),const TCHAR* Detail=TEXT(""))
{auto O=MakeShared<FJsonObject>();O->SetNumberField(TEXT("at"),At);O->SetStringField(TEXT("type"),Type);O->SetStringField(TEXT("skillId"),Skill);O->SetStringField(TEXT("actorId"),Actor);O->SetStringField(TEXT("targetId"),Target);O->SetStringField(TEXT("detail"),Detail);return O;}
void Observe(FDuelRoundNotes& N,int32 I,const Obj& E,bool Visible=true){N.Observe(I,E->GetNumberField(TEXT("at")),FDuelRoundNotes::PublicEvent(E,Visible));}
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FMagePracticeContracts,"Runehaven.Practice.Contracts",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FMagePracticeContracts::RunTest(const FString&)
{
    using namespace NotesTest;FString Error;const auto Rules=FDuelRuleBook::Load(Load(TEXT("catalog.json")),Error);if(!TestTrue(TEXT("Rules available"),Rules.IsValid()))return false;
    const auto Builds=Load(TEXT("custom-comparison-v1.json")),Strategies=Load(TEXT("mage-strategy-v1.json"));const auto P=FDuelMagePractice::Load(Builds,Strategies,*Rules,Error);
    if(!TestTrue(TEXT("Two existing mixed profiles and five strategies"),P.IsValid()))return false;
    for(int32 I=0;I<2;++I){const auto S=Parse(P->Profile(I)->SnapshotJson())->GetObjectField(TEXT("profile"));TestEqual(TEXT("Equal cost135"),S->GetObjectField(TEXT("ledger"))->GetNumberField(TEXT("spent")),135.);TestEqual(TEXT("Issued INT varies"),S->GetObjectField(TEXT("stats"))->GetNumberField(TEXT("int")),I?18.:24.);}
    TestFalse(TEXT("Control is original null strategy"),P->Strategy(0).IsValid());for(int32 I=1;I<5;++I)TestTrue(TEXT("Optional policy exists"),P->Strategy(I).IsValid());TestFalse(TEXT("Out of range profile"),P->Profile(2).IsValid());
    TestTrue(TEXT("Exact supported context"),FDuelMagePractice::Eligible(TEXT("magician"),TEXT("magician"),EDuelStyle::Aggressive,TEXT("RH-UE-TACTICS-v1")));
    TestFalse(TEXT("Control also rejects other class"),FDuelMagePractice::Eligible(TEXT("swordsman"),TEXT("magician"),EDuelStyle::Aggressive,TEXT("RH-UE-TACTICS-v1")));TestFalse(TEXT("Other style rejected"),FDuelMagePractice::Eligible(TEXT("magician"),TEXT("magician"),EDuelStyle::Defensive,TEXT("RH-UE-TACTICS-v1")));TestFalse(TEXT("V4 rejected"),FDuelMagePractice::Eligible(TEXT("magician"),TEXT("magician"),EDuelStyle::Aggressive,TEXT("RH-UE-TACTICS-v4")));
    TestFalse(TEXT("Wrong version unavailable"),FDuelMagePractice::Load(Builds.Replace(TEXT("RH-UE-CUSTOM-COMPARE-v1"),TEXT("other")),Strategies,*Rules,Error).IsValid());
    auto Bad=Parse(Builds);auto& Rows=Bad->GetObjectField(TEXT("customBuilds"))->Values[TEXT("magician")];auto Copy=Rows->AsArray();const auto Duplicate=Copy[1];Copy.Add(Duplicate);Rows=MakeShared<FJsonValueArray>(Copy);TestFalse(TEXT("Duplicate mixed id rejected"),FDuelMagePractice::Load(Encode(Bad),Strategies,*Rules,Error).IsValid());
    TestFalse(TEXT("Strategy corruption unavailable"),FDuelMagePractice::Load(Builds,TEXT("{}"),*Rules,Error).IsValid());return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FNotesBoundaries,"Runehaven.Practice.NotesBoundaries",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FNotesBoundaries::RunTest(const FString&)
{
    using namespace NotesTest;FDuelRoundNotes N;N.Begin(TEXT("{\"mixed\":\"A\"}"),Issued);
    Observe(N,0,Event(0,TEXT("cast-launched"),TEXT("burst")));Observe(N,1,Event(4999,TEXT("cast-launched")));Observe(N,1,Event(4999,TEXT("cast-launched")));Observe(N,2,Event(5000,TEXT("cast-launched")));
    Observe(N,3,Event(5001,TEXT("cast-launched"),TEXT("burst")));Observe(N,4,Event(5002,TEXT("cast-launched")));Observe(N,5,Event(5002,TEXT("death"),TEXT(""),TEXT("enemy")));
    Observe(N,6,Event(5002,TEXT("interrupted"),TEXT("interrupt")));Observe(N,7,Event(5002,TEXT("interrupt-missed"),TEXT("interrupt")));
    Observe(N,8,Event(5002,TEXT("resource-restored"),TEXT("recover"),TEXT("player"),TEXT("player"),TEXT("0")));Observe(N,9,Event(5002,TEXT("cast-cancelled"),TEXT("recover"),TEXT("player"),TEXT("player"),TEXT("interrupt")));
    const auto R=Parse(N.Complete(TEXT("victory"),5002)),M=R->GetObjectField(TEXT("metrics"));TestTrue(TEXT("Complete observation"),R->GetBoolField(TEXT("valid")));TestEqual(TEXT("Half-open expiry and duplicate excluded; lethal sequence included"),M->GetNumberField(TEXT("burstMainLaunches")),2.);TestEqual(TEXT("Recovery completed even at capped zero delta"),M->GetNumberField(TEXT("recoveries")),1.);TestEqual(TEXT("Recovery cancellation distinct"),M->GetNumberField(TEXT("recoveryCancelled")),1.);TestEqual(TEXT("Successful interrupt separate"),M->GetNumberField(TEXT("interrupts")),1.);TestEqual(TEXT("Empty separate"),M->GetNumberField(TEXT("emptyInterrupts")),1.);TestTrue(TEXT("Complete exactly once"),N.Complete(TEXT("victory"),5002).IsEmpty());
    for(int32 Case=0;Case<8;++Case){FDuelRoundNotes U;U.Begin(TEXT("{}"),Case==7?TEXT("{\"skills\":[1]}"):Issued);auto E=Event(1,TEXT("resource-restored"),TEXT("recover"),TEXT("player"),TEXT("player"),TEXT("50"));if(Case==1)E->RemoveField(TEXT("detail"));if(Case==2)E->SetStringField(TEXT("detail"),TEXT("no"));if(Case==3)E->SetStringField(TEXT("skillId"),TEXT("unknown"));if(Case==4)E->SetNumberField(TEXT("at"),-1);if(Case==5)U.Invalidate();if(Case==6){E->SetStringField(TEXT("actorId"),TEXT("intruder"));U.Observe(0,1,E);}else Observe(U,Case==0?1:0,E);const auto Bad=Parse(U.Complete(TEXT("stopped"),2));TestFalse(TEXT("Malformed/gap is invalid"),Bad->GetBoolField(TEXT("valid")));TestTrue(TEXT("Invalid totals UNKNOWN"),Bad->GetObjectField(TEXT("metrics"))->TryGetField(TEXT("recoveries"))->IsNull());}
    FDuelRoundNotes Empty;Empty.Begin(TEXT("{}"),Issued);Observe(Empty,0,Event(0,TEXT("cast-launched"),TEXT("burst")));TestEqual(TEXT("Unfilled buff not inferred successful"),Parse(Empty.Complete(TEXT("stopped"),100))->GetObjectField(TEXT("metrics"))->GetNumberField(TEXT("unfilledBursts")),1.);
    FDuelRoundNotes Hidden;Hidden.Begin(TEXT("{}"),Issued);Observe(Hidden,0,Event(0,TEXT("resource-restored"),TEXT("secret-skill"),TEXT("enemy"),TEXT("enemy"),TEXT("secret-resource")),false);Observe(Hidden,1,Event(1,TEXT("cast-cancelled"),TEXT("recover"),TEXT("player"),TEXT("player"),TEXT("secret-school")),false);
    const FString Safe=Hidden.Complete(TEXT("stopped"),2);TestFalse(TEXT("No private payload"),Safe.Contains(TEXT("secret")));auto Visible=FDuelRoundNotes::PublicEvent(Event(1,TEXT("interrupted"),TEXT("secret-skill"),TEXT("enemy"),TEXT("player"),TEXT("secret-school")),true);TestFalse(TEXT("Visible opponent skill ID still stripped"),Visible->HasField(TEXT("skillId")));TestFalse(TEXT("Visible opponent school stripped"),Visible->HasField(TEXT("detail")));return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FNotesTraining,"Runehaven.Practice.NotesTraining",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FNotesTraining::RunTest(const FString&)
{
    using namespace NotesTest;FString Error;const auto Catalog=Load(TEXT("catalog.json")),Attack=Load(TEXT("attack-v2.json"));const auto Rules=FDuelRuleBook::Load(Catalog,Error);const auto Book=FDuelMagePractice::Load(Load(TEXT("custom-comparison-v1.json")),Load(TEXT("mage-strategy-v1.json")),*Rules,Error);const auto P=Book->Profile(0),E=Rules->CreateProfile(TEXT("{\"job\":\"magician\",\"stats\":{\"str\":1,\"agi\":1,\"vit\":1,\"int\":40,\"dex\":1,\"luk\":1}}"),TEXT("enemy"),Error);
    auto Make=[&](){FDuelArena A;A.Position=[](const FString& Id){return Id==TEXT("player")?FVector2D(0,0):FVector2D(0,200);};A.LineOfSight=[](const FString&,const FString&){return true;};A.Move=[](const FString&,FVector2D,bool)->TOptional<FVector2D>{return {};};return FDuelTraining::Create(Catalog,Attack,P,E,A,Error);};auto X=Make(),Y=Make();if(!TestTrue(TEXT("Real rule fixtures"),X&&Y))return false;
    FDuelRoundNotes N;N.Begin(TEXT("{}"),P->SnapshotJson());X->Core().ObserveEvents([&](int32 I,const FString&,const FString&){TArray<TSharedPtr<FJsonValue>> Events;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(X->Core().EventsSince(I,Error)),Events);Observe(N,I,Events[0]->AsObject());});
    for(auto* S:{X.Get(),Y.Get()}){auto Cast=[&](const TCHAR* K,const TCHAR* Who=TEXT("player")){FDuelAction A;A.Key=K;A.Target=FString(Who)==TEXT("player")?TEXT("enemy"):TEXT("player");return Parse(S->Execute(Who,A))->GetBoolField(TEXT("ok"));};TestTrue(TEXT("Legal burst"),Cast(TEXT("burst")));TestTrue(TEXT("Legal main after burst"),Cast(TEXT("frost")));S->AdvanceTo(2000,Error);TestTrue(TEXT("Legal enemy readbar"),Cast(TEXT("frost"),TEXT("enemy")));TestTrue(TEXT("Manual legal interrupt"),Cast(TEXT("interrupt")));S->AdvanceTo(4000,Error);TestTrue(TEXT("Legal recovery"),Cast(TEXT("recover")));S->AdvanceTo(10000,Error);}
    for(auto* S:{X.Get(),Y.Get()})
    {
        S->AdvanceTo(14000,Error);FDuelAction A;A.Key=TEXT("guard");TestTrue(TEXT("Legal spend prevents resource-full recovery"),Parse(S->Execute(TEXT("player"),A))->GetBoolField(TEXT("ok")));A.Key=TEXT("recover");TestTrue(TEXT("Real second recovery begins after issued cooldown"),Parse(S->Execute(TEXT("player"),A))->GetBoolField(TEXT("ok")));A.Type=TEXT("cancel");TestTrue(TEXT("Real manual cancel"),Parse(S->Execute(TEXT("player"),A))->GetBoolField(TEXT("ok")));
        S->AdvanceTo(16000,Error);A=FDuelAction();A.Key=TEXT("frost");A.Target=TEXT("enemy");TestTrue(TEXT("Real player readbar"),Parse(S->Execute(TEXT("player"),A))->GetBoolField(TEXT("ok")));A.Key=TEXT("interrupt");A.Target=TEXT("player");TestTrue(TEXT("Real enemy interrupt"),Parse(S->Execute(TEXT("enemy"),A))->GetBoolField(TEXT("ok")));S->AdvanceTo(18000,Error);
    }
    TestEqual(TEXT("Passive observer leaves core identical"),X->Core().Snapshot(),Y->Core().Snapshot());TestEqual(TEXT("Passive observer leaves RNG identical"),X->RngSnapshot(),Y->RngSnapshot());TestEqual(TEXT("Passive observer leaves commands identical"),X->Trace(),Y->Trace());const FString Result=N.Complete(TEXT("stopped"),18000);const auto R=Parse(Result),M=R->GetObjectField(TEXT("metrics"));TestTrue(TEXT("Real event observer valid"),R->GetBoolField(TEXT("valid")));TestEqual(TEXT("Real burst followup"),M->GetNumberField(TEXT("burstMainLaunches")),1.);TestEqual(TEXT("Real interrupt"),M->GetNumberField(TEXT("interrupts")),1.);TestEqual(TEXT("Real recovery"),M->GetNumberField(TEXT("recoveries")),1.);TestEqual(TEXT("Real recovery cancelled"),M->GetNumberField(TEXT("recoveryCancelled")),1.);TestTrue(TEXT("Actual manual reason preserved"),Result.Contains(TEXT("manual")));
    bool EnemyInterrupt=false;for(const auto& V:R->GetArrayField(TEXT("events"))){const auto Evt=V->AsObject();if(Evt->GetStringField(TEXT("actor"))==TEXT("enemy")&&Evt->GetStringField(TEXT("kind"))==TEXT("interrupted"))EnemyInterrupt=true;}TestTrue(TEXT("Visible enemy interruption retained"),EnemyInterrupt);
    FString Output;if(FParse::Value(FCommandLine::Get(),TEXT("ReportExportPath="),Output))
    {IFileManager::Get().MakeDirectory(*Output,true);FFileHelper::SaveStringToFile(Result,*(Output/TEXT("notes-training-result.json")));FFileHelper::SaveStringToFile(X->Core().Snapshot(),*(Output/TEXT("notes-training-core.json")));FFileHelper::SaveStringToFile(Y->Core().Snapshot(),*(Output/TEXT("notes-training-mirror-core.json")));FFileHelper::SaveStringToFile(X->Trace(),*(Output/TEXT("notes-training-trace.json")));FFileHelper::SaveStringToFile(P->SnapshotJson(),*(Output/TEXT("notes-training-issued.json")));}return true;
}
#endif
