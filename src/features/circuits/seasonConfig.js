// 当前生效赛季的单一真实来源：年份、展示标签，以及按赛季组织的赛历。
// 后续切到 2027 时，只需新增 SEASON_CALENDARS[2027] 并改 CURRENT_SEASON。
export const CURRENT_SEASON = 2026

export const SEASON_CALENDARS = {
  2026: {
    year: 2026,
    label: '2026 赛季',
    rounds: {
      albert_park: 1,
      shanghai: 2,
      suzuka: 3,
      miami: 4,
      gilles_villeneuve: 5,
      monaco: 6,
      barcelona_catalunya: 7,
      red_bull_ring: 8,
      silverstone: 9,
      spa: 10,
      hungaroring: 11,
      zandvoort: 12,
      monza: 13,
      madring: 14,
      baku: 15,
      sepang: 16,
      marina_bay: 17,
      cota: 18,
      hermanos_rodriguez: 19,
      interlagos: 20,
      las_vegas: 21,
      lusail: 22,
      yas_marina: 23,
    },
    facts: {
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
    },
  },
}

export function getSeasonCalendar(season = CURRENT_SEASON) {
  const calendar = SEASON_CALENDARS[season]
  if (!calendar) {
    throw new Error(`Missing season calendar for ${season}`)
  }
  return calendar
}

export const CURRENT_SEASON_CALENDAR = getSeasonCalendar(CURRENT_SEASON)
export const CURRENT_SEASON_LABEL = CURRENT_SEASON_CALENDAR.label
