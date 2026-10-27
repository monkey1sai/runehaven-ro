#include "DuelScene.h"
#include "ForestGame.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonSerializer.h"

bool UDuelSceneComponent::MageSetupUnlocked() const
{return PC&&!PC->IsPaused()&&!IsRunning()&&!IsEditingStats()&&!bShowSummary&&ExerciseMode==0;}
bool UDuelSceneComponent::SelectMagePractice(bool Enabled)
{
    if(!MageSetupUnlocked()){Status=TEXT("Close notes with F1, then change mage setup in unpaused preparation");return false;}
    if(Enabled&&(!MagePracticeBook||!ClassicTactics)){Status=TEXT("Mage training unavailable: ")+PracticeError;return false;}
    bMagePractice=Enabled;bShowSummary=bShowNotes=false;
    if(Enabled)
    {
        PlayerJob=EnemyJob=TEXT("magician");AIStyle=EDuelStyle::Aggressive;bPressureExperiment=false;Tactics=ClassicTactics;CustomProfile=MagePracticeBook->Profile(MageMixed);StatReference.Clear();
    }
    Status=Enabled?TEXT("Mage duel: mixed build selected. F3 starts the chosen partner AI."):TEXT("Free training: current mixed stats kept; C edits, F4 changes class.");return true;
}
bool UDuelSceneComponent::SelectMageMixed(int32 I)
{
    if(!MageSetupUnlocked()||!bMagePractice||!MagePracticeBook||I<0||I>=2){Status=TEXT("Mixed A/B available only in Mage duel preparation");return false;}
    MageMixed=I;CustomProfile=MagePracticeBook->Profile(I);StatReference.Clear();Status=TEXT("Mixed ")+FString(I==0?TEXT("A"):TEXT("B"))+TEXT(" selected: spent 135 / 139. Enemy remains INT40.");return true;
}
bool UDuelSceneComponent::SelectMagePolicy(int32 I)
{
    if(!MageSetupUnlocked()||!bMagePractice||!MagePracticeBook||I<0||I>=5){Status=TEXT("Strategy available only in Mage duel preparation");return false;}
    MagePolicy=I;Status=FDuelMagePractice::Hint(I);return true;
}
FString UDuelSceneComponent::MagePracticeSnapshot() const
{
    auto O=MakeShared<FJsonObject>();O->SetBoolField(TEXT("enabled"),bMagePractice);O->SetStringField(TEXT("mixed"),MageMixed==0?TEXT("custom-a"):TEXT("custom-b"));O->SetStringField(TEXT("strategy"),FDuelMagePractice::StrategyId(MagePolicy));O->SetStringField(TEXT("hint"),FDuelMagePractice::Hint(MagePolicy));O->SetBoolField(TEXT("available"),MagePracticeBook.IsValid());O->SetStringField(TEXT("enemyBuild"),TEXT("INT40"));
    FString S;FJsonSerializer::Serialize(O,TJsonWriterFactory<>::Create(&S));return S;
}
FString UDuelSceneComponent::NotesSnapshot() const
{
    auto O=MakeShared<FJsonObject>();TArray<TSharedPtr<FJsonValue>> Rounds;for(const auto& S:CompletedNotes){TSharedPtr<FJsonObject> R;FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S),R);Rounds.Add(MakeShared<FJsonValueObject>(R));}O->SetArrayField(TEXT("rounds"),Rounds);FString S;FJsonSerializer::Serialize(O,TJsonWriterFactory<>::Create(&S));return S;
}
