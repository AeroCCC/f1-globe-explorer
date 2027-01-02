import { useEffect, useMemo, useState } from 'react'
import { hasGrandstands } from './grandstandsRegistry.js'
import { loadGrandstands } from './loadGrandstands.js'
import {
  BUDGET_FILTERS,
  createGrandstandViewState,
  filterGrandstandsByBudget,
  getGrandstandVisualState,
  selectBudgetAndFocus,
  canOpenGrandstand3d,
  selectGrandstandFromMap,
} from './grandstandsFilter.js'
import { GrandstandMap } from './GrandstandMap.jsx'
import { SCORE_KEYS } from './grandstandsSchema.js'

const SCORE_LABELS = {
  overtakingView: '超车观赏',
  photoSpot: '出片指数',
  shelter: '遮阳防雨',
  beginnerFriendly: '新手友好',
}

function confidenceLabel(confidence) {
  if (confidence === 'verified') return '官方事实'
  if (confidence === 'community') return '车迷口碑'
  return '待核实'
}

function formatScore(value) {
  return value == null ? '待补充' : `${value} / 5`
}

function formatPrice(priceBand) {
  if (!priceBand || !Number.isFinite(priceBand.threeDay)) return '待补充'
  return `¥${priceBand.threeDay.toLocaleString('zh-CN')} 三日参考`
}

export function GrandstandGuideEntry({ circuitId, circuitName, hint, onOpen }) {
  if (!hasGrandstands(circuitId)) return null

  return (
    <button className="grandstandGuideEntry" type="button" onClick={onOpen}>
      <span>看台选座指南</span>
      <small>{[circuitName, hint].filter(Boolean).join(' · ') || '分区视野、避坑与预算筛选'}</small>
    </button>
  )
}

