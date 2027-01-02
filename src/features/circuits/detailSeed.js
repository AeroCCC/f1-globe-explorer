import { circuitSeed, CURRENT_SEASON } from './circuitSeed.js'
import { CURRENT_SEASON_CALENDAR } from './seasonConfig.js'

const calendarFacts = CURRENT_SEASON_CALENDAR.facts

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
      generatedAt: '等待生成',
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
    throw new Error(`Missing ${CURRENT_SEASON} calendar facts for ${circuit.circuitId}`)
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
      // 分站可在 facts 里覆盖；未覆盖时沿用当前赛季默认状态。
      raceStatus: facts.raceStatus ?? CURRENT_SEASON_CALENDAR.raceStatus,
    },
  }
}

export function createFallbackAiInsight(circuit) {
  return {
    modelName: '静态预览',
    generatedAt: '等待生成',
    summary: `${circuit.displayName}是一条${circuit.trackTypeLabel}，当前展示基于静态赛道资料的基础预览。`,
    trackFeature: circuit.overview,
    carSetup: '点击「生成 AI 解读」后，将由服务端结合赛道结构、历史结果和赛历信息生成完整调校分析并缓存。',
    tyreAndBrakeLoad: '当前为基础预览。完整的轮胎与刹车负荷分析会在生成 AI 解读后给出并写入缓存。',
    overtakingAndRacePace: '当前为基础预览。完整的超车难度与比赛节奏分析会在生成 AI 解读后给出并写入缓存。',
    driverRequirement: '当前为基础预览。完整的车手要求分析会在生成 AI 解读后给出并写入缓存。',
    strategyRisk: '当前为基础预览。完整的策略风险分析会在生成 AI 解读后给出并写入缓存。',
    dataConfidence: '低',
    dataNotes: '当前为静态预览，主要来自赛道基础字段和本地种子数据。点击「生成 AI 解读」后由服务端按需生成并缓存完整工程解读。',
  }
}
