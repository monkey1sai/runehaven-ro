#pragma once
#include "CoreMinimal.h"

class FJsonObject;

// Standalone, strict input validation for the version-gated class catalog.
// It never accepts an issued profile or mutates the game state.
namespace DuelClassesV1
{
    const TArray<FString>& Jobs();
    bool ValidateJob(const FString& Id, const TSharedPtr<FJsonObject>& Job);
    bool ValidateGrowth(const TSharedPtr<FJsonObject>& Growth);
}
