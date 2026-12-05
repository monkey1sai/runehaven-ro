import type { HarborJob } from '../scenes/harbor/character-profile';

import assassin from './portraits/assassin.webp?url';
import barbarian from './portraits/barbarian.webp?url';
import druid from './portraits/druid.webp?url';
import necromancer from './portraits/necromancer.webp?url';
import paladin from './portraits/paladin.webp?url';

export const continentPortraits: Readonly<Record<HarborJob, string>> = {
  barbarian, paladin, assassin, necromancer, druid,
};
