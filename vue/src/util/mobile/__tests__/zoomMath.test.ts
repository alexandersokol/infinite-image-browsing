import { describe, it, expect } from 'vitest'
import { IDENTITY, clampZoom, containedSize, panBy, pinchZoom, toggleDoubleTapZoom } from '../zoomMath'

const viewport = { w: 400, h: 800 }
const content = { w: 400, h: 300 } // landscape image fitted into a portrait viewport

describe('zoomMath', () => {
  it('fits a landscape image by width', () => {
    expect(containedSize({ w: 1600, h: 1200 }, viewport)).toEqual({ w: 400, h: 300 })
  })
  it('falls back to the viewport when the natural size is unknown', () => {
    expect(containedSize({ w: 0, h: 0 }, viewport)).toEqual(viewport)
  })
  it('clamps scale and forbids panning at 1x', () => {
    expect(clampZoom({ scale: 0.5, x: 50, y: 50 }, viewport, content)).toEqual({ scale: 1, x: 0, y: 0 })
    expect(clampZoom({ scale: 9, x: 0, y: 0 }, viewport, content).scale).toBe(5)
  })
  it('double tap zooms 2.5x around the tap point, then resets', () => {
    const z = toggleDoubleTapZoom(IDENTITY, { x: 100, y: 0 }, viewport, content)
    expect(z).toEqual({ scale: 2.5, x: -150, y: 0 })
    expect(toggleDoubleTapZoom(z, { x: 0, y: 0 }, viewport, content)).toEqual(IDENTITY)
  })
  it('pinch keeps the point under the fingers fixed', () => {
    const z = pinchZoom(IDENTITY, 2, { x: 0, y: 0 }, { x: 0, y: 0 }, viewport, content)
    expect(z).toEqual({ scale: 2, x: 0, y: 0 })
    const z2 = pinchZoom(IDENTITY, 2, { x: 50, y: 0 }, { x: 50, y: 0 }, viewport, content)
    expect(z2).toEqual({ scale: 2, x: -50, y: 0 })
  })
  it('pan is clamped to the image bounds', () => {
    const z = panBy({ scale: 2, x: 0, y: 0 }, 1000, 1000, viewport, content)
    // content 800x600 at 2x: maxX = (800-400)/2 = 200, maxY = max(0,(600-800)/2) = 0
    expect(z).toEqual({ scale: 2, x: 200, y: 0 })
  })
})
