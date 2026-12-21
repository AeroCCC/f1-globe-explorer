export const OVERTAKING_DIFFICULTY_LABELS = {
  1: '极易超车',
  2: '较易超车',
  3: '中等难度',
  4: '较难超车',
  5: '极难超车',
}

export const SAFETY_CAR_PROBABILITY_LABELS = {
  1: '概率很低',
  2: '概率较低',
  3: '概率中等',
  4: '概率较高',
  5: '概率很高',
}

function rating(level, labels, reason) {
  return {
    level,
    label: labels[level],
    reason,
  }
}

export const circuitRatings = {
  albert_park: {
    overtakingDifficulty: rating(3, OVERTAKING_DIFFICULTY_LABELS, '公园赛道节奏快，重刹区能提供窗口，但连续高速弯仍限制贴身超车。'),
    safetyCarProbability: rating(3, SAFETY_CAR_PROBABILITY_LABELS, '揭幕战调校尚未完全稳定，路肩和近墙路段会抬高事故与安全车机会。'),
  },
  shanghai: {
    overtakingDifficulty: rating(2, OVERTAKING_DIFFICULTY_LABELS, '超长直道衔接重刹区，现有特性也标明超车机会较多。'),
    safetyCarProbability: rating(2, SAFETY_CAR_PROBABILITY_LABELS, '永久赛道缓冲区相对充足，比赛中断更多来自偶发失误而非街道墙体。'),
  },
  suzuka: {
    overtakingDifficulty: rating(4, OVERTAKING_DIFFICULTY_LABELS, '8 字布局和连续 S 弯要求高投入，干净超车窗口主要集中在少数重刹点。'),
    safetyCarProbability: rating(3, SAFETY_CAR_PROBABILITY_LABELS, '失误代价高，但永久赛道缓冲优于街道赛，安全车风险处于中等。'),
  },
  miami: {
    overtakingDifficulty: rating(3, OVERTAKING_DIFFICULTY_LABELS, '临时场地有长直道，但高温和牵引区让跟车后的轮胎管理更难转化为超车。'),
    safetyCarProbability: rating(3, SAFETY_CAR_PROBABILITY_LABELS, '混合型临时赛道墙体较近，高温下失误和碎片风险处于中等偏上。'),
  },
  gilles_villeneuve: {
    overtakingDifficulty: rating(2, OVERTAKING_DIFFICULTY_LABELS, '走走停停布局配合低下压力，重刹区是稳定的超车机会。'),
    safetyCarProbability: rating(5, SAFETY_CAR_PROBABILITY_LABELS, '冠军墙和狭窄出口让事故代价很高，现有特性已标明安全车风险高。'),
  },
  monaco: {
    overtakingDifficulty: rating(5, OVERTAKING_DIFFICULTY_LABELS, '狭窄低速街道几乎没有并行空间，现有特性写明超车难度极高。'),
    safetyCarProbability: rating(4, SAFETY_CAR_PROBABILITY_LABELS, '贴墙精度要求极高，一旦出事很难快速清理，安全车出动并不少见。'),
  },
  barcelona_catalunya: {
    overtakingDifficulty: rating(4, OVERTAKING_DIFFICULTY_LABELS, '基准赛道空气尾流明显，跟车困难，干净超车通常依赖进站或轮胎差距。'),
    safetyCarProbability: rating(2, SAFETY_CAR_PROBABILITY_LABELS, '永久赛道视野和缓冲区较好，比赛更多比拼衰退而非频繁中断。'),
  },
  red_bull_ring: {
    overtakingDifficulty: rating(2, OVERTAKING_DIFFICULTY_LABELS, '短单圈配合重刹区，DRS 和晚刹能为超车创造多次机会。'),
    safetyCarProbability: rating(3, SAFETY_CAR_PROBABILITY_LABELS, '赛道限制严格、弯少速度快，越界和接触会带来中等安全车风险。'),
  },
  silverstone: {
    overtakingDifficulty: rating(3, OVERTAKING_DIFFICULTY_LABELS, '高速弯对跟车不利，但重刹区和 DRS 仍能制造部分超车窗口。'),
    safetyCarProbability: rating(3, SAFETY_CAR_PROBABILITY_LABELS, '高速负荷和风向变化提高失误成本，安全车概率处于中等。'),
  },
  spa: {
    overtakingDifficulty: rating(2, OVERTAKING_DIFFICULTY_LABELS, '最长单圈和长直道提供尾流，重刹进入减速弯是经典超车点。'),
    safetyCarProbability: rating(4, SAFETY_CAR_PROBABILITY_LABELS, '天气多变且高速路段长，雨战或事故后出动安全车的机会较高。'),
  },
  hungaroring: {
    overtakingDifficulty: rating(4, OVERTAKING_DIFFICULTY_LABELS, '低速高下压力布局让跟车困难，标签已标明超车困难。'),
    safetyCarProbability: rating(2, SAFETY_CAR_PROBABILITY_LABELS, '永久赛道速度相对较低，事故后清理通常快于街道赛。'),
  },
  zandvoort: {
    overtakingDifficulty: rating(4, OVERTAKING_DIFFICULTY_LABELS, '短单圈、倾斜弯和狭窄超车线让排位价值很高，正赛超车有限。'),
    safetyCarProbability: rating(3, SAFETY_CAR_PROBABILITY_LABELS, '海岸风和紧凑布局会放大失误，安全车风险处于中等。'),
  },
  monza: {
    overtakingDifficulty: rating(2, OVERTAKING_DIFFICULTY_LABELS, '低阻高速加上重刹区，尾流作用明显，超车机会相对充足。'),
    safetyCarProbability: rating(3, SAFETY_CAR_PROBABILITY_LABELS, '高速接近和第一减速弯接触并不罕见，安全车概率中等。'),
  },
  madring: {
    overtakingDifficulty: rating(3, OVERTAKING_DIFFICULTY_LABELS, '新场地数据不足，混合布局可能同时提供直道窗口和狭窄技术段。'),
    safetyCarProbability: rating(3, SAFETY_CAR_PROBABILITY_LABELS, '首次办赛的调校未知数较高，安全车概率先按中等参考。'),
  },
  baku: {
    overtakingDifficulty: rating(2, OVERTAKING_DIFFICULTY_LABELS, '超长直道带来极高尾速，重刹进城前是明确超车区。'),
    safetyCarProbability: rating(5, SAFETY_CAR_PROBABILITY_LABELS, '街道墙体紧贴高速路段，现有特性已标明安全车风险高。'),
  },
  sepang: {
    overtakingDifficulty: rating(2, OVERTAKING_DIFFICULTY_LABELS, '两条长直道衔接重刹区，直线速度优势容易转化为超车。'),
    safetyCarProbability: rating(3, SAFETY_CAR_PROBABILITY_LABELS, '热带高温提高失误和可靠性压力，安全车概率中等。'),
  },
  marina_bay: {
    overtakingDifficulty: rating(4, OVERTAKING_DIFFICULTY_LABELS, '夜间街道弯多且超车困难，排位和赛道位置往往比正赛缠斗更关键。'),
    safetyCarProbability: rating(5, SAFETY_CAR_PROBABILITY_LABELS, '高湿度街道赛事故和碎片常见，现有资料将安全车概率标为高。'),
  },
  cota: {
    overtakingDifficulty: rating(2, OVERTAKING_DIFFICULTY_LABELS, '长直道和多个重刹区组合丰富，现有特性写明超车机会较好。'),
    safetyCarProbability: rating(2, SAFETY_CAR_PROBABILITY_LABELS, '现代永久赛道缓冲区充足，安全车概率相对较低。'),
  },
  hermanos_rodriguez: {
    overtakingDifficulty: rating(2, OVERTAKING_DIFFICULTY_LABELS, '长直道进入体育场前有重刹机会，尾流有助于完成超车。'),
    safetyCarProbability: rating(3, SAFETY_CAR_PROBABILITY_LABELS, '高海拔影响冷却和刹车，偶发事故会把安全车概率推到中等。'),
  },
  interlagos: {
    overtakingDifficulty: rating(2, OVERTAKING_DIFFICULTY_LABELS, '短单圈配合主直道重刹，天气变化时超车和位置交换更频繁。'),
    safetyCarProbability: rating(4, SAFETY_CAR_PROBABILITY_LABELS, '天气风险高、比赛变数大，雨战或事故后出动安全车的机会较高。'),
  },
  las_vegas: {
    overtakingDifficulty: rating(2, OVERTAKING_DIFFICULTY_LABELS, '夜间长直道带来很高直线速度，重刹区是主要超车窗口。'),
    safetyCarProbability: rating(3, SAFETY_CAR_PROBABILITY_LABELS, '低温低抓地加上街道墙体，安全车概率处于中等。'),
  },
  lusail: {
    overtakingDifficulty: rating(3, OVERTAKING_DIFFICULTY_LABELS, '高速流畅弯让跟车消耗轮胎，超车更多取决于出弯牵引而非单纯直道。'),
    safetyCarProbability: rating(2, SAFETY_CAR_PROBABILITY_LABELS, '永久赛道节奏稳定，安全车更多来自轮胎或偶发事故，概率较低。'),
  },
  yas_marina: {
    overtakingDifficulty: rating(3, OVERTAKING_DIFFICULTY_LABELS, '现代化布局有重刹区，但中速弯跟车仍会限制连续超车。'),
    safetyCarProbability: rating(2, SAFETY_CAR_PROBABILITY_LABELS, '收官站永久赛道缓冲区较好，安全车概率相对较低。'),
  },
}

export function getCircuitRating(circuitId) {
  if (!circuitId || !Object.hasOwn(circuitRatings, circuitId)) {
    return null
  }

  return circuitRatings[circuitId]
}
