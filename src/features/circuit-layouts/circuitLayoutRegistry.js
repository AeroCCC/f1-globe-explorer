// circuitId → 动态 import。按站懒加载，避免轮廓数据打入主包。
export const circuitLayoutRegistry = {
  albert_park: () => import('./data/albert_park.json'),
  shanghai: () => import('./data/shanghai.json'),
  suzuka: () => import('./data/suzuka.json'),
  miami: () => import('./data/miami.json'),
  gilles_villeneuve: () => import('./data/gilles_villeneuve.json'),
  monaco: () => import('./data/monaco.json'),
  barcelona_catalunya: () => import('./data/barcelona_catalunya.json'),
  red_bull_ring: () => import('./data/red_bull_ring.json'),
  silverstone: () => import('./data/silverstone.json'),
  spa: () => import('./data/spa.json'),
  hungaroring: () => import('./data/hungaroring.json'),
  zandvoort: () => import('./data/zandvoort.json'),
  monza: () => import('./data/monza.json'),
  madring: () => import('./data/madring.json'),
  baku: () => import('./data/baku.json'),
  sepang: () => import('./data/sepang.json'),
  marina_bay: () => import('./data/marina_bay.json'),
  cota: () => import('./data/cota.json'),
  hermanos_rodriguez: () => import('./data/hermanos_rodriguez.json'),
  interlagos: () => import('./data/interlagos.json'),
  las_vegas: () => import('./data/las_vegas.json'),
  lusail: () => import('./data/lusail.json'),
  yas_marina: () => import('./data/yas_marina.json'),
}

export function hasCircuitLayout(circuitId) {
  return Boolean(circuitId) && Object.hasOwn(circuitLayoutRegistry, circuitId)
}

export function listRegisteredLayoutIds() {
  return Object.keys(circuitLayoutRegistry)
}
