#include "DuelBrain.h"
#include "DuelMageStrategy.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonSerializer.h"

// Same slab intersection used by the fixed comparison arena. No world queries.
bool DuelGeometry::SegmentBox(FVector2D A,FVector2D B,FVector2D C,double H,double& Enter)
{
    double Lo=0,Hi=1;const auto D=B-A;
    for(int Axis=0;Axis<2;++Axis)
    {const double P=Axis?A.Y:A.X,V=Axis?D.Y:D.X,M=Axis?C.Y:C.X;
        if(FMath::Abs(V)<1.e-12){if(P<M-H||P>M+H)return false;}
        else{double X=(M-H-P)/V,Y=(M+H-P)/V;if(X>Y)Swap(X,Y);Lo=FMath::Max(Lo,X);Hi=FMath::Min(Hi,Y);if(Lo>Hi)return false;}}
    Enter=Lo;return Hi>=0&&Lo<=1;
}
bool FDuelTactics::CoverOccludes(FVector2D Enemy,FVector2D Goal) const
{
    if(!CoverPolicy())return false;
    const auto Center=Points(TEXT("pillar"))[0];const double Half=Number(TEXT("pillarHalfCm"));
    if(Enemy.ContainsNaN()||Goal.ContainsNaN()||FMath::Abs(Goal.X)>Number(TEXT("boundaryCm"))||FMath::Abs(Goal.Y)>Number(TEXT("boundaryCm")))return false;
    for(const auto P:{Enemy,Goal})if(FMath::Abs(P.X-Center.X)<=Half&&FMath::Abs(P.Y-Center.Y)<=Half)return false;
    double Enter;return DuelGeometry::SegmentBox(Enemy,Goal,Center,Half-Number(TEXT("coverInsetCm")),Enter);
}
TSharedPtr<const FDuelTactics> FDuelTactics::Load(const FString& Json,FString& Error)
{
    Error.Reset();TSharedPtr<FJsonObject> O;
    auto Fail=[&]()->TSharedPtr<const FDuelTactics>{Error=TEXT("Invalid versioned RH-UE-TACTICS data");return {};};
    if(!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Json),O)||!O||O->Values.Num()!=4)return Fail();
    FString Version,Arena;const TSharedPtr<FJsonObject>* N=nullptr;const TSharedPtr<FJsonObject>* P=nullptr;
    if(!O->TryGetStringField(TEXT("version"),Version)||(Version!=TEXT("RH-UE-TACTICS-v1")&&Version!=TEXT("RH-UE-TACTICS-v2")&&Version!=TEXT("RH-UE-TACTICS-v3")&&Version!=TEXT("RH-UE-TACTICS-v4"))||!O->TryGetStringField(TEXT("arenaVersion"),Arena)||Arena!=TEXT("forest-training-v1")||!O->TryGetObjectField(TEXT("numbers"),N)||!O->TryGetObjectField(TEXT("points"),P))return Fail();
    TArray<FString> Keys={TEXT("observeMs"),TEXT("memoryMs"),TEXT("aggressiveMs"),TEXT("defensiveMs"),TEXT("deceptiveMs"),TEXT("fakeAfterMs"),TEXT("baitHoldMs"),TEXT("baitCooldownMs"),TEXT("patrolPeriodMs"),TEXT("guardDefaultBp"),TEXT("guardDefensiveBp"),TEXT("recoverDefaultBp"),TEXT("recoverDefensiveBp"),TEXT("retreatHpBp"),TEXT("swordEngageCm"),TEXT("mageEngageCm"),TEXT("defensiveKiteCm"),TEXT("blinkNearCm"),TEXT("baitNearCm"),TEXT("shiftRangeCm"),TEXT("retreatDistanceCm"),TEXT("arrivalCm"),TEXT("visionCm"),TEXT("boundaryCm"),TEXT("pillarHalfCm")};
    const bool Escape=Version==TEXT("RH-UE-TACTICS-v4"),Cover=Escape||Version==TEXT("RH-UE-TACTICS-v3"),Pressure=Version!=TEXT("RH-UE-TACTICS-v1");
    const TMap<FString,double> Extra={{TEXT("pressureNearCm"),700},{TEXT("pressureSafeCm"),1400},{TEXT("pressureKiteMs"),1800},{TEXT("pressureCycleMs"),5000},{TEXT("recoveryTravelMs"),2500}};
    if(Pressure)for(const auto& Pair:Extra)Keys.Add(Pair.Key);
    if(Cover)Keys.Add(TEXT("coverInsetCm"));
    if(Escape)Keys.Add(TEXT("escapeMinGainCm"));
    if((*N)->Values.Num()!=Keys.Num()||(*P)->Values.Num()!=5)return Fail();auto C=MakeShared<FDuelTactics>();
    for(const auto& Key:Keys){double V=0;if(!(*N)->TryGetNumberField(Key,V)||!FMath::IsFinite(V)||V<=0||V>10000||V!=FMath::FloorToDouble(V))return Fail();C->Numbers.Add(Key,V);}
    C->bPressure=Pressure;if(Pressure)for(const auto& Pair:Extra)if(C->Number(*Pair.Key)!=Pair.Value)return Fail();
    C->PolicyVersion=Escape?4:Cover?3:Pressure?2:1;if(Cover&&(C->Number(TEXT("coverInsetCm"))!=1||C->Number(TEXT("pillarHalfCm"))<=1))return Fail();
    if(Escape&&C->Number(TEXT("escapeMinGainCm"))!=200)return Fail();
    if(C->Number(TEXT("observeMs"))!=100||C->Number(TEXT("memoryMs"))!=1000||C->Number(TEXT("aggressiveMs"))!=300||C->Number(TEXT("defensiveMs"))!=500||C->Number(TEXT("deceptiveMs"))!=400||C->Number(TEXT("visionCm"))!=3000)return Fail();
    const TMap<FString,int32> Counts={{TEXT("playerSpawn"),1},{TEXT("enemySpawn"),1},{TEXT("pillar"),1},{TEXT("patrol"),2},{TEXT("cover"),4}};
    for(const auto& Pair:Counts)
    {
        const TArray<TSharedPtr<FJsonValue>>* List=nullptr;if(!(*P)->TryGetArrayField(Pair.Key,List)||List->Num()!=Pair.Value)return Fail();TArray<FVector2D> Points;
        for(const auto& V:*List){const TArray<TSharedPtr<FJsonValue>>* XY=nullptr;double X=0,Y=0;if(!V->TryGetArray(XY)||XY->Num()!=2||!(*XY)[0]->TryGetNumber(X)||!(*XY)[1]->TryGetNumber(Y)||!FMath::IsFinite(X)||!FMath::IsFinite(Y)||FMath::Abs(X)>C->Number(TEXT("boundaryCm"))||FMath::Abs(Y)>C->Number(TEXT("boundaryCm")))return Fail();Points.Add({X,Y});}C->Locations.Add(Pair.Key,MoveTemp(Points));
    }
    return C;
}
bool FDuelTactics::EscapeWorthwhile(const FDuelObservation& O) const
{
    if(!EscapePolicy()||O.Sword||!O.Enemy||!O.EscapeDestination||O.EscapeDestination->ContainsNaN()||!FMath::IsFinite(O.Resource))return false;
    const auto* Shift=O.Skills.Find(TEXT("shift"));const auto* Frost=O.Skills.Find(TEXT("frost"));const auto* Fire=O.Skills.Find(TEXT("fire"));
    if(!Shift||!Shift->Ready||!FMath::IsFinite(Shift->Cost)||Shift->Cost<0)return false;
    const double Cost=FMath::Min(Frost?Frost->Cost:MAX_dbl,Fire?Fire->Cost:MAX_dbl);
    return FMath::IsFinite(Cost)&&Cost>0&&O.Resource-Shift->Cost>=Cost&&
        FVector2D::Distance(*O.EscapeDestination,O.Enemy->Position)-FVector2D::Distance(O.Position,O.Enemy->Position)>=Number(TEXT("escapeMinGainCm"));
}
int64 FDuelTactics::Reaction(EDuelStyle S) const{return int64(Number(S==EDuelStyle::Aggressive?TEXT("aggressiveMs"):S==EDuelStyle::Defensive?TEXT("defensiveMs"):TEXT("deceptiveMs")));}
FString FDuelTactics::Name(EDuelStyle S){return S==EDuelStyle::Aggressive?TEXT("aggressive"):S==EDuelStyle::Defensive?TEXT("defensive"):TEXT("deceptive");}
FDuelBrain::FDuelBrain(EDuelStyle S,TSharedPtr<const FDuelTactics> C,TSharedPtr<const FDuelMageStrategy> M):Style(S),Config(MoveTemp(C)),Strategy(MoveTemp(M))
{if(!Config||(S!=EDuelStyle::Aggressive&&S!=EDuelStyle::Defensive&&S!=EDuelStyle::Deceptive)||(Strategy&&(S!=EDuelStyle::Aggressive||Config->PressurePolicy())))Error=TEXT("Invalid AI configuration");}
void FDuelBrain::Reset(){PendingDecision.Reset();LastSeen.Reset();CoverDestination.Reset();RecoveryGoal.Reset();KiteGoal.Reset();RecoveryUntil=KiteUntil=NextKiteAt=0;LastSeenAt=0;LastNow=CastSeen=-1;BaitUntil=NextBaitAt=0;DamageCasts=0;Fake=false;NextSchool=TEXT("frost");}
TOptional<FDuelDecision> FDuelBrain::Tick(const FDuelObservation& O)
{
    if(!Error.IsEmpty())return {};
    if((Config->PressurePolicy()||Strategy)&&(!FMath::IsFinite(O.Resource)||O.Resource<0||(Strategy&&O.Sword))){Error=TEXT("Invalid own resource observation");return {};}
    if(O.Now<LastNow||O.Now<0||O.Now%100||O.Position.ContainsNaN()||O.Direction.ContainsNaN()||!FMath::IsFinite(O.HealthRatio)||!FMath::IsFinite(O.ResourceRatio)||O.HealthRatio<0||O.HealthRatio>1||O.ResourceRatio<0||O.ResourceRatio>1||(O.Enemy&&O.Enemy->Position.ContainsNaN())){Error=TEXT("Invalid AI observation");return {};}
    if(O.Now==LastNow)return {};LastNow=O.Now;
    if(O.Enemy){LastSeen=O.Enemy->Position;LastSeenAt=O.Now;}else if(LastSeen&&O.Now-LastSeenAt>Config->Number(TEXT("memoryMs")))LastSeen.Reset();
    if(PendingDecision){if(O.Now<PendingDecision->Due)return {};const auto Done=PendingDecision;PendingDecision.Reset();return Done;}
    auto Choice=Choose(O);if(Choice){Choice->PerceivedAt=O.Now;Choice->Due=O.Now+Config->Reaction(Style);if(Strategy){Choice->FollowupDelay=int64(Config->Number(TEXT("observeMs")))+Config->Reaction(Style);if(Strategy->Reserve()&&Choice->Action.Key==TEXT("interrupt"))Choice->ExpectedCast=O.Enemy->Cast;}PendingDecision=Choice;}return {};
}
TOptional<FDuelDecision> FDuelBrain::Choose(const FDuelObservation& O)
{
    auto Can=[&](const TCHAR* Key){const auto* S=O.Skills.Find(Key);return S&&S->Ready&&(!Strategy||Strategy->Allows(O,Key));};
    auto Range=[&](const TCHAR* Key){const auto* S=O.Skills.Find(Key);return S?S->RangeCm:0;};
    auto Cast=[](const TCHAR* Key,const TCHAR* Reason){FDuelDecision D;D.Action.Key=Key;D.Reason=Reason;return D;};
    auto Stop=[](const TCHAR* Reason){FDuelDecision D;D.Action.Type=TEXT("move");D.Reason=Reason;return D;};
    auto Move=[&](FVector2D Goal,const TCHAR* Reason){auto D=Stop(Reason);const double Limit=Config->Number(TEXT("boundaryCm"));Goal.X=FMath::Clamp(Goal.X,-Limit,Limit);Goal.Y=FMath::Clamp(Goal.Y,-Limit,Limit);D.Action.Direction=(Goal-O.Position).GetSafeNormal();D.Action.Destination=Goal;return D;};
    const bool Defensive=Style==EDuelStyle::Defensive;const bool Moving=!O.Direction.IsNearlyZero();const auto& E=O.Enemy;
    const double Distance=E?FVector2D::Distance(O.Position,E->Position):MAX_dbl;
    if(O.Controlled)return Can(TEXT("release"))?TOptional<FDuelDecision>(Cast(TEXT("release"),TEXT("release-control"))):TOptional<FDuelDecision>();
    if(Style==EDuelStyle::Deceptive&&O.Cast)
    {
        const auto& C=O.Cast.GetValue();if((C.Key==TEXT("frost")||C.Key==TEXT("fire"))&&C.StartedAt!=CastSeen){CastSeen=C.StartedAt;Fake=(++DamageCasts%2)==1;NextSchool=C.Key==TEXT("frost")?TEXT("fire"):TEXT("frost");}
        const auto* Frost=O.Skills.Find(TEXT("frost"));const auto* Fire=O.Skills.Find(TEXT("fire"));
        const bool PreserveCast=Config->PressurePolicy()&&!O.Sword&&((E&&Distance<Config->Number(TEXT("pressureNearCm")))||!Frost||!Fire||O.Resource<2*FMath::Min(Frost->Cost,Fire->Cost));
        if(Fake&&!PreserveCast&&O.Now-C.StartedAt>=Config->Number(TEXT("fakeAfterMs"))){auto D=Stop(TEXT("fake-cast-switch-school"));D.Action.Type=TEXT("cancel");return D;}
    }
    if(E&&E->Cast&&E->Cast->Interruptible&&Can(TEXT("interrupt"))&&Distance<=Range(TEXT("interrupt"))&&(!Strategy||!Strategy->Reserve()||Strategy->InterruptFits(O,Config->Reaction(Style))))return Cast(TEXT("interrupt"),TEXT("observed-cast-interrupt"));
    if(Can(TEXT("guard"))&&(O.HealthRatio*10000<Config->Number(Defensive?TEXT("guardDefensiveBp"):TEXT("guardDefaultBp"))||(E&&E->Burst)))return Cast(TEXT("guard"),TEXT("defensive-exchange"));
    if(O.Cast)return {};
    if(Config->PressurePolicy()&&!O.Sword)return ChooseMagePressure(O);
    if(Strategy&&Strategy->RecoverNow(O)&&Can(TEXT("recover")))return Moving?Stop(TEXT("strategy-stop-recovery")):Cast(TEXT("recover"),TEXT("strategy-recover"));
    if(O.ResourceRatio*10000<Config->Number(Defensive?TEXT("recoverDefensiveBp"):TEXT("recoverDefaultBp"))&&Can(TEXT("recover")))return Moving?Stop(TEXT("stop-for-recovery")):Cast(TEXT("recover"),TEXT("recover-resource"));
    if(!O.Auto){auto D=Stop(TEXT("enable-basic"));D.Action.Type=TEXT("auto");D.Action.Enabled=true;return D;}
    if(Defensive&&O.HealthRatio*10000<Config->Number(TEXT("retreatHpBp")))
    {
        if(!CoverDestination)
        {double Best=-1;for(const auto& Point:Config->Points(TEXT("cover"))){const double Score=E?FVector2D::Distance(Point,E->Position):-FVector2D::Distance(Point,O.Position);if(!CoverDestination||Score>Best){Best=Score;CoverDestination=Point;}}}
        if(FVector2D::Distance(O.Position,*CoverDestination)>Config->Number(TEXT("arrivalCm")))return Move(*CoverDestination,TEXT("retreat-cover"));
        if(Moving)return Stop(TEXT("hold-cover"));if(!E)return {};
    }
    if(!E)
    {
        const auto& Patrol=Config->Points(TEXT("patrol"));const auto Goal=LastSeen?*LastSeen:Patrol[(O.Now/int64(Config->Number(TEXT("patrolPeriodMs"))))%Patrol.Num()];
        if(FVector2D::Distance(O.Position,Goal)<=Config->Number(TEXT("arrivalCm")))return Moving?TOptional<FDuelDecision>(Stop(TEXT("hold-known-position"))):TOptional<FDuelDecision>();
        return Move(Goal,LastSeen?TEXT("last-visible-position"):TEXT("known-patrol"));
    }
    if(Style==EDuelStyle::Deceptive&&O.Sword)
    {
        if(O.Now>=NextBaitAt&&Distance<=Config->Number(TEXT("baitNearCm"))){BaitUntil=O.Now+Config->Reaction(Style)+int64(Config->Number(TEXT("baitHoldMs")));NextBaitAt=O.Now+int64(Config->Number(TEXT("baitCooldownMs")));return Move(O.Position+(O.Position-E->Position).GetSafeNormal()*Config->Number(TEXT("retreatDistanceCm")),TEXT("bait-retreat"));}
        if(O.Now<BaitUntil)return {};if(BaitUntil){BaitUntil=0;if(Distance<=Config->Number(TEXT("shiftRangeCm"))&&Can(TEXT("shift")))return Cast(TEXT("shift"),TEXT("bait-countercharge"));}
    }
    if(Defensive&&!O.Sword&&Distance<Config->Number(TEXT("defensiveKiteCm")))
    {const auto Away=(O.Position-E->Position).GetSafeNormal();if(!O.Direction.GetSafeNormal().Equals(Away,.01))return Move(O.Position+Away*Config->Number(TEXT("retreatDistanceCm")),TEXT("kite-visible-enemy"));if(Distance<Config->Number(TEXT("blinkNearCm"))&&Can(TEXT("shift")))return Cast(TEXT("shift"),TEXT("retreat-blink"));}
    else if(Distance>Config->Number(O.Sword?TEXT("swordEngageCm"):TEXT("mageEngageCm")))
    {if(O.Sword&&Distance<=Config->Number(TEXT("shiftRangeCm"))&&Can(TEXT("shift")))return Cast(TEXT("shift"),TEXT("close-with-charge"));return Move(E->Position-(E->Position-O.Position).GetSafeNormal()*Config->Number(O.Sword?TEXT("swordEngageCm"):TEXT("mageEngageCm"))*.9,TEXT("approach-visible-enemy"));}
    if(Moving)return Stop(TEXT("stop-for-combat"));
    if(Strategy&&Strategy->Followup())for(const FString K:{TEXT("frost"),TEXT("fire")})if(Strategy->FollowupFits(O,K,Config->Reaction(Style)))return Cast(*K,TEXT("strategy-followup"));
    if(Can(TEXT("control"))&&!E->Controlled&&Distance<=Range(TEXT("control")))return Cast(TEXT("control"),TEXT("control-window"));
    if(Can(TEXT("burst"))&&!(Defensive&&E->Guard)&&(!Strategy||Strategy->BurstFits(O,int64(Config->Number(TEXT("observeMs")))+Config->Reaction(Style))))return Cast(TEXT("burst"),TEXT("burst-window"));
    const TArray<FString> Keys=O.Sword?TArray<FString>{TEXT("break")}:NextSchool==TEXT("fire")?TArray<FString>{TEXT("fire"),TEXT("frost")}:TArray<FString>{TEXT("frost"),TEXT("fire")};
    for(const auto& Key:Keys)if(Can(*Key)&&Distance<=Range(*Key))return Cast(*Key,TEXT("legal-damage"));return {};
}

