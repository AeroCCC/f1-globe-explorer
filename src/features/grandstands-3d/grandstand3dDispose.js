// 卸载时释放命令式创建的 geometry / material / texture / InstancedMesh，避免显存泄漏。
export function disposeObject3D(root) {
  if (!root || typeof root.traverse !== 'function') return
  root.traverse((node) => {
    if (node.geometry && typeof node.geometry.dispose === 'function') {
      node.geometry.dispose()
    }
    const materials = Array.isArray(node.material) ? node.material : node.material ? [node.material] : []
    for (const material of materials) {
      disposeMaterial(material)
    }
    if (typeof node.dispose === 'function' && node.isInstancedMesh) {
      node.dispose()
    }
  })
}

export function disposeMaterial(material) {
  if (!material) return
  for (const key of Object.keys(material)) {
    const value = material[key]
    if (value && typeof value.dispose === 'function' && value.isTexture) {
      value.dispose()
    }
  }
  material.dispose?.()
}

export function disposeTracked(resources = []) {
  for (const item of resources) {
    item?.dispose?.()
  }
  resources.length = 0
}
