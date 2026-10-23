#pragma once
#include "CoreMinimal.h"
#include "Engine/DataAsset.h"
#include "DuelRules.generated.h"

class FJsonObject;

// Generated from SourceData/catalog.json. The source JSON remains authoritative.
UCLASS(BlueprintType)
class UDuelRulesDataAsset : public UDataAsset
{
    GENERATED_BODY()
public:
    UPROPERTY(EditAnywhere, Category="Generated Rules") FString CatalogJson;
};

// A profile can only be issued by the validated rule book. No mutable state escapes.
class FDuelProfile final
{
public:
    const FString& SnapshotJson() const { return Snapshot; }
private:
    friend class FDuelRuleBook;
    explicit FDuelProfile(FString InSnapshot) : Snapshot(MoveTemp(InSnapshot)) {}
    const FString Snapshot;
};

class FDuelRuleBook final
{
public:
    static TSharedPtr<const FDuelRuleBook> Load(const FString& CatalogJson, FString& Error);
    TSharedPtr<const FDuelProfile> CreateProfile(const FString& InputJson, const FString& ActorId, FString& Error) const;
private:
    explicit FDuelRuleBook(TSharedPtr<FJsonObject> InCatalog) : Catalog(MoveTemp(InCatalog)) {}
    const TSharedPtr<FJsonObject> Catalog;
};
