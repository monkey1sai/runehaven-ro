#include "RunehavenHudLanguage.h"

#include "CanvasItem.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/Font.h"
#include "ForestGame.h"
#include "Misc/ConfigCacheIni.h"
#include "Styling/CoreStyle.h"

namespace
{
const TCHAR* LanguageSection = TEXT("Runehaven.HUD");
const TCHAR* LanguageKey = TEXT("Language");

bool& ChinesePreference()
{
    static bool bChinese = []()
    {
        FString Language;
        return !GConfig->GetString(LanguageSection, LanguageKey, Language, GGameUserSettingsIni)
            || Language != TEXT("en");
    }();
    return bChinese;
}

const TMap<FString, FString>& Labels()
{
    static const TMap<FString, FString> Table = {
        {TEXT("RUNEHAVEN  /  GREENREACH"), TEXT("符文港  /  青原")},
        {TEXT("RUNEHAVEN  /  FOREST TRAINING"), TEXT("符文港  /  森林訓練")},
        {TEXT("RUNEHAVEN  /  FOREST EDGE"), TEXT("符文港  /  森林邊境")},
        {TEXT("Choose your adventurer"), TEXT("選擇冒險者")},
        {TEXT("Choose a slot to create a character or continue an expedition."), TEXT("選擇職業以建立角色或繼續冒險。")},
        {TEXT("Rage / melee"), TEXT("怒氣 / 近戰")},
        {TEXT("Holy power / guard"), TEXT("聖能 / 守護")},
        {TEXT("Energy / stealth"), TEXT("能量 / 潛行")},
        {TEXT("Essence / skeleton"), TEXT("精華 / 骷髏")},
        {TEXT("Mana / shapeshift"), TEXT("法力 / 變形")},
        {TEXT("Create character"), TEXT("建立角色")},
        {TEXT("X  Training"), TEXT("X  訓練")},
        {TEXT("A briar-covered beast stalks the crossing."), TEXT("一隻渾身荊棘的野獸在渡口徘徊。")},
        {TEXT("Its gore attack can be interrupted or outranged."), TEXT("可打斷牠的猛刺，或離開攻擊範圍。")},
        {TEXT("Camp restores health and resources for each attempt."), TEXT("每次出發前，營地會回滿生命與資源。")},
        {TEXT("First victory reward"), TEXT("首次勝利獎勵")},
        {TEXT("Equip for attack power. Rank 2 unlocks at 3 victories."), TEXT("裝備後提升攻擊力。獲勝三場可升至二階。")},
        {TEXT("B  Load latest slots"), TEXT("B  讀取最新存檔")},
        {TEXT("F3  Retry save"), TEXT("F3  重試存檔")},
        {TEXT("F3  Enter crossing"), TEXT("F3  進入渡口")},
        {TEXT("E  Equip"), TEXT("E  裝備")},
        {TEXT("G  Upgrade"), TEXT("G  升階")},
        {TEXT("B  Character slots"), TEXT("B  角色選單")},
        {TEXT("Choose a class to create or resume your character"), TEXT("選擇職業以建立角色或讀取進度。")},
        {TEXT("Character created and saved"), TEXT("已建立並保存角色。")},
        {TEXT("Character resumed"), TEXT("已讀取角色進度。")},
        {TEXT("Briarback approaches. Tab or click to target it."), TEXT("棘背獸靠近了。按 Tab 或點擊以選取。")},
        {TEXT("Briarback defeated. Expedition rewards saved."), TEXT("打倒了棘背獸。冒險獎勵已存檔。")},
        {TEXT("Briar Band equipped and saved"), TEXT("已裝備並保存荊棘戒指。")},
        {TEXT("Briar Band upgraded and saved"), TEXT("荊棘戒指已升階並存檔。")},
        {TEXT("Defeated. Camp is ready when you are."), TEXT("你被擊敗了。可在營地整備後再戰。")},
        {TEXT("Time limit reached. Return to the crossing when ready."), TEXT("時間到了。整備完畢後可再進入渡口。")},
        {TEXT("Previous encounter closed. Latest saved characters loaded."), TEXT("上一場戰鬥已結束。已讀取最新的角色存檔。")},
        {TEXT("Another save changed this slot's victories. B closes this encounter and loads the latest slots."), TEXT("此角色的勝場已由另一個存檔更新。按 B 結束此次戰鬥並讀取最新存檔。")},
        {TEXT("Paused - Enter to resume"), TEXT("已暫停，按 Enter 繼續")},
        {TEXT("Enter or Esc to resume"), TEXT("按 Enter 或 Esc 繼續")},
        {TEXT("Enter or Esc to continue"), TEXT("按 Enter 或 Esc 繼續")},
        {TEXT("Press Enter or Esc to continue"), TEXT("按 Enter 或 Esc 繼續")},
        {TEXT("WASD / ground click: move    Right drag: orbit"), TEXT("WASD / 點擊地面移動    按住右鍵旋轉")},
        {TEXT("Wheel: zoom    Home: reset    Esc / Enter: pause"), TEXT("滾輪縮放    Home 重設視角    Esc / Enter 暫停")},
        {TEXT("WASD / Left click  Move    Hold right mouse  Orbit"), TEXT("WASD / 點擊地面移動    按住右鍵旋轉")},
        {TEXT("Wheel  Zoom    Home  Reset view    Esc / Enter  Pause / Resume"), TEXT("滾輪縮放    Home 重設視角    Esc / Enter 暫停或繼續")},
        {TEXT("R: five-class mode    G: class / stats    F3: start"), TEXT("R 五職模式    G 職業與素質    F3 開始")},
        {TEXT("Tab / click: select    X: cancel    T: auto attack"), TEXT("Tab / 點擊選取    X 取消施法    T 自動攻擊")},
        {TEXT("F8: withdraw to camp"), TEXT("F8 撤回營地")},
        {TEXT("X: expedition   F2: flow"), TEXT("X 冒險    F2 流動光效")},
        {TEXT("PREPARE YOUR TRAINING"), TEXT("訓練設定")},
        {TEXT("ROUND FINISHED"), TEXT("訓練結束")},
        {TEXT("Training complete - F3 for a new round"), TEXT("訓練獲勝！按 F3 開始下一場。")},
        {TEXT("Defeated - F3 for a new round"), TEXT("這場落敗了。按 F3 再試一次。")},
        {TEXT("Time limit - F3 for a new round"), TEXT("訓練時間已到。按 F3 開始下一場。")},
        {TEXT("Training stopped - change your build or press F3"), TEXT("訓練已結束。按 H 調整配點，或按 F3 再來一場。")},
        {TEXT("Exercise stopped - F3 replay / F12 choose"), TEXT("練習已結束。按 F3 再練一次，或按 F12 切換練習。")},
        {TEXT("F4  Your class"), TEXT("F4  你的職業")},
        {TEXT("F5  Partner"), TEXT("F5  對手")},
        {TEXT("F7  Stat build"), TEXT("F7  素質配法")},
        {TEXT("F3  Start"), TEXT("F3  開始")},
        {TEXT("F3  New round"), TEXT("F3  新一場")},
        {TEXT("F3  Replay same setup"), TEXT("F3  以相同設定再來一場")},
        {TEXT("F3 to start a training round"), TEXT("按 F3 開始訓練。")},
        {TEXT("Preset selected - custom stats cleared; F3 to start"), TEXT("已選取預設並清除自訂配點。按 F3 開始。")},
        {TEXT("Press G to choose class and apply stats first"), TEXT("請先按 G 選擇職業並套用素質。")},
        {TEXT("Five-class mode: G edits class and stats; R exits between rounds"), TEXT("五職模式 / G 編輯職業與素質 / 可於場次之間按 R 離開")},
        {TEXT("Mage duel setup locked. Finish the round; M returns to Free training."), TEXT("法師對決設定已鎖定。結束後按 M 返回自由訓練。")},
        {TEXT("Fixed exercise setup - F12 selects Free training between rounds"), TEXT("固定練習設定 / 可於場次之間按 F12 返回自由訓練")},
        {TEXT("Finish this round before changing your build"), TEXT("請先完成這場訓練，再調整配點。")},
        {TEXT("Finish this round before changing tactics"), TEXT("請先完成這場訓練，再調整戰術。")},
        {TEXT("Choose a class and start training"), TEXT("選擇職業並開始訓練。")},
        {TEXT("Fixed setup"), TEXT("固定設定")},
        {TEXT("Fixed INT exercise / stationary partner / F12 to change"), TEXT("固定 INT 練習 / 對手不移動 / F12 切換")},
        {TEXT("Mage duel / Aggressive Classic / enemy AI starts automatically"), TEXT("法師對決 / 經典進攻策略 / 對手自動行動")},
        {TEXT("G Choose class / stats"), TEXT("G 選職業與配點")},
        {TEXT("Fixed mixed build / B to switch"), TEXT("固定混合配點 / B 切換")},
        {TEXT("G Edit Growth / C Fixed20"), TEXT("G 編輯成長 / C 固定等級 20")},
        {TEXT("C  Edit CUSTOM stats"), TEXT("C  編輯自訂素質")},
        {TEXT("C Custom / G Growth"), TEXT("C 自訂素質 / G 成長配點")},
        {TEXT("Free training"), TEXT("自由訓練")},
        {TEXT("Interrupt recovery"), TEXT("打斷回復")},
        {TEXT("Escape and counter"), TEXT("脫離後反擊")},
        {TEXT("Recover behind cover"), TEXT("掩護後回復")},
        {TEXT("F12 / click here: choose a fixed exercise before starting"), TEXT("開始前，按 F12 或點此切換固定練習。")},
        {TEXT("Tab to select. Wait for Recover, then press 5 to interrupt."), TEXT("按 Tab 選取對手。等對手施放回復，再按 5 打斷。")},
        {TEXT("Move away, E to Shift; select and land Frost / Fire within 5s."), TEXT("先拉開距離並按 E 瞬移，5 秒內選取對手並以冰霜或火焰命中。")},
        {TEXT("Spend mana, move behind the pillar, stop and press 6 to Recover."), TEXT("消耗法力後移到柱後，停下並按 6 回復。")},
        {TEXT("M  MAGE DUEL  /  leave for Free training"), TEXT("M  法師對決 / 返回自由訓練")},
        {TEXT("M  Choose mage duel / mixed builds + tactical partner"), TEXT("M  法師對決 / 混合配點與戰術對手")},
        {TEXT("Manual play / 5 opponent policies / key exchanges after the round"), TEXT("手動操作 / 五種對手策略 / 戰後回顧關鍵交鋒")},
        {TEXT("Only your build changes. Partner = INT 40 / Aggressive Classic."), TEXT("只更換你的配點。對手維持 INT 40 與經典進攻策略。")},
        {TEXT("TACTICAL ROUND NOTES"), TEXT("訓練戰報")},
        {TEXT("KEY EXCHANGES / OBSERVED EVENTS"), TEXT("關鍵交鋒 / 觀察紀錄")},
        {TEXT("Last two training rounds / memory only. F1 closes notes before changing mage setup."), TEXT("只保留最近兩場。按 F1 關閉戰報後可調整法師設定。")},
        {TEXT("Chronological observations; hidden enemy events omitted. No causal verdict or ranking."), TEXT("依時間顯示可見事件。此處只記錄觀察結果。")},
        {TEXT("Burst expiry excluded. F1 closes notes before changing mage setup."), TEXT("略過爆發效果到期。按 F1 關閉戰報後可調整法師設定。")},
        {TEXT("G  Key exchanges"), TEXT("G  關鍵交鋒")},
        {TEXT("G  Resource totals"), TEXT("G  資源統計")},
        {TEXT("No retained exchanges observed."), TEXT("沒有保留的交鋒紀錄。")},
        {TEXT("Memory only / last 5 observed events shown"), TEXT("本次遊戲暫存 / 最近五筆事件")},
        {TEXT("Incomplete observation / totals UNKNOWN"), TEXT("觀察未完成 / 總計未知")},
        {TEXT("GROWTH STAT DRAFT"), TEXT("成長配點草稿")},
        {TEXT("CUSTOM STAT DRAFT"), TEXT("自訂配點草稿")},
        {TEXT("SAME COST"), TEXT("花費相同")},
        {TEXT("COST MISMATCH"), TEXT("花費不同")},
        {TEXT("STAGE MISMATCH"), TEXT("階段不同")},
        {TEXT("Pin draft as A to compare"), TEXT("將草稿設為 A 以比較")},
        {TEXT("Reference incompatible"), TEXT("比較基準不相容")},
        {TEXT("Physical power"), TEXT("物理攻擊力")},
        {TEXT("Basic speed / dodge"), TEXT("普攻速度 / 閃避")},
        {TEXT("Health / mitigation"), TEXT("生命 / 減傷")},
        {TEXT("Magic / mana"), TEXT("魔法 / 法力")},
        {TEXT("Casting / accuracy"), TEXT("施法 / 命中")},
        {TEXT("Critical / avoidance"), TEXT("暴擊 / 迴避")},
        {TEXT("Job bonuses included above. Damage before target / buffs; avoidance depends on opponent."), TEXT("上列含職業加成。傷害未計目標與增益。迴避受對手影響。")},
        {TEXT("Apply Growth / T"), TEXT("套用成長配點 / T")},
        {TEXT("Apply CUSTOM"), TEXT("套用自訂配點")},
        {TEXT("Cancel / G"), TEXT("取消 / G")},
        {TEXT("Cancel / C"), TEXT("取消 / C")},
        {TEXT("Pin draft as A"), TEXT("將草稿設為 A")},
        {TEXT("Clear A"), TEXT("清除 A")},
        {TEXT("Draft only - Apply to use, Cancel to keep previous build"), TEXT("套用後才會使用此草稿，取消則保留原配點。")},
        {TEXT("Growth: R stage / Tab opponent / B class / X all1 / T Apply / G Cancel"), TEXT("成長配點 / R 階段 / Tab 對手 / B 職業 / X 全設 1 / T 套用 / G 取消")},
        {TEXT("CUSTOM applied - memory only; F3 to start"), TEXT("已套用自訂配點。按 F3 開始。")},
        {TEXT("Draft cancelled - previous build unchanged"), TEXT("已取消草稿並保留原配點。")},
        {TEXT("No walkable route here"), TEXT("找不到可行走的路線")},
        {TEXT("Choose walkable ground"), TEXT("請選擇可行走的地面")},
        {TEXT("Destination unreachable"), TEXT("無法抵達目的地")},
        {TEXT("Moving to marker"), TEXT("正前往標記地點")},
        {TEXT("Tab or click Briarback"), TEXT("按 Tab 或點擊棘背獸")},
        {TEXT("Tab or click a visible partner"), TEXT("按 Tab 或點擊可見的對手")},
        {TEXT("Out of sight / range"), TEXT("超出視線或距離")},
        {TEXT("Briar Gore - interrupt or move"), TEXT("荊棘猛刺 / 打斷或走位")},
        {TEXT("Casting - interrupt window"), TEXT("施法中 / 可打斷")},
        {TEXT("Select a target first"), TEXT("請先選取目標")},
        {TEXT("Tactical partner off"), TEXT("已關閉戰術對手")},
        {TEXT("Training partner selected"), TEXT("已選取訓練對手")},
        {TEXT("Skeleton selected"), TEXT("已選取骷髏")},
        {TEXT("Briarback selected"), TEXT("已選取棘背獸")},
        {TEXT("Resumed - cooldowns and resources preserved"), TEXT("已恢復遊戲，保留原有冷卻時間與資源。")},
        {TEXT("Frame stall - paused safely. Enter to continue"), TEXT("畫面停頓，已暫停遊戲。按 Enter 繼續。")},
        {TEXT("Ready"), TEXT("就緒")},
        {TEXT("Range"), TEXT("距離不足")},
        {TEXT("No LOS"), TEXT("視線受阻")},
        {TEXT("Moving"), TEXT("移動中")},
        {TEXT("Resource"), TEXT("資源不足")},
        {TEXT("Full"), TEXT("資源已滿")},
        {TEXT("Controlled"), TEXT("受控")},
        {TEXT("School lock"), TEXT("學派鎖定")},
        {TEXT("Casting"), TEXT("施法中")},
        {TEXT("Cooldown"), TEXT("冷卻中")},
        {TEXT("Shared CD"), TEXT("共用冷卻")},
        {TEXT("GCD"), TEXT("公共冷卻")},
        {TEXT("Blocked"), TEXT("受阻")},
        {TEXT("Ended"), TEXT("已結束")},
        {TEXT("Unavailable"), TEXT("不可用")},
        {TEXT("Strike"), TEXT("打擊")},
        {TEXT("Frost"), TEXT("冰霜")},
        {TEXT("Fire"), TEXT("火焰")},
        {TEXT("Guard"), TEXT("守護")},
        {TEXT("Stun"), TEXT("昏迷")},
        {TEXT("Interrupt"), TEXT("打斷")},
        {TEXT("Recover"), TEXT("回復")},
        {TEXT("Release"), TEXT("釋放")},
        {TEXT("Shift"), TEXT("瞬移")},
        {TEXT("Burst"), TEXT("爆發")},
        {TEXT("Auto"), TEXT("自動攻擊")},
    };
    return Table;
}

struct FPhrase
{
    const TCHAR* English;
    const TCHAR* Chinese;
};

// These fragments occur in status or stat lines composed with runtime values.
// More specific phrases precede general ones so formatted labels stay readable.
const FPhrase Phrases[] = {
    {TEXT("Thornbreak Crossing"), TEXT("斷棘渡口")},
    {TEXT("Briarback"), TEXT("棘背獸")},
    {TEXT("Briar Band"), TEXT("荊棘戒指")},
    {TEXT("You:"), TEXT("你：")},
    {TEXT("Partner:"), TEXT("對手：")},
    {TEXT("Barbarian"), TEXT("野蠻人")},
    {TEXT("Paladin"), TEXT("聖騎士")},
    {TEXT("Assassin"), TEXT("刺客")},
    {TEXT("Necromancer"), TEXT("死靈法師")},
    {TEXT("Druid"), TEXT("德魯伊")},
    {TEXT("magician"), TEXT("法師")},
    {TEXT("swordsman"), TEXT("劍士")},
    {TEXT("archer"), TEXT("弓箭手")},
    {TEXT("thief"), TEXT("盜賊")},
    {TEXT("acolyte"), TEXT("服事")},
    {TEXT("merchant"), TEXT("商人")},
    {TEXT("novice"), TEXT("初心者")},
    {TEXT("Resume  |  Lv"), TEXT("繼續  |  等級")},
    {TEXT("Region Lv"), TEXT("區域等級")},
    {TEXT("XP"), TEXT("經驗")},
    {TEXT("victories"), TEXT("勝場")},
    {TEXT("Rank"), TEXT("階級")},
    {TEXT("Equipped"), TEXT("已裝備")},
    {TEXT("In bag"), TEXT("背包中")},
    {TEXT("F3 to retry"), TEXT("按 F3 重試")},
    {TEXT("Victory save failed"), TEXT("勝利進度存檔失敗")},
    {TEXT("Save unavailable: "), TEXT("無法使用存檔：")},
    {TEXT("Could not create character: "), TEXT("無法建立角色：")},
    {TEXT("Could not load latest characters: "), TEXT("無法讀取最新角色：")},
    {TEXT("Base 20 / Job 10"), TEXT("基礎等級 20 / 職業等級 10")},
    {TEXT("GROWTH / Job 10"), TEXT("成長配點 / 職業等級 10")},
    {TEXT("Base"), TEXT("基礎")},
    {TEXT("Job"), TEXT("職業等級")},
    {TEXT("opponent"), TEXT("對手")},
    {TEXT("G Growth"), TEXT("G 成長配點")},
    {TEXT("Enemy Base"), TEXT("對手基礎等級")},
    {TEXT("You Base"), TEXT("你的基礎等級")},
    {TEXT("Levels may differ"), TEXT("等級可能不同")},
    {TEXT("focus"), TEXT("專精")},
    {TEXT("spent66"), TEXT("花費 66")},
    {TEXT("spent"), TEXT("花費")},
    {TEXT("remaining"), TEXT("剩餘")},
    {TEXT("memory only"), TEXT("僅於本次遊戲保留")},
    {TEXT("Preset or class change clears custom stats"), TEXT("改選預設或職業會清除自訂配點")},
    {TEXT("damage before target / buffs; avoidance depends on opponent"), TEXT("傷害未計目標與增益，迴避受對手影響")},
    {TEXT("job bonuses included below"), TEXT("下方含職業加成")},
    {TEXT("Basic interval"), TEXT("普攻間隔")},
    {TEXT("magic defense"), TEXT("魔法防禦")},
    {TEXT("magic"), TEXT("魔法")},
    {TEXT("physical pressure still needs positioning"), TEXT("面對物理壓力仍須走位")},
    {TEXT("physical"), TEXT("物理")},
    {TEXT("mitigation"), TEXT("減傷")},
    {TEXT("Fixed INT mage / stationary partner"), TEXT("固定 INT 法師 / 對手不動")},
    {TEXT("damage"), TEXT("傷害")},
    {TEXT("Resource paid"), TEXT("資源消耗")},
    {TEXT("restored"), TEXT("回復")},
    {TEXT("controls applied"), TEXT("施加控制")},
    {TEXT("own casts cancelled"), TEXT("自身取消施法")},
    {TEXT("Close notes"), TEXT("關閉戰報")},
    {TEXT("Round notes"), TEXT("訓練戰報")},
    {TEXT("Free training"), TEXT("自由訓練")},
    {TEXT("Interrupt recovery"), TEXT("打斷回復")},
    {TEXT("Escape and counter"), TEXT("脫離後反擊")},
    {TEXT("Recover behind cover"), TEXT("掩護後回復")},
    {TEXT("custom stats cleared"), TEXT("已清除自訂配點")},
    {TEXT("F3 to start"), TEXT("按 F3 開始")},
    {TEXT("Fixed setup"), TEXT("固定設定")},
    {TEXT("Mixed"), TEXT("混合配點")},
    {TEXT("Aggressive"), TEXT("進攻型")},
    {TEXT("Classic"), TEXT("經典")},
    {TEXT("F6: drill"), TEXT("F6 練習")},
    {TEXT("F8: end"), TEXT("F8 結束")},
    {TEXT("F2: flow"), TEXT("F2 流動光效")},
    {TEXT("Flow light"), TEXT("流動光效")},
    {TEXT("HP"), TEXT("生命")},
    {TEXT("CASTING"), TEXT("施法中")},
    {TEXT("cast-failed"), TEXT("施法失敗")},
    {TEXT("Cast failed: "), TEXT("施法失敗：")},
    {TEXT("Accepted: "), TEXT("已執行：")},
    {TEXT("Rejected: "), TEXT("無法執行：")},
    {TEXT("Queued: "), TEXT("準備執行：")},
    {TEXT("No target"), TEXT("未選取目標")},
    {TEXT("cancel"), TEXT("取消")},
    {TEXT("points"), TEXT("點數")},
    {TEXT("human"), TEXT("人形")},
    {TEXT("bear"), TEXT("熊形")},
    {TEXT("line-of-sight"), TEXT("視線受阻")},
    {TEXT("school-locked"), TEXT("學派鎖定")},
    {TEXT("category-cooldown"), TEXT("共用冷卻")},
    {TEXT("controlled"), TEXT("受控")},
    {TEXT("cooldown"), TEXT("冷卻中")},
    {TEXT("resource-full"), TEXT("資源已滿")},
    {TEXT("gcd"), TEXT("公共冷卻")},
    {TEXT("range"), TEXT("距離不足")},
    {TEXT("resource"), TEXT("資源")},
    {TEXT("YOU /"), TEXT("你 /")},
    {TEXT("Partner"), TEXT("對手")},
    {TEXT("Counter"), TEXT("反擊")},
    {TEXT("won"), TEXT("獲勝")},
    {TEXT("lost"), TEXT("落敗")},
    {TEXT("timeout"), TEXT("時間到")},
    {TEXT("running"), TEXT("進行中")},
    {TEXT("UNKNOWN"), TEXT("未知")},
    {TEXT("cost"), TEXT("消耗")},
    {TEXT("dmg"), TEXT("傷害")},
    {TEXT("frost"), TEXT("冰霜")},
    {TEXT("fire"), TEXT("火焰")},
    {TEXT("break"), TEXT("打擊")},
    {TEXT("recover"), TEXT("回復")},
    {TEXT("Strike"), TEXT("打擊")},
    {TEXT("Frost"), TEXT("冰霜")},
    {TEXT("Fire"), TEXT("火焰")},
    {TEXT("Guard"), TEXT("守護")},
    {TEXT("Stun"), TEXT("昏迷")},
    {TEXT("Interrupt"), TEXT("打斷")},
    {TEXT("Recover"), TEXT("回復")},
    {TEXT("Release"), TEXT("釋放")},
    {TEXT("Shift"), TEXT("瞬移")},
    {TEXT("Burst"), TEXT("爆發")},
    {TEXT("Resource"), TEXT("資源")},
    {TEXT("result at"), TEXT("完成時間")},
    {TEXT("F3 replay"), TEXT("F3 再練一次")},
    {TEXT("F12 choose exercise"), TEXT("F12 選練習項目")},
    {TEXT("ON"), TEXT("開")},
    {TEXT("OFF"), TEXT("關")},
    {TEXT("paused"), TEXT("已暫停")},
};

bool IsLatinWord(TCHAR C)
{
    return (C >= TEXT('a') && C <= TEXT('z'))
        || (C >= TEXT('A') && C <= TEXT('Z'))
        || (C >= TEXT('0') && C <= TEXT('9'))
        || C == TEXT('_');
}
}

