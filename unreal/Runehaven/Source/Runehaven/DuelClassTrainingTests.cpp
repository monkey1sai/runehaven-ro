#include "DuelTraining.h"
#include "DuelRules.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Dom/JsonObject.h"
#include "Misc/AutomationTest.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FClassPetKnowledge,"Runehaven.Classes.PetKnowledge",EAutomationTestFlags_ApplicationContextMask|EAutomationTestFlags::EngineFilter)
bool FClassPetKnowledge::RunTest(const FString&)
{
 auto Load=[](const TCHAR* Name){FString S;FFileHelper::LoadFileToString(S,*(FPaths::ProjectDir()/TEXT("SourceData")/Name));return S;};
 auto Parse=[](const FString& S){TSharedPtr<FJsonObject> O;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),O);return O;};
 const FString Catalog=Load(TEXT("classes-catalog.json")),Growth=Load(TEXT("growth-catalog.json"));FString Error;
 const auto Book=FDuelRuleBook::Load(Catalog,Error),EnemyBook=FDuelRuleBook::Load(Growth,Error);if(!Book||!EnemyBook)return false;
 auto Input=[](const TCHAR* Job){return FString::Printf(TEXT("{\"job\":\"%s\",\"stats\":{\"str\":1,\"agi\":1,\"vit\":1,\"int\":1,\"dex\":1,\"luk\":1},\"baseLevel\":20,\"jobLevel\":10}"),Job);};
 TMap<FString,FVector2D> Positions={{TEXT("player"),{0,0}},{TEXT("enemy"),{200,0}},{TEXT("player_pet"),{100,0}}};bool OwnerVisible=true;
 FDuelArena Arena;Arena.Position=[&](const FString& A){return Positions.FindRef(A);};
 Arena.Move=[&](const FString& A,FVector2D Delta,bool Commit)->TOptional<FVector2D>{const auto Next=Positions[A]+Delta;if(Commit)Positions[A]=Next;return Next;};
 Arena.LineOfSight=[&](const FString& A,const FString& B){return A!=TEXT("player")||B!=TEXT("enemy")||OwnerVisible;};
 auto Session=FDuelTraining::Create(Catalog,Load(TEXT("attack-v2.json")),Book->CreateProfile(Input(TEXT("necromancer")),TEXT("player"),Error),EnemyBook->CreateProfile(Input(TEXT("swordsman")),TEXT("enemy"),Error),MoveTemp(Arena),Error,1,Growth);
 if(!TestTrue(TEXT("Session created: ")+Error,Session.IsValid()))return false;
 FDuelAction Summon;Summon.Key=TEXT("summon");TestTrue(TEXT("Summon admitted"),Parse(Session->Execute(TEXT("player"),Summon))->GetBoolField(TEXT("ok")));
 TestTrue(TEXT("First cast summon completes without iterator ensure"),Session->AdvanceTo(2000,Error));TestTrue(TEXT("Pet exists"),Session->Actor(TEXT("player_pet")).IsValid());
 FDuelAction Order;Order.Key=TEXT("command");Order.Target=TEXT("enemy");TestTrue(TEXT("Order admitted while owner sees enemy"),Parse(Session->Execute(TEXT("player"),Order))->GetBoolField(TEXT("ok")));
 OwnerVisible=false;Positions[TEXT("enemy")]={370,0};const auto Before=Positions[TEXT("player_pet")];const double HP=Session->Actor(TEXT("enemy"))->GetNumberField(TEXT("health"));
 TestTrue(TEXT("Hidden target clock advances"),Session->AdvanceTo(6000,Error));TestTrue(TEXT("No hidden-target pursuit"),Positions[TEXT("player_pet")].Equals(Before));TestEqual(TEXT("No pet LOS-only damage"),Session->Actor(TEXT("enemy"))->GetNumberField(TEXT("health")),HP);
 TestEqual(TEXT("No hidden-target RNG"),Parse(Session->RngSnapshot())->GetNumberField(TEXT("combatCounter")),0.0);
 OwnerVisible=true;TestTrue(TEXT("Visible again"),Session->AdvanceTo(8000,Error));TestTrue(TEXT("Legal pet attack resumes"),Parse(Session->RngSnapshot())->GetNumberField(TEXT("combatCounter"))>0);
 Session->End();TestEqual(TEXT("End removes pet"),Session->Actor(TEXT("player_pet"))->GetNumberField(TEXT("health")),0.0);
 return true;
}
#endif
