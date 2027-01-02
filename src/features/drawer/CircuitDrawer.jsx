import { useEffect, useRef, useState } from 'react'
import { generateAiInsight } from '../api/aiInsightClient'
import { CURRENT_SEASON_LABEL } from '../circuits/circuitSeed'
import {
  buildCircuitSharePayload,
  canShareContent,
  shareContent,
  triggerHaptic,
} from '../../platform/nativeBridge'
import { shouldCloseDrawerBackdrop } from './backdropClose'
import { CircuitAiTab } from './CircuitAiTab'
import { CircuitCalendarTab } from './CircuitCalendarTab'
import { CircuitHistoryTab } from './CircuitHistoryTab'
import { CircuitOverviewTab } from './CircuitOverviewTab'
import { GrandstandGuide } from '../grandstands/GrandstandGuide.jsx'
import { resolveAiGenerationErrorMessage } from './aiGenerationError'
import { drawerTabs, getCircuitTabModel } from './circuitTabContent'
import { getAiGenerateActionState } from './aiGenerateAction'

function formatLength(value) {
  return `${value.toFixed(3)} 公里`
}

export function CircuitDrawer({
  circuit,
  open,
  activeTab,
  onTabChange,
  onClose,
  compareIds = [],
  onToggleCompare,
  onOpenCompare,
  grandstandGuideOpen = false,
  onOpenGrandstandGuide,
  onCloseGrandstandGuide,
  onOpenGrandstand3d,
  webgl3dAvailable = false,
  grandstand3dDisabled = false,
  grandstand3dOpen = false,
}) {
  const [generatedAiInsight, setGeneratedAiInsight] = useState(null)
  const [aiGenerationState, setAiGenerationState] = useState({ status: 'idle', message: '' })
  const backdropPointerDownRef = useRef(false)
  // 关闭抽屉不会卸载本组件；用 inflight 锁避免生成中再次触发重复 POST。
  const aiGenerateInflightRef = useRef(false)

  useEffect(() => {
    if (!open) backdropPointerDownRef.current = false
  }, [open])

  if (!circuit) {
    return null
  }

  const handleBackdropPointerDown = () => {
    backdropPointerDownRef.current = true
  }

  const handleBackdropPointerCancel = () => {
    backdropPointerDownRef.current = false
  }

  const handleBackdropClick = (event) => {
    const pointerDownOnBackdrop = backdropPointerDownRef.current
    backdropPointerDownRef.current = false
    if (!shouldCloseDrawerBackdrop(pointerDownOnBackdrop, event.detail)) return
    onClose?.()
  }

  const compareCount = compareIds.length
  const isCompared = compareIds.includes(circuit.circuitId)
  const compareToggleLabel = isCompared ? `已加入对比（${compareCount}/2）` : '加入对比'
  // 渲染期同步判断分享能力，不可用时不挂载按钮，避免 Web 桌面出现死按钮。
  const shareAvailable = canShareContent()

  const handleShareCircuit = () => {
    triggerHaptic('light')
    void shareContent(buildCircuitSharePayload(circuit))
  }

  const handleGenerateAiInsight = async () => {
    // 生成中关闭抽屉后再打开，按钮仍可能被点到；同一时刻只允许一次生成请求。
    if (aiGenerateInflightRef.current) return
    if (aiGenerationState.status === 'loading' && aiGenerationState.circuitId === circuit.circuitId) return

    aiGenerateInflightRef.current = true
    setAiGenerationState({
      circuitId: circuit.circuitId,
      status: 'loading',
      message: '正在实时推演中文赛道分析，首次生成可能需要较长时间，完成后将自动缓存。',
    })

    try {
      const result = await generateAiInsight(circuit.circuitId)
      setGeneratedAiInsight(result)
      setAiGenerationState({ circuitId: circuit.circuitId, status: 'ready', message: '' })
    } catch (error) {
      const locked = error?.code === 'AI_GENERATION_DISABLED' || error?.code === 'AI_ADMIN_TOKEN_INVALID'
      setAiGenerationState({
        circuitId: circuit.circuitId,
        status: locked ? 'locked' : 'error',
        message: resolveAiGenerationErrorMessage(error),
      })
    } finally {
      aiGenerateInflightRef.current = false
    }
  }

  return (
    <>
      {open ? (
        <button
          className="drawerBackdrop"
          type="button"
          aria-label="关闭赛道详情"
          onPointerDown={handleBackdropPointerDown}
          onPointerCancel={handleBackdropPointerCancel}
          onClick={handleBackdropClick}
        />
      ) : null}
      <aside className={`circuitDrawer ${open ? 'isOpen' : ''}`} aria-hidden={!open} inert={open ? undefined : true}>
      <div className="drawerTopRail" />

      <header className="drawerHeader">
        <div>
          <p className="drawerKicker">国家：{circuit.displayCountry}</p>
          <h1>{circuit.displayName}</h1>
          <p>{circuit.displayGrandPrixName}</p>
        </div>

        <button className="iconButton closeButton" type="button" onClick={onClose} aria-label="关闭赛道详情">
          <span aria-hidden="true" />
          <span aria-hidden="true" />
        </button>
      </header>

      <dl className="circuitMetrics" aria-label="赛道指标">
        <div>
          <dt>类型</dt>
          <dd>{circuit.trackTypeLabel}</dd>
        </div>
        <div>
          <dt>长度</dt>
          <dd>{formatLength(circuit.lengthKm)}</dd>
        </div>
        <div>
          <dt>弯角</dt>
          <dd>{circuit.turns}</dd>
        </div>
      </dl>

      <div className="detailRows" aria-label="赛道摘要">
        <div>
          <span>首次办赛</span>
          <strong>{circuit.firstGrandPrix}</strong>
        </div>
        <div>
          <span>当前赛季</span>
          <strong>{circuit.isCurrentSeason ? CURRENT_SEASON_LABEL : '未启用'}</strong>
        </div>
      </div>

      <div className="tagList" aria-label="赛道标签">
        {circuit.tags.map((tag) => (
          <span key={tag}>{tag}</span>
        ))}
      </div>

      <div className={`drawerCompareActions${shareAvailable ? ' hasShare' : ''}`}>
        <button
          type="button"
          onClick={() => {
            triggerHaptic('light')
            onToggleCompare?.(circuit.circuitId)
          }}
        >
          {compareToggleLabel}
        </button>
        {compareCount >= 1 ? (
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light')
              onOpenCompare?.()
            }}
          >
            开始对比（{compareCount}/2）
          </button>
        ) : null}
        {shareAvailable ? (
          <button className="drawerShareButton" type="button" onClick={handleShareCircuit}>
            分享
          </button>
        ) : null}
      </div>

      <nav className="drawerTabs" aria-label="赛道详情">
        {drawerTabs.map((tab) => (
          <button
            key={tab.id}
            className={activeTab === tab.id ? 'isActive' : ''}
            type="button"
            onClick={() => {
              if (tab.id !== activeTab) triggerHaptic('selection')
              onTabChange(tab.id)
            }}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      <section
        className="drawerPanel"
        aria-label={`${drawerTabs.find((tab) => tab.id === activeTab)?.label ?? '详情'}面板`}
      >
        <DrawerTabContent
          circuit={circuit}
          activeTab={activeTab}
          onTabChange={onTabChange}
          onOpenGrandstandGuide={onOpenGrandstandGuide}
          generatedAiInsight={generatedAiInsight?.circuitId === circuit.circuitId ? generatedAiInsight : null}
          aiGenerationState={aiGenerationState}
          onGenerateAiInsight={handleGenerateAiInsight}
          generateAction={getAiGenerateActionState({
            currentCircuitId: circuit.circuitId,
            generatingCircuitId: aiGenerationState.circuitId,
            generationStatus: aiGenerationState.status,
          })}
        />
      </section>
      </aside>
      <GrandstandGuide
        circuitId={circuit.circuitId}
        open={open && grandstandGuideOpen}
        onClose={onCloseGrandstandGuide}
        onOpenGrandstand3d={onOpenGrandstand3d}
        webgl3dAvailable={webgl3dAvailable}
        grandstand3dDisabled={grandstand3dDisabled}
        suspendEscape={grandstand3dOpen}
      />
    </>
  )
}

function DrawerTabContent({
  circuit,
  activeTab,
  onTabChange,
  onOpenGrandstandGuide,
  generatedAiInsight,
  aiGenerationState,
  onGenerateAiInsight,
  generateAction,
}) {
  const model = getCircuitTabModel(circuit, activeTab)

  if (activeTab === 'overview') {
    return (
      <CircuitOverviewTab
        model={model}
        onTabChange={onTabChange}
        circuitId={circuit.circuitId}
        circuitName={circuit.displayName}
        onOpenGrandstandGuide={onOpenGrandstandGuide}
      />
    )
  }

  if (activeTab === 'history') {
    return <CircuitHistoryTab model={model} />
  }

  if (activeTab === 'calendar') {
    return <CircuitCalendarTab model={model} />
  }

  if (activeTab === 'ai') {
    const aiModel = createAiModel(model, circuit.circuitId, generatedAiInsight, aiGenerationState, generateAction)
    return (
      <CircuitAiTab
        model={aiModel}
        onGenerate={aiModel.generationAvailable ? onGenerateAiInsight : undefined}
      />
    )
  }

  return (
    <CircuitOverviewTab
      model={getCircuitTabModel(circuit, 'overview')}
      onTabChange={onTabChange}
      circuitId={circuit.circuitId}
      circuitName={circuit.displayName}
      onOpenGrandstandGuide={onOpenGrandstandGuide}
    />
  )
}

function createAiModel(baseModel, circuitId, generatedAiInsight, generationState, generateAction) {
  if (generatedAiInsight?.circuitId === circuitId) {
    return {
      status: 'ready',
      modelName: generatedAiInsight.modelName,
      generatedAt: generatedAiInsight.generatedAt,
      insight: generatedAiInsight.insight,
      cached: true,
      generationAvailable: false,
      generateDisabled: generateAction?.disabled,
      generateLabel: generateAction?.label,
    }
  }

  if (generationState.circuitId === circuitId && generationState.status === 'loading') {
    return {
      status: 'loading',
      title: '正在生成 AI 分析',
      message: generationState.message,
    }
  }

  if (generationState.circuitId === circuitId && generationState.status === 'locked') {
    return {
      ...baseModel,
      pendingMessage: generationState.message || '工程解读准备中，稍后回来查看',
      generationAvailable: false,
    }
  }

  if (generationState.circuitId === circuitId && generationState.status === 'error') {
    return {
      status: 'error',
      title: '生成失败',
      message: generationState.message,
    }
  }

  const generationAvailable = baseModel.generationAvailable === true && baseModel.cached !== true

  return {
    ...baseModel,
    generateDisabled: generateAction?.disabled,
    generateLabel: generateAction?.label,
    pendingMessage: generationAvailable ? '' : baseModel.cached === true ? '' : '工程解读准备中，稍后回来查看',
    generationAvailable,
  }
}
