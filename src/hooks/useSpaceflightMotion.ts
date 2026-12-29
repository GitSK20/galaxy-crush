import { useEffect, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { SharedValue, useSharedValue } from 'react-native-reanimated';
import { SectorMotionConfig } from '../data/sectors';

export interface OptionalSensorSubscription {
  remove: () => void;
}

export interface AccelerometerAdapter {
  isAvailableAsync: () => Promise<boolean>;
  setUpdateInterval?: (ms: number) => void;
  addListener: (cb: (data: { x: number; y: number; z: number }) => void) => OptionalSensorSubscription;
}

let registeredAdapter: AccelerometerAdapter | null = null;

/**
 * Optional runtime registration hook for expo-sensors' Accelerometer.
 * Keeps Metro bundling error-free when expo-sensors is not installed;
 * when unregistered or unavailable, the controller seamlessly runs its
 * gentle damped auto-orbit fallback.
 */
export function registerAccelerometerAdapter(adapter: AccelerometerAdapter | null): void {
  registeredAdapter = adapter;
}

export interface SpaceflightMotionState {
  /** Damped normalized tilt input in [-1, 1] (UI-thread shared values) */
  tiltX: SharedValue<number>;
  tiltY: SharedValue<number>;
  /** True only when view is active, app is foregrounded, and Reduced Motion is off */
  running: boolean;
  /** True when live hardware accelerometer data is actively driving tilt */
  usingSensor: boolean;
}

/**
 * Shared parameterized spaceflight motion controller used across Sectors 1/2/3.
 * - Uses damped lerp (~0.06–0.08) for a heavy spacecraft feel.
 * - Consumes live accelerometer tilt when registered & available.
 * - Smoothly falls back to gentle Lissajous auto-orbit when unavailable or phone sits flat.
 * - Immediately pauses listeners & loops when modals open, puzzle pauses, or app backgrounds.
 * - Strictly zeroes displacement under Reduced Motion.
 */
export function useSpaceflightMotion(
  motion: SectorMotionConfig,
  active: boolean,
  reducedMotion: boolean
): SpaceflightMotionState {
  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const [usingSensor, setUsingSensor] = useState(false);

  useEffect(() => {
    const onChange = (next: AppStateStatus) => {
      setAppActive(next === 'active');
    };
    const sub = AppState.addEventListener('change', onChange);
    return () => sub.remove();
  }, []);

  const running = active && appActive && !reducedMotion;

  useEffect(() => {
    if (!running) {
      tiltX.value = 0;
      tiltY.value = 0;
      setUsingSensor(false);
      return;
    }

    const damping = Math.max(0.03, Math.min(0.25, motion.damping));
    let targetX = 0;
    let targetY = 0;
    let lastSensorMoveMs = 0;
    let sensorAlive = false;
    let disposed = false;
    let sub: OptionalSensorSubscription | null = null;
    let rafId = 0;
    const startMs = Date.now();

    const accel = registeredAdapter;
    if (accel) {
      accel
        .isAvailableAsync()
        .then((ok) => {
          if (disposed || !ok) return;
          accel.setUpdateInterval?.(32);
          sub = accel.addListener((data) => {
            const clampedX = Math.max(-1, Math.min(1, data.x * 1.45));
            const clampedY = Math.max(-1, Math.min(1, (data.y + 0.35) * 1.35));
            if (Math.abs(clampedX - targetX) > 0.035 || Math.abs(clampedY - targetY) > 0.035) {
              lastSensorMoveMs = Date.now();
            }
            targetX = clampedX;
            targetY = clampedY;
            if (!sensorAlive) {
              sensorAlive = true;
              setUsingSensor(true);
            }
          });
        })
        .catch(() => {
          // Gracefully remain on auto-orbit fallback
        });
    }

    const step = () => {
      if (disposed) return;
      const now = Date.now();
      const t = (now - startMs) / 1000;

      // Gentle auto-orbit fallback whenever sensor is absent or phone rests flat > 1.8s
      const phoneFlat = !sensorAlive || now - lastSensorMoveMs > 1800;
      const desiredX = phoneFlat ? Math.sin(t * 0.42) * 0.72 : targetX;
      const desiredY = phoneFlat ? Math.cos(t * 0.31) * 0.52 : targetY;

      tiltX.value = tiltX.value + (desiredX - tiltX.value) * damping;
      tiltY.value = tiltY.value + (desiredY - tiltY.value) * damping;
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      sub?.remove();
      setUsingSensor(false);
    };
  }, [running, motion.damping, tiltX, tiltY]);

  return { tiltX, tiltY, running, usingSensor };
}
