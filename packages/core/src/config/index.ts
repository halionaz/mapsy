/**
 * 옷의 어휘 — 카테고리·색상·사이즈·핏·계절 프리셋(PRD §5)과 스키마에서 생성한 제약 목록, 그리고
 * 폼이 들고 있는 그 제약의 상한(`limits`).
 *
 * 이 파일들의 export는 전부 어휘라 골라 내보내지 않고 통째로 연다. 다른 영역의 index는
 * 이름을 하나씩 적는다.
 */

export * from './categories'
export * from './colors'
export * from './dbConstraints.generated'
export * from './fits'
export * from './limits'
export * from './seasons'
export * from './sizes'
