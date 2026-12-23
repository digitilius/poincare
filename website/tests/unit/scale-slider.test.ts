import { describe, expect, it } from 'vitest'
import {
  scaleToSliderPosition,
  sliderPositionToScale,
  SCALE_SLIDER_COLUMN_PX,
} from '../../src/scripts/scale-slider'
import type { PoincareScaleBounds } from '@digitilius/poincare'

const bounds: PoincareScaleBounds = { min: 0.01, max: 0.2, initial: 0.05 }

describe('scale-slider log mapping', () => {
  it('exports slider column width constant', () => {
    expect(SCALE_SLIDER_COLUMN_PX).toBe(48)
  })

  it('round-trips scale through slider position', () => {
    for (const λ of [0.01, 0.02, 0.05, 0.1, 0.2]) {
      const t = scaleToSliderPosition(λ, bounds)
      const back = sliderPositionToScale(t, bounds)
      expect(back).toBeCloseTo(λ, 10)
    }
  })

  it('clamps slider position to bounds', () => {
    expect(sliderPositionToScale(-1, bounds)).toBeCloseTo(bounds.min, 10)
    expect(sliderPositionToScale(2, bounds)).toBeCloseTo(bounds.max, 10)
    expect(scaleToSliderPosition(0.005, bounds)).toBe(0)
    expect(scaleToSliderPosition(0.5, bounds)).toBe(1)
  })
})