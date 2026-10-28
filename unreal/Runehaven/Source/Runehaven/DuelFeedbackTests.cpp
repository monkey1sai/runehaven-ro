#include "DuelFeedback.h"
#include "DuelTraining.h"
#include "DuelRules.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Dom/JsonObject.h"
#include "Misc/AutomationTest.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"

namespace FeedbackTests
{
using Obj=TSharedPtr<FJsonObject>;
Obj Parse(const FString& S){Obj O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
FString Encode(const Obj& O){FString S;FJsonSerializer::Serialize(O.ToSharedRef(),TJsonWriterFactory<>::Create(&S));return S;}
FString Load(const TCHAR* Name){FString S;FFileHelper::LoadFileToString(S,*(FPaths::ProjectDir()/TEXT("SourceData")/Name));return S;}
FString Input(){return TEXT("{\"job\":\"magician\",\"stats\":{\"str\":1,\"agi\":1,\"vit\":1,\"int\":40,\"dex\":1,\"luk\":1}}");}
const FString Issued=TEXT("{\"skills\":[{\"id\":\"skill\",\"cost\":100},{\"id\":\"restore\",\"cost\":0}]}");
Obj E(int64 At,const TCHAR* Type,const TCHAR* Actor=TEXT("player"),const TCHAR* Target=TEXT("enemy"),const TCHAR* Detail=TEXT(""),const TCHAR* Skill=TEXT("skill"))
{auto O=MakeShared<FJsonObject>();O->SetNumberField(TEXT("at"),At);O->SetStringField(TEXT("type"),Type);O->SetStringField(TEXT("actorId"),Actor);O->SetStringField(TEXT("targetId"),Target);O->SetStringField(TEXT("detail"),Detail);O->SetStringField(TEXT("skillId"),Skill);return O;}
Obj Metrics(const FString& S){return Parse(S)->GetObjectField(TEXT("metrics"));}
void Event(FDuelFeedback& F,int32 I,const Obj& O,double R,bool Visible=true){F.Observe(I,O->GetNumberField(TEXT("at")),FDuelFeedback::PublicEvent(O,Visible),R);}
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FFeedbackOrder,"Runehaven.Feedback.Order",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FFeedbackOrder::RunTest(const FString&)
{
    using namespace FeedbackTests;FDuelFeedback F;F.Begin(TEXT("{}"),Issued,TEXT("source"),500);
    Event(F,0,E(10,TEXT("cast-started")),500);Event(F,1,E(10,TEXT("cast-cancelled")),500);
    Event(F,2,E(10,TEXT("cast-started")),500);Event(F,3,E(10,TEXT("cast-launched")),400);
    Event(F,3,E(10,TEXT("cast-launched")),400); // stable index duplicate, not a second payment
    Event(F,4,E(10,TEXT("damage"),TEXT("player"),TEXT("enemy"),TEXT("900")),400);
    Event(F,5,E(10,TEXT("cast-launched"),TEXT("player"),TEXT("player"),TEXT(""),TEXT("restore")),400);
    Event(F,6,E(10,TEXT("resource-restored"),TEXT("player"),TEXT("player"),TEXT("50"),TEXT("restore")),450);
    Event(F,7,E(10,TEXT("interrupted")),450);Event(F,8,E(10,TEXT("interrupt-missed")),450);
    Event(F,9,E(10,TEXT("control-immune")),450);Event(F,10,E(10,TEXT("control-applied")),450);
    Event(F,11,E(10,TEXT("interrupted"),TEXT("enemy"),TEXT("player")),450);
    const auto M=Metrics(F.Complete(TEXT("stopped"),11,450));
    TestEqual(TEXT("Cancelled cast has no payment; duplicate ignored"),M->GetNumberField(TEXT("paid")),100.);
    TestEqual(TEXT("Same-ms launch then actual restore"),M->GetNumberField(TEXT("restored")),50.);
    TestEqual(TEXT("Recorded damage may include overkill"),M->GetNumberField(TEXT("damage")),900.);
    TestEqual(TEXT("Only own successful interrupt"),M->GetNumberField(TEXT("interrupts")),1.);TestEqual(TEXT("Empty interrupt separate"),M->GetNumberField(TEXT("emptyInterrupts")),1.);
    TestEqual(TEXT("Immune is not control success"),M->GetNumberField(TEXT("controls")),1.);TestEqual(TEXT("Own cancellation"),M->GetNumberField(TEXT("cancelled")),1.);
    TestTrue(TEXT("One completion only"),F.Complete(TEXT("victory"),12,450).IsEmpty());
    return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FFeedbackUnknown,"Runehaven.Feedback.Unknown",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FFeedbackUnknown::RunTest(const FString&)
{
    using namespace FeedbackTests;
    for(int32 Case=0;Case<6;++Case)
    {
        FDuelFeedback F;F.Begin(TEXT("{}"),Issued,TEXT("source"),500);
        Event(F,0,E(10,TEXT("cast-started")),500);
        if(Case==0)Event(F,2,E(11,TEXT("damage"),TEXT("player"),TEXT("enemy"),TEXT("10")),500);
        if(Case==1)Event(F,1,E(9,TEXT("damage"),TEXT("player"),TEXT("enemy"),TEXT("10")),500);
        if(Case==2)Event(F,1,E(11,TEXT("damage"),TEXT("player"),TEXT("enemy"),TEXT("not-number")),500);
        if(Case==3){auto O=E(11,TEXT("damage"));O->RemoveField(TEXT("targetId"));Event(F,1,O,500);}
        if(Case==4)F.Invalidate();
        if(Case==5){auto O=E(11,TEXT("damage"));O->RemoveField(TEXT("at"));F.Observe(1,11,O,500);}
        const auto M=Metrics(F.Complete(TEXT("timeout"),20,500));
        TestTrue(FString::Printf(TEXT("Gap/order/malformed case %d is UNKNOWN"),Case),M->TryGetField(TEXT("damage"))->IsNull());
    }
    FDuelFeedback F;F.Begin(TEXT("{}"),Issued,TEXT("source"),500);
    // Wrong debit and compensating wrong credit must still fail event-level accounting.
    Event(F,0,E(0,TEXT("cast-launched")),450);Event(F,1,E(0,TEXT("resource-restored"),TEXT("player"),TEXT("player"),TEXT("100")),500);
    const auto M=Metrics(F.Complete(TEXT("stopped"),1,500));
    TestTrue(TEXT("Offsetting ledger errors UNKNOWN"),M->TryGetField(TEXT("paid"))->IsNull());
    TestEqual(TEXT("Independent observed zero remains known"),M->GetNumberField(TEXT("damage")),0.);
    return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FFeedbackVisibility,"Runehaven.Feedback.Visibility",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FFeedbackVisibility::RunTest(const FString&)
{
    using namespace FeedbackTests;FDuelFeedback F;F.Begin(TEXT("{}"),Issued,TEXT("source"),500);
    auto Hidden=E(0,TEXT("cast-launched"),TEXT("enemy"),TEXT("enemy"),TEXT("secret-999"));
    TestFalse(TEXT("Hidden enemy payload excluded"),FDuelFeedback::PublicEvent(Hidden,false).IsValid());Event(F,0,Hidden,500,false);
    const auto Payment=FDuelFeedback::PublicEvent(E(1,TEXT("cast-launched")),false);
    TestTrue(TEXT("Own payment known outside vision"),Payment.IsValid());TestFalse(TEXT("Hidden target id removed"),Payment->HasField(TEXT("targetId")));F.Observe(1,1,Payment,400);
    Event(F,2,E(1,TEXT("damage"),TEXT("player"),TEXT("enemy"),TEXT("secret-999")),400,false);
    Event(F,3,E(2,TEXT("interrupted")),400,false);Event(F,4,E(3,TEXT("control-applied")),400,false);
    Event(F,5,E(4,TEXT("cast-cancelled")),400,false);
    const FString S=F.Complete(TEXT("stopped"),5,400);const auto M=Metrics(S);
    TestEqual(TEXT("Hidden self payment counted"),M->GetNumberField(TEXT("paid")),100.);TestEqual(TEXT("Hidden effect not inferred"),M->GetNumberField(TEXT("damage")),0.);
    TestEqual(TEXT("No hidden interrupt success"),M->GetNumberField(TEXT("interrupts")),0.);TestEqual(TEXT("Own hidden cancellation known"),M->GetNumberField(TEXT("cancelled")),1.);
    TestFalse(TEXT("No hidden payload retained"),S.Contains(TEXT("secret-999")));return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FFeedbackClassRegeneration,"Runehaven.Feedback.ClassRegeneration",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FFeedbackClassRegeneration::RunTest(const FString&)
{
    using namespace FeedbackTests;FDuelFeedback F;F.Begin(TEXT("{}"),Issued,TEXT("source"),500);
    Event(F,0,E(0,TEXT("cast-launched")),400,false);
    auto Regen=E(1000,TEXT("resource-regenerated"),TEXT("player"),TEXT("player"),TEXT("75"),TEXT(""));
    const auto Public=FDuelFeedback::PublicEvent(Regen,false);
    TestTrue(TEXT("Own regeneration known outside enemy vision"),Public.IsValid());
    Event(F,1,Regen,475,false);Event(F,1,Regen,475,false);
    Event(F,2,E(1000,TEXT("resource-regenerated"),TEXT("enemy"),TEXT("enemy"),TEXT("secret"),TEXT("")),475,false);
    Event(F,3,E(2000,TEXT("resource-regenerated"),TEXT("player"),TEXT("player"),TEXT("25"),TEXT("")),500,false);
    const FString Summary=F.Complete(TEXT("stopped"),2000,500);const auto M=Metrics(Summary);
    TestEqual(TEXT("Successful payment retained"),M->GetNumberField(TEXT("paid")),100.);
    TestEqual(TEXT("Actual regeneration credited once including capped remainder"),M->GetNumberField(TEXT("restored")),100.);
    TestEqual(TEXT("Closing resource reconciles"),M->GetNumberField(TEXT("resourceEnd")),500.);
    TestFalse(TEXT("Opponent resource excluded"),Summary.Contains(TEXT("secret")));
    for(const TCHAR* Detail:{TEXT("invalid"),TEXT("-1"),TEXT("100")})
    {
        FDuelFeedback Bad;Bad.Begin(TEXT("{}"),Issued,TEXT("source"),400);
        Event(Bad,0,E(1000,TEXT("resource-regenerated"),TEXT("player"),TEXT("player"),Detail,TEXT("")),475,false);
        TestTrue(TEXT("Malformed or mismatched regeneration remains unknown"),Metrics(Bad.Complete(TEXT("stopped"),1000,475))->TryGetField(TEXT("restored"))->IsNull());
    }
    return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FFeedbackClassTraining,"Runehaven.Feedback.ClassTraining",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FFeedbackClassTraining::RunTest(const FString&)
{
    using namespace FeedbackTests;FString Error;
    const auto Catalog=Load(TEXT("classes-catalog.json")),Growth=Load(TEXT("growth-catalog.json")),Attack=Load(TEXT("attack-v2.json"));
    const auto Book=FDuelRuleBook::Load(Catalog,Error),EnemyBook=FDuelRuleBook::Load(Growth,Error);
    if(!TestTrue(TEXT("Class and legacy books"),Book.IsValid()&&EnemyBook.IsValid()))return false;
    auto InputFor=[](const TCHAR* Job){return FString::Printf(TEXT("{\"job\":\"%s\",\"stats\":{\"str\":1,\"agi\":1,\"vit\":1,\"int\":1,\"dex\":1,\"luk\":1},\"baseLevel\":10,\"jobLevel\":10}"),Job);};
    const auto P=Book->CreateProfile(InputFor(TEXT("assassin")),TEXT("player"),Error),EProfile=EnemyBook->CreateProfile(InputFor(TEXT("swordsman")),TEXT("enemy"),Error);
    if(!TestTrue(TEXT("Profiles"),P.IsValid()&&EProfile.IsValid()))return false;
    auto Make=[&](){FDuelArena G;G.Position=[](const FString& A){return A==TEXT("player")?FVector2D(0,0):FVector2D(0,200);};G.LineOfSight=[](const FString&,const FString&){return true;};G.Move=[](const FString&,FVector2D,bool)->TOptional<FVector2D>{return {};};return FDuelTraining::Create(Catalog,Attack,P,EProfile,MoveTemp(G),Error,1,Growth);};
    auto X=Make(),Y=Make();if(!TestTrue(TEXT("Class training fixtures"),X.IsValid()&&Y.IsValid()))return false;
    FDuelFeedback F;F.Begin(TEXT("{}"),P->SnapshotJson(),Catalog,1000);double RawRegen=0;
    X->Core().ObserveEvents([&](int32 I,const FString&,const FString&){TArray<TSharedPtr<FJsonValue>> Events;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(X->Core().EventsSince(I,Error)),Events);const auto Ev=Events[0]->AsObject();if(Ev->GetStringField(TEXT("actorId"))==TEXT("player")&&Ev->GetStringField(TEXT("type"))==TEXT("resource-regenerated"))RawRegen+=FCString::Atod(*Ev->GetStringField(TEXT("detail")));F.Observe(I,X->Time(),FDuelFeedback::PublicEvent(Ev,false),X->Actor(TEXT("player"))->GetNumberField(TEXT("resource")));});
    for(auto* T:{X.Get(),Y.Get()})
    {
        FDuelAction A;A.Key=TEXT("stealth");TestTrue(TEXT("Stealth launch"),Parse(T->Execute(TEXT("player"),A))->GetBoolField(TEXT("ok")));
        TestTrue(TEXT("Regenerate"),T->AdvanceTo(3000,Error));A.Key=TEXT("guard");TestTrue(TEXT("Guard launch"),Parse(T->Execute(TEXT("player"),A))->GetBoolField(TEXT("ok")));
        TestTrue(TEXT("Final regeneration"),T->AdvanceTo(6000,Error));
    }
    TestEqual(TEXT("Observer preserves class core"),X->Core().Snapshot(),Y->Core().Snapshot());TestEqual(TEXT("Observer preserves trace"),X->Trace(),Y->Trace());TestEqual(TEXT("Observer preserves RNG"),X->RngSnapshot(),Y->RngSnapshot());
    const auto M=Metrics(F.Complete(TEXT("stopped"),6000,X->Actor(TEXT("player"))->GetNumberField(TEXT("resource"))));
    TestTrue(TEXT("Real regeneration occurred"),RawRegen>0);TestEqual(TEXT("Summary matches raw regeneration"),M->GetNumberField(TEXT("restored")),RawRegen);
    TestEqual(TEXT("Start minus payment plus recovery reconciles"),M->GetNumberField(TEXT("resourceStart"))-M->GetNumberField(TEXT("paid"))+RawRegen,M->GetNumberField(TEXT("resourceEnd")));
    return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FFeedbackHistory,"Runehaven.Feedback.History",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FFeedbackHistory::RunTest(const FString&)
{
    using namespace FeedbackTests;FDuelFeedbackHistory H;FDuelFeedback F;
    for(int32 I=0;I<3;++I){F.Begin(TEXT("{\"build\":\"INT\"}"),Issued,TEXT("source"),500);H.Add(F,TEXT("stopped"),I+1,500);H.Add(F,TEXT("stopped"),I+1,500);}
    TestEqual(TEXT("Maximum two; idempotent complete"),H.Count(),2);auto S=Parse(H.Snapshot());TestTrue(TEXT("Identical setup only observational"),S->GetStringField(TEXT("comparison")).StartsWith(TEXT("Same setup")));
    TestEqual(TEXT("Oldest evicted"),S->GetArrayField(TEXT("rounds"))[0]->AsObject()->GetNumberField(TEXT("durationMs")),2.);
    const FString Frozen=H.Snapshot();F.Begin(TEXT("{\"build\":\"DEX\"}"),Issued,TEXT("source"),500);TestEqual(TEXT("Replay begin preserves completed rounds"),H.Snapshot(),Frozen);
    H.Add(F,TEXT("victory"),4,500);S=Parse(H.Snapshot());TestTrue(TEXT("Changed build not directly comparable"),S->GetStringField(TEXT("comparison")).StartsWith(TEXT("Different setup")));
    TestEqual(TEXT("Earlier immutable context"),S->GetArrayField(TEXT("rounds"))[0]->AsObject()->GetObjectField(TEXT("context"))->GetStringField(TEXT("build")),FString(TEXT("INT")));
    for(const auto* Outcome:{TEXT("victory"),TEXT("defeated"),TEXT("timeout"),TEXT("stopped")}){F.Begin(TEXT("{}"),Issued,TEXT("source"),500);TestEqual(TEXT("Explicit outcome"),Parse(F.Complete(Outcome,10,500))->GetStringField(TEXT("outcome")),FString(Outcome));}
    F.Begin(TEXT("{}"),Issued,TEXT("source"),500);TestTrue(TEXT("Fault not a complete result"),F.Complete(TEXT("fault"),10,500).IsEmpty());
    FDuelFeedbackHistory Modes;for(int32 I=0;I<2;++I){F.Begin(TEXT("{}"),Issued,TEXT("source"),500);if(I)F.Mode(0,true,false);Modes.Add(F,TEXT("stopped"),10,500);}TestTrue(TEXT("Actual AI toggles affect setup"),Parse(Modes.Snapshot())->GetStringField(TEXT("comparison")).StartsWith(TEXT("Different setup")));
    FDuelFeedbackHistory Positions;for(int32 I=0;I<2;++I){F.Begin(FString::Printf(TEXT("{\"enemyActualSpawn\":{\"x\":0,\"y\":%d,\"z\":100}}"),500+I),Issued,TEXT("source"),500);Positions.Add(F,TEXT("stopped"),10,500);}TestTrue(TEXT("Actual adjusted spawn affects comparison"),Parse(Positions.Snapshot())->GetStringField(TEXT("comparison")).StartsWith(TEXT("Different setup")));
    return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FFeedbackTraining,"Runehaven.Feedback.Training",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FFeedbackTraining::RunTest(const FString&)
{
    using namespace FeedbackTests;FString Error;const auto Catalog=Load(TEXT("catalog.json")),Attack=Load(TEXT("attack-v2.json"));const auto Book=FDuelRuleBook::Load(Catalog,Error);
    const auto P=Book->CreateProfile(Input(),TEXT("player"),Error),EProfile=Book->CreateProfile(Input(),TEXT("enemy"),Error);
    auto Make=[&](){FDuelArena G;G.Position=[](const FString& A){return A==TEXT("player")?FVector2D(0,0):FVector2D(0,200);};G.LineOfSight=[](const FString&,const FString&){return true;};G.Move=[](const FString&,FVector2D,bool)->TOptional<FVector2D>{return {};};return FDuelTraining::Create(Catalog,Attack,P,EProfile,MoveTemp(G),Error);};
    auto X=Make(),Y=Make();if(!TestTrue(TEXT("Real training fixtures"),X&&Y))return false;
    FDuelFeedback F;const double Initial=X->Actor(TEXT("player"))->GetNumberField(TEXT("resource"));F.Begin(TEXT("{}"),P->SnapshotJson(),Catalog+Attack,Initial);
    X->Core().ObserveEvents([&](int32 I,const FString&,const FString&){TArray<TSharedPtr<FJsonValue>> Events;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(X->Core().EventsSince(I,Error)),Events);F.Observe(I,X->Time(),FDuelFeedback::PublicEvent(Events[0]->AsObject(),true),X->Actor(TEXT("player"))->GetNumberField(TEXT("resource")));});
    for(auto* T:{X.Get(),Y.Get()})
    {
        FDuelAction A;A.Key=TEXT("frost");A.Target=TEXT("enemy");T->Execute(TEXT("player"),A);A.Type=TEXT("cancel");T->Execute(TEXT("player"),A);
        T->AdvanceTo(2000,Error);A=FDuelAction();A.Key=TEXT("frost");A.Target=TEXT("player");T->Execute(TEXT("enemy"),A);
        A.Key=TEXT("interrupt");A.Target=TEXT("enemy");T->Execute(TEXT("player"),A);T->AdvanceTo(4000,Error);
        A.Key=TEXT("frost");T->Execute(TEXT("player"),A);T->AdvanceTo(8000,Error);A.Key=TEXT("recover");A.Target=TEXT("player");T->Execute(TEXT("player"),A);T->AdvanceTo(14000,Error);
        A.Key=TEXT("interrupt");A.Target=TEXT("enemy");T->Execute(TEXT("player"),A);T->AdvanceTo(15000,Error);
    }
    TestEqual(TEXT("Observer does not change authoritative core"),X->Core().Snapshot(),Y->Core().Snapshot());TestEqual(TEXT("Observer does not change command trace"),X->Trace(),Y->Trace());TestEqual(TEXT("Observer does not change RNG"),X->RngSnapshot(),Y->RngSnapshot());
    const auto M=Metrics(F.Complete(TEXT("stopped"),X->Time(),X->Actor(TEXT("player"))->GetNumberField(TEXT("resource"))));
    TestEqual(TEXT("Real successful interrupt"),M->GetNumberField(TEXT("interrupts")),1.);TestEqual(TEXT("Real empty interrupt"),M->GetNumberField(TEXT("emptyInterrupts")),1.);
    TestEqual(TEXT("Real cancel not paid"),M->GetNumberField(TEXT("cancelled")),1.);TestTrue(TEXT("Real damage observed"),M->GetNumberField(TEXT("damage"))>0);TestTrue(TEXT("Real restore observed"),M->GetNumberField(TEXT("restored"))>0);
    double Paid=0,Restored=0;const auto Raw=Parse(X->Core().Snapshot()),Own=Parse(P->SnapshotJson());const auto& Events=Raw->GetArrayField(TEXT("events"));
    for(const auto& V:Events){const auto O=V->AsObject();if(O->GetStringField(TEXT("actorId"))!=TEXT("player"))continue;const auto Type=O->GetStringField(TEXT("type"));if(Type==TEXT("cast-launched"))for(const auto& S:Own->GetArrayField(TEXT("skills")))if(S->AsObject()->GetStringField(TEXT("id"))==O->GetStringField(TEXT("skillId")))Paid+=S->AsObject()->GetNumberField(TEXT("cost"));if(Type==TEXT("resource-restored"))Restored+=FCString::Atod(*O->GetStringField(TEXT("detail")));}
    TestEqual(TEXT("Independent raw event debit total"),M->GetNumberField(TEXT("paid")),Paid);TestEqual(TEXT("Independent raw event credit total"),M->GetNumberField(TEXT("restored")),Restored);TestEqual(TEXT("End resource reconciles"),Initial-Paid+Restored,X->Actor(TEXT("player"))->GetNumberField(TEXT("resource")));
    return true;
}
#endif
