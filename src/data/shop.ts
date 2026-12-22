/**
 * 상인 브람의 진열대.
 * 규칙: 보스를 잡을 때마다 "그 보스 바로 앞 지역"의 장비가 들어온다.
 * 막 지나온 곳의 장비라서 급할 때 메우는 용도이고, 새 지역의 전리품보다는 늘 한 단계 낮다.
 */
import type { MapId } from './maps';
import type { BossFlag } from '../systems/journal';

export interface ShopGroup {
  /** 이 보스를 잡으면 들어온다 (없으면 처음부터) */
  flag?: BossFlag;
  /** 어느 지역의 장비인가 (이름과 장비 단계가 이 지역과 같다) */
  zone: Exclude<MapId, 'deep'>;
  items: string[];
}

export const SHOP_GROUPS: ShopGroup[] = [
  { zone: 'field', items: ['iron_sword', 'leather_armor', 'copper_ring', 'hide_gloves', 'leather_boots'] },
  { flag: 'chiefDefeated', zone: 'dungeon', items: ['goblin_cleaver', 'chain_mail', 'fang_necklace', 'guard_helm', 'silver_ring'] },
  { flag: 'wolfDefeated', zone: 'forest', items: ['woodsman_axe', 'wolfhide_armor', 'moon_pendant', 'wolf_hat', 'forest_boots'] },
  { flag: 'golemDefeated', zone: 'den', items: ['moonfang_sword', 'blackiron_axe', 'blackiron_plate', 'hunter_signet', 'blackiron_gauntlets', 'hunter_ring'] },
  { flag: 'hydraDefeated', zone: 'mine', items: ['runed_sword', 'mine_breaker', 'reed_staff', 'deepiron_plate', 'ember_ring', 'deepiron_helm', 'deepiron_boots'] },
  { flag: 'dragonDefeated', zone: 'swamp', items: ['mistsilver_sword', 'bog_cleaver', 'swampwood_staff', 'scaled_mail', 'mist_charm', 'scaled_gloves', 'mist_ring'] },
];

/** 지금 파는 장비: 새로 들어온 것부터 */
export function shopGroups(flags: Record<string, boolean>): ShopGroup[] {
  return SHOP_GROUPS.filter((g) => !g.flag || flags[g.flag]).reverse();
}

/** 이 보스를 잡으면 들어오는 장비의 지역 */
export function shopNews(flag: BossFlag): ShopGroup | undefined {
  return SHOP_GROUPS.find((g) => g.flag === flag);
}
