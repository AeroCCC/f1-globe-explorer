import { circuitSeed, CURRENT_SEASON } from './circuitSeed.js'

const calendarFacts = {
  albert_park: {
    dateRange: '2026-03-06 至 2026-03-08',
    raceDate: '2026-03-08',
    location: '澳大利亚，墨尔本',
  },
  shanghai: {
    dateRange: '2026-03-13 至 2026-03-15',
    raceDate: '2026-03-15',
    location: '中国，上海',
  },
  suzuka: {
    dateRange: '2026-03-27 至 2026-03-29',
    raceDate: '2026-03-29',
    location: '日本，铃鹿',
  },
  miami: {
    dateRange: '2026-05-01 至 2026-05-03',
    raceDate: '2026-05-03',
    location: '美国，迈阿密加登斯',
  },
  gilles_villeneuve: {
    dateRange: '2026-05-22 至 2026-05-24',
    raceDate: '2026-05-24',
    location: '加拿大，蒙特利尔',
  },
  monaco: {
    dateRange: '2026-06-05 至 2026-06-07',
    raceDate: '2026-06-07',
    location: '摩纳哥，摩纳哥',
  },
  barcelona_catalunya: {
    dateRange: '2026-06-12 至 2026-06-14',
    raceDate: '2026-06-14',
    location: '西班牙，蒙特梅洛',
  },
  red_bull_ring: {
    dateRange: '2026-06-26 至 2026-06-28',
    raceDate: '2026-06-28',
    location: '奥地利，施皮尔贝格',
  },
  silverstone: {
    dateRange: '2026-07-03 至 2026-07-05',
    raceDate: '2026-07-05',
    location: '英国，银石',
  },
  spa: {
    dateRange: '2026-07-17 至 2026-07-19',
    raceDate: '2026-07-19',
    location: '比利时，斯帕',
  },
  hungaroring: {
    dateRange: '2026-07-24 至 2026-07-26',
    raceDate: '2026-07-26',
    location: '匈牙利，布达佩斯',
  },
  zandvoort: {
    dateRange: '2026-08-21 至 2026-08-23',
    raceDate: '2026-08-23',
    location: '荷兰，赞德沃特',
  },
  monza: {
    dateRange: '2026-09-04 至 2026-09-06',
    raceDate: '2026-09-06',
    location: '意大利，蒙扎',
  },
  madring: {
    dateRange: '2026-09-11 至 2026-09-13',
    raceDate: '2026-09-13',
    location: '西班牙，马德里',
  },
  baku: {
    dateRange: '2026-09-24 至 2026-09-26',
    raceDate: '2026-09-26',
    location: '阿塞拜疆，巴库',
  },
  sepang: {
    dateRange: '2026-10-02 至 2026-10-04',
    raceDate: '2026-10-04',
    location: '马来西亚，雪邦',
  },
  marina_bay: {
    dateRange: '2026-10-09 至 2026-10-11',
    raceDate: '2026-10-11',
    location: '新加坡，新加坡',
  },
  cota: {
    dateRange: '2026-10-23 至 2026-10-25',
    raceDate: '2026-10-25',
    location: '美国，奥斯汀',
  },
  hermanos_rodriguez: {
    dateRange: '2026-10-30 至 2026-11-01',
    raceDate: '2026-11-01',
    location: '墨西哥，墨西哥城',
  },
  interlagos: {
    dateRange: '2026-11-06 至 2026-11-08',
    raceDate: '2026-11-08',
    location: '巴西，圣保罗',
  },
  las_vegas: {
    dateRange: '2026-11-19 至 2026-11-21',
    raceDate: '2026-11-21',
    location: '美国，拉斯维加斯',
  },
  lusail: {
    dateRange: '2026-11-27 至 2026-11-29',
    raceDate: '2026-11-29',
    location: '卡塔尔，卢赛尔',
  },
  yas_marina: {
    dateRange: '2026-12-04 至 2026-12-06',
    raceDate: '2026-12-06',
    location: '阿联酋，阿布扎比',
  },
}

export const detailSeed = {
  marina_bay: {
    history: {
      recentWinners: [
        ['2025', '乔治·拉塞尔', '梅赛德斯'],
        ['2024', '兰多·诺里斯', '迈凯伦'],
        ['2023', '卡洛斯·塞恩斯', '法拉利'],
        ['2022', '塞尔吉奥·佩雷兹', '红牛'],
        ['2019', '塞巴斯蒂安·维特尔', '法拉利'],
      ],
      constructorWins: [
        { name: '法拉利', wins: 5 },
        { name: '梅赛德斯', wins: 4 },
        { name: '红牛', wins: 4 },
      ],
      records: [
        ['安全车出动', '近年概率高'],
        ['排位价值', '非常高'],
        ['比赛负荷', '全年最高梯队'],
      ],
    },
    aiInsight: {
      modelName: '静态预览',
      generatedAt: '等待后端接入',
      summary: '滨海湾是一条典型低速街道赛道，弯道密集、节奏压迫感强，赛车很难长时间散热。',
      trackFeature: '赛道以低速牵引、重刹和贴墙行驶为核心，单圈容错率低，交通和黄旗会放大排位重要性。',
      carSetup: '赛车调校更强调机械抓地力、刹车稳定性和冷却效率，同时不能完全牺牲直道尾速。',
      tyreAndBrakeLoad: '低速重刹和高温环境会提高制动与冷却压力，轮胎管理直接影响长距离节奏。',
      overtakingAndRacePace: '超车机会有限，比赛节奏高度依赖赛道位置、安全车窗口和出弯牵引。',
      driverRequirement: '车手需要极强专注力、体能储备和贴墙精度，长距离比赛中失误成本很高。',
      strategyRisk: '安全车和进站窗口对比赛结果影响显著，过早或过晚进站都可能被赛道位置放大。',
      dataConfidence: '中',
      dataNotes: '历史冠军和安全车判断来自本地静态历史资料，调校判断基于赛道属性推断。',
    },
  },
}

for (const circuit of circuitSeed) {
  const facts = calendarFacts[circuit.circuitId]

  if (!facts) {
    throw new Error(`Missing 2026 calendar facts for ${circuit.circuitId}`)
  }

  detailSeed[circuit.circuitId] = {
    ...detailSeed[circuit.circuitId],
    calendar: {
      season: CURRENT_SEASON,
      round: circuit.seasonRound,
      raceName: circuit.displayGrandPrixName,
      dateRange: facts.dateRange,
      raceDate: facts.raceDate,
      location: facts.location,
      raceStatus: '已完赛',
    },
  }
}

export function createFallbackAiInsight(circuit) {
  return {
    modelName: '静态预览',
    generatedAt: '等待后端接入',
    summary: `${circuit.displayName}是一条${circuit.trackTypeLabel}，当前先展示基于静态赛道资料的预览解读。`,
    trackFeature: circuit.overview,
    carSetup: '正式 AI 模块接入后，将结合赛道结构、历史结果和赛历信息生成更完整的调校分析。',
    tyreAndBrakeLoad: '轮胎与刹车负荷会结合弯角数量、制动区和历史退化表现进一步分析。',
    overtakingAndRacePace: '超车难度和比赛节奏会在历史结果与赛历信息接入后进一步细化。',
    driverRequirement: '车手要求会根据赛道类型、弯道数量和比赛环境补充。',
    strategyRisk: '策略风险将在历史数据、赛道位置和当前赛季赛历接入后进一步细化。',
    dataConfidence: '低',
    dataNotes: '当前为静态预览，主要来自赛道基础字段和本地种子数据，不代表 DeepSeek 生成结论。',
  }
}
