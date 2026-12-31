/**
 * 화면 UI(조이스틱·버튼)와 키보드 입력을 모아 두는 공용 상태.
 * HudScene이 쓰고, Player가 읽는다.
 */
export const controls = {
  /** 조이스틱 이동 (-1 ~ 1, 데드존 적용 후) */
  moveX: 0,
  moveY: 0,
  /** 화면 공격 버튼을 누르고 있음 */
  attackHeld: false,
  /** 키보드 공격 키를 누르고 있음 (PC 테스트용) */
  attackKey: false,
  /** 한 번 눌렀다는 신호. Player가 읽으면 false로 되돌린다 */
  dodgeQueued: false,
  /** 버프 */
  buffQueued: false,
  /** 궁극기 */
  ultQueued: false,
  potionQueued: false,
  /** 귀환 버튼 */
  recallQueued: false,
  /** 가까이 있는 NPC (있으면 공격 버튼이 '대화'가 된다) */
  interact: null as string | null,
  /** 대화하기 신호 */
  interactQueued: false,
};

/** 보스 등장 연출 중인가 (월드가 멈춘다) */
export const cutscene = { on: false };

export function resetControls() {
  Object.assign(controls, {
    moveX: 0,
    moveY: 0,
    attackHeld: false,
    attackKey: false,
    dodgeQueued: false,
    buffQueued: false,
    ultQueued: false,
    potionQueued: false,
    recallQueued: false,
    interactQueued: false,
  });
}

export const settings = {
  autoAttack: false,
  vibrate: true,
  /** 효과 줄이기 (오래된 폰용: 입자·흔들림·공기 효과를 줄인다) */
  lowFx: false,
  /** 밤 밝기 0 어둡게 · 1 보통 · 2 밝게 */
  nightLight: 1,
  /** 장비 비교: 두 장비의 강화를 높은 쪽으로 맞춰 본다 */
  evenPlus: false,
};

export function vibrate(ms: number): void {
  if (settings.vibrate && typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(ms);
}
