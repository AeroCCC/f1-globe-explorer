export function shouldCloseDrawerBackdrop(pointerDownOnBackdrop, detail) {
  return pointerDownOnBackdrop === true || detail === 0
}
