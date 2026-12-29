import { GameObjectId, HazardType, Tile } from '../../types/game';

export type BlastStyle =
  | 'spiral'
  | 'implosion'
  | 'pulsar_jet'
  | 'ring_shatter'
  | 'nebula_bloom'
  | 'solar_flare'
  | 'emp_pulse'
  | 'nova_burst'
  | 'hazard_shatter';

export interface BlastSpec {
  style: BlastStyle;
  primary: string;
  secondary: string;
  flash: string;
}

export interface BlastParticle {
  x: number;
  y: number;
  r: number;
  color: string;
  alpha: number;
}

export interface BlastRing {
  cx: number;
  cy: number;
  r: number;
  strokeWidth: number;
  color: string;
  alpha: number;
  tiltRad?: number;
  squashY?: number;
  filled?: boolean;
  blur?: number;
}

export interface BlastBeam {
  cx: number;
  cy: number;
  length: number;
  thickness: number;
  angleRad: number;
  color: string;
  alpha: number;
}

export interface BlastDrawBatch {
  particles: BlastParticle[];
  rings: BlastRing[];
  beams: BlastBeam[];
}

const OBJECT_BLAST_SPECS: Record<GameObjectId, BlastSpec> = {
  spiral_galaxy: {
    style: 'spiral',
    primary: '#B57CFF',
    secondary: '#6CE4FF',
    flash: '#E8D6FF',
  },
  purple_galaxy: {
    style: 'spiral',
    primary: '#C76CFF',
    secondary: '#FF8CE5',
    flash: '#F2DAFF',
  },
  black_hole: {
    style: 'implosion',
    primary: '#C084FC',
    secondary: '#FFD06A',
    flash: '#E9D5FF',
  },
  pulsar: {
    style: 'pulsar_jet',
    primary: '#4CE4FF',
    secondary: '#FFFFFF',
    flash: '#CCF6FF',
  },
  ringed_gas_giant: {
    style: 'ring_shatter',
    primary: '#FFC85C',
    secondary: '#FFF0C2',
    flash: '#FFF0CE',
  },
  blue_planet: {
    style: 'ring_shatter',
    primary: '#3AD4F5',
    secondary: '#FFE4A3',
    flash: '#CCF8FF',
  },
  planetary_nebula: {
    style: 'nebula_bloom',
    primary: '#FF5CB8',
    secondary: '#3CD8FF',
    flash: '#FFD6EA',
  },
  red_planet: {
    style: 'nebula_bloom',
    primary: '#FF5B7A',
    secondary: '#FFAA6C',
    flash: '#FFD4DC',
  },
  golden_star: {
    style: 'solar_flare',
    primary: '#FFD54A',
    secondary: '#FFFFFF',
    flash: '#FFF5C4',
  },
  green_moon: {
    style: 'emp_pulse',
    primary: '#38F5A8',
    secondary: '#6CE4FF',
    flash: '#CEFFE9',
  },
  orange_solar: {
    style: 'nova_burst',
    primary: '#FF8A2B',
    secondary: '#FFF078',
    flash: '#FFE3BF',
  },
};

const BLACK_HOLE_SPECIAL_SPEC: BlastSpec = {
  style: 'implosion',
  primary: '#C084FC',
  secondary: '#67E8F9',
  flash: '#F3D9FF',
};

const ROCK_HAZARD_SPEC: BlastSpec = {
  style: 'hazard_shatter',
  primary: '#94A3B8',
  secondary: '#E2E8F0',
  flash: '#DCE5F0',
};

const ROGUE_HAZARD_SPEC: BlastSpec = {
  style: 'hazard_shatter',
  primary: '#60A5FA',
  secondary: '#BFDBFE',
  flash: '#DBEAFE',
};

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export function getBlastSpec(
  tile: Tile | null | undefined,
  isHazard: boolean,
  hazardType?: HazardType
): BlastSpec {
  if (isHazard) {
    return hazardType === 'rogue_planet' ? ROGUE_HAZARD_SPEC : ROCK_HAZARD_SPEC;
  }
  if (!tile) {
    return OBJECT_BLAST_SPECS.golden_star;
  }
  if (tile.special === 'black_hole') {
    return BLACK_HOLE_SPECIAL_SPEC;
  }
  return OBJECT_BLAST_SPECS[tile.objectId] ?? OBJECT_BLAST_SPECS.golden_star;
}

