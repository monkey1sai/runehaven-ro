#include "DuelTraining.h"
#include "DuelMageStrategy.h"
#include "DuelRules.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Dom/JsonObject.h"
#include "HAL/FileManager.h"
#include "Misc/AutomationTest.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Misc/EngineVersion.h"
#include "Serialization/JsonSerializer.h"
#include "Policies/CondensedJsonPrintPolicy.h"
#if PLATFORM_WINDOWS
#include "Windows/WindowsHWrapper.h"
#include <bcrypt.h>
#endif

namespace Comparison
{
using Obj=TSharedPtr<FJsonObject>;using Val=TSharedPtr<FJsonValue>;
Obj Parse(const FString& S){Obj O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;}
FString Encode(const Obj& O){FString S;FJsonSerializer::Serialize(O.ToSharedRef(),TJsonWriterFactory<TCHAR,TCondensedJsonPrintPolicy<TCHAR>>::Create(&S));return S;}
FString Load(const TCHAR* Name){FString S;FFileHelper::LoadFileToString(S,*(FPaths::ProjectDir()/TEXT("SourceData")/Name));return S;}
TArray<Val> Point(FVector2D P){return {MakeShared<FJsonValueNumber>(P.X),MakeShared<FJsonValueNumber>(P.Y)};}
void Array(const Obj& O,const TCHAR* Key,const FString& Json){TArray<Val> A;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Json),A);O->SetArrayField(Key,A);}
FString HashBytes(TArray<uint8>& Bytes)
{
#if PLATFORM_WINDOWS
    uint8 Digest[32];if(BCryptHash(BCRYPT_SHA256_ALG_HANDLE,nullptr,0,Bytes.GetData(),Bytes.Num(),Digest,32)<0)return {};return BytesToHex(Digest,32);
#else
    return {}; // Refuse unsupported evidence hashing; never call the generic UE stub.
#endif
}
FString Hash(const FString& File){TArray<uint8> Bytes;return FFileHelper::LoadFileToArray(Bytes,*File)?HashBytes(Bytes):FString();}
bool FixedConfig(const Obj& O)
{
    // Explicit version contract: changing this inventory requires a new reviewed version.
    const auto Expected=Parse(TEXT(R"JSON({"version":"RH-UE-COMPARE-v1","geometry":"comparison-pillar-v1","durationMs":30000,"expectedBouts":396,"radiusCm":40,"pillarClearanceCm":1,"playerStyle":"aggressive","jobs":["swordsman","magician"],"styles":["aggressive","defensive","deceptive"],"baselineSeed":1,"extraSeeds":[7,42,20261023],"statsOrder":["str","agi","vit","int","dex","luk"],"concentrated":[{"id":"str","stats":[40,1,1,1,1,1]},{"id":"agi","stats":[1,40,1,1,1,1]},{"id":"vit","stats":[1,1,40,1,1,1]},{"id":"int","stats":[1,1,1,40,1,1]},{"id":"dex","stats":[1,1,1,1,40,1]},{"id":"luk","stats":[1,1,1,1,1,40]}],"mixed":[{"id":"str-agi-dex","stats":[20,20,1,1,18,1]},{"id":"vit-int-dex","stats":[1,1,18,20,20,1]},{"id":"agi-vit-luk","stats":[1,20,20,1,1,18]}]})JSON"));
    return O&&Expected&&FJsonValue::CompareEqual(FJsonValueObject(O),FJsonValueObject(Expected));
}

bool FixedLongConfig(const Obj& O)
{
    if(!O||O->GetStringField(TEXT("version"))!=TEXT("RH-UE-LONG-COMPARE-v1")||O->GetNumberField(TEXT("durationMs"))!=120000)return false;
    const auto Copy=Parse(Encode(O));Copy->SetStringField(TEXT("version"),TEXT("RH-UE-COMPARE-v1"));Copy->SetNumberField(TEXT("durationMs"),30000);return FixedConfig(Copy);
}
bool FixedCustomConfig(const Obj& O)
{
    if(!O||O->GetStringField(TEXT("version"))!=TEXT("RH-UE-CUSTOM-COMPARE-v1")||O->GetNumberField(TEXT("expectedBouts"))!=360)return false;
    const TArray<Val>* Seeds=nullptr;if(!O->TryGetArrayField(TEXT("seeds"),Seeds)||Seeds->Num()!=3)return false;
    for(int32 I=0;I<3;++I)if((*Seeds)[I]->Type!=EJson::Number||(*Seeds)[I]->AsNumber()!=(I==0?1:I==1?7:42))return false;
    const auto Copy=Parse(Encode(O));Copy->SetStringField(TEXT("version"),TEXT("RH-UE-LONG-COMPARE-v1"));Copy->SetNumberField(TEXT("expectedBouts"),396);Copy->RemoveField(TEXT("customBuilds"));Copy->RemoveField(TEXT("seeds"));
    const auto Expected=Parse(TEXT(R"JSON({"swordsman":[{"id":"baseline","stats":[40,1,1,1,1,1]},{"id":"custom-a","stats":[24,15,1,1,18,1]},{"id":"custom-b","stats":[1,24,15,1,1,18]},{"id":"agi","stats":[1,40,1,1,1,1]},{"id":"dex","stats":[1,1,1,1,40,1]}],"magician":[{"id":"baseline","stats":[1,1,1,40,1,1]},{"id":"custom-a","stats":[1,1,15,24,18,1]},{"id":"custom-b","stats":[1,1,24,18,15,1]},{"id":"agi","stats":[1,40,1,1,1,1]},{"id":"dex","stats":[1,1,1,1,40,1]}]})JSON"));
    return FixedLongConfig(Copy)&&O->HasTypedField<EJson::Object>(TEXT("customBuilds"))&&FJsonValue::CompareEqual(FJsonValueObject(O->GetObjectField(TEXT("customBuilds"))),FJsonValueObject(Expected));
}
TArray<FString> SourceFiles()
{
    TArray<FString> Files,Headers;
    IFileManager::Get().FindFilesRecursive(Files,*(FPaths::ProjectDir()/TEXT("Source/Runehaven")),TEXT("*.cpp"),true,false);
    IFileManager::Get().FindFilesRecursive(Headers,*(FPaths::ProjectDir()/TEXT("Source/Runehaven")),TEXT("*.h"),true,false);
    Files.Append(Headers);return Files;
}

