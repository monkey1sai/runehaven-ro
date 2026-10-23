import { RoBaseStats, RoJobDef, RoJobId, RoWeaponType } from './types';
import { JOB_STATS } from '../generated/rathenaPreRe';

export function getJobBonusStats(jobId: RoJobId, jobLevel: number): RoBaseStats {
  const result: RoBaseStats = { str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0 };
  const level = Math.min(JOB_STATS[jobId].maxJobLevel, Math.max(1, Math.trunc(jobLevel)));
  for (const event of JOB_STATS[jobId].bonusStats) {
    if (event.level <= level) {
      for (const key of Object.keys(result) as Array<keyof RoBaseStats>) result[key] += event.stats[key] ?? 0;
    }
  }
  return result;
}

export function getJobBasePoints(jobId: RoJobId, baseLevel: number): { hp: number; sp: number } {
  const job = JOB_STATS[jobId];
  const index = Math.min(job.maxBaseLevel, Math.max(1, Math.trunc(baseLevel))) - 1;
  return { hp: job.baseHp[index], sp: job.baseSp[index] };
}

export function getJobAttackDelay(jobId: RoJobId, weapon: RoWeaponType): number {
  return JOB_STATS[jobId].baseAspdDelayByWeapon[weapon];
}

/**
 * 仙境傳說 (Ragnarok Online) 初心者 + 六大經典一轉職業資料庫
 */
const JOB_PRESENTATION = {
  novice: {
    id: 'novice',
    nameZh: '初心者',
    nameEn: 'Novice',
    badgeChar: '初',
    color: '#5b8c5a',
    description: '剛踏入盧恩米德加茲王國的新手冒險者。當 Job Lv 達到 10 時，可前往各大公會轉職為六大一轉職業！'
  },
  swordsman: {
    id: 'swordsman',
    nameZh: '劍士',
    nameEn: 'Swordsman',
    badgeChar: '劍',
    color: '#c94a4a',
    description: '依斯魯德與普隆德拉騎士團的前鋒，擁有全一轉職業最高的 HP 成長，專精「狂擊」、「怒爆」與「霸體」。'
  },
  magician: {
    id: 'magician',
    nameZh: '魔法師',
    nameEn: 'Magician',
    badgeChar: '魔',
    color: '#4a6fc9',
    description: '吉芬魔法學院的元素掌控者，以高 INT 與高 DEX 快速詠唱「火箭術」、「冰箭術」、「雷擊術」與「心靈爆破」。'
  },
  acolyte: {
    id: 'acolyte',
    nameZh: '服事',
    nameEn: 'Acolyte',
    badgeChar: '服',
    color: '#d49b35',
    description: '普隆德拉大教堂的神聖侍者，精通「治癒術」（亦可重創斐揚洞窟的不死系魔物）、「天使之賜福」與「加速術」。'
  },
  archer: {
    id: 'archer',
    nameZh: '弓箭手',
    nameEn: 'Archer',
    badgeChar: '弓',
    color: '#3d9970',
    isRangedMain: true,
    description: '斐揚山間弓手村的百步穿楊神射手，攻擊力由 DEX 主導，以「二連矢」、「箭雨」與「心神凝聚」遠距狙殺強敵。'
  },
  thief: {
    id: 'thief',
    nameZh: '盜賊',
    nameEn: 'Thief',
    badgeChar: '盜',
    color: '#7c4dff',
    description: '夢羅克金字塔地下的暗影行者，擁有極致的 AGI 迴避與攻速，被動觸發「二刀連擊」與「殘影」，並擅長「施毒」。'
  },
  merchant: {
    id: 'merchant',
    nameZh: '商人',
    nameEn: 'Merchant',
    badgeChar: '商',
    color: '#b87333',
    description: '艾爾貝塔與普隆德拉商會成員，能以「大聲吶喊」提升力量，並豪擲 Zeny 施展毀天滅地的「金錢攻擊」與「手推車攻擊」！'
  }
};
/** Preserve public job metadata while replacing all numeric job inputs with ETL data. */
export const RO_JOBS = Object.fromEntries(
  Object.entries(JOB_PRESENTATION).map(([key, presentation]) => {
    const id = key as RoJobId;
    const data = JOB_STATS[id];
    return [id, {
      ...presentation,
      hpBaseFactor: data.hpFactor / 100,
      spBaseFactor: data.spFactor / 100,
      baseAspdByWeapon: Object.fromEntries(
        Object.entries(data.baseAspdDelayByWeapon).map(([weapon, delay]) => [weapon, 200 - delay / 20])
      ),
      jobBonus: getJobBonusStats(id, data.maxJobLevel)
    }];
  })
) as Record<RoJobId, RoJobDef>;

