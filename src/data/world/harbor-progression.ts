import { MILL_ATTACKS } from './mill-attacks';
import type { ClassJob } from '../../systems/classes/profile';

export const BRIAR_BAND = { upgradeWins: 3, primaryStatPerTier: 5 } as const;

export function millPrimaryStat(job: ClassJob) {
  return MILL_ATTACKS[job].ranged ? 'int' : 'str';
}