/** Per-object clear animation curve applied directly to the disappearing tile sprite. */
export function getTileClearTransform(
  style: BlastStyle,
  progress: number
): { scale: number; opacity: number; extraRot: number } {
  const p = Math.max(0, Math.min(1, progress));

  switch (style) {
    case 'implosion': {
      // Sucks inward immediately with rapid spin before snapping out
      const shrink = Math.max(0.03, 1 - p * p);
      return {
        scale: shrink,
        opacity: Math.max(0, 1 - Math.pow(p, 1.4)),
        extraRot: p * p * 5.6,
      };
    }
    case 'spiral': {
      const scale = p < 0.22 ? 1 + (p / 0.22) * 0.22 : Math.max(0.04, 1.22 * (1 - ((p - 0.22) / 0.78) ** 1.5));
      return {
        scale,
        opacity: Math.max(0, 1 - Math.max(0, (p - 0.22) / 0.78)),
        extraRot: p * p * 4.8,
      };
    }
    case 'nebula_bloom': {
      return {
        scale: 1 + easeOutCubic(p) * 0.56,
        opacity: Math.max(0, 1 - Math.pow(p, 1.2)),
        extraRot: p * 0.4,
      };
    }
    case 'solar_flare': {
      const scale = p < 0.28 ? 1 + (p / 0.28) * 0.34 : Math.max(0.06, 1.34 * (1 - ((p - 0.28) / 0.72) ** 2));
      return {
        scale,
        opacity: Math.max(0, 1 - Math.max(0, (p - 0.3) / 0.7)),
        extraRot: p * 1.1,
      };
    }
    case 'nova_burst': {
      const scale = p < 0.3 ? 1 + (p / 0.3) * 0.42 : Math.max(0.06, 1.42 * (1 - ((p - 0.3) / 0.7) ** 2));
      return {
        scale,
        opacity: Math.max(0, 1 - Math.max(0, (p - 0.28) / 0.72)),
        extraRot: 0,
      };
    }
    case 'pulsar_jet': {
      const scale = p < 0.18 ? 1 + (p / 0.18) * 0.28 : Math.max(0.05, 1.28 * (1 - ((p - 0.18) / 0.82) ** 1.4));
      return {
        scale,
        opacity: Math.max(0, 1 - Math.max(0, (p - 0.18) / 0.82)),
        extraRot: 0,
      };
    }
    case 'ring_shatter':
    case 'emp_pulse':
    case 'hazard_shatter':
    default: {
      if (p < 0.28) {
        return { scale: 1 + (p / 0.28) * 0.26, opacity: 1, extraRot: 0 };
      }
      const q = (p - 0.28) / 0.72;
      return {
        scale: Math.max(0.05, 1.26 * (1 - q * q)),
        opacity: Math.max(0, 1 - q),
        extraRot: style === 'hazard_shatter' ? p * 0.65 : 0,
      };
    }
  }
}

