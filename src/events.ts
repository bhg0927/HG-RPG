/** 장면 사이에 주고받는 이벤트 (game.events 로 보낸다) */
export const EV = {
  /** (screenX, screenY, text, color, size) 화면에 떠오르는 글자 */
  float: 'rpg:float',
  /** (open: boolean) 메뉴·대화창이 열리고 닫힘 */
  modal: 'rpg:modal',
} as const;
