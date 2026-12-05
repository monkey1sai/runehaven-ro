import type { HarborJob } from './character-profile';

export function stageSkillActorSource(job: HarborJob, publishedBarbarian: boolean, currentJob?: string, currentPublished = false) {
  const usePublished = job === 'barbarian' && publishedBarbarian;
  if (job === currentJob && usePublished === currentPublished) return 'keep';
  return usePublished ? 'published' : 'default';
}

export function stageSkillClock(launchMs: number, hitMs: number) {
  let elapsedMs = 0;
  return (wallMs: number) => {
    const previous = elapsedMs;
    // Keep the first visible launch and impact on separate rendered frames even after a slow frame.
    elapsedMs = Math.max(previous, Math.min(wallMs, previous < launchMs ? launchMs : previous < hitMs ? hitMs : wallMs));
    return { elapsedMs, deltaMs: elapsedMs - previous, hit: previous < hitMs && elapsedMs >= hitMs };
  };
}
