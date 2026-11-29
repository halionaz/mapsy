/**
 * 사진 처리와 사진 격자의 기하 — 렌더와 무관한 계산만. 테스트는 옆 파일.
 */

/** 가운데 정사각 잘라내기 영역. */
export function centerSquare(
  width: number,
  height: number,
): { originX: number; originY: number; width: number; height: number } {
  const side = Math.min(width, height)
  return {
    originX: Math.floor((width - side) / 2),
    originY: Math.floor((height - side) / 2),
    width: side,
    height: side,
  }
}

/** 격자의 모양 — 칸 크기와 간격, 열 수. */
export interface Grid {
  tile: number
  gap: number
  columns: number
}

/** `index`번 칸의 왼쪽 위. */
export function slotOrigin(index: number, grid: Grid): { x: number; y: number } {
  'worklet'
  const step = grid.tile + grid.gap
  return { x: (index % grid.columns) * step, y: Math.floor(index / grid.columns) * step }
}

/**
 * 점이 가장 가까운 칸 — 칸의 가운데 기준으로, 0..count-1 안으로 자른다.
 *
 * 칸 밖(간격 위나 격자 바깥)에서도 답이 있어야 끄는 손가락이 가장자리에서 멈추지 않는다.
 */
export function slotAt(point: { x: number; y: number }, grid: Grid, count: number): number {
  'worklet'
  const step = grid.tile + grid.gap
  const column = Math.min(
    grid.columns - 1,
    Math.max(0, Math.round((point.x - grid.tile / 2) / step)),
  )
  const row = Math.max(0, Math.round((point.y - grid.tile / 2) / step))
  return Math.min(count - 1, Math.max(0, row * grid.columns + column))
}

/**
 * 끄는 동안 `index`번 사진이 서 있을 칸 — `from`의 사진이 `to` 위에 떠 있을 때. 끌리는 사진은
 * 손가락을 따르므로 여기 묻지 않는다.
 */
export function displaySlot(index: number, from: number, to: number): number {
  'worklet'
  if (from < to && index > from && index <= to) return index - 1
  if (from > to && index >= to && index < from) return index + 1
  return index
}

/** `from`의 항목을 `to`로 옮긴 새 배열. 사이의 것들은 한 칸씩 밀린다. */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  'worklet'
  const next = items.slice()
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved)
  return next
}