/** Appends vivid, unmistakable object-specific Skia particles, shock rings, and relativistic beams. */
export function appendCellBlastFx(
  out: BlastDrawBatch,
  spec: BlastSpec,
  cx: number,
  cy: number,
  row: number,
  col: number,
  cellSize: number,
  progress: number
): void {
  const p = Math.max(0, Math.min(1, progress));
  const eased = easeOutCubic(p);
  const fade = Math.max(0, 1 - p * 0.98);
  const seed = ((row * 11 + col * 7) % 12) * 0.26;

  // Brief bright core ignition flash so every blast pops unmistakably on dark slate
  if (p < 0.42) {
    const f = 1 - p / 0.42;
    out.rings.push({
      cx,
      cy,
      r: cellSize * (0.18 + eased * 0.34),
      strokeWidth: 0,
      color: spec.flash,
      alpha: f * 0.55,
      filled: true,
    });
  }

  switch (spec.style) {
    case 'spiral': {
      // Bold violet/cyan galaxy vortex rings + 10 spiraling star-arm orbs
      out.rings.push({
        cx,
        cy,
        r: cellSize * (0.2 + eased * 0.85),
        strokeWidth: Math.max(1.5, 4.5 * fade),
        color: spec.primary,
        alpha: fade * 0.85,
      });
      out.rings.push({
        cx,
        cy,
        r: cellSize * (0.14 + eased * 0.56),
        strokeWidth: Math.max(1.2, 2.8 * fade),
        color: spec.secondary,
        alpha: fade * 0.9,
      });
      for (let i = 0; i < 10; i++) {
        const arm = (Math.PI * 2 * i) / 10 + seed;
        const swirlAngle = arm + eased * 2.8;
        const dist = cellSize * (0.14 + eased * (0.82 + (i % 2) * 0.2));
        out.particles.push({
          x: cx + Math.cos(swirlAngle) * dist,
          y: cy + Math.sin(swirlAngle) * dist,
          r: Math.max(1.8, cellSize * (i % 2 === 0 ? 0.095 : 0.062) * (1 - p * 0.5)),
          color: i % 3 === 0 ? '#FFFFFF' : i % 2 === 0 ? spec.primary : spec.secondary,
          alpha: fade,
        });
      }
      break;
    }

    case 'implosion': {
      // Thick collapsing accretion ring (0 -> 0.48), then explosive Hawking ring + sparks (0.48 -> 1)
      if (p < 0.48) {
        const q = p / 0.48;
        out.rings.push({
          cx,
          cy,
          r: Math.max(3, cellSize * (0.86 - q * 0.74)),
          strokeWidth: 5.5 - q * 1.5,
          color: spec.primary,
          alpha: 0.78 + q * 0.22,
        });
        out.rings.push({
          cx,
          cy,
          r: Math.max(2, cellSize * (0.62 - q * 0.52)),
          strokeWidth: 3.0,
          color: spec.secondary,
          alpha: 0.9,
        });
        for (let i = 0; i < 8; i++) {
          const a = (Math.PI * 2 * i) / 8 + seed;
          const dist = cellSize * (0.82 * (1 - q * 0.88));
          out.particles.push({
            x: cx + Math.cos(a + q * 1.8) * dist,
            y: cy + Math.sin(a + q * 1.8) * dist,
            r: Math.max(2.0, cellSize * 0.08),
            color: i % 2 === 0 ? spec.secondary : spec.primary,
            alpha: 0.95,
          });
        }
      } else {
        const q = (p - 0.48) / 0.52;
        const qEase = easeOutCubic(q);
        out.rings.push({
          cx,
          cy,
          r: cellSize * (0.1 + qEase * 1.15),
          strokeWidth: Math.max(1.5, 6.2 * (1 - q)),
          color: spec.secondary,
          alpha: Math.max(0, 1 - q),
        });
        out.rings.push({
          cx,
          cy,
          r: cellSize * (0.08 + qEase * 0.72),
          strokeWidth: Math.max(1.2, 3.6 * (1 - q)),
          color: spec.primary,
          alpha: Math.max(0, 1 - q),
        });
        out.rings.push({
          cx,
          cy,
          r: cellSize * (0.14 + qEase * 0.45),
          strokeWidth: 0,
          color: '#FFFFFF',
          alpha: Math.max(0, (1 - q) * 0.75),
          filled: true,
        });
        for (let i = 0; i < 8; i++) {
          const a = (Math.PI * 2 * i) / 8 + seed;
          const dist = cellSize * (0.15 + qEase * 0.95);
          out.particles.push({
            x: cx + Math.cos(a) * dist,
            y: cy + Math.sin(a) * dist,
            r: Math.max(1.6, cellSize * 0.075 * (1 - q * 0.5)),
            color: i % 2 === 0 ? '#FFFFFF' : spec.secondary,
            alpha: Math.max(0, 1 - q),
          });
        }
      }
      break;
    }

    case 'pulsar_jet': {
      // Bold blazing cyan + white bipolar relativistic laser jets crossing neighboring tiles
      const jetAngle = seed * 0.6 - 0.65;
      const beamLen = cellSize * (0.65 + eased * 2.5);
      const beamThick = Math.max(3.5, cellSize * 0.28 * fade);
      out.beams.push({
        cx,
        cy,
        length: beamLen * 1.04,
        thickness: beamThick * 1.4,
        angleRad: jetAngle,
        color: spec.primary,
        alpha: fade * 0.42,
      });
      out.beams.push({
        cx,
        cy,
        length: beamLen,
        thickness: beamThick,
        angleRad: jetAngle,
        color: spec.primary,
        alpha: fade * 0.95,
      });
      out.beams.push({
        cx,
        cy,
        length: beamLen * 0.94,
        thickness: Math.max(1.8, beamThick * 0.42),
        angleRad: jetAngle,
        color: '#FFFFFF',
        alpha: fade,
      });
      // Perpendicular secondary pulse ring
      out.rings.push({
        cx,
        cy,
        r: cellSize * (0.16 + eased * 0.68),
        strokeWidth: Math.max(1.2, 3.0 * fade),
        color: spec.primary,
        alpha: fade * 0.8,
      });
      for (let i = 0; i < 6; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        const dist = cellSize * (0.28 + eased * (0.65 + (i % 3) * 0.32));
        out.particles.push({
          x: cx + Math.cos(jetAngle) * dist * side,
          y: cy + Math.sin(jetAngle) * dist * side,
          r: Math.max(1.8, cellSize * 0.075 * (1 - p * 0.45)),
          color: i > 2 ? '#FFFFFF' : spec.primary,
          alpha: fade,
        });
      }
      break;
    }

    case 'ring_shatter': {
      // Bold tilted Saturn-like expanding ring + secondary echo ring + dust shards
      const tilt = -0.42;
      out.rings.push({
        cx,
        cy,
        r: cellSize * (0.32 + eased * 0.88),
        strokeWidth: Math.max(1.8, 5.2 * fade),
        color: spec.primary,
        alpha: fade * 0.95,
        tiltRad: tilt,
        squashY: 0.38,
      });
      out.rings.push({
        cx,
        cy,
        r: cellSize * (0.22 + eased * 0.62),
        strokeWidth: Math.max(1.2, 2.8 * fade),
        color: spec.secondary,
        alpha: fade * 0.85,
        tiltRad: tilt,
        squashY: 0.38,
      });
      for (let i = 0; i < 10; i++) {
        const a = (Math.PI * 2 * i) / 10 + seed * 0.4;
        const rx = Math.cos(a) * cellSize * (0.3 + eased * 0.82);
        const ry = Math.sin(a) * cellSize * (0.16 + eased * 0.36);
        const tx = rx * Math.cos(tilt) - ry * Math.sin(tilt);
        const ty = rx * Math.sin(tilt) + ry * Math.cos(tilt);
        out.particles.push({
          x: cx + tx,
          y: cy + ty,
          r: Math.max(1.8, cellSize * (i % 2 === 0 ? 0.092 : 0.06) * (1 - p * 0.45)),
          color: i % 3 === 0 ? '#FFFFFF' : i % 2 === 0 ? spec.primary : spec.secondary,
          alpha: fade,
        });
      }
      break;
    }

    case 'nebula_bloom': {
      // Vivid expanding dual-tone magenta + cyan ionized gas cloud shells + glowing stardust
      out.rings.push({
        cx,
        cy,
        r: cellSize * (0.26 + eased * 0.78),
        strokeWidth: 0,
        color: spec.primary,
        alpha: fade * 0.58,
        filled: true,
      });
      out.rings.push({
        cx,
        cy,
        r: cellSize * (0.18 + eased * 0.52),
        strokeWidth: 0,
        color: spec.secondary,
        alpha: fade * 0.62,
        filled: true,
      });
      out.rings.push({
        cx,
        cy,
        r: cellSize * (0.28 + eased * 0.88),
        strokeWidth: Math.max(1.5, 4.0 * fade),
        color: spec.primary,
        alpha: fade * 0.85,
      });
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8 + seed;
        const dist = cellSize * (0.2 + eased * (0.64 + (i % 2) * 0.22));
        out.particles.push({
          x: cx + Math.cos(a) * dist,
          y: cy + Math.sin(a) * dist,
          r: Math.max(2.2, cellSize * 0.095 * (1 - p * 0.35)),
          color: i % 3 === 0 ? '#FFFFFF' : i % 2 === 0 ? spec.primary : spec.secondary,
          alpha: fade * 0.95,
        });
      }
      break;
    }

    case 'solar_flare': {
      // Blazing 8-point golden sunburst flare spikes + warm corona shell
      const spikeLen = cellSize * (0.55 + eased * 1.75);
      const spikeThick = Math.max(2.4, cellSize * 0.18 * fade);
      for (let i = 0; i < 4; i++) {
        out.beams.push({
          cx,
          cy,
          length: i % 2 === 0 ? spikeLen : spikeLen * 0.78,
          thickness: i % 2 === 0 ? spikeThick : spikeThick * 0.78,
          angleRad: (Math.PI / 4) * i + seed * 0.2,
          color: i % 2 === 0 ? spec.primary : '#FFFFFF',
          alpha: fade,
        });
      }
      out.rings.push({
        cx,
        cy,
        r: cellSize * (0.24 + eased * 0.62),
        strokeWidth: 0,
        color: spec.primary,
        alpha: fade * 0.52,
        filled: true,
      });
      out.rings.push({
        cx,
        cy,
        r: cellSize * (0.26 + eased * 0.85),
        strokeWidth: Math.max(1.5, 4.2 * fade),
        color: '#FFFFFF',
        alpha: fade * 0.88,
      });
      break;
    }

    case 'emp_pulse': {
      // Bold double staggered electric emerald/cyan shockwave rings + crackling sparks
      out.rings.push({
        cx,
        cy,
        r: cellSize * (0.22 + eased * 0.98),
        strokeWidth: Math.max(1.6, 4.8 * fade),
        color: spec.primary,
        alpha: fade,
      });
      if (p > 0.14) {
        const q = (p - 0.14) / 0.86;
        out.rings.push({
          cx,
          cy,
          r: cellSize * (0.16 + easeOutCubic(q) * 0.72),
          strokeWidth: Math.max(1.4, 3.8 * (1 - q)),
          color: spec.secondary,
          alpha: Math.max(0, 1 - q),
        });
      }
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8 + seed + p * 1.2;
        const dist = cellSize * (0.22 + eased * 0.78);
        out.particles.push({
          x: cx + Math.cos(a) * dist,
          y: cy + Math.sin(a) * dist,
          r: Math.max(1.8, cellSize * 0.08 * (1 - p * 0.45)),
          color: i % 2 === 0 ? '#FFFFFF' : spec.primary,
          alpha: fade,
        });
      }
      break;
    }

    case 'nova_burst': {
      // Fiery expanding shock ring + bright inner flash + 10 blazing ember streaks
      out.rings.push({
        cx,
        cy,
        r: cellSize * (0.24 + eased * 1.05),
        strokeWidth: Math.max(1.8, 5.5 * fade),
        color: spec.primary,
        alpha: fade * 0.96,
      });
      out.rings.push({
        cx,
        cy,
        r: cellSize * (0.16 + eased * 0.56),
        strokeWidth: 0,
        color: spec.secondary,
        alpha: fade * 0.45,
        filled: true,
      });
      for (let i = 0; i < 10; i++) {
        const a = (Math.PI * 2 * i) / 10 + seed;
        const dist = cellSize * (0.18 + eased * (0.85 + (i % 3) * 0.18));
        out.particles.push({
          x: cx + Math.cos(a) * dist,
          y: cy + Math.sin(a) * dist,
          r: Math.max(2.0, cellSize * (i % 2 === 0 ? 0.105 : 0.068) * (1 - p * 0.5)),
          color: i % 3 === 0 ? '#FFFFFF' : i % 2 === 0 ? spec.secondary : spec.primary,
          alpha: fade,
        });
      }
      break;
    }

    case 'hazard_shatter':
    default: {
      // Chunky tumbling rock/slate fragments + impact ring
      out.rings.push({
        cx,
        cy,
        r: cellSize * (0.2 + eased * 0.72),
        strokeWidth: Math.max(1.4, 3.6 * fade),
        color: spec.secondary,
        alpha: fade * 0.75,
      });
      for (let i = 0; i < 9; i++) {
        const a = (Math.PI * 2 * i) / 9 + seed;
        const dist = cellSize * (0.16 + eased * (0.68 + (i % 2) * 0.24));
        const gravityDrop = cellSize * p * p * 0.26;
        out.particles.push({
          x: cx + Math.cos(a) * dist,
          y: cy + Math.sin(a) * dist + gravityDrop,
          r: Math.max(2.2, cellSize * (i % 2 === 0 ? 0.12 : 0.08) * (1 - p * 0.35)),
          color: i % 3 === 0 ? spec.secondary : spec.primary,
          alpha: fade,
        });
      }
      break;
    }
  }
}
