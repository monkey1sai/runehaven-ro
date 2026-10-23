import type { CombatEvent } from '../pvp';

/** Lossless A0 evidence projection. References identify this implementation, not original-server parity. */
export function projectStudyEvents(events: readonly CombatEvent[]) {
 return events.map((event, ordinal) => {
  const method = event.type === 'cast-started' ? 'execute'
   : event.type === 'cast-cancelled' ? 'cancel'
   : event.type === 'aura-removed' ? 'removeAura' : 'launch';
  const ruleRefs = [`src/systems/pvp/index.ts::PvpCombat.${method}`];
  if (event.skillId) ruleRefs.push(...(event.skillId.startsWith('rh:pvp-six/v1/')
   ? ['src/systems/archStudy/sixStatPolicy.ts::SixStatPolicy', 'src/config/sixStatPvp.ts::SIX_PVP']
   : ['src/systems/archStudy/profile.ts::skillsFor', 'src/config/archStudy.ts::STUDY_SKILLS']));
  if (event.detail === 'line-of-sight' || event.detail === 'range' || event.detail === 'movement') {
   ruleRefs.push('src/systems/archStudy/world.ts::StudyWorld.eligible', 'src/systems/archStudy/space.ts::SpatialStudy');
  }
  return {atMs:event.at,ordinal,kind:event.type,actor:event.actorId,target:event.targetId??null,
   payload:{skillId:event.skillId??null,detail:event.detail??null},ruleRefs};
 });
}
