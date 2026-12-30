import { Skia } from '@shopify/react-native-skia';
import { SectorModuleConfig } from '../../data/sectors';

export const HUB_IMG_W = 1125;
export const HUB_IMG_H = 2000;
export const HUB_IMG_ASPECT = HUB_IMG_W / HUB_IMG_H; // 9:16 = 0.5625

export interface ContainTransform {
  drawW: number;
  drawH: number;
  offsetX: number;
  offsetY: number;
}

/**
 * Fits a 9:16 hub artwork inside any screen aspect ratio without cropping.
 */
export function buildContainTransform(viewW: number, viewH: number): ContainTransform {
  const viewAspect = viewW / Math.max(1, viewH);
  let drawW = viewW;
  let drawH = viewH;
  if (viewAspect > HUB_IMG_ASPECT) {
    drawH = viewH;
    drawW = viewH * HUB_IMG_ASPECT;
  } else {
    drawW = viewW;
    drawH = viewW / HUB_IMG_ASPECT;
  }
  return {
    drawW,
    drawH,
    offsetX: (viewW - drawW) / 2,
    offsetY: (viewH - drawH) / 2,
  };
}

/**
 * Standard ray-casting point-in-polygon check in normalized [0..1] coords.
 */
export function pointInPoly(px: number, py: number, poly: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Checks whether a normalized point falls inside a module's mask_rects (preferred
 * when present, supports multi-rect modules like Solar Galaxy's habitat_array)
 * or falls back to its mask_polygon.
 */
export function isPointInModule(px: number, py: number, mod: SectorModuleConfig): boolean {
  if (mod.mask_rects && mod.mask_rects.length > 0) {
    return mod.mask_rects.some(([x1, y1, x2, y2]) => px >= x1 && px <= x2 && py >= y1 && py <= y2);
  }
  return pointInPoly(px, py, mod.mask_polygon);
}

/**
 * Builds screen-space Skia clip paths for all modules in a sector.
 * Supports compound multi-rectangle paths via mask_rects as well as polygons.
 */
export function buildModulePaths(
  modules: SectorModuleConfig[],
  drawW: number,
  drawH: number,
  offsetX: number,
  offsetY: number
): Record<string, ReturnType<typeof Skia.Path.MakeFromSVGString>> {
  const out: Record<string, ReturnType<typeof Skia.Path.MakeFromSVGString>> = {};
  for (const m of modules) {
    if (m.mask_rects && m.mask_rects.length > 0) {
      const cmds = m.mask_rects.map(([x1, y1, x2, y2]) => {
        const sx1 = (offsetX + x1 * drawW).toFixed(2);
        const sy1 = (offsetY + y1 * drawH).toFixed(2);
        const sx2 = (offsetX + x2 * drawW).toFixed(2);
        const sy2 = (offsetY + y2 * drawH).toFixed(2);
        return `M ${sx1} ${sy1} L ${sx2} ${sy1} L ${sx2} ${sy2} L ${sx1} ${sy2} Z`;
      });
      out[m.id] = Skia.Path.MakeFromSVGString(cmds.join(' '));
      continue;
    }
    const cmds = m.mask_polygon.map(([nx, ny], idx) => {
      const sx = (offsetX + nx * drawW).toFixed(2);
      const sy = (offsetY + ny * drawH).toFixed(2);
      return `${idx === 0 ? 'M' : 'L'} ${sx} ${sy}`;
    });
    cmds.push('Z');
    out[m.id] = Skia.Path.MakeFromSVGString(cmds.join(' '));
  }
  return out;
}
