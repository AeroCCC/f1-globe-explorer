import { extractCircuitId, handleApiRoute, sendSuccess } from '../../../server/http/apiResponse.js'
import { readAdminTokenHeader, resolveClientIp } from '../../../server/services/aiInsightAccess.js'
import { createAiInsightService } from '../../../server/services/aiInsightService.js'

export default function handler(req, res) {
  return handleApiRoute(req, res, ['GET', 'POST'], async () => {
    const service = createAiInsightService()

    if (req.method === 'POST') {
      // 把管理令牌和客户端 IP 交给服务层；命中缓存时服务层会直接返回，不校验令牌。
      const result = await service.generateInsight(extractCircuitId(req), {
        adminToken: readAdminTokenHeader(req),
        clientIp: resolveClientIp(req),
      })
      sendSuccess(res, result.data, result.meta)
      return
    }

    const result = await service.getInsight(extractCircuitId(req))
    sendSuccess(res, result.data, result.meta)
  })
}
