import type { PoincareScaleBounds, PoincareViewer } from '@digitilius/poincare'

/** Approximate horizontal footprint of the slider column (for layout/tests). */
export const SCALE_SLIDER_COLUMN_PX = 48
const ZOOM_STEP = 1.175

export function scaleToSliderPosition(scale: number, bounds: PoincareScaleBounds): number {
  const { min, max } = bounds
  if (max <= min) return 0.5
  const s = Math.min(max, Math.max(min, scale))
  return Math.log(s / min) / Math.log(max / min)
}

export function sliderPositionToScale(position: number, bounds: PoincareScaleBounds): number {
  const { min, max } = bounds
  if (max <= min) return min
  const t = Math.min(1, Math.max(0, position))
  return min * (max / min) ** t
}

export function mountScaleSlider(
  wrap: HTMLElement,
  viewer: PoincareViewer,
): { destroy(): void; sync(): void } {
  const root = document.createElement('div')
  root.className = 'poincare-scale-slider'
  root.setAttribute('data-poincare-scale-slider', 'true')

  const zoomIn = document.createElement('button')
  zoomIn.type = 'button'
  zoomIn.className = 'poincare-scale-slider__btn'
  zoomIn.setAttribute('aria-label', 'Zoom in')
  zoomIn.textContent = '+'

  const range = document.createElement('input')
  range.type = 'range'
  range.className = 'poincare-scale-slider__range'
  range.min = '0'
  range.max = '1'
  range.step = '0.001'
  range.setAttribute('aria-label', 'Hyperbolic scale')
  range.setAttribute('aria-orientation', 'vertical')

  const zoomOut = document.createElement('button')
  zoomOut.type = 'button'
  zoomOut.className = 'poincare-scale-slider__btn'
  zoomOut.setAttribute('aria-label', 'Zoom out')
  zoomOut.textContent = '−'

  const reset = document.createElement('button')
  reset.type = 'button'
  reset.className = 'poincare-scale-slider__btn poincare-scale-slider__btn--reset'
  reset.setAttribute('aria-label', 'Reset scale to fit')
  reset.textContent = '↺'

  root.append(zoomIn, range, zoomOut, reset)
  wrap.append(root)

  let pointerDragging = false

  const updateAria = () => {
    const bounds = viewer.getScaleBounds()
    const scale = viewer.getScale()
    range.setAttribute('aria-valuemin', String(bounds.min))
    range.setAttribute('aria-valuemax', String(bounds.max))
    range.setAttribute('aria-valuenow', String(scale))
  }

  const sync = () => {
    const bounds = viewer.getScaleBounds()
    const t = scaleToSliderPosition(viewer.getScale(), bounds)
    range.value = String(t)
    updateAria()
  }

  const offScale = viewer.on('scaleChanged', () => {
    if (pointerDragging) return
    sync()
  })

  range.addEventListener('pointerdown', () => {
    pointerDragging = true
  })
  range.addEventListener('pointerup', () => {
    pointerDragging = false
    sync()
  })
  range.addEventListener('pointercancel', () => {
    pointerDragging = false
    sync()
  })

  range.addEventListener('input', () => {
    const bounds = viewer.getScaleBounds()
    const λ = sliderPositionToScale(Number(range.value), bounds)
    void viewer.setScale(λ, { animate: false })
    updateAria()
  })

  zoomIn.addEventListener('click', () => {
    const λ = viewer.getScale() * ZOOM_STEP
    void viewer.setScale(λ, { animate: true })
  })

  zoomOut.addEventListener('click', () => {
    const λ = viewer.getScale() / ZOOM_STEP
    void viewer.setScale(λ, { animate: true })
  })

  reset.addEventListener('click', () => {
    void viewer.resetScale({ animate: true })
  })

  sync()

  return {
    destroy() {
      offScale()
      root.remove()
    },
    sync,
  }
}