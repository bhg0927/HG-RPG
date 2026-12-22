/** 장면 사이에 주고받는 이벤트 (game.events 로 보낸다) */
export const EV = {
  /** (screenX, screenY, text, color, size) 화면에 떠오르는 글자 */
  float: 'rpg:float',
  /** (ratio: 받은 피해 / 최대 체력) 플레이어가 맞음 → 화면 가장자리가 붉게 */
  hurt: 'rpg:hurt',
  /** (name, color, ms) 필살기 시작 → 화면이 어두워지고 이름이 뜬다 */
  ult: 'rpg:ult',
  /** (open: boolean) 메뉴·대화창이 열리고 닫힘 */
  modal: 'rpg:modal',
  /** 보스 등장 연출이 시작되거나 끝남 → 월드를 멈추거나 다시 움직인다 */
  cutscene: 'rpg:cutscene',
} as const;

/** 떠오르는 글자 종류: 피해 숫자는 튀어나오고, 치명타는 크게 흔들린다 */
export type FloatKind = 'text' | 'dmg' | 'crit' | 'hurt';