bool FRunehavenHudLanguage::IsChinese()
{
    return ChinesePreference();
}

void FRunehavenHudLanguage::Toggle()
{
    bool& bChinese = ChinesePreference();
    bChinese = !bChinese;
    GConfig->SetString(LanguageSection, LanguageKey, bChinese ? TEXT("zh-Hant") : TEXT("en"), GGameUserSettingsIni);
    GConfig->Flush(false, GGameUserSettingsIni);
}

FString FRunehavenHudLanguage::Text(const FString& English)
{
    if (!IsChinese() || English.IsEmpty()) return English;
    if (const FString* Translation = Labels().Find(English)) return *Translation;

    // Multiple HUD frames reuse most lines, while numeric status strings change during combat.
    constexpr int32 CacheCapacity = 512;
    static TMap<FString, FString> ComposedCache;
    if (const FString* Cached = ComposedCache.Find(English)) return *Cached;

    FString Result = English;
    for (const FPhrase& Phrase : Phrases)
    {
        const int32 Length = FCString::Strlen(Phrase.English);
        const bool bStartsWithWord = IsLatinWord(Phrase.English[0]);
        const bool bEndsWithWord = IsLatinWord(Phrase.English[Length - 1]);
        int32 Search = 0;
        while (Search < Result.Len())
        {
            const int32 Start = Result.Find(Phrase.English, ESearchCase::IgnoreCase, ESearchDir::FromStart, Search);
            if (Start == INDEX_NONE) break;
            const int32 End = Start + Length;
            const bool bAtWordStart = !bStartsWithWord || Start == 0 || !IsLatinWord(Result[Start - 1]);
            const bool bAtWordEnd = !bEndsWithWord || End == Result.Len() || !IsLatinWord(Result[End]);
            if (bAtWordStart && bAtWordEnd)
            {
                Result.RemoveAt(Start, Length, EAllowShrinking::No);
                Result.InsertAt(Start, Phrase.Chinese);
                Search = Start + FCString::Strlen(Phrase.Chinese);
            }
            else
            {
                Search = End;
            }
        }
    }
    if (ComposedCache.Num() >= CacheCapacity) ComposedCache.Empty(CacheCapacity);
    ComposedCache.Add(English, Result);
    return Result;
}

void FRunehavenHudLanguage::Draw(AForestHUD& HUD, const FString& English, FLinearColor Color, float X, float Y, float Scale)
{
    if (!HUD.GameCanvas()) return;
    const FString Message = Text(English);
    const bool bHasCjk = Message.GetCharArray().ContainsByPredicate([](TCHAR Char){ return Char >= 0x2E80; });
    if (!bHasCjk)
    {
        HUD.DrawText(Message, Color, X, Y, GEngine->GetMediumFont(), Scale);
        return;
    }

    // Canvas requires a UFont to select the runtime cache even with explicit Slate font info.
    static const TStrongObjectPtr<UFont> CanvasFont([]()
    {
        UFont* FontObject=NewObject<UFont>();
        FontObject->FontCacheType=EFontCacheType::Runtime;
        return FontObject;
    }());
    static const FSlateFontInfo Font = FCoreStyle::GetDefaultFontStyle(FName(TEXT("Regular")), 10.f);
    FCanvasTextItem Item(FVector2D(X, Y), FText::AsCultureInvariant(Message), Font, Color);
    Item.Font=CanvasFont.Get();
    Item.Scale = FVector2D(Scale, Scale);
    HUD.GameCanvas()->DrawItem(Item);
}
