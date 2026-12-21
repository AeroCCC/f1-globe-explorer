import { useEffect, useMemo, useRef, useState } from 'react'
import { loadCircuitCalendar, loadCircuitHistory } from '../api/aiInsightClient'
import { CURRENT_SEASON } from '../circuits/circuitSeed'
import {
  clearCompareIds,
  setSlotCircuit,
  swapCompareCircuits,
  toggleCompareCircuit,
} from './circuitCompare'
import {
  createCompareResourceError,
  createCompareResourceLoading,
  mergeCompareResource,
  resolveCompareCalendar,
  resolveCompareHistory,
  shouldLoadCompareResource,
} from './circuitCompareResources'

const defaultLoaders = {
  history: loadCircuitHistory,
  calendar: (circuitId) => loadCircuitCalendar(circuitId, { season: CURRENT_SEASON }),
}

export function useCircuitCompare({ circuits = [], loaders = defaultLoaders } = {}) {
  const [compareIds, setCompareIds] = useState([])
  const [open, setOpen] = useState(false)
  const [resourcesByCircuit, setResourcesByCircuit] = useState({})
  const resourcesRef = useRef(resourcesByCircuit)
  const inflightRef = useRef(new Set())

  useEffect(() => {
    resourcesRef.current = resourcesByCircuit
  }, [resourcesByCircuit])

  const circuitsById = useMemo(() => {
    const map = new Map()
    for (const circuit of circuits) {
      map.set(circuit.circuitId, circuit)
    }
    return map
  }, [circuits])

  useEffect(() => {
    if (!open) return undefined

    const pendingIds = compareIds.filter(Boolean)
    if (!pendingIds.length) return undefined

    for (const circuitId of pendingIds) {
      for (const resourceKey of ['history', 'calendar']) {
        const inflightKey = `${circuitId}:${resourceKey}`
        if (
          inflightRef.current.has(inflightKey) ||
          !shouldLoadCompareResource(resourcesRef.current, circuitId, resourceKey)
        ) {
          continue
        }

        inflightRef.current.add(inflightKey)
        setResourcesByCircuit((current) =>
          mergeCompareResource(current, circuitId, resourceKey, createCompareResourceLoading(resourceKey)),
        )

        loaders[resourceKey](circuitId)
          .then((result) => {
            inflightRef.current.delete(inflightKey)
            setResourcesByCircuit((current) =>
              mergeCompareResource(current, circuitId, resourceKey, {
                status: 'ready',
                ...(result.data ?? {}),
              }),
            )
          })
          .catch((error) => {
            inflightRef.current.delete(inflightKey)
            setResourcesByCircuit((current) =>
              mergeCompareResource(current, circuitId, resourceKey, createCompareResourceError(error)),
            )
          })
      }
    }

    return undefined
  }, [compareIds, loaders, open])

  const getCircuit = (circuitId) => (circuitId ? circuitsById.get(circuitId) ?? null : null)

  const getHistoryModel = (circuitId) => {
    const circuit = getCircuit(circuitId)
    const resource = circuitId ? resourcesByCircuit[circuitId]?.history : null
    if (resource?.status === 'loading') return resource
    if (resource?.status === 'error') {
      return resolveCompareHistory(circuit, null)
    }
    return resolveCompareHistory(circuit, resource?.status === 'ready' ? resource : null)
  }

  const getCalendarModel = (circuitId) => {
    const circuit = getCircuit(circuitId)
    const resource = circuitId ? resourcesByCircuit[circuitId]?.calendar : null
    if (resource?.status === 'loading') return resource
    if (resource?.status === 'error') {
      return resolveCompareCalendar(circuit, null)
    }
    return resolveCompareCalendar(circuit, resource?.status === 'ready' ? resource : null)
  }

  return {
    compareIds,
    open,
    leftCircuit: getCircuit(compareIds[0]),
    rightCircuit: getCircuit(compareIds[1]),
    leftHistory: getHistoryModel(compareIds[0]),
    rightHistory: getHistoryModel(compareIds[1]),
    leftCalendar: getCalendarModel(compareIds[0]),
    rightCalendar: getCalendarModel(compareIds[1]),
    toggleCompareCircuit: (circuitId) => setCompareIds((current) => toggleCompareCircuit(current, circuitId)),
    setSlotCircuit: (slotIndex, circuitId) => setCompareIds((current) => setSlotCircuit(current, slotIndex, circuitId)),
    swapCompareCircuits: () => setCompareIds((current) => swapCompareCircuits(current)),
    clearCompare: () => {
      setCompareIds(clearCompareIds())
      setOpen(false)
    },
    openCompare: () => setOpen(true),
    closeCompare: () => setOpen(false),
  }
}