// Deterministic 2D comparison geometry, deliberately separate from UE Recast/forest.
// Open interior test permits tangent segments on the expanded square boundary.
bool BoxInterval(FVector2D A,FVector2D B,FVector2D C,double H,double& Enter)
{
    return DuelGeometry::SegmentBox(A,B,C,H,Enter);
}
struct FArena
{
    TMap<FString,FVector2D> P;FVector2D Pillar;double Half=80,Radius=40,Clearance=1,Boundary=1500;
    double Expanded()const{return Half+Radius+Clearance;}
    bool Valid(FVector2D V)const{return !V.ContainsNaN()&&FMath::Abs(V.X)<=Boundary&&FMath::Abs(V.Y)<=Boundary&&!(FMath::Abs(V.X-Pillar.X)<Expanded()-1.e-7&&FMath::Abs(V.Y-Pillar.Y)<Expanded()-1.e-7);}
    bool Clear(FVector2D A,FVector2D B)const{double T;return Valid(A)&&Valid(B)&&!BoxInterval(A,B,Pillar,Expanded()-1.e-7,T);}
    TOptional<FVector2D> Move(const FString& Id,FVector2D D,bool Commit)
    {
        const auto A=P[Id];if(!Valid(A)||D.ContainsNaN())return A;auto B=A+D;double T=1,Hit;
        if(BoxInterval(A,B,Pillar,Expanded()-1.e-7,Hit))T=FMath::Min(T,Hit);
        for(int Axis=0;Axis<2;++Axis){const double X=Axis?A.Y:A.X,V=Axis?D.Y:D.X;if(V>0&&X+V>Boundary)T=FMath::Min(T,(Boundary-X)/V);if(V<0&&X+V<-Boundary)T=FMath::Min(T,(-Boundary-X)/V);}
        const auto Q=A-P[Id==TEXT("player")?TEXT("enemy"):TEXT("player")];const double R=2*Radius,AA=D.SizeSquared(),BB=2*FVector2D::DotProduct(Q,D),CC=Q.SizeSquared()-R*R;
        if(CC<=0){if(Q.IsNearlyZero()||BB<0)T=0;}
        else if(AA>0&&BB<0){const double Disc=BB*BB-4*AA*CC;if(Disc>=0){const double Root=(-BB-FMath::Sqrt(Disc))/(2*AA);if(Root>=0&&Root<=1)T=FMath::Min(T,Root);}}
        if(T<1)T=FMath::Max(0.0,T-.001/FMath::Max(1.0,D.Size()));B=A+D*T;
        if(!Valid(B))B=A;if(Commit)P[Id]=B;return B;
    }
    TArray<FVector2D> Route(const FString& Id,FVector2D Goal)const
    {
        const auto Start=P[Id];if(!Valid(Start)||!Valid(Goal))return {};if(Clear(Start,Goal))return {Goal};
        const double H=Expanded();TArray<FVector2D> Nodes={Start,Goal,Pillar+FVector2D(-H,-H),Pillar+FVector2D(H,-H),Pillar+FVector2D(H,H),Pillar+FVector2D(-H,H)};
        double Dist[6]={0,DBL_MAX,DBL_MAX,DBL_MAX,DBL_MAX,DBL_MAX};int Prev[6]={-1,-1,-1,-1,-1,-1};bool Done[6]={};
        for(int K=0;K<6;++K){int I=-1;for(int J=0;J<6;++J)if(!Done[J]&&(I<0||Dist[J]<Dist[I]))I=J;if(I<0||Dist[I]==DBL_MAX)break;Done[I]=true;for(int J=0;J<6;++J)if(!Done[J]&&Clear(Nodes[I],Nodes[J])){const double N=Dist[I]+FVector2D::Distance(Nodes[I],Nodes[J]);if(N<Dist[J]){Dist[J]=N;Prev[J]=I;}}}
        if(Prev[1]<0)return {};TArray<FVector2D> Out;for(int I=1;I!=0;I=Prev[I]){if(I<0)return {};Out.Insert(Nodes[I],0);}return Out;
    }
    FDuelArena Adapter(){FDuelArena A;A.Position=[this](const FString& Id){return P[Id];};A.Move=[this](const FString& Id,FVector2D D,bool Commit){return Move(Id,D,Commit);};A.Route=[this](const FString& Id,FVector2D Goal){return Route(Id,Goal);};A.LineOfSight=[this](const FString& L,const FString& R){double T;return !BoxInterval(P[L],P[R],Pillar,Half,T);};return A;}
};
Obj Evidence(FDuelTraining& S,const FArena& A,const FString& Error)
{auto O=MakeShared<FJsonObject>();O->SetStringField(TEXT("error"),Error);O->SetStringField(TEXT("fault"),S.Fault());O->SetObjectField(TEXT("core"),Parse(S.Core().Snapshot()));O->SetObjectField(TEXT("rng"),Parse(S.RngSnapshot()));Array(O,TEXT("training"),S.Trace());Array(O,TEXT("attack"),S.AttackTrace());Array(O,TEXT("eligibility"),S.Core().EligibilityTrace());auto P=MakeShared<FJsonObject>();for(const auto& V:A.P)P->SetArrayField(V.Key,Point(V.Value));O->SetObjectField(TEXT("positions"),P);return O;}
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FComparisonContracts,"Runehaven.Comparison.Contracts",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FComparisonContracts::RunTest(const FString&)
{
    using namespace Comparison;TArray<uint8> Empty,ABC={97,98,99};TestEqual(TEXT("SHA256 empty known vector"),HashBytes(Empty),FString(TEXT("E3B0C44298FC1C149AFBF4C8996FB92427AE41E4649B934CA495991B7852B855")));TestEqual(TEXT("SHA256 abc known vector"),HashBytes(ABC),FString(TEXT("BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD")));
    TestTrue(TEXT("Source manifest includes cpp"),SourceFiles().ContainsByPredicate([](const FString& F){return F.EndsWith(TEXT("/DuelComparisonTests.cpp"))||F.EndsWith(TEXT("\\DuelComparisonTests.cpp"));}));
    auto Long=Parse(Load(TEXT("comparison-long-v1.json")));TestTrue(TEXT("Long inventory fixed"),FixedLongConfig(Long));Long->SetNumberField(TEXT("durationMs"),119999);TestFalse(TEXT("Long duration drift rejected"),FixedLongConfig(Long));Long=Parse(Load(TEXT("comparison-long-v1.json")));Long->SetStringField(TEXT("geometry"),TEXT("other"));TestFalse(TEXT("Long geometry drift rejected"),FixedLongConfig(Long));
    const auto Text=Load(TEXT("comparison-v1.json"));TestTrue(TEXT("Known fixed version accepted"),FixedConfig(Parse(Text)));
    auto O=Parse(Text);O->SetStringField(TEXT("version"),TEXT("future"));TestFalse(TEXT("Unknown version rejected"),FixedConfig(O));O=Parse(Text);O->SetStringField(TEXT("geometry"),TEXT("recast"));TestFalse(TEXT("Mislabeled geometry rejected"),FixedConfig(O));
    for(const auto* Key:{TEXT("styles"),TEXT("statsOrder"),TEXT("concentrated")}){O=Parse(Text);auto A=O->GetArrayField(Key);Swap(A[0],A[1]);O->SetArrayField(Key,A);TestFalse(TEXT("Ordering is part of fixed version"),FixedConfig(O));}
    O=Parse(Text);O->GetArrayField(TEXT("mixed"))[0]->AsObject()->SetArrayField(TEXT("stats"),{});TestFalse(TEXT("Short stats rejected before indexing"),FixedConfig(O));
    FString Error;auto B=FDuelRuleBook::Load(Load(TEXT("catalog.json")),Error);auto P=B->CreateProfile(TEXT("{\"job\":\"swordsman\",\"stats\":{\"str\":40,\"agi\":1,\"vit\":1,\"int\":1,\"dex\":1,\"luk\":1}}"),TEXT("player"),Error),E=B->CreateProfile(TEXT("{\"job\":\"magician\",\"stats\":{\"str\":1,\"agi\":1,\"vit\":1,\"int\":40,\"dex\":1,\"luk\":1}}"),TEXT("enemy"),Error);
    FArena A;A.Pillar={350,100};A.P={{TEXT("player"),{0,-300}},{TEXT("enemy"),{0,500}}};auto X=FDuelTraining::Create(Load(TEXT("catalog.json")),Load(TEXT("attack-v2.json")),P,E,A.Adapter(),Error);auto Y=FDuelTraining::Create(Load(TEXT("catalog.json")),Load(TEXT("attack-v2.json")),P,E,A.Adapter(),Error);if(!TestTrue(TEXT("Evidence test sessions"),X&&Y))return false;
    X->AdvanceTo(20,Error);auto Left=Evidence(*X,A,TEXT("left-error")),Right=Evidence(*Y,A,TEXT("right-error"));TestEqual(TEXT("Left failure retained"),Left->GetStringField(TEXT("error")),FString(TEXT("left-error")));TestEqual(TEXT("Right failure retained"),Right->GetStringField(TEXT("error")),FString(TEXT("right-error")));TestEqual(TEXT("Left state preserved"),Left->GetObjectField(TEXT("core"))->GetNumberField(TEXT("now")),20.0);TestEqual(TEXT("Different right state preserved"),Right->GetObjectField(TEXT("core"))->GetNumberField(TEXT("now")),0.0);
    for(const auto* Key:{TEXT("core"),TEXT("rng"),TEXT("training"),TEXT("attack"),TEXT("eligibility"),TEXT("positions"),TEXT("fault")})TestTrue(TEXT("Both failure sides complete"),Left->HasField(Key)&&Right->HasField(Key));return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FComparisonGeometry,"Runehaven.Comparison.Geometry",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FComparisonGeometry::RunTest(const FString&)
{
    using namespace Comparison;FArena A;A.Pillar={350,100};A.P={{TEXT("player"),{600,100}},{TEXT("enemy"),{0,-300}}};
    const auto Direct=A.Route(TEXT("player"),{650,100});TestEqual(TEXT("Direct path"),Direct.Num(),1);
    const auto Route=A.Route(TEXT("player"),{100,100});TestTrue(TEXT("Pillar requires corners"),Route.Num()>=3);auto At=A.P[TEXT("player")];for(auto V:Route){TestTrue(TEXT("Each corner segment legal"),A.Clear(At,V));At=V;}TestTrue(TEXT("Frozen endpoint"),At.Equals({100,100}));
    TestTrue(TEXT("Swept 400cm cannot tunnel"),A.Move(TEXT("player"),{-400,0},false)->X>=471);TestTrue(TEXT("Preview unchanged"),A.P[TEXT("player")].Equals({600,100}));
    A.P[TEXT("player")]={471,221};TestTrue(TEXT("Exact corner tangent is clear"),A.Move(TEXT("player"),{-242,0},true)->Equals({229,221},.01));
    A.P[TEXT("player")]={1495,0};TestTrue(TEXT("Bounds clamp"),A.Move(TEXT("player"),{400,0},true)->X<=1500);TestTrue(TEXT("Outside goal rejected"),A.Route(TEXT("player"),{1501,0}).IsEmpty());
    A.P[TEXT("player")]={0,0};A.P[TEXT("enemy")]={200,0};TestTrue(TEXT("Actor sweep clips shift"),A.Move(TEXT("player"),{400,0},true)->X<120);TestTrue(TEXT("Repeated normal move cannot cross actor"),A.Move(TEXT("player"),{10,0},true)->X<120);
    A.P[TEXT("enemy")]=A.P[TEXT("player")];TestTrue(TEXT("Coincident actors block without NaN"),A.Move(TEXT("player"),{10,0},false)->Equals(A.P[TEXT("player")]));return true;
}

class FComparisonRun : public IAutomationLatentCommand
{
    using Obj=Comparison::Obj;using Val=Comparison::Val;
public:
    explicit FComparisonRun(FAutomationTestBase* T,bool Long=false,bool Pressure=false,int32 Baseline=1,bool Diagnose=false,bool Custom=false,bool MageTiming=false,bool MageStrategy=false):Test(T),LongRun(Long),PressureRun(Pressure),DiagnosticRun(Diagnose),CustomRun(Custom),MageTimingRun(MageTiming),StrategyRun(MageStrategy),BaselinePolicy(Baseline){}
    bool Update()override
    {
        using namespace Comparison;
        if(!Initialized){Initialized=true;if(!Init())return true;}
        if(Index>=Cases.Num())
        {
            auto O=MakeShared<FJsonObject>();O->SetStringField(TEXT("headerSha256"),Hash(Out/TEXT("header.json")));O->SetArrayField(TEXT("cases"),Summaries);O->SetNumberField(TEXT("expected"),Config->GetNumberField(TEXT("expectedBouts")));O->SetNumberField(TEXT("recorded"),Summaries.Num());
            O->SetNumberField(TEXT("expected"),Expected());
            Test->TestEqual(TEXT("All fixed cases retained"),Summaries.Num(),Expected());Save(O,TEXT("summary.json"));Test->AddInfo(TEXT("Fixed comparisons retained; chunk replay tests determinism, not an independent oracle or human win rate."));return true;
        }
        const auto C=Cases[Index++];auto Result=MakeShared<FJsonObject>();Result->SetObjectField(TEXT("input"),C);FString Error;
        if(PressureRun)Tactics=C->GetNumberField(TEXT("policy"))==BaselinePolicy+1?PressureTactics:BaselineTactics;
        TArray<Val> Samples;
        auto Player=Book->CreateProfile(Encode(C->GetObjectField(TEXT("playerInput"))),TEXT("player"),Error),Enemy=Book->CreateProfile(Encode(C->GetObjectField(TEXT("enemyInput"))),TEXT("enemy"),Error);
        bool OK=Player&&Enemy;auto S=MakeShared<FJsonObject>();S->SetObjectField(TEXT("input"),C);
        if(OK)
        {
            const auto PP=Parse(Player->SnapshotJson()),EP=Parse(Enemy->SnapshotJson());Result->SetObjectField(TEXT("playerIssued"),PP);Result->SetObjectField(TEXT("enemyIssued"),EP);
            OK=PP->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("ledger"))->GetNumberField(TEXT("spent"))==135&&EP->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("ledger"))->GetNumberField(TEXT("spent"))==135;
            FArena A=Geometry(C->GetBoolField(TEXT("swappedSpawns"))),B=A;
            auto X=FDuelTraining::Create(Catalog,Attack,Player,Enemy,A.Adapter(),Error,uint32(C->GetNumberField(TEXT("seed"))));auto Y=FDuelTraining::Create(Catalog,Attack,Player,Enemy,B.Adapter(),Error,uint32(C->GetNumberField(TEXT("seed"))));
            if(X&&Y&&OK)
            {
                const int64 Duration=int64(Config->GetNumberField(TEXT("durationMs")));const auto Style=EDuelStyle(int32(C->GetNumberField(TEXT("styleIndex"))));
                const bool MageEnemy=PressureRun&&C->GetStringField(TEXT("mageActor"))==TEXT("enemy");
                TSharedPtr<const FDuelMageStrategy> Strategy;if(StrategyRun&&C->GetStringField(TEXT("strategy"))!=TEXT("control")){Strategy=FDuelMageStrategy::Load(Load(TEXT("mage-strategy-v1.json")),C->GetStringField(TEXT("strategy")),Error);OK&=Strategy.IsValid();}
                for(auto* Session:{X.Get(),Y.Get()}){OK&=Session->SetAI(TEXT("player"),MageEnemy?Style:EDuelStyle::Aggressive,Tactics,true,Strategy);OK&=Session->SetAI(TEXT("enemy"),MageEnemy?EDuelStyle::Aggressive:Style,Tactics,true);}
                if((DiagnosticRun||MageTimingRun)&&!StrategyRun)AttachProbe(*X,MageTimingRun?FString(TEXT("player")):C->GetStringField(TEXT("mageActor")),Samples);
                FString ErrorX,ErrorY;const bool RunX=X->AdvanceTo(Duration,ErrorX);bool RunY=true;for(int64 Time=137;Time<Duration&&!Y->Ended();Time+=137)if(!Y->AdvanceTo(Time,ErrorY)){RunY=false;break;}if(RunY)RunY=Y->AdvanceTo(Duration,ErrorY);OK&=RunX&&RunY;
                const auto Core=X->Core().Snapshot(),Trace=X->Trace(),Rng=X->RngSnapshot(),AttackTrace=X->AttackTrace(),Eligibility=X->Core().EligibilityTrace();
                const bool Replay=Core==Y->Core().Snapshot()&&Trace==Y->Trace()&&Rng==Y->RngSnapshot()&&AttackTrace==Y->AttackTrace()&&Eligibility==Y->Core().EligibilityTrace()&&A.P.OrderIndependentCompareEqual(B.P);
                OK&=Replay&&X->Fault().IsEmpty()&&Y->Fault().IsEmpty();Result->SetBoolField(TEXT("chunkReplayEqual"),Replay);Result->SetNumberField(TEXT("replayChunkMs"),137);
                if(!OK){Error=!RunX||!RunY?TEXT("advance-failed"):!Replay?TEXT("replay-mismatch"):!X->Fault().IsEmpty()||!Y->Fault().IsEmpty()?TEXT("training-fault"):TEXT("ai-enable-failed");Result->SetObjectField(TEXT("leftFailure"),Evidence(*X,A,ErrorX));Result->SetObjectField(TEXT("rightFailure"),Evidence(*Y,B,ErrorY));}
                const auto CoreView=Parse(Core);Result->SetObjectField(TEXT("core"),CoreView);Result->SetObjectField(TEXT("rng"),Parse(Rng));Array(Result,TEXT("training"),Trace);Array(Result,TEXT("attack"),AttackTrace);Array(Result,TEXT("eligibility"),Eligibility);
                auto Positions=MakeShared<FJsonObject>();for(const auto& P:A.P)Positions->SetArrayField(P.Key,Point(P.Value));Result->SetObjectField(TEXT("finalPositions"),Positions);
                if((DiagnosticRun||MageTimingRun)&&!StrategyRun)Result->SetArrayField(TEXT("diagnostics"),Samples);
                auto Metrics=MakeShared<FJsonObject>();auto Counts=MakeShared<FJsonObject>();
                for(const FString Id:{TEXT("player"),TEXT("enemy")})
                {auto M=MakeShared<FJsonObject>();const auto Actor=X->Actor(Id);M->SetNumberField(TEXT("health"),Actor->GetNumberField(TEXT("health")));M->SetNumberField(TEXT("resource"),Actor->GetNumberField(TEXT("resource")));M->SetNumberField(TEXT("damageDealt"),0);M->SetNumberField(TEXT("damageTaken"),0);M->SetNumberField(TEXT("resourceRestored"),0);Metrics->SetObjectField(Id,M);}
                for(const auto& V:CoreView->GetArrayField(TEXT("events")))
                {const auto E=V->AsObject();const auto Type=E->GetStringField(TEXT("type"));double N=0;Counts->TryGetNumberField(Type,N);Counts->SetNumberField(Type,N+1);
                    FString Who,Target,Detail;E->TryGetStringField(TEXT("actorId"),Who);E->TryGetStringField(TEXT("targetId"),Target);E->TryGetStringField(TEXT("detail"),Detail);
                    if(Type==TEXT("damage")){for(const auto& Pair:TArray<TPair<FString,FString>>{{Who,TEXT("damageDealt")},{Target,TEXT("damageTaken")}}){auto M=Metrics->GetObjectField(Pair.Key);M->SetNumberField(Pair.Value,M->GetNumberField(Pair.Value)+FCString::Atod(*Detail));}}
                    if(Type==TEXT("resource-restored")){auto M=Metrics->GetObjectField(Who);M->SetNumberField(TEXT("resourceRestored"),M->GetNumberField(TEXT("resourceRestored"))+FCString::Atod(*Detail));}}
                S->SetObjectField(TEXT("metrics"),Metrics);S->SetObjectField(TEXT("eventCounts"),Counts);S->SetNumberField(TEXT("durationMs"),X->Time());S->SetBoolField(TEXT("chunkReplayEqual"),Replay);
                S->SetStringField(TEXT("outcome"),!X->Fault().IsEmpty()?TEXT("fault"):X->Actor(TEXT("player"))->GetNumberField(TEXT("health"))<=0?TEXT("player-dead"):X->Actor(TEXT("enemy"))->GetNumberField(TEXT("health"))<=0?TEXT("enemy-dead"):TEXT("timeout"));
            }else{OK=false;if(Error.IsEmpty())Error=TEXT("factory-or-ledger-failed");}
        }
        const auto CaseId=C->GetStringField(TEXT("caseId"));Result->SetBoolField(TEXT("verified"),OK);Result->SetStringField(TEXT("error"),Error);S->SetBoolField(TEXT("verified"),OK);S->SetStringField(TEXT("error"),Error);
        const FString File=TEXT("cases/")+CaseId+TEXT(".json");const bool Written=Save(Result,File);S->SetStringField(TEXT("artifact"),File);S->SetStringField(TEXT("artifactSha256"),Hash(Out/File));Summaries.Add(MakeShared<FJsonValueObject>(S));
        if(!OK||!Written)Test->AddError(TEXT("Comparison failed, retained: ")+CaseId+TEXT(" ")+Error);
        if(Index%12==0)UE_LOG(LogTemp,Display,TEXT("Duel comparison %d / %d"),Index,Cases.Num());return false;
    }
