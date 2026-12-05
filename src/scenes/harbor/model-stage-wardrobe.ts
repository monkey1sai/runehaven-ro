import type { Skeleton } from '@babylonjs/core/Bones/skeleton';

export function linkStageWardrobe(hero: Skeleton, garments: readonly Skeleton[]) {
  if (!garments.length) throw new Error('衣靴缺少蒙皮骨架');
  const heroByName = new Map(hero.bones.map(bone => [bone.name, bone]));
  const joints = garments.flatMap(skeleton => skeleton.bones.map(bone => {
    const source = heroByName.get(bone.name);
    const target = source?.getTransformNode();
    if (!source || !target || bone.getParent()?.name !== source.getParent()?.name
        || bone.getRestMatrix().m.some((value, index) => Math.abs(value - source.getRestMatrix().m[index]) > 0.0001)) {
      throw new Error(`衣靴骨位與本體不一致：${bone.name}`);
    }
    return { bone, target };
  }));
  for (const { bone, target } of joints) bone.linkTransformNode(target);
}

export function stageWardrobeJob(path: string) {
  const relative = path.split('/pilot/')[1];
  if (/^shore-quality\/necromancer-tailored-(frostbone|hem)\/necromancer\.glb$/.test(relative)) return 'necromancer';
  if (relative === 'shore-quality/paladin.glb' || /^shore-quality\/paladin-(armor|shield)\/paladin\.glb$/.test(relative)) {
    return 'paladin';
  }
  if (/^shore-quality\/barbarian-(axes|profile|ember)\/barbarian\.glb$/.test(relative)) return 'barbarian';
  return /^tripo-heroes\/(assassin|druid|necromancer|paladin)\/\1\.glb$/.exec(relative)?.[1];
}
