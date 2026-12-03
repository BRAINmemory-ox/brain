import type { ModelInfo } from '../providers/types.ts';
import type { Router } from './router.ts';

export type Tier = 'frontier' | 'coding' | 'fast' | 'default';

export type VirtualProfile = 'neuron' | 'brain';

/** Classification by name, used only as an informative tiebreaker. */
export function classifyModelName(name: string): Tier {
  const n = (name ?? '').toLowerCase();
  if (/(opus|o3|o4|gpt-5\.\d(?!-(mini|nano))|gpt-5(?![-.]?(codex|mini|nano))|grok-4|sonnet-5|frontier|reason)/.test(n)) {
    return 'frontier';
  }
  if (/(codex|coder|coding|devstral|sonnet|gpt-5\.\d|glm|kimi|qwen3-coder|north-mini-code)/.test(n)) {
    return 'coding';
  }
  if (/(haiku|mini|nano|flash|lite|small|fast|instant|neuron|lightning)/.test(n)) {
    return 'fast';
  }
  return 'default';
}

function familyBonus(model: ModelInfo): number {
  const label = `${model.id} ${model.name}`.toLowerCase();
  let bonus = 0;
  if (/coder|code|devstral|codestral|qwen3-coder/.test(label)) bonus += 60;
  if (/bolt|lightning|flash|fast|instant|mini|small/.test(label)) bonus += 40;
  if (/reason|thinking|r1|o[34]/.test(label)) bonus += 15;
  return bonus;
}

/**
 * Orders candidates by measured health and quality, penalizing recent load.
 * The limit is applied after sorting, never before.
 */
export function rankForTier(
  router: Router,
  models: ModelInfo[],
  _tier: Tier = 'fast',
  limit = 24,
  _profile: VirtualProfile = 'neuron',
  needsTools = false,
): ModelInfo[] {
  let usable = models.filter((m) => m.routable && m.free);
  if (needsTools) usable = usable.filter((m) => m.tools === true);
  if (!usable.length) return [];

  return [...usable]
    .sort((a, b) => {
      const scoreDiff = router.scoreOf(b) + familyBonus(b) - (router.scoreOf(a) + familyBonus(a));
      if (scoreDiff !== 0) return scoreDiff;
      return router.loadOf(a.key) - router.loadOf(b.key);
    })
    .slice(0, Math.max(limit, 1));
}