private:
    int32 Expected()const{return StrategyRun?360:MageTimingRun?108:CustomRun?360:DiagnosticRun?72:PressureRun?144:396;}
    void AttachProbe(FDuelTraining& Session,const FString& Mage,TArray<Val>& Samples)
    {
        // Evidence only. Never feed eligibility, geometry or the sink back into the brain.
        auto Capture=[&Session,Mage,&Samples](const TCHAR* Phase,const FDuelObservation& O)
        {
            using namespace Comparison;auto R=MakeShared<FJsonObject>();R->SetNumberField(TEXT("sequence"),Samples.Num());R->SetStringField(TEXT("phase"),Phase);R->SetStringField(TEXT("actor"),Mage);R->SetNumberField(TEXT("at"),Session.Time());
            R->SetNumberField(TEXT("trainingCount"),Session.TraceCount());R->SetNumberField(TEXT("coreCount"),Session.Core().EventCount());
            R->SetNumberField(TEXT("resource"),O.Resource);R->SetNumberField(TEXT("healthRatio"),O.HealthRatio);R->SetBoolField(TEXT("controlled"),O.Controlled);R->SetBoolField(TEXT("enemyVisible"),O.Enemy.IsSet());R->SetArrayField(TEXT("position"),Point(O.Position));R->SetArrayField(TEXT("direction"),Point(O.Direction));
            if(O.Cast){auto Cast=MakeShared<FJsonObject>();Cast->SetStringField(TEXT("key"),O.Cast->Key);Cast->SetNumberField(TEXT("endsAt"),O.Cast->EndsAt);R->SetObjectField(TEXT("cast"),Cast);}else R->SetField(TEXT("cast"),MakeShared<FJsonValueNull>());
            if(const auto P=Session.PendingAI(Mage)){auto D=MakeShared<FJsonObject>();D->SetStringField(TEXT("reason"),P->Reason);D->SetStringField(TEXT("type"),P->Action.Type);D->SetStringField(TEXT("key"),P->Action.Key);D->SetNumberField(TEXT("perceivedAt"),P->PerceivedAt);D->SetNumberField(TEXT("due"),P->Due);R->SetObjectField(TEXT("pending"),D);}else R->SetField(TEXT("pending"),MakeShared<FJsonValueNull>());
            auto Skills=MakeShared<FJsonObject>();TArray<FString> Keys;O.Skills.GetKeys(Keys);Keys.Sort();
            for(const auto& Key:Keys){const auto S=Session.Skill(Mage,Key);auto Q=MakeShared<FJsonObject>();Q->SetBoolField(TEXT("ownReady"),O.Skills[Key].Ready);Q->SetStringField(TEXT("ownFirstReason"),Session.Core().OwnBlockReason(Mage,S->GetStringField(TEXT("id"))));Q->SetNumberField(TEXT("castMs"),S->GetNumberField(TEXT("castMs")));Q->SetNumberField(TEXT("cost"),S->GetNumberField(TEXT("cost")));
                // Do not query hidden-target geometry. UNKNOWN is distinct from legal (empty).
                if(S->GetStringField(TEXT("target"))==TEXT("enemy")&&!O.Enemy)Q->SetField(TEXT("admissionFirstReason"),MakeShared<FJsonValueNull>());else Q->SetStringField(TEXT("admissionFirstReason"),Session.CastBlockReason(Mage,Key,Mage==TEXT("player")?TEXT("enemy"):TEXT("player")));Skills->SetObjectField(Key,Q);}
            R->SetObjectField(TEXT("skills"),Skills);Samples.Add(MakeShared<FJsonValueObject>(R));
        };
        Session.AIProbe=[Capture,Mage](const FString& Actor,const FDuelObservation& O){if(Actor==Mage)Capture(TEXT("pre-decision"),O);};
        const auto ProbeConfig=Tactics;
        Session.CommandResult=[Capture,Mage,&Session,ProbeConfig](const FString& Actor,const FDuelAction& Action,const FString&){if(Actor==Mage&&Action.Key!=TEXT("basic"))Capture(TEXT("post-command"),Session.Observation(Mage,*ProbeConfig));};
        Session.ObserveAI=[Capture,Mage,&Session,ProbeConfig](int64){Capture(TEXT("post-ai-boundary"),Session.Observation(Mage,*ProbeConfig));};
    }
    bool Save(const Obj& O,const FString& Name){const bool OK=FFileHelper::SaveStringToFile(Comparison::Encode(O),*(Out/Name));if(!OK)Test->AddError(TEXT("Cannot save comparison ")+Name);return OK;}
    Comparison::FArena Geometry(bool Swapped)const
    {Comparison::FArena A;A.Pillar=Tactics->Points(TEXT("pillar"))[0];A.Half=Tactics->Number(TEXT("pillarHalfCm"));A.Boundary=Tactics->Number(TEXT("boundaryCm"));A.Radius=Config->GetNumberField(TEXT("radiusCm"));A.Clearance=Config->GetNumberField(TEXT("pillarClearanceCm"));A.P.Add(TEXT("player"),Tactics->Points(Swapped?TEXT("enemySpawn"):TEXT("playerSpawn"))[0]);A.P.Add(TEXT("enemy"),Tactics->Points(Swapped?TEXT("playerSpawn"):TEXT("enemySpawn"))[0]);return A;}
    bool Init()
    {
        using namespace Comparison;FString Error;Catalog=Load(TEXT("catalog.json"));Attack=Load(TEXT("attack-v2.json"));const auto TacticsText=Load(TEXT("tactics-v1.json"));Config=Parse(Load(CustomRun?TEXT("custom-comparison-v1.json"):LongRun?TEXT("comparison-long-v1.json"):TEXT("comparison-v1.json")));Book=FDuelRuleBook::Load(Catalog,Error);Tactics=FDuelTactics::Load(TacticsText,Error);
        if(!Book||!Tactics||!(CustomRun?FixedCustomConfig(Config):LongRun?FixedLongConfig(Config):FixedConfig(Config))){Test->AddError(TEXT("Comparison inputs invalid or unsupported version: ")+Error);return false;}
        BaselineTactics=Tactics;if(PressureRun){BaselineTactics=FDuelTactics::Load(Load(*FString::Printf(TEXT("tactics-v%d.json"),BaselinePolicy)),Error);PressureTactics=DiagnosticRun?BaselineTactics:FDuelTactics::Load(Load(*FString::Printf(TEXT("tactics-v%d.json"),BaselinePolicy+1)),Error);if(!BaselineTactics||!PressureTactics||!PressureTactics->PressurePolicy()){Test->AddError(TEXT("Pressure data invalid"));return false;}}
        Out=FPaths::ProjectSavedDir()/(StrategyRun?TEXT("MageStrategy"):MageTimingRun?TEXT("MageTiming"):CustomRun?TEXT("CustomComparisons"):DiagnosticRun?TEXT("CounterDiagnostics"):PressureRun?TEXT("PressureComparisons"):LongRun?TEXT("LongComparisons"):TEXT("Comparisons"))/(FDateTime::UtcNow().ToString(TEXT("%Y%m%d-%H%M%S"))+TEXT("-")+FGuid::NewGuid().ToString(EGuidFormats::Digits));IFileManager::Get().MakeDirectory(*(Out/TEXT("cases")),true);
        const auto Jobs=Config->GetArrayField(TEXT("jobs")),Styles=Config->GetArrayField(TEXT("styles"));TSet<FString> Ids;
        auto Input=[&](const FString& Job,const TArray<Val>& Values){auto O=MakeShared<FJsonObject>(),Stats=MakeShared<FJsonObject>();O->SetStringField(TEXT("job"),Job);for(int I=0;I<6;++I)Stats->SetNumberField(Config->GetArrayField(TEXT("statsOrder"))[I]->AsString(),Values[I]->AsNumber());O->SetObjectField(TEXT("stats"),Stats);return O;};
        auto Group=[&](const FString& Name,const TArray<Val>& Presets,uint32 Seed,bool SwapSpawns,const FString& OnlyJob=TEXT(""))
        {for(const auto& PV:Presets)for(int SI=0;SI<Styles.Num();++SI)for(const auto& PJ:Jobs)for(const auto& EJ:Jobs)
            {if(!OnlyJob.IsEmpty()&&PJ->AsString()!=OnlyJob)continue;const auto P=PV->AsObject();if(MageTimingRun&&(PJ->AsString()!=TEXT("magician")||(P->GetStringField(TEXT("id"))!=TEXT("baseline")&&P->GetStringField(TEXT("id"))!=TEXT("custom-a")&&P->GetStringField(TEXT("id"))!=TEXT("custom-b"))))continue;auto C=MakeShared<FJsonObject>();const auto Id=FString::Printf(TEXT("%s-%s-%s-%s-%s-%u"),*Name,*P->GetStringField(TEXT("id")),*PJ->AsString(),*EJ->AsString(),*Styles[SI]->AsString(),Seed);
                if(Ids.Contains(Id))Test->AddError(TEXT("Duplicate caseId"));Ids.Add(Id);C->SetStringField(TEXT("caseId"),Id);C->SetStringField(TEXT("group"),Name);C->SetStringField(TEXT("preset"),P->GetStringField(TEXT("id")));C->SetStringField(TEXT("enemyStyle"),Styles[SI]->AsString());C->SetNumberField(TEXT("styleIndex"),SI);C->SetNumberField(TEXT("seed"),Seed);C->SetBoolField(TEXT("swappedSpawns"),SwapSpawns);
                C->SetObjectField(TEXT("playerInput"),Input(PJ->AsString(),P->GetArrayField(TEXT("stats"))));const auto EnemyPreset=Config->GetArrayField(TEXT("concentrated"))[EJ->AsString()==TEXT("swordsman")?0:3]->AsObject();C->SetObjectField(TEXT("enemyInput"),Input(EJ->AsString(),EnemyPreset->GetArrayField(TEXT("stats"))));Cases.Add(C);}};
        if(CustomRun)
        {for(const auto& Job:Jobs)for(const auto& Seed:Config->GetArrayField(TEXT("seeds")))for(const bool Swapped:{false,true})Group(Swapped?TEXT("custom-swapped"):TEXT("custom"),Config->GetObjectField(TEXT("customBuilds"))->GetArrayField(Job->AsString()),uint32(Seed->AsNumber()),Swapped,Job->AsString());}
        else if(PressureRun)
        {
            const TArray<int32> Policies=DiagnosticRun?TArray<int32>{BaselinePolicy}:TArray<int32>{BaselinePolicy,BaselinePolicy+1};
            for(int Policy:Policies)for(int Seed:{1,7})for(int Seat:{0,1})for(int SI=0;SI<3;++SI)for(const auto& PV:Config->GetArrayField(TEXT("concentrated")))
            {
                const auto P=PV->AsObject();auto C=MakeShared<FJsonObject>();const auto Id=FString::Printf(TEXT("v%d-seed%d-seat%d-%s-%s"),Policy,Seed,Seat,*Styles[SI]->AsString(),*P->GetStringField(TEXT("id")));Ids.Add(Id);
                C->SetStringField(TEXT("caseId"),Id);C->SetStringField(TEXT("group"),TEXT("mage-pressure-v1"));C->SetNumberField(TEXT("policy"),Policy);C->SetNumberField(TEXT("seed"),Seed);C->SetNumberField(TEXT("styleIndex"),SI);C->SetStringField(TEXT("swordStyle"),Styles[SI]->AsString());C->SetStringField(TEXT("preset"),P->GetStringField(TEXT("id")));C->SetStringField(TEXT("mageActor"),Seat?TEXT("enemy"):TEXT("player"));C->SetBoolField(TEXT("swappedSpawns"),false);
                const auto Mage=Input(TEXT("magician"),P->GetArrayField(TEXT("stats"))),Sword=Input(TEXT("swordsman"),Config->GetArrayField(TEXT("concentrated"))[0]->AsObject()->GetArrayField(TEXT("stats")));
                C->SetObjectField(TEXT("playerInput"),Seat?Sword:Mage);C->SetObjectField(TEXT("enemyInput"),Seat?Mage:Sword);Cases.Add(C);
            }
        }
        else{const uint32 Seed=uint32(Config->GetNumberField(TEXT("baselineSeed")));Group(TEXT("baseline"),Config->GetArrayField(TEXT("concentrated")),Seed,false);Group(TEXT("mixed"),Config->GetArrayField(TEXT("mixed")),Seed,false);Group(TEXT("swapped-spawns"),Config->GetArrayField(TEXT("concentrated")),Seed,true);for(const auto& V:Config->GetArrayField(TEXT("extraSeeds")))Group(TEXT("extra-seed"),Config->GetArrayField(TEXT("concentrated")),uint32(V->AsNumber()),false);}
        if(StrategyRun)
        {
            TArray<Obj> Expanded;Ids.Reset();for(const auto& C:Cases)if(C->GetStringField(TEXT("preset"))!=TEXT("baseline"))for(const FString Variant:{TEXT("control"),TEXT("reserve"),TEXT("recovery"),TEXT("followup"),TEXT("combined")})
            {auto N=Parse(Encode(C));const auto Base=C->GetStringField(TEXT("caseId")),Id=Base+TEXT("-")+Variant;N->SetStringField(TEXT("baseCaseId"),Base);N->SetStringField(TEXT("caseId"),Id);N->SetStringField(TEXT("strategy"),Variant);Expanded.Add(N);Ids.Add(Id);}Cases=MoveTemp(Expanded);
        }
        if(Cases.Num()!=Expected()||Ids.Num()!=Cases.Num()){Test->AddError(TEXT("Expected fixed unique case inventory"));return false;}
        auto Header=MakeShared<FJsonObject>();Header->SetObjectField(TEXT("comparison"),Config);Header->SetObjectField(TEXT("tactics"),Parse(TacticsText));Header->SetObjectField(TEXT("catalog"),Parse(Catalog));Header->SetObjectField(TEXT("attack"),Parse(Attack));Header->SetStringField(TEXT("engine"),FEngineVersion::Current().ToString());Header->SetStringField(TEXT("playerStyle"),TEXT("aggressive"));Header->SetStringField(TEXT("enemyFocus"),TEXT("swordsman=str40, magician=int40; other stats=1"));Header->SetStringField(TEXT("ordering"),TEXT("player then enemy; spawn swap changes positions only"));Header->SetStringField(TEXT("replayClaim"),TEXT("Same implementation with 137ms chunks: determinism only, not independent oracle"));
        if(MageTimingRun){Header->SetStringField(TEXT("experimentVersion"),TEXT("RH-UE-MAGE-TIMING-v1"));Header->SetNumberField(TEXT("expectedBouts"),108);Header->SetStringField(TEXT("probeContract"),TEXT("Existing read-only probe on player; replay has no probe. Historical custom inputs unchanged."));}
        TArray<Val> Sources;auto Files=SourceFiles();if(CustomRun)Files.Add(FPaths::ProjectDir()/TEXT("SourceData/custom-comparison-v1.json"));
        if(StrategyRun){Header->SetStringField(TEXT("experimentVersion"),TEXT("RH-UE-MAGE-STRATEGY-COMPARE-v1"));Header->SetNumberField(TEXT("expectedBouts"),360);Header->SetObjectField(TEXT("mageStrategy"),Parse(Load(TEXT("mage-strategy-v1.json"))));Header->SetStringField(TEXT("probeContract"),TEXT("Control has no strategy or probe; candidate uses detached own metadata and visible enemy only."));Files.Add(FPaths::ProjectDir()/TEXT("SourceData/mage-strategy-v1.json"));}
        if(PressureRun){const int32 LastPolicy=DiagnosticRun?BaselinePolicy:BaselinePolicy+1;Header->SetStringField(TEXT("experimentVersion"),FString::Printf(TEXT("RH-UE-MAGE-PRESSURE-COMPARE-v%d"),BaselinePolicy));Header->SetNumberField(TEXT("expectedBouts"),Expected());Header->SetObjectField(TEXT("pressureTactics"),Parse(Load(*FString::Printf(TEXT("tactics-v%d.json"),LastPolicy))));Header->SetObjectField(TEXT("tactics"),Parse(Load(*FString::Printf(TEXT("tactics-v%d.json"),BaselinePolicy))));Header->SetStringField(TEXT("ordering"),TEXT("player then enemy; mage swaps actor ID and spawn between seats"));Header->SetStringField(TEXT("playerStyle"),TEXT("mage=aggressive; sword=case style"));for(int Policy=2;Policy<=LastPolicy;++Policy)Files.Add(FPaths::ProjectDir()/FString::Printf(TEXT("SourceData/tactics-v%d.json"),Policy));}
        if(DiagnosticRun){Header->SetStringField(TEXT("experimentVersion"),TEXT("RH-UE-COUNTER-DIAG-v1"));Header->SetNumberField(TEXT("expectedBouts"),72);Header->SetObjectField(TEXT("pressureTactics"),Parse(Load(TEXT("tactics-v4.json"))));Header->SetStringField(TEXT("probeContract"),TEXT("Counts are existing items; pre-decision follows ai-observe, before Tick. First reasons only; hidden admission UNKNOWN. Diagnostic sink never changes decisions."));}
        for(const auto* Name:{TEXT("catalog.json"),TEXT("attack-v2.json"),TEXT("tactics-v1.json"),TEXT("comparison-v1.json"),TEXT("comparison-long-v1.json")})Files.Add(FPaths::ProjectDir()/TEXT("SourceData")/Name);Files.Add(FPaths::ProjectDir()/TEXT("Binaries/Win64/UnrealEditor-Runehaven.dll"));Files.Sort();
        for(auto File:Files){const auto Digest=Hash(File);if(Digest.IsEmpty()){Test->AddError(TEXT("Hash unavailable: ")+File);return false;}auto S=MakeShared<FJsonObject>();FPaths::MakePathRelativeTo(File,*FPaths::ProjectDir());S->SetStringField(TEXT("path"),File);S->SetStringField(TEXT("sha256"),Digest);Sources.Add(MakeShared<FJsonValueObject>(S));}Header->SetArrayField(TEXT("sources"),Sources);
        TArray<Val> Inventory;for(const auto& C:Cases)Inventory.Add(MakeShared<FJsonValueObject>(C));Header->SetArrayField(TEXT("inventory"),Inventory);if(!Save(Header,TEXT("header.json")))return false;Test->AddInfo(TEXT("Comparison output: ")+Out);return true;
    }
    FAutomationTestBase* Test;bool LongRun=false,PressureRun=false,DiagnosticRun=false,CustomRun=false,MageTimingRun=false,StrategyRun=false,Initialized=false;int32 BaselinePolicy=1,Index=0;FString Out,Catalog,Attack;Obj Config;TSharedPtr<const FDuelRuleBook> Book;TSharedPtr<const FDuelTactics> Tactics,BaselineTactics,PressureTactics;TArray<Obj> Cases;TArray<Val> Summaries;
};
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FComparisonMatrix,"Runehaven.Comparison.Matrix396",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FComparisonMatrix::RunTest(const FString&){AddCommand(new FComparisonRun(this));return true;}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FLongComparisonMatrix,"Runehaven.Comparison.LongMatrix396",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FLongComparisonMatrix::RunTest(const FString&){AddCommand(new FComparisonRun(this,true));return true;}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FPressureComparisonMatrix,"Runehaven.Comparison.MagePressure144",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FPressureComparisonMatrix::RunTest(const FString&){AddCommand(new FComparisonRun(this,true,true));return true;}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCoverComparisonMatrix,"Runehaven.Comparison.MageCover144",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FCoverComparisonMatrix::RunTest(const FString&){AddCommand(new FComparisonRun(this,true,true,2));return true;}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FEscapeComparisonMatrix,"Runehaven.Comparison.MageEscape144",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FEscapeComparisonMatrix::RunTest(const FString&){AddCommand(new FComparisonRun(this,true,true,3));return true;}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCounterDiagnosisMatrix,"Runehaven.Comparison.CounterDiagnosis72",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FCounterDiagnosisMatrix::RunTest(const FString&){AddCommand(new FComparisonRun(this,true,true,4,true));return true;}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCustomBalanceMatrix,"Runehaven.Comparison.CustomMatrix360",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FCustomBalanceMatrix::RunTest(const FString&){AddCommand(new FComparisonRun(this,true,false,1,false,true));return true;}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FMageTimingMatrix,"Runehaven.Comparison.MageTiming108",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FMageTimingMatrix::RunTest(const FString&){AddCommand(new FComparisonRun(this,true,false,1,false,true,true));return true;}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FMageStrategyMatrix,"Runehaven.Comparison.MageStrategy360",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FMageStrategyMatrix::RunTest(const FString&){AddCommand(new FComparisonRun(this,true,false,1,false,true,true,true));return true;}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCustomBalanceContracts,"Runehaven.Balance.Contracts",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FCustomBalanceContracts::RunTest(const FString&)
{
    using namespace Comparison;auto C=Parse(Load(TEXT("custom-comparison-v1.json")));if(!TestTrue(TEXT("Fixed new inventory accepted"),FixedCustomConfig(C)))return false;
    C->SetNumberField(TEXT("expectedBouts"),359);TestFalse(TEXT("Count drift refused"),FixedCustomConfig(C));C=Parse(Load(TEXT("custom-comparison-v1.json")));
    C->SetArrayField(TEXT("seeds"),{MakeShared<FJsonValueNumber>(1),MakeShared<FJsonValueNumber>(7),MakeShared<FJsonValueNumber>(20261023)});TestFalse(TEXT("Actual seed drift refused"),FixedCustomConfig(C));C=Parse(Load(TEXT("custom-comparison-v1.json")));
    C->GetObjectField(TEXT("customBuilds"))->GetArrayField(TEXT("magician"))[1]->AsObject()->SetArrayField(TEXT("stats"),{});TestFalse(TEXT("Incomplete custom vector refused"),FixedCustomConfig(C));
    FString Error;const auto R=FDuelRuleBook::Load(Load(TEXT("catalog.json")),Error);C=Parse(Load(TEXT("custom-comparison-v1.json")));if(!R)return false;
    for(const auto* Job:{TEXT("swordsman"),TEXT("magician")})for(const auto& V:C->GetObjectField(TEXT("customBuilds"))->GetArrayField(Job))
    {
        auto I=MakeShared<FJsonObject>(),S=MakeShared<FJsonObject>();const auto Values=V->AsObject()->GetArrayField(TEXT("stats"));for(int32 N=0;N<6;++N)S->SetNumberField(C->GetArrayField(TEXT("statsOrder"))[N]->AsString(),Values[N]->AsNumber());I->SetStringField(TEXT("job"),Job);I->SetObjectField(TEXT("stats"),S);
        const auto P=R->CreateProfile(Encode(I),TEXT("player"),Error);if(!TestTrue(TEXT("Every matrix vector RuleBook issued"),P.IsValid()))return false;const auto Ledger=Parse(P->SnapshotJson())->GetObjectField(TEXT("profile"))->GetObjectField(TEXT("ledger"));
        TestEqual(TEXT("Actual nonlinear spent135"),Ledger->GetNumberField(TEXT("spent")),135.);TestEqual(TEXT("Actual budget139"),Ledger->GetNumberField(TEXT("budget")),139.);TestEqual(TEXT("Actual remaining4"),Ledger->GetNumberField(TEXT("remaining")),4.);
    }
    return true;
}
#endif
