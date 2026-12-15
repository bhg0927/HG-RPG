/**
 * 용병 (요새의 용병대장에게 고용). 한 명이 따라다니며 자동으로 싸운다.
 * 맞지 않는 대신 플레이어 공격력에 비례해 피해를 준다 → 플레이어가 강해지면 같이 강해진다.
 */
export type MercId = 'archer' | 'warden';

export interface MercDef {
  id: MercId;
  name: string;
  desc: string;
  ranged: boolean;
  /** 고용 조건 (보스 처치) */
  unlock: 'wolfDefeated' | 'golemDefeated';
  hire: number;
  /** 공격 거리 */
  range: number;
  /** 공격 간격 (ms) */
  interval: number;
  /** 플레이어 공격력 대비 피해 배율 */
  power: number;
  /** 맞은 적 기절 (ms) */
  stunMs?: number;
}

export const MERCS: Record<MercId, MercDef> = {
  archer: {
    id: 'archer',
    name: '궁수 리나',
    desc: '뒤에서 멀리 있는 적에게 화살을 쏩니다',
    ranged: true,
    unlock: 'wolfDefeated',
    hire: 300,
    range: 110,
    interval: 1100,
    power: 0.5,
  },
  warden: {
    id: 'warden',
    name: '방패병 브론',
    desc: '앞으로 나가 적을 방패로 쳐서 잠깐 멈추게 합니다',
    ranged: false,
    unlock: 'golemDefeated',
    hire: 600,
    range: 18,
    interval: 950,
    power: 0.65,
    stunMs: 450,
  },
};
export const MERC_IDS = Object.keys(MERCS) as MercId[];
export const MERC_TRAIN_MAX = 20;
