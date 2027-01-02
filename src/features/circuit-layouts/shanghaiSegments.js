// 上海站官方 T1–T16 路段，索引对应 10 m 重采样后的点序。仅本站使用，后续站点各自维护。
export const SHANGHAI_SEGMENT_RANGES = {
  SEG_MAIN_STRAIGHT: [[482, 7]],
  SEG_T1_T4: [[8, 69]],
  SEG_T5_T7: [[92, 154]],
  SEG_T8_T10: [[155, 231]],
  SEG_T11_T13: [[272, 320]],
  SEG_BACK_STRAIGHT: [[321, 435]],
  SEG_T14_T15: [[436, 451]],
  SEG_T16: [[452, 481]],
}

export function resolveSegmentRanges(segmentIds, table = SHANGHAI_SEGMENT_RANGES) {
  const ranges = []
  for (const id of segmentIds) {
    const item = table[id]
    if (!item) continue
    ranges.push(...item)
  }
  return ranges
}
