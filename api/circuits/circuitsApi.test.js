import { describe, expect, it } from 'vitest'
import { circuitSeed } from '../../src/features/circuits/circuitSeed'
import aiInsightHandler from './[circuitId]/ai-insight'
import calendarHandler from './[circuitId]/calendar'
import historyHandler from './[circuitId]/history'
import circuitDetailHandler from './[circuitId]'
import circuitsHandler from './index'

function createResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    status(code) {
      this.statusCode = code
      return this
    },
    setHeader(name, value) {
      this.headers[name] = value
      return this
    },
    json(payload) {
      this.body = payload
      return this
    },
    end(payload) {
      this.body = payload
      return this
    },
  }
}

async function callHandler(handler, req) {
  const res = createResponse()
  await handler(req, res)
  return res
}

describe('circuits serverless API handlers', () => {
  it('returns the current circuit list from GET /api/circuits', async () => {
    const res = await callHandler(circuitsHandler, { method: 'GET', query: {} })

    expect(res.statusCode).toBe(200)
    expect(res.body.ok).toBe(true)
    expect(res.body.data).toHaveLength(circuitSeed.length)
    expect(res.body.data[0]).toHaveProperty('chineseName')
    expect(res.body.meta).toMatchObject({ source: 'static-seed', season: 2026, count: res.body.data.length })
    expect(res.body.meta.count).toBe(23)
    expect(res.body.data.map((circuit) => circuit.circuitId)).toEqual(circuitSeed.map((circuit) => circuit.circuitId))
    expect(res.body.data.map((circuit) => circuit.circuitId)).not.toContain('jeddah')
    expect(res.body.data.map((circuit) => circuit.circuitId)).not.toContain('bahrain')
    expect(res.body.data.find((circuit) => circuit.circuitId === 'sepang')).toMatchObject({ seasonRound: 16 })
    expect(res.body.data.find((circuit) => circuit.circuitId === 'marina_bay')).toMatchObject({ seasonRound: 17 })
  })

  it('returns one circuit detail from GET /api/circuits/:circuitId', async () => {
    const res = await callHandler(circuitDetailHandler, {
      method: 'GET',
      query: { circuitId: 'marina_bay' },
    })

    expect(res.statusCode).toBe(200)
    expect(res.body.data).toMatchObject({
      circuitId: 'marina_bay',
      chineseName: '滨海湾街道赛道',
      displayGrandPrixName: '新加坡大奖赛',
    })
  })

  it('returns a clear error body for an unknown circuit', async () => {
    const res = await callHandler(circuitDetailHandler, {
      method: 'GET',
      query: { circuitId: 'unknown_circuit' },
    })

    expect(res.statusCode).toBe(404)
    expect(res.body).toEqual({
      ok: false,
      error: {
        code: 'CIRCUIT_NOT_FOUND',
        message: '未找到赛道',
        details: { circuitId: 'unknown_circuit' },
      },
    })
  })

  it('returns history, calendar, and cached AI preview endpoints independently', async () => {
    const history = await callHandler(historyHandler, {
      method: 'GET',
      query: { circuitId: 'marina_bay' },
    })
    const calendar = await callHandler(calendarHandler, {
      method: 'GET',
      query: { circuitId: 'marina_bay', season: '2026' },
    })
    const aiInsight = await callHandler(aiInsightHandler, {
      method: 'GET',
      query: { circuitId: 'marina_bay' },
    })

    expect(history.statusCode).toBe(200)
    expect(history.body.data).toMatchObject({
      circuitId: 'marina_bay',
      status: 'ready',
      recentWinners: expect.arrayContaining([['2025', '乔治·拉塞尔', '梅赛德斯']]),
      driverWins: [],
    })

    expect(calendar.statusCode).toBe(200)
    expect(calendar.body.data).toMatchObject({
      circuitId: 'marina_bay',
      season: 2026,
      round: 17,
      raceName: '新加坡大奖赛',
      raceStatus: '已完赛',
    })

    expect(aiInsight.statusCode).toBe(200)
    expect(aiInsight.body.data).toMatchObject({
      circuitId: 'marina_bay',
      status: 'ready',
      cached: false,
      insight: {
        summary: expect.stringContaining('静态赛道资料'),
        tyreAndBrakeLoad: expect.stringContaining('轮胎'),
        strategyRisk: expect.stringContaining('策略风险'),
        dataConfidence: '低',
        dataNotes: expect.stringContaining('静态预览'),
      },
    })
    expect(aiInsight.body.meta.generationAvailable).toBe(false)
  })

  it('rejects unsupported methods with the same error envelope', async () => {
    const res = await callHandler(historyHandler, {
      method: 'POST',
      query: { circuitId: 'marina_bay' },
    })

    expect(res.statusCode).toBe(405)
    expect(res.headers.Allow).toBe('GET')
    expect(res.body).toMatchObject({
      ok: false,
      error: {
        code: 'METHOD_NOT_ALLOWED',
        message: '当前接口不支持该请求方法',
      },
    })
  })

  it('keeps GET /ai-insight public and does not require an admin token', async () => {
    const res = await callHandler(aiInsightHandler, {
      method: 'GET',
      query: { circuitId: 'albert_park' },
    })

    expect(res.statusCode).toBe(200)
    expect(res.body.ok).toBe(true)
    expect(res.body.data.circuitId).toBe('albert_park')
  })

  it('rejects uncached POST generation without a token when public generation is closed', async () => {
    const res = await callHandler(aiInsightHandler, {
      method: 'POST',
      query: { circuitId: 'albert_park' },
      headers: {},
    })

    expect(res.statusCode).toBe(403)
    expect(res.body).toMatchObject({
      ok: false,
      error: {
        code: 'AI_GENERATION_DISABLED',
      },
    })
  })

  it('rejects uncached POST generation with a wrong admin token', async () => {
    const originalToken = process.env.AI_INSIGHT_ADMIN_TOKEN
    process.env.AI_INSIGHT_ADMIN_TOKEN = 'configured-admin-token'

    try {
      const res = await callHandler(aiInsightHandler, {
        method: 'POST',
        query: { circuitId: 'albert_park' },
        headers: { 'x-ai-insight-token': 'wrong-token' },
      })

      expect(res.statusCode).toBe(401)
      expect(res.body.error.code).toBe('AI_ADMIN_TOKEN_INVALID')
    } finally {
      if (originalToken == null) {
        delete process.env.AI_INSIGHT_ADMIN_TOKEN
      } else {
        process.env.AI_INSIGHT_ADMIN_TOKEN = originalToken
      }
    }
  })
})