export function GrandstandGuide({
  circuitId,
  open,
  onClose,
  onOpenGrandstand3d,
  webgl3dAvailable = false,
  grandstand3dDisabled = false,
  suspendEscape = false,
}) {
  const [payload, setPayload] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [view, setView] = useState(createGrandstandViewState)

  useEffect(() => {
    if (!open || !hasGrandstands(circuitId)) return undefined
    let cancelled = false
    loadGrandstands(circuitId)
      .then((result) => {
        if (cancelled) return
        if (!result) {
          setPayload(null)
          setLoadError(true)
          return
        }
        setPayload(result)
        setView(createGrandstandViewState())
        setLoadError(false)
      })
      .catch(() => {
        if (cancelled) return
        setPayload(null)
        setLoadError(true)
      })
    return () => {
      cancelled = true
    }
  }, [circuitId, open])

  useEffect(() => {
    if (!open || suspendEscape) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose?.()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose, suspendEscape])

  const stands = useMemo(() => payload?.pack?.grandstands ?? [], [payload])
  const selected = stands.find((stand) => stand.id === view.selectedId) ?? null
  const matchedIds = useMemo(
    () => new Set(filterGrandstandsByBudget(stands, view.budgetId).map((stand) => stand.id)),
    [stands, view.budgetId],
  )
  const status = loadError ? 'error' : payload ? 'ready' : 'loading'

  if (!open) return null

  return (
    <div className="grandstandGuideOverlay" role="dialog" aria-modal="true" aria-label="看台选座指南">
      <button className="grandstandGuideBackdrop" type="button" aria-label="关闭看台选座指南" onClick={onClose} />
      <section className="grandstandGuidePanel">
        <header className="grandstandGuideHeader">
          <div>
            <p className="drawerKicker">{payload?.pack?.venueName || '看台选座指南'}</p>
            <h2>看台选座指南</h2>
          </div>
          <button className="iconButton closeButton" type="button" onClick={onClose} aria-label="关闭看台选座指南">
            <span aria-hidden="true" />
            <span aria-hidden="true" />
          </button>
        </header>

        {status === 'loading' ? <p className="grandstandGuideStatus">正在加载看台图层…</p> : null}
        {status === 'error' ? <p className="grandstandGuideStatus">看台数据暂不可用，请稍后重试。</p> : null}

        {status === 'ready' && payload ? (
          <>
            {payload.pack.dataStatus === 'mock' ? (
              <p className="grandstandMockBanner">示例数据，待核实</p>
            ) : null}

            <div className="grandstandBudgetBar" role="group" aria-label="按预算筛选">
              {BUDGET_FILTERS.map((filter) => (
                <button
                  key={filter.id}
                  type="button"
                  className={view.budgetId === filter.id ? 'isActive' : ''}
                  onClick={() => setView((current) => selectBudgetAndFocus(current, filter.id, stands))}
                >
                  {filter.label}
                </button>
              ))}
            </div>

            <div className="grandstandGuideBody">
              <GrandstandMap
                layout={payload.layout}
                grandstands={stands}
                selectedId={view.selectedId}
                budgetId={view.budgetId}
                onSelect={(standId) => {
                  const stand = stands.find((item) => item.id === standId)
                  setView((current) => selectGrandstandFromMap(current, stand))
                }}
              />

              <div className="grandstandGuideSide">
                <div className="grandstandChipList" aria-label="看台列表">
                  {stands.map((stand) => {
                    const visual = getGrandstandVisualState({
                      stand,
                      selectedId: view.selectedId,
                      budgetId: view.budgetId,
                    })
                    return (
                      <button
                        key={stand.id}
                        type="button"
                        className={[
                          visual.selected ? 'isSelected' : '',
                          visual.matched && view.budgetId !== 'all' ? 'isMatched' : '',
                          visual.dimmed ? 'isDimmed' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        onClick={() => setView((current) => selectGrandstandFromMap(current, stand))}
                      >
                        {stand.shortName}
                      </button>
                    )
                  })}
                </div>

                {selected ? (
                  <article className="grandstandCard">
                    <header>
                      <h3>{selected.name}</h3>
                      <p>{formatPrice(selected.priceBand)}</p>
                    </header>
                    <p className="grandstandScoreNote">{payload.pack.scoreNote}</p>
                    <dl className="grandstandScores">
                      {SCORE_KEYS.map((key) => (
                        <div key={key}>
                          <dt>{SCORE_LABELS[key]}</dt>
                          <dd>{formatScore(selected.scores?.[key])}</dd>
                        </div>
                      ))}
                    </dl>
                    <ul className="grandstandFactList">
                      {(selected.highlights ?? []).map((item) => (
                        <li key={item.text}>
                          <span className={`grandstandBadge is-${item.confidence}`}>{confidenceLabel(item.confidence)}</span>
                          {item.text}
                        </li>
                      ))}
                    </ul>
                    <h4>避坑点</h4>
                    <ul className="grandstandFactList">
                      {(selected.pitfalls ?? []).map((item) => (
                        <li key={item.text}>
                          <span className={`grandstandBadge is-${item.confidence}`}>{confidenceLabel(item.confidence)}</span>
                          {item.text}
                        </li>
                      ))}
                    </ul>
                    <p className="grandstandPriceNote">{selected.priceBand?.note}</p>
                    <p className="grandstandTransport">
                      {payload.pack.transport.metro}
                      {selected.transportTip?.gate2026 ? ` 推荐${selected.transportTip.gate2026}。` : ''}
                      {selected.transportTip?.shuttle ? ` ${selected.transportTip.shuttle}` : ''}
                    </p>
                    <ul className="grandstandExitTips">
                      {(payload.pack.transport.exitTips ?? []).map((tip) => (
                        <li key={tip}>{tip}</li>
                      ))}
                    </ul>
                    {canOpenGrandstand3d(selected, {
                      webglAvailable: webgl3dAvailable,
                      sessionDisabled: grandstand3dDisabled,
                    }) ? (
                      <button
                        className="grandstand3dEntry"
                        type="button"
                        onClick={() =>
                          onOpenGrandstand3d?.({
                            standId: selected.id,
                            section: selected.view3d.defaultView.section,
                            row: selected.view3d.defaultView.row,
                          })
                        }
                      >
                        3D 第一人称视野
                      </button>
                    ) : selected.view3d ? (
                      <p className="grandstand3dHint">当前设备无法启用 3D 视野，可继续使用 2D 看台图。</p>
                    ) : null}
                  </article>
                ) : (
                  <p className="grandstandGuideStatus">
                    {view.budgetId === 'all'
                      ? '点选看台或草地，查看可视弯角、评分与避坑提示。'
                      : `当前预算匹配 ${matchedIds.size} 个分区，已高亮显示。`}
                  </p>
                )}
              </div>
            </div>

            <p className="grandstandDisclaimer">{payload.pack.disclaimer}</p>
          </>
        ) : null}
      </section>
    </div>
  )
}
