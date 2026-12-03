#pragma once

#include "CoreMinimal.h"

class AForestHUD;

// Translates display text without changing the IDs, inputs or messages used by gameplay.
class FRunehavenHudLanguage
{
public:
    static bool IsChinese();
    static void Toggle();
    static FString Text(const FString& English);
    static void Draw(AForestHUD& HUD, const FString& English, FLinearColor Color, float X, float Y, float Scale = 1.f);
};
