import React, { useEffect, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { BlurMask, Circle, Group } from '@shopify/react-native-skia';
import { ThrusterPoint } from '../../config/spaceflightConfig';

interface Props {
  thrusters: ThrusterPoint[];
  drawW: number;
  drawH: number;
  offsetX: number;
  offsetY: number;
  active: boolean;
  reducedMotion: boolean;
}

/**
 * Renders flickering thruster exhaust glow + tiny trailing spark stream directly
 * inside the station's Skia <Canvas> so exhaust stays locked to banking/drift.
 */
export function ThrusterExhaust({
  thrusters,
  drawW,
  drawH,
  offsetX,
  offsetY,
  active,
  reducedMotion,
}: Props) {
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const [clock, setClock] = useState(0);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s: AppStateStatus) => {
      setAppActive(s === 'active');
    });
    return () => sub.remove();
  }, []);

  const running = active && appActive && !reducedMotion;

  useEffect(() => {
    if (!running) return;
    let rafId = 0;
    let last = 0;
    const startMs = Date.now();
    const tick = (now: number) => {
      if (now - last >= 45) {
        last = now;
        setClock((Date.now() - startMs) / 1000);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [running]);

  if (!running) return null;

  return (
    <Group>
      {thrusters.map((th, idx) => {
        const ax = offsetX + th.nx * drawW;
        const ay = offsetY + th.ny * drawH;
        const rad = (th.angleDeg * Math.PI) / 180;
        const cosA = Math.cos(rad);
        const sinA = Math.sin(rad);
        const flicker = 0.72 + 0.28 * Math.sin(clock * (18 + idx * 5) + idx * 2.1);
        const pulse = 0.88 + 0.16 * Math.sin(clock * 6.5 + idx);
        const baseR = 9 * th.size * pulse;

        return (
          <Group key={`thr_${idx}`}>
            {/* Outer glowing plume halo */}
            <Circle
              cx={ax + cosA * 10 * th.size}
              cy={ay + sinA * 10 * th.size}
              r={baseR * 1.8}
              color={th.color}
              opacity={0.38 * flicker}
            >
              <BlurMask blur={12} style="normal" />
            </Circle>

            {/* Inner hot nozzle core */}
            <Circle
              cx={ax + cosA * 3}
              cy={ay + sinA * 3}
              r={baseR * 0.65}
              color="#FFFFFF"
              opacity={0.88 * flicker}
            />

            {/* 4 trailing spark particles streaming out along exhaust vector */}
            {[0, 1, 2, 3].map((sp) => {
              const cycle = (clock * 1.9 + sp * 0.25 + idx * 0.17) % 1;
              const dist = 6 + cycle * 42 * th.size;
              const wobble = Math.sin(cycle * 9 + sp * 2 + idx) * (2.5 + cycle * 4);
              const sx = ax + cosA * dist - sinA * wobble;
              const sy = ay + sinA * dist + cosA * wobble;
              return (
                <Circle
                  key={`tsp_${idx}_${sp}`}
                  cx={sx}
                  cy={sy}
                  r={Math.max(1.0, (2.6 - cycle * 1.8) * th.size)}
                  color={sp % 2 === 0 ? '#FFFFFF' : th.color}
                  opacity={Math.max(0, (1 - cycle) * 0.85 * flicker)}
                />
              );
            })}
          </Group>
        );
      })}
    </Group>
  );
}
