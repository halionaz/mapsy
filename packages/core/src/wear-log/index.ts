/**
 * 착용 기록하기 — 옷장 격자에서 하루에 입은 옷을 고르고 낸다(PRD §6.5).
 *
 * `../wear`가 아니라 따로인 것은, 여기 있는 어느 것도 착용이 *무엇인지*에 대한 것이 아니기
 * 때문이다 — 진행 중인 선택과 그것을 내는 일. 버튼과 바는 각 앱이 그린다.
 */

export { useKnownWears, useWearSelection, type WearSubmitOutcome } from './useWearSelection'
// 화면은 `useWearSelection`으로 충분하다. 둘은 테스트가 초안을 심고 치우는 데 쓴다.
export { closeWearDraft, openWearDraft, type WearDraft } from './wearDraft'
