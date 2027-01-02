import { useEffect, useRef } from 'react'
import { shouldCloseDrawerBackdrop } from '../drawer/backdropClose'
import { DrawerStateRenderer } from '../drawer/DrawerStateRenderer'
import {
  buildCompareSharePayload,
  canShareContent,
  shareContent,
  triggerHaptic,
} from '../../platform/nativeBridge'
import { CURRENT_SEASON_LABEL } from '../circuits/circuitSeed'
import { buildCircuitCompareModel } from './circuitCompare'
import { CircuitLayoutCompare } from './CircuitLayoutCompare.jsx'

function formatLength(value) {
  return Number.isFinite(value) ? `${value.toFixed(3)} 公里` : '—'
}

function formatDelta(value, unit = '') {
  if (!Number.isFinite(value)) return '—'
  if (value === 0) return `持平${unit}`
  return `${value > 0 ? '+' : ''}${value}${unit}`
}

function circuitTitle(circuit) {
  return circuit?.displayName || circuit?.name || '未选择'
}

export function CircuitCompareModal({
  open,
  circuits = [],
  compareIds = [],
  leftCircuit = null,
  rightCircuit = null,
  leftHistory = null,
  rightHistory = null,
  leftCalendar = null,
  rightCalendar = null,
  isMobile = false,
  onClose,
  onSwap,
  onClear,
  onSlotChange,
  onLocate,
  onPreviewOpenChange,
  onRegisterPreviewClose,
}) {
  const backdropPointerDownRef = useRef(false)

  useEffect(() => {
    if (!open) backdropPointerDownRef.current = false
  }, [open])

  if (!open) return null

  const model = buildCircuitCompareModel(leftCircuit, rightCircuit)
  // 与抽屉相同：仅在分享真正可用时挂载按钮，避免对比浮层出现无法点击的入口。
  const shareAvailable = canShareContent()

  const handleShareCompare = () => {
    triggerHaptic('light')
    void shareContent(buildCompareSharePayload(leftCircuit, rightCircuit, model))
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

  return (
    <div
      className="circuitCompareBackdrop"
      onPointerDown={handleBackdropPointerDown}
      onPointerCancel={handleBackdropPointerCancel}
      onClick={handleBackdropClick}
    >
      <div
        className={`circuitCompareModal${isMobile ? ' isMobile' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="赛道对比"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="circuitCompareHeader">
          <div>
            <p className="circuitCompareKicker">1v1 对照</p>
            <h2>赛道对比</h2>
          </div>
          <div className="circuitCompareHeaderActions">
            {shareAvailable ? (
              <button type="button" onClick={handleShareCompare} disabled={!leftCircuit || !rightCircuit}>
                分享对比
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light')
                onSwap?.()
              }}
              disabled={compareIds.length < 2}
            >
              互换
            </button>
            <button type="button" onClick={() => onClear?.()}>
              清空
            </button>
            <button type="button" onClick={() => onClose?.()} aria-label="关闭赛道对比">
              关闭
            </button>
          </div>
        </header>

        <div className="circuitCompareSlots">
          <CompareSlot
            slotIndex={0}
            circuit={leftCircuit}
            circuits={circuits}
            compareIds={compareIds}
            onSlotChange={onSlotChange}
            onLocate={onLocate}
          />
          <CompareSlot
            slotIndex={1}
            circuit={rightCircuit}
            circuits={circuits}
            compareIds={compareIds}
            placeholder="选择第 2 条赛道"
            onSlotChange={onSlotChange}
            onLocate={onLocate}
          />
        </div>

        <div className="circuitCompareBody">
          <CircuitLayoutCompare
            leftCircuit={leftCircuit}
            rightCircuit={rightCircuit}
            onPreviewOpenChange={onPreviewOpenChange}
            onRegisterPreviewClose={onRegisterPreviewClose}
          />

          <section className="circuitCompareSection" aria-label="核心规格">
            <h3>核心规格</h3>
            <div className="circuitCompareGrid">
              <SpecColumn circuit={leftCircuit} calendar={leftCalendar} />
              <SpecColumn circuit={rightCircuit} calendar={rightCalendar} />
            </div>
            <CompareBar
              label="长度"
              leftText={formatLength(model.length.left)}
              rightText={formatLength(model.length.right)}
              bars={model.length.bars}
              delta={formatDelta(model.length.delta, ' 公里')}
            />
            <CompareBar
              label="弯道"
              leftText={model.turns.left ?? '—'}
              rightText={model.turns.right ?? '—'}
              bars={model.turns.bars}
              delta={formatDelta(model.turns.delta)}
            />
            <p className="circuitCompareDelta">
              首次办赛差值：{formatDelta(model.firstGrandPrix.delta, ' 年')}
            </p>
          </section>

          <section className="circuitCompareSection" aria-label="赛道评级">
            <h3>赛道评级</h3>
            <p className="circuitCompareNote">静态参考评级，仅供对照，不代表实时比赛数据。</p>
            <RatingRow
              title="超车难度"
              left={model.overtakingDifficulty.left}
              right={model.overtakingDifficulty.right}
              delta={model.overtakingDifficulty.delta}
            />
            <RatingRow
              title="安全车概率"
              left={model.safetyCarProbability.left}
              right={model.safetyCarProbability.right}
              delta={model.safetyCarProbability.delta}
            />
          </section>

          <section className="circuitCompareSection" aria-label="标签与特性">
            <h3>标签与特性</h3>
            <TagGroup title="共有标签" tags={model.tags.shared} emptyText="暂无共有标签" />
            <div className="circuitCompareGrid">
              <TagGroup title={`${circuitTitle(leftCircuit)} 独有`} tags={model.tags.leftOnly} emptyText="无独有标签" />
              <TagGroup
                title={`${circuitTitle(rightCircuit)} 独有`}
                tags={model.tags.rightOnly}
                emptyText={rightCircuit ? '无独有标签' : '待选择第 2 条赛道'}
              />
            </div>
            <div className="circuitCompareGrid">
              <CharacteristicList circuit={leftCircuit} />
              <CharacteristicList circuit={rightCircuit} />
            </div>
          </section>

          <section className="circuitCompareSection" aria-label="历史战绩">
            <h3>历史战绩</h3>
            <div className="circuitCompareGrid">
              <HistoryColumn title={circuitTitle(leftCircuit)} history={leftHistory} />
              <HistoryColumn title={circuitTitle(rightCircuit)} history={rightHistory} />
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

function CompareSlot({ slotIndex, circuit, circuits, compareIds, placeholder = '选择赛道', onSlotChange, onLocate }) {
  return (
    <div className="circuitCompareSlot">
      <label>
        <span>{slotIndex === 0 ? '左侧赛道' : '右侧赛道'}</span>
        <select
          value={circuit?.circuitId ?? ''}
          aria-label={slotIndex === 0 ? '选择左侧赛道' : '选择右侧赛道'}
          onChange={(event) => {
            triggerHaptic('light')
            onSlotChange?.(slotIndex, event.target.value)
          }}
        >
          <option value="">{placeholder}</option>
          {circuits.map((item) => (
            <option key={item.circuitId} value={item.circuitId}>
              {item.seasonRound}. {item.displayName}
              {compareIds.includes(item.circuitId) && item.circuitId !== circuit?.circuitId ? '（已在对比中）' : ''}
            </option>
          ))}
        </select>
      </label>
      <button type="button" onClick={() => circuit && onLocate?.(circuit.circuitId)} disabled={!circuit}>
        定位到地球
      </button>
    </div>
  )
}

function SpecColumn({ circuit, calendar }) {
  if (!circuit) {
    return (
      <div className="circuitCompareCard">
        <p>待选择赛道</p>
      </div>
    )
  }

  return (
    <div className="circuitCompareCard">
      <strong>{circuit.displayName}</strong>
      <dl>
        <div>
          <dt>类型</dt>
          <dd>{circuit.trackTypeLabel}</dd>
        </div>
        <div>
          <dt>国家 / 城市</dt>
          <dd>
            {circuit.displayCountry} / {circuit.city}
          </dd>
        </div>
        <div>
          <dt>首次办赛</dt>
          <dd>{circuit.firstGrandPrix}</dd>
        </div>
        <div>
          <dt>{CURRENT_SEASON_LABEL}轮次</dt>
          <dd>{calendar?.status === 'ready' ? `第 ${calendar.round} 站` : calendar?.title ?? '读取中'}</dd>
        </div>
        <div>
          <dt>赛期</dt>
          <dd>{calendar?.status === 'ready' ? calendar.dateRange : calendar?.message ?? '—'}</dd>
        </div>
      </dl>
    </div>
  )
}

function CompareBar({ label, leftText, rightText, bars, delta }) {
  return (
    <div className="circuitCompareBars">
      <div className="circuitCompareBarMeta">
        <span>{label}</span>
        <strong>{delta}</strong>
      </div>
      <div className="barList">
        <div>
          <span>左侧</span>
          <i style={{ '--bar-size': `${Math.round((bars?.left ?? 0) * 100)}%` }} aria-hidden="true" />
          <strong>{leftText}</strong>
        </div>
        <div>
          <span>右侧</span>
          <i style={{ '--bar-size': `${Math.round((bars?.right ?? 0) * 100)}%` }} aria-hidden="true" />
          <strong>{rightText}</strong>
        </div>
      </div>
    </div>
  )
}

function RatingRow({ title, left, right, delta }) {
  return (
    <div className="circuitCompareRating">
      <div className="circuitCompareBarMeta">
        <span>{title}</span>
        <strong>{Number.isFinite(delta) ? `档位差 ${delta > 0 ? '+' : ''}${delta}` : '档位差 —'}</strong>
      </div>
      <div className="circuitCompareGrid">
        <RatingCard rating={left} />
        <RatingCard rating={right} />
      </div>
    </div>
  )
}

function RatingCard({ rating }) {
  if (!rating) {
    return (
      <div className="circuitCompareCard">
        <p>待选择赛道</p>
      </div>
    )
  }

  return (
    <div className="circuitCompareCard">
      <strong>
        {rating.level} / 5 · {rating.label}
      </strong>
      <p>{rating.reason}</p>
    </div>
  )
}

function TagGroup({ title, tags = [], emptyText }) {
  return (
    <div className="circuitCompareTags">
      <h4>{title}</h4>
      {tags.length ? (
        <div className="tagList">
          {tags.map((tag) => (
            <span key={tag}>{tag}</span>
          ))}
        </div>
      ) : (
        <p>{emptyText}</p>
      )}
    </div>
  )
}

function CharacteristicList({ circuit }) {
  if (!circuit) {
    return (
      <div className="circuitCompareCard">
        <p>待选择赛道</p>
      </div>
    )
  }

  return (
    <div className="circuitCompareCard">
      <strong>{circuit.displayName} 特性</strong>
      <div className="detailRows compactRows">
        {circuit.characteristics.map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
    </div>
  )
}

function HistoryColumn({ title, history }) {
  if (!history) {
    return (
      <div className="circuitCompareCard">
        <DrawerStateRenderer
          model={{ status: 'empty', title: '暂无历史数据', message: '请选择赛道后查看历史战绩。' }}
        />
      </div>
    )
  }

  return (
    <div className="circuitCompareCard">
      <strong>{title}</strong>
      <DrawerStateRenderer model={history}>
        <HistoryReady history={history} />
      </DrawerStateRenderer>
    </div>
  )
}

function HistoryReady({ history }) {
  return (
    <>
      <h4>近 5 年冠军</h4>
      {history.recentWinners?.length ? (
        <div className="dataTable" role="table" aria-label="近 5 年冠军">
          {history.recentWinners.map(([season, driver, constructor]) => (
            <div key={`${season}-${driver}`} role="row">
              <span>{season}</span>
              <strong>{driver}</strong>
              <em>{constructor}</em>
            </div>
          ))}
        </div>
      ) : (
        <p>暂无近年冠军记录。</p>
      )}

      <h4>车队胜场榜</h4>
      {history.constructorWins?.length ? (
        <div className="barList">
          {history.constructorWins.map((constructor) => (
            <div key={constructor.name}>
              <span>{constructor.name}</span>
              <i style={{ '--bar-size': `${Math.min(constructor.wins * 16, 100)}%` }} aria-hidden="true" />
              <strong>{constructor.wins}</strong>
            </div>
          ))}
        </div>
      ) : (
        <p>暂无车队胜场记录。</p>
      )}

      <h4>车手胜场榜</h4>
      {history.driverWins?.length ? (
        <div className="barList">
          {history.driverWins.map((driver) => (
            <div key={driver.name}>
              <span>{driver.name}</span>
              <i style={{ '--bar-size': `${Math.min(driver.wins * 16, 100)}%` }} aria-hidden="true" />
              <strong>{driver.wins}</strong>
            </div>
          ))}
        </div>
      ) : (
        <p>暂无车手胜场记录。</p>
      )}

      <h4>关键纪录</h4>
      {history.records?.length ? (
        <div className="detailRows compactRows">
          {history.records.map(([label, value]) => (
            <div key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
      ) : (
        <p>暂无关键纪录。</p>
      )}
    </>
  )
}