TOptional<FDuelDecision> FDuelBrain::ChooseMagePressure(const FDuelObservation& O)
{
    auto Can=[&](const TCHAR* K){const auto* S=O.Skills.Find(K);return S&&S->Ready;};
    auto Cost=[&](const TCHAR* K){const auto* S=O.Skills.Find(K);return S?S->Cost:MAX_dbl;};
    auto Range=[&](const TCHAR* K){const auto* S=O.Skills.Find(K);return S?S->RangeCm:0;};
    auto Cast=[](const TCHAR* K,const TCHAR* Why){FDuelDecision D;D.Action.Key=K;D.Reason=Why;return D;};
    auto Stop=[](const TCHAR* Why){FDuelDecision D;D.Action.Type=TEXT("move");D.Reason=Why;return D;};
    auto Clamp=[&](FVector2D P){const double B=Config->Number(TEXT("boundaryCm"));return FVector2D(FMath::Clamp(P.X,-B,B),FMath::Clamp(P.Y,-B,B));};
    auto Move=[&](FVector2D P,const TCHAR* Why){auto D=Stop(Why);D.Action.Destination=Clamp(P);D.Action.Direction=(*D.Action.Destination-O.Position).GetSafeNormal();return D;};
    const auto& E=O.Enemy;const bool Moving=!O.Direction.IsNearlyZero();
    const double Distance=E?FVector2D::Distance(O.Position,E->Position):MAX_dbl;
    const double DamageCost=FMath::Min(Cost(TEXT("frost")),Cost(TEXT("fire")));
    auto Reserved=[&](const TCHAR* K){return Can(K)&&O.Resource-Cost(K)>=DamageCost;};
    const int64 Due=O.Now+Config->Reaction(Style);
    const double Arrival=Config->Number(TEXT("arrivalCm"));
    const bool Low=O.Resource<DamageCost||O.ResourceRatio*10000<Config->Number(Style==EDuelStyle::Defensive?TEXT("recoverDefensiveBp"):TEXT("recoverDefaultBp"));
    if(!O.Auto){auto D=Stop(TEXT("enable-basic"));D.Action.Type=TEXT("auto");D.Action.Enabled=true;return D;}

    if(E&&E->Controlled)
    {
        const TArray<FString> Keys=NextSchool==TEXT("fire")?TArray<FString>{TEXT("fire"),TEXT("frost")}:TArray<FString>{TEXT("frost"),TEXT("fire")};
        for(const auto& K:Keys)if(Can(*K)&&Distance<=Range(*K))
        {
            RecoveryUntil=KiteUntil=0;RecoveryGoal.Reset();KiteGoal.Reset();
            return Moving?Stop(TEXT("pressure-stop-counter")):Cast(*K,TEXT("pressure-counter-damage"));
        }
    }
    // One bounded recovery attempt. A delayed decision never starts another move
    // after its travel deadline; the next actions finish stop -> legal recovery.
    if(!RecoveryUntil&&Low&&Can(TEXT("recover")))
    {
        RecoveryUntil=Due+int64(Config->Number(TEXT("recoveryTravelMs")));KiteUntil=0;KiteGoal.Reset();
        if(E){double Best=-MAX_dbl;const auto Pillar=Config->Points(TEXT("pillar"))[0];
            for(const auto P:Config->Points(TEXT("cover"))){if(Config->CoverPolicy()&&!Config->CoverOccludes(E->Position,P))continue;const bool Opposite=!Config->CoverPolicy()&&FVector2D::DotProduct(P-Pillar,E->Position-Pillar)<0;
                const double Score=(Opposite?10000:0)-FVector2D::Distance(O.Position,P);if(Score>Best){Best=Score;RecoveryGoal=P;}}}
    }
    if(RecoveryUntil)
    {
        if(Config->CoverPolicy()&&RecoveryGoal&&(!E||!Config->CoverOccludes(E->Position,*RecoveryGoal)))RecoveryGoal.Reset();
        if(E&&RecoveryGoal&&Due<RecoveryUntil&&FVector2D::Distance(O.Position,*RecoveryGoal)>Arrival){auto D=Move(*RecoveryGoal,TEXT("pressure-recovery-cover"));D.Action.MoveUntil=RecoveryUntil;return D;}
        if(Moving)return Stop(TEXT("pressure-stop-recovery"));
        RecoveryUntil=0;RecoveryGoal.Reset();
        if(Can(TEXT("recover")))return Cast(TEXT("recover"),TEXT("pressure-recover"));
    }
    if(E&&E->Controlled){KiteUntil=0;KiteGoal.Reset();}
    if(E&&!E->Controlled&&Distance<Config->Number(TEXT("pressureNearCm"))&&Reserved(TEXT("control"))&&Distance<=Range(TEXT("control")))
        return Moving?Stop(TEXT("pressure-stop-control")):Cast(TEXT("control"),TEXT("pressure-control-reserve"));
    if(E&&!E->Controlled&&!KiteUntil&&O.Now>=NextKiteAt&&Distance<Config->Number(TEXT("pressureNearCm")))
    {
        const auto Away=(O.Position-E->Position).GetSafeNormal();const auto Side=FVector2D(-Away.Y,Away.X);
        double Best=-1;for(const auto D:TArray<FVector2D>{Away,(Away+Side).GetSafeNormal(),(Away-Side).GetSafeNormal()})
        {const auto P=Clamp(O.Position+D*Config->Number(TEXT("retreatDistanceCm")));const double Travel=FVector2D::Distance(O.Position,P);if(Travel<=Arrival)continue;
            const double Score=FVector2D::Distance(P,E->Position)+Travel*.1;if(Score>Best){Best=Score;KiteGoal=P;}}
        KiteUntil=Due+int64(Config->Number(TEXT("pressureKiteMs")));NextKiteAt=Due+int64(Config->Number(TEXT("pressureCycleMs")));
    }
    if(KiteUntil)
    {
        if(E&&KiteGoal&&Due<KiteUntil&&Distance<Config->Number(TEXT("pressureSafeCm"))&&FVector2D::Distance(O.Position,*KiteGoal)>Arrival)
        {
            const auto Toward=(*KiteGoal-O.Position).GetSafeNormal();
            if(Distance<Config->Number(TEXT("blinkNearCm"))&&Moving&&O.Direction.GetSafeNormal().Equals(Toward,.1)&&Can(TEXT("shift"))&&(!Config->EscapePolicy()||Config->EscapeWorthwhile(O)))return Cast(TEXT("shift"),TEXT("pressure-escape-shift"));
            auto D=Move(*KiteGoal,TEXT("pressure-kite"));D.Action.MoveUntil=KiteUntil;return D;
        }
        KiteUntil=0;KiteGoal.Reset();if(Moving)return Stop(TEXT("pressure-kite-complete"));
    }
    if(!E)
    {
        const auto& Patrol=Config->Points(TEXT("patrol"));const auto Goal=LastSeen?*LastSeen:Patrol[(O.Now/int64(Config->Number(TEXT("patrolPeriodMs"))))%Patrol.Num()];
        if(FVector2D::Distance(O.Position,Goal)<=Arrival)return Moving?TOptional<FDuelDecision>(Stop(TEXT("hold-known-position"))):TOptional<FDuelDecision>();
        return Move(Goal,LastSeen?TEXT("last-visible-position"):TEXT("known-patrol"));
    }
    if(Distance>Config->Number(TEXT("mageEngageCm")))return Move(E->Position-(E->Position-O.Position).GetSafeNormal()*Config->Number(TEXT("mageEngageCm"))*.9,TEXT("approach-visible-enemy"));
    if(Moving)return Stop(TEXT("stop-for-combat"));
    if(!E->Controlled&&Reserved(TEXT("control"))&&Distance<=Range(TEXT("control")))return Cast(TEXT("control"),TEXT("pressure-control-reserve"));
    if(!E->Controlled&&Reserved(TEXT("burst"))&&!(Style==EDuelStyle::Defensive&&E->Guard))return Cast(TEXT("burst"),TEXT("pressure-burst-reserve"));
    const TArray<FString> Keys=NextSchool==TEXT("fire")?TArray<FString>{TEXT("fire"),TEXT("frost")}:TArray<FString>{TEXT("frost"),TEXT("fire")};
    for(const auto& K:Keys)if(Can(*K)&&Distance<=Range(*K))return Cast(*K,E->Controlled?TEXT("pressure-counter-damage"):TEXT("legal-damage"));
    return {};
}
