import React, { useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus, StyleSheet, useWindowDimensions } from 'react-native';
import { BlurMask, Canvas, Circle } from '@shopify/react-native-skia';

interface Props {
  active: boolean;
  reducedMotion: boolean;
  pulseKey: number;
}

interface DustSeed {
  id: number;
  angle: number;
  phase: number;
  speed: number;
  size: number;
  alpha: number;
}

const DUST_SEEDS: DustSeed[] = (() => {
  const out: DustSeed[] = [];
  let s = 7717;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < 24; i++) {
    out.push({
      id: i,
      angle: (Math.PI * 2 * i) / 24 + rand() * 0.25,
      phase: rand(),
      speed: 0.045 + rand() * 0.045,
      size: 1.6 + (i % 3) * 0.9,
      alpha: 0.06 + rand() * 0.05,
    });
  }
  return out;
})();

/**
 * Ambient inward-spiraling dust + Gravity Pulse ripple rendered strictly behind
 * the locked 8x8 board on Sector 2 (Event Horizon) levels.
 * Briefly accelerates dust inward (~160 ms) and emits a warm amber UV glow on
 * cascade combos (>=2) or Gravitational Lens clears.
 */
export function GravityPulseBackdrop({ active, reducedMotion, pulseKey }: Props) {
  const { width: W, height: H } = useWindowDimensions();
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const [clock, setClock] = useState(0);
  const [pulseProg, setPulseProg] = useState(1); // 0..1 ripple & inward surge
  const lastPulseRef = useRef(pulseKey);
  const extraPhaseRef = useRef(0);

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
      if (now - last >= 55) {
        last = now;
        setClock((Date.now() - startMs) / 1000);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [running]);

  useEffect(() => {
    if (pulseKey === lastPulseRef.current) return;
    lastPulseRef.current = pulseKey;
    if (!running) return;

    // Brief ~160 ms inward surge + gentle amber UV ripple behind the board
    extraPhaseRef.current += 0.075;
    setPulseProg(0);
    const start = Date.now();
    let raf = 0;
    const step = () => {
      const p = Math.min(1, (Date.now() - start) / 180);
      setPulseProg(p);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [pulseKey, running]);

  if (!running) return null;

  const cx = W * 0.5;
  const cy = H * 0.5;
  const maxR = Math.hypot(W, H) * 0.58;
  const minR = W * 0.08;
  const rippling = pulseProg < 0.99;

  return (
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      {DUST_SEEDS.map((d) => {
        const cycle = (d.phase + clock * d.speed + extraPhaseRef.current) % 1;
        const rNorm = 1 - Math.pow(cycle, 0.85);
        const r = minR + rNorm * (maxR - minR);
        const a = d.angle + cycle * 1.6;
        const fade = Math.sin(cycle * Math.PI);
        return (
          <Circle
            key={`gd_${d.id}`}
            cx={cx + Math.cos(a) * r}
            cy={cy + Math.sin(a) * r}
            r={d.size}
            color="#F5B84B"
            opacity={d.alpha * fade * (rippling ? 2.1 : 1.1)}
          />
        );
      })}

      {rippling && (
        <>
          <Circle
            cx={cx}
            cy={cy}
            r={W * (0.28 + (1 - Math.pow(1 - pulseProg, 3)) * 0.42)}
            color="rgba(245, 184, 75, 0.16)"
            opacity={Math.max(0, 1 - pulseProg)}
          >
            <BlurMask blur={28} style="normal" />
          </Circle>
          <Circle
            cx={cx}
            cy={cy}
            r={W * (0.34 + (1 - Math.pow(1 - pulseProg, 3)) * 0.36)}
            style="stroke"
            strokeWidth={Math.max(1.5, 5 * (1 - pulseProg))}
            color="#F5C968"
            opacity={Math.max(0, (1 - pulseProg) * 0.48)}
          />
        </>
      )}
    </Canvas>
  );
}
