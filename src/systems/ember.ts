/**
 * 잔불 각인 (레벨 80 이후 무한 성장). 순수 함수.
 * 만렙 뒤에 얻는 경험치가 「각인 포인트」가 되고, 원하는 능력에 1점씩 투자한다.
 * 투자 10점마다 「돌파」: 주는 피해 +3% (계단처럼 크게 뛰는 고비).
 */
export type EmberStat = 'might' | 'vital' | 'keen' | 'iron' | 'fortune';
export const EMBER_STATS: EmberStat[] = ['might', 'vital', 'keen', 'iron', 'fortune'];

export const EMBER_DEFS: Record<EmberStat, { name: string; per: string; max: number }> = {
  might: { name: '힘의 각인', per: '공격력 +0.5%', max: 100 },
  vital: { name: '생명의 각인', per: '최대 체력 +1.5%', max: 100 },
  keen: { name: '예리함의 각인', per: '치명타 +0.25%', max: 40 },
  iron: { name: '강철의 각인', per: '방어력 +1', max: 100 },
  fortune: { name: '행운의 각인', per: '골드·장비 확률 +2%', max: 50 },
};

export const EMBER_BREAK_EVERY = 10;
export const EMBER_BREAK_DMG = 0.03;

export interface EmberState {
  /** 다음 포인트까지 모은 경험치 */
  exp: number;
  /** 지금까지 얻은 포인트 */
  earned: number;
  spent: Partial<Record<EmberStat, number>>;
}

export function newEmber(): EmberState {
  return { exp: 0, earned: 0, spent: {} };
}

/** 다음 포인트까지 필요한 경험치 (첫 포인트가 80레벨 몬스터 약 7마리) */
export function emberExpFor(earned: number): number {
  return Math.round(60000 * (1 + 0.03 * Math.max(0, earned)));
}

/** 예전 규칙(만렙 40)의 각인 포인트를 모으는 데 든 경험치 합계: 저장 이전용 */
export function legacyEmberExp(st: EmberState): number {
  let sum = st.exp;
  for (let i = 0; i < st.earned; i++) sum += 5000 + 150 * i;
  return sum;
}

/** 경험치를 넣고 새로 얻은 포인트 수를 돌려준다 (state 를 바꾼다) */
export function addEmberExp(st: EmberState, gain: number): number {
  st.exp += Math.max(0, Math.floor(gain));
  let got = 0;
  while (st.exp >= emberExpFor(st.earned) && got < 1000) {
    st.exp -= emberExpFor(st.earned);
    st.earned++;
    got++;
  }
  return got;
}

export function emberSpent(st: EmberState): number {
  return EMBER_STATS.reduce((s, k) => s + (st.spent[k] ?? 0), 0);
}

export function emberLeft(st: EmberState): number {
  return st.earned - emberSpent(st);
}

export function canInvest(st: EmberState, k: EmberStat): boolean {
  return emberLeft(st) > 0 && (st.spent[k] ?? 0) < EMBER_DEFS[k].max;
}

/** 1점 투자. 돌파 고비를 넘으면 true */
export function invest(st: EmberState, k: EmberStat): { ok: boolean; broke: boolean } {
  if (!canInvest(st, k)) return { ok: false, broke: false };
  st.spent[k] = (st.spent[k] ?? 0) + 1;
  return { ok: true, broke: emberSpent(st) % EMBER_BREAK_EVERY === 0 };
}

export function emberBreaks(st: EmberState): number {
  return Math.floor(emberSpent(st) / EMBER_BREAK_EVERY);
}

export function emberBonus(st: EmberState) {
  const n = (k: EmberStat) => st.spent[k] ?? 0;
  return {
    atkPct: 0.005 * n('might'),
    hpPct: 0.015 * n('vital'),
    critAdd: 0.0025 * n('keen'),
    defAdd: n('iron'),
    fortune: 0.02 * n('fortune'),
    dmgPct: EMBER_BREAK_DMG * emberBreaks(st),
  };
}

export function sanitizeEmber(raw: unknown): EmberState {
  const out = newEmber();
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  const num = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);
  out.exp = num(r.exp, 1e9);
  out.earned = num(r.earned, 100000);
  const sp = (r.spent ?? {}) as Record<string, unknown>;
  let total = 0;
  for (const k of EMBER_STATS) {
    const v = Math.min(num(sp[k], EMBER_DEFS[k].max), out.earned - total);
    if (v > 0) {
      out.spent[k] = v;
      total += v;
    }
  }
  return out;
}
