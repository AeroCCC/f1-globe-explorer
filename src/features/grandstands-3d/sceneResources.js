// 统一登记命令式 Geometry / Material / Texture / InstancedMesh / Shadow，卸载与切档时完整释放。
export function createSceneResources() {
  const items = []

  const track = (item) => {
    if (item) items.push(item)
    return item
  }

  const disposeItem = (item) => {
    if (!item) return
    if (item.isInstancedMesh) {
      item.geometry?.dispose?.()
      disposeMaterial(item.material)
      item.dispose?.()
      return
    }
    if (item.shadow) {
      item.shadow.map?.dispose?.()
      item.shadow.mapPass?.dispose?.()
      item.shadow.dispose?.()
    }
    if (item.isMaterial) {
      disposeMaterial(item)
      return
    }
    item.dispose?.()
  }

  return {
    items,
    track,
    trackAll(list = []) {
      for (const item of list) track(item)
      return list
    },
    disposeAll() {
      for (const item of items) disposeItem(item)
      items.length = 0
    },
  }
}

export function disposeMaterial(material) {
  if (!material) return
  const list = Array.isArray(material) ? material : [material]
  for (const entry of list) {
    if (!entry) continue
    for (const key of Object.keys(entry)) {
      const value = entry[key]
      if (value?.isTexture) value.dispose?.()
    }
    entry.dispose?.()
  }
}

export function disposeTrackedResources(resources) {
  resources?.disposeAll?.()
}
