import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Modal, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  BoardGrid,
  BoosterId,
  GameObjectId,
  GridPos,
  MoveResult,
  RootStackParamList,
  TileFallMove,
} from '../../types/game';
import { getLevelById } from '../../data/levels';
import { getGalaxyById } from '../../data/galaxies';
import { GAME_OBJECTS } from '../../data/gameObjects';
import { createInitialBoard } from '../../game/boardGenerator';
import { areAdjacent, executeBooster, executeSwap } from '../../game/gameEngine';
import { findValidMove } from '../../game/matchDetector';
import {
  areAllObjectivesComplete,
  createObjectiveProgress,
  ObjectiveProgress,
  summarizeRemainingObjectives,
  updateObjectiveProgress,
} from '../../game/levelManager';
import { calculateStars } from '../../game/scoringEngine';
import { BOOSTER_COSTS } from '../../services/storageService';
import { CELESTIAL_SPRITES } from '../../data/celestialAssets';
import { audioService } from '../../services/audioService';
import { useProgress } from '../../hooks/useProgress';
import { SpaceBackground } from '../../components/SpaceBackground/SpaceBackground';
import { GravityPulseBackdrop } from '../../components/SpaceBackground/GravityPulseBackdrop';
import { GameHeader } from '../../components/GameHeader/GameHeader';
import { BoardAnimState, FloatingPopup, GameBoard } from '../../components/GameBoard/GameBoard';
import { BoosterButton } from '../../components/BoosterButton/BoosterButton';
import { GlossyButton } from '../../components/ui/GlossyButton';
import { COLORS, RADII } from '../../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Game'>;

function keyOf(r: number, c: number) {
  return `${r},${c}`;
}

export function GameScreen({ navigation, route }: Props) {
  const level = getLevelById(route.params.levelId);
  const galaxy = getGalaxyById(level.galaxyId);
  const { progress, buffs, getBoosterCost, completeLevel, consumeLife, buyBooster, useBooster } = useProgress();

  const initialBoardRef = useRef<BoardGrid | null>(null);
  if (!initialBoardRef.current) {
    initialBoardRef.current = createInitialBoard(level);
  }
  const [board, setBoard] = useState<BoardGrid>(initialBoardRef.current);
  const [anim, setAnim] = useState<BoardAnimState>({ type: 'idle' });
  const [score, setScore] = useState(0);
  const [moves, setMoves] = useState(level.moves + buffs.bonusMoves);
  const [objectives, setObjectives] = useState<ObjectiveProgress[]>(() =>
    createObjectiveProgress(level, initialBoardRef.current!)
  );
  const [selected, setSelected] = useState<GridPos | null>(null);
  const [hint, setHint] = useState<[GridPos, GridPos] | null>(null);
  const [busy, setBusy] = useState(false);
  const [paused, setPaused] = useState(false);
  const [armedBooster, setArmedBooster] = useState<BoosterId | null>(null);
  const [bannerText, setBannerText] = useState<string | null>(null);
  const [popups, setPopups] = useState<FloatingPopup[]>([]);
  const [shake, setShake] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [pulsePhase, setPulsePhase] = useState(0);
  const [gravityPulseKey, setGravityPulseKey] = useState(0);
  const [jetSurgeMul, setJetSurgeMul] = useState(1.0);
  const jetSurgeRafRef = useRef<number | null>(null);

  const triggerJetSurge = useCallback(() => {
    if (progress.settings.reducedMotion) return;
    if (jetSurgeRafRef.current !== null) cancelAnimationFrame(jetSurgeRafRef.current);
    const startMs = Date.now();
    const durationMs = 420;
    setJetSurgeMul(2.5);
    const step = () => {
      if (!mountedRef.current) return;
      const p = Math.min(1, (Date.now() - startMs) / durationMs);
      // Smooth cubic ease-out from 2.5x back to 1.0x over ~0.42s
      const eased = 1 - Math.pow(1 - p, 3);
      setJetSurgeMul(2.5 - 1.5 * eased);
      if (p < 1) {
        jetSurgeRafRef.current = requestAnimationFrame(step);
      } else {
        jetSurgeRafRef.current = null;
        setJetSurgeMul(1.0);
      }
    };
    jetSurgeRafRef.current = requestAnimationFrame(step);
  }, [progress.settings.reducedMotion]);

  const mountedRef = useRef(true);
  const busyRef = useRef(false);
  const pausedRef = useRef(false);
  const prevLevelIdRef = useRef(level.id);
  const bannerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const outcomeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const popupTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const activeRafRef = useRef<number | null>(null);
  const popupIdRef = useRef(1);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (bannerTimer.current) clearTimeout(bannerTimer.current);
      if (idleTimer.current) clearTimeout(idleTimer.current);
      if (outcomeTimer.current) clearTimeout(outcomeTimer.current);
      popupTimersRef.current.forEach((t) => clearTimeout(t));
      popupTimersRef.current.clear();
      if (activeRafRef.current !== null) cancelAnimationFrame(activeRafRef.current);
      if (jetSurgeRafRef.current !== null) cancelAnimationFrame(jetSurgeRafRef.current);
    };
  }, []);

  // Smooth continuous clock (in seconds) for celestial rotations, pulsing halos, and hints
  useEffect(() => {
    let rafId = 0;
    let last = 0;
    const start = Date.now();
    const tick = (now: number) => {
      if (!mountedRef.current) return;
      // Pause idle background ticker while paused or during active swap/clear/fall tweens
      if (!busyRef.current && !pausedRef.current && now - last >= 33) {
        last = now;
        setPulsePhase(((Date.now() - start) / 1000) % 3600);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Re-initialize only when navigating to a different levelId (avoids double-gen on first mount)
  useEffect(() => {
    if (prevLevelIdRef.current === level.id) return;
    prevLevelIdRef.current = level.id;
    const initial = createInitialBoard(level);
    setBoard(initial);
    setAnim({ type: 'idle' });
    setScore(0);
    setMoves(level.moves + buffs.bonusMoves);
    setObjectives(createObjectiveProgress(level, initial));
    setSelected(null);
    setHint(null);
    setArmedBooster(null);
    setBusy(false);
    setPaused(false);
    setPopups([]);
    setShake({ x: 0, y: 0 });
  }, [level.id]);

  // Idle hint after 4 seconds
  useEffect(() => {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    if (busy || paused || armedBooster) return;
    idleTimer.current = setTimeout(() => {
      if (mountedRef.current) setHint(findValidMove(board));
    }, 4000);
    return () => {
      if (idleTimer.current) clearTimeout(idleTimer.current);
    };
  }, [board, busy, paused, armedBooster]);

  const showBanner = useCallback((text: string, ms = 1050) => {
    if (bannerTimer.current) clearTimeout(bannerTimer.current);
    setBannerText(text);
    bannerTimer.current = setTimeout(() => {
      if (mountedRef.current) setBannerText(null);
    }, ms);
  }, []);

  const addPopup = useCallback((text: string, row: number, col: number, color = '#FFE052') => {
    const id = `pop_${popupIdRef.current++}`;
    setPopups((prev) => [...prev.slice(-4), { id, text, row, col, color }]);
    const t = setTimeout(() => {
      popupTimersRef.current.delete(t);
      if (mountedRef.current) setPopups((prev) => prev.filter((p) => p.id !== id));
    }, 760);
    popupTimersRef.current.add(t);
  }, []);

  const runTween = useCallback((durationMs: number, onProgress: (p: number) => void): Promise<void> => {
    return new Promise((resolve) => {
      const start = Date.now();
      const step = () => {
        if (!mountedRef.current) {
          resolve();
          return;
        }
        const elapsed = Date.now() - start;
        const p = Math.min(1, elapsed / durationMs);
        onProgress(p);
        if (p < 1) {
          activeRafRef.current = requestAnimationFrame(step);
        } else {
          activeRafRef.current = null;
          resolve();
        }
      };
      activeRafRef.current = requestAnimationFrame(step);
    });
  }, []);

  const finishOutcome = useCallback(
    (finalScore: number, remainingMoves: number, finalObjectives: ObjectiveProgress[]) => {
      if (!mountedRef.current) return;
      if (areAllObjectivesComplete(finalObjectives)) {
        const moveBonus = remainingMoves * 150;
        const totalFinal = finalScore + moveBonus;
        const stars = calculateStars(totalFinal, level);
        const bonusCoins = stars === 3 ? level.threeStarBonus : 0;
        const { deltaStars, finalCoins } = completeLevel(level.id, stars, totalFinal, level.coinReward, bonusCoins);
        audioService.play('win');
        audioService.hapticSuccess();
        showBanner('VICTORY!', 900);
        if (outcomeTimer.current) clearTimeout(outcomeTimer.current);
        outcomeTimer.current = setTimeout(() => {
          outcomeTimer.current = null;
          if (!mountedRef.current) return;
          navigation.replace('LevelComplete', {
            levelId: level.id,
            score: totalFinal,
            stars,
            deltaStars,
            coinsEarned: finalCoins,
            bonusCoins,
          });
        }, 600);
        return;
      }

      if (remainingMoves <= 0) {
        consumeLife();
        audioService.play('fail');
        audioService.hapticError();
        if (outcomeTimer.current) clearTimeout(outcomeTimer.current);
        outcomeTimer.current = setTimeout(() => {
          outcomeTimer.current = null;
          if (!mountedRef.current) return;
          navigation.replace('LevelFailed', {
            levelId: level.id,
            score: finalScore,
            targetSummary: summarizeRemainingObjectives(finalObjectives),
          });
        }, 550);
        return;
      }

      setBusy(false);
    },
    [level, completeLevel, consumeLife, navigation, showBanner]
  );

  const playCascadeSequence = useCallback(
    async (
      result: MoveResult,
      startingScore: number,
      startingMoves: number,
      startingObjectives: ObjectiveProgress[],
      consumedMove: boolean
    ) => {
      const nextMoves = consumedMove ? Math.max(0, startingMoves - 1) : startingMoves;
      if (consumedMove) setMoves(nextMoves);

      let runningScore = startingScore;
      let runningObj = startingObjectives;

      if (result.comboName) {
        showBanner(result.comboName, 1100);
      }

      for (const ev of result.events) {
        if (!mountedRef.current) return;

        // Show board state right before clearing so the exact matched tiles pop
        if (ev.boardBeforeClear) {
          setBoard(ev.boardBeforeClear);
        }

        // Count matched object types first so we can play the right cosmic match sound
        const stepCounts: Partial<Record<GameObjectId, number>> = {};
        let dominantObject: GameObjectId | null = null;
        let dominantCount = 0;
        if (ev.boardBeforeClear) {
          for (const pos of ev.clearedCells) {
            const t = ev.boardBeforeClear[pos.row]?.[pos.col]?.tile;
            if (t && t.special !== 'black_hole') {
              const nextCnt = (stepCounts[t.objectId] ?? 0) + 1;
              stepCounts[t.objectId] = nextCnt;
              if (nextCnt > dominantCount) {
                dominantCount = nextCnt;
                dominantObject = t.objectId;
              }
            }
          }
        }

        // Play event audio & haptics (escalating cosmic chimes + celestial signature SFX)
        const hasBH = ev.triggeredSpecials.some((s) => s.power === 'black_hole');
        const hasBomb = ev.triggeredSpecials.some((s) => s.power === 'supernova');
        const hasRocket = ev.triggeredSpecials.some(
          (s) => s.power === 'rocket_h' || s.power === 'rocket_v'
        );
        if (hasBH) audioService.play('blackhole');
        else if (hasBomb) audioService.play('bomb');
        else if (hasRocket) audioService.play('rocket');
        else audioService.playMatchSound(dominantObject, ev.comboCount);

        if (ev.brokenIce.length > 0) audioService.play('ice');
        if (ev.brokenAsteroids.length > 0) audioService.play('asteroid');
        audioService.hapticMedium();

        // Update live score (+ Sector 1 Solar Observatory bonus if unlocked!) + objectives per cascade step
        const boostedPts = Math.round(ev.pointsEarned * buffs.scoreMult);
        runningScore += boostedPts;
        runningObj = updateObjectiveProgress(runningObj, {
          score: runningScore,
          clearedCounts: stepCounts,
          iceBroken: ev.brokenIce.length,
          asteroidsBroken: ev.brokenAsteroids.length,
          componentsCollected: ev.collectedComponents.length,
        });
        setScore(runningScore);
        setObjectives(runningObj);

        if (ev.label) showBanner(ev.label, 950);

        // Sector 2 Gravity Pulse surge on cascade combos (>=2) strictly behind the 8x8 grid
        if (level.galaxyId === 'event_horizon' && ev.comboCount >= 2 && !progress.settings.reducedMotion) {
          setGravityPulseKey((k) => k + 1);
        }
        // Sector 3-6 speed surge (1.0x -> 2.5x easing back over ~0.42s) on combos (>=2) or power-up clears
        if (
          (level.galaxyId === 'neutron_drift' ||
            level.galaxyId === 'cryo_ring' ||
            level.galaxyId === 'quantum_rift' ||
            level.galaxyId === 'magma_forge') &&
          (ev.comboCount >= 2 || hasBH || hasBomb || hasRocket) &&
          !progress.settings.reducedMotion
        ) {
          triggerJetSurge();
        }

        // Popup score at match centroid
        if (ev.clearedCells.length > 0) {
          const avgR = ev.clearedCells.reduce((s, p) => s + p.row, 0) / ev.clearedCells.length;
          const avgC = ev.clearedCells.reduce((s, p) => s + p.col, 0) / ev.clearedCells.length;
          addPopup(
            `+${boostedPts}`,
            avgR,
            avgC,
            ev.comboCount >= 2 ? '#FF9CF5' : '#FFE052'
          );
        }

        const clearedSet = new Set<string>(ev.clearedCells.map((p) => keyOf(p.row, p.col)));
        ev.brokenAsteroids.forEach((p) => clearedSet.add(keyOf(p.row, p.col)));
        const brokenIceSet = new Set<string>(ev.brokenIce.map((p) => keyOf(p.row, p.col)));
        const triggeredSpecials = ev.triggeredSpecials.map((sp) => ({
          pos: sp.pos,
          power: sp.power,
          color: GAME_OBJECTS[sp.objectId]?.primaryColor ?? '#3CE8FF',
        }));

        // Screen shake intensity scaled by power
        const shakePower = hasBH ? 7 : hasBomb ? 5.5 : hasRocket ? 4 : ev.comboCount >= 2 ? 3 : 0;

        // Hold clear/blast animation long enough (480ms normal, 620ms specials) for each object's blast FX to read clearly
        await runTween(hasBH || hasBomb ? 620 : hasRocket ? 520 : 480, (p) => {
          if (shakePower > 0) {
            const amp = shakePower * (1 - p);
            setShake({
              x: Math.sin(p * 42) * amp,
              y: Math.cos(p * 37) * amp * 0.7,
            });
          }
          setAnim({
            type: 'clear',
            clearedSet,
            triggeredSpecials,
            brokenIceSet,
            progress: p,
          });
        });
        setShake({ x: 0, y: 0 });

        // Switch to post-gravity board and animate smooth tile falls!
        if (ev.boardAfter) {
          setBoard(ev.boardAfter);
        }
        if (ev.falls && ev.falls.length > 0) {
          const fallsMap = new Map<string, TileFallMove>();
          for (const f of ev.falls) fallsMap.set(f.tileId, f);
          await runTween(235, (p) => {
            setAnim({
              type: 'fall',
              falls: fallsMap,
              progress: p,
            });
          });
        }
      }

      if (!mountedRef.current) return;
      setBoard(result.nextBoard);
      setAnim({ type: 'idle' });
      if (result.shuffled) showBanner('WARP SHUFFLE!', 900);

      // Final exact reconciliation against engine totals
      const reconciledScore = startingScore + result.totalPoints;
      const reconciledObj = updateObjectiveProgress(startingObjectives, {
        score: reconciledScore,
        clearedCounts: result.clearedCounts,
        iceBroken: result.iceBroken,
        asteroidsBroken: result.asteroidsBroken,
        componentsCollected: result.componentsCollected,
      });
      setScore(reconciledScore);
      setObjectives(reconciledObj);

      finishOutcome(reconciledScore, nextMoves, reconciledObj);
    },
    [runTween, showBanner, addPopup, finishOutcome]
  );

  const performSwap = useCallback(
    async (a: GridPos, b: GridPos) => {
      if (busy || paused) return;
      setBusy(true);
      setSelected(null);
      setHint(null);
      audioService.play('swap');

      const result = executeSwap(board, a, b, level);
      if (!result.valid) {
        await runTween(250, (p) => {
          setAnim({ type: 'swap', from: a, to: b, progress: p, invalid: true });
        });
        setAnim({ type: 'idle' });
        audioService.play('invalid');
        audioService.hapticError();
        addPopup('NO MATCH', (a.row + b.row) / 2, (a.col + b.col) / 2, '#FF8FA6');
        setBusy(false);
        return;
      }

      await runTween(130, (p) => {
        setAnim({ type: 'swap', from: a, to: b, progress: p });
      });

      await playCascadeSequence(result, score, moves, objectives, true);
    },
    [busy, paused, board, level, score, moves, objectives, runTween, playCascadeSequence, addPopup]
  );

  const handleCellPress = useCallback(
    async (pos: GridPos) => {
      if (busy || paused) return;
      setHint(null);

      // Armed booster execution
      if (armedBooster) {
        if (!useBooster(armedBooster)) {
          setArmedBooster(null);
          return;
        }
        setBusy(true);
        audioService.play('booster');
        const res = executeBooster(board, armedBooster, pos, level);
        setArmedBooster(null);
        await playCascadeSequence(res, score, moves, objectives, false);
        return;
      }

      if (board[pos.row][pos.col].asteroidHp > 0) {
        audioService.play('invalid');
        audioService.hapticError();
        return;
      }

      if (!selected) {
        setSelected(pos);
        audioService.play('button');
        audioService.hapticLight();
        return;
      }

      if (selected.row === pos.row && selected.col === pos.col) {
        setSelected(null);
        return;
      }

      if (areAdjacent(selected, pos)) {
        performSwap(selected, pos);
      } else {
        setSelected(pos);
        audioService.play('button');
      }
    },
    [busy, paused, armedBooster, board, selected, level, score, moves, objectives, useBooster, playCascadeSequence, performSwap]
  );

  const handleBoosterPress = async (id: BoosterId) => {
    if (busy || paused) return;
    if (progress.boosters[id] <= 0) {
      const cost = getBoosterCost(id);
      if (progress.coins < cost) {
        Alert.alert('Not Enough Coins', `You need ${cost} coins to buy this booster.`);
        return;
      }
      Alert.alert('Buy Booster?', `Spend ${cost} coins for +1 booster?`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Buy',
          onPress: () => {
            if (buyBooster(id)) audioService.play('star');
          },
        },
      ]);
      return;
    }

    if (id === 'warp_shuffle') {
      if (!useBooster(id)) return;
      setBusy(true);
      audioService.play('booster');
      if (
        level.galaxyId === 'event_horizon' &&
        level.availablePhenomena?.includes('gravitational_lens') &&
        !progress.settings.reducedMotion
      ) {
        setGravityPulseKey((k) => k + 1);
      }
      const res = executeBooster(board, 'warp_shuffle', { row: 0, col: 0 }, level);
      await playCascadeSequence(res, score, moves, objectives, false);
      return;
    }

    setArmedBooster((prev) => (prev === id ? null : id));
    setSelected(null);
    audioService.play('button');
  };

  return (
    <SpaceBackground
      colors={galaxy.bgGradient}
      variant="game"
      mode={
        level.galaxyId === 'event_horizon'
          ? 'orbital_inward'
          : level.galaxyId === 'neutron_drift'
          ? 'diagonal_jet_stream'
          : level.galaxyId === 'cryo_ring'
          ? 'orbital_ice_drift'
          : level.galaxyId === 'quantum_rift'
          ? 'vortex_pull_warp'
          : level.galaxyId === 'magma_forge'
          ? 'upward_ember_surge'
          : 'outward'
      }
      speedMultiplier={
        level.galaxyId === 'neutron_drift' ||
        level.galaxyId === 'cryo_ring' ||
        level.galaxyId === 'quantum_rift' ||
        level.galaxyId === 'magma_forge'
          ? jetSurgeMul
          : 1.0
      }
      surgeActive={
        (level.galaxyId === 'neutron_drift' ||
          level.galaxyId === 'cryo_ring' ||
          level.galaxyId === 'quantum_rift' ||
          level.galaxyId === 'magma_forge') &&
        jetSurgeMul > 1.05
      }
      tintPrimary={
        level.galaxyId === 'event_horizon'
          ? '#9CE8FF'
          : level.galaxyId === 'neutron_drift'
          ? '#7CE0FF'
          : level.galaxyId === 'cryo_ring'
          ? '#DDF6FF'
          : level.galaxyId === 'quantum_rift'
          ? '#8BE9FF'
          : level.galaxyId === 'magma_forge'
          ? '#FF9A3C'
          : '#AEE8FF'
      }
      tintSecondary={
        level.galaxyId === 'event_horizon'
          ? '#F5C468'
          : level.galaxyId === 'cryo_ring'
          ? '#7AD8FF'
          : level.galaxyId === 'quantum_rift'
          ? '#FFD27D'
          : level.galaxyId === 'magma_forge'
          ? '#FFD08A'
          : '#FFE0A3'
      }
      active={!paused}
      reducedMotion={Boolean(progress.settings.reducedMotion)}
    >
      {level.galaxyId === 'event_horizon' && (
        <GravityPulseBackdrop
          active={!paused}
          reducedMotion={Boolean(progress.settings.reducedMotion)}
          pulseKey={gravityPulseKey}
        />
      )}
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <GameHeader
          levelId={level.id}
          sector={level.sector}
          score={score}
          moves={moves}
          objectives={objectives}
          starThresholds={level.starThresholds}
          onPause={() => {
            audioService.play('button');
            setPaused(true);
          }}
          onOpenSettings={() => {
            audioService.play('button');
            navigation.navigate('Settings');
          }}
        />

        <View style={styles.boardWrap}>
          {armedBooster && (
            <View style={styles.armedBanner}>
              <Text style={styles.armedTip}>
                {armedBooster === 'row_rocket'
                  ? level.availablePhenomena?.includes('quasar_jet')
                    ? 'Tap any row to fire Quasar Jet!'
                    : 'Tap any row to launch Rocket!'
                  : level.availablePhenomena?.includes('coronal_mass_ejection')
                  ? 'Tap any cell for 3×3 Coronal Mass Ejection!'
                  : 'Tap any tile to Ion Zap!'}
              </Text>
            </View>
          )}
          <GameBoard
            board={board}
            anim={anim}
            selected={selected}
            hint={hint}
            disabled={busy || paused}
            bannerText={bannerText}
            popups={popups}
            shakeX={shake.x}
            shakeY={shake.y}
            pulsePhase={pulsePhase}
            armedBoosterLabel={armedBooster}
            onCellPress={handleCellPress}
            onSwipeSwap={performSwap}
          />
        </View>

        <View style={styles.boosterDockWrap}>
          <View style={styles.boosterRow}>
            <BoosterButton
              imageSource={
                level.availablePhenomena?.includes('coronal_mass_ejection')
                  ? CELESTIAL_SPRITES.coronal_mass_ejection
                  : CELESTIAL_SPRITES.plasma_ion_thruster
              }
              label={
                level.availablePhenomena?.includes('coronal_mass_ejection')
                  ? 'CME BLAST'
                  : 'ION THRUSTER'
              }
              count={progress.boosters.ion_hammer}
              cost={BOOSTER_COSTS.ion_hammer}
              active={armedBooster === 'ion_hammer'}
              onPress={() => handleBoosterPress('ion_hammer')}
            />
            <BoosterButton
              imageSource={
                level.availablePhenomena?.includes('quasar_jet')
                  ? CELESTIAL_SPRITES.quasar_jet
                  : CELESTIAL_SPRITES.deep_space_probe
              }
              label={
                level.availablePhenomena?.includes('quasar_jet')
                  ? 'QUASAR JET'
                  : 'PROBE BEAM'
              }
              count={progress.boosters.row_rocket}
              cost={BOOSTER_COSTS.row_rocket}
              active={armedBooster === 'row_rocket'}
              onPress={() => handleBoosterPress('row_rocket')}
            />
            <BoosterButton
              imageSource={CELESTIAL_SPRITES.warp_lens}
              label={
                level.availablePhenomena?.includes('gravitational_lens')
                  ? 'GRAV LENS'
                  : 'WARP LENS'
              }
              count={progress.boosters.warp_shuffle}
              cost={BOOSTER_COSTS.warp_shuffle}
              onPress={() => handleBoosterPress('warp_shuffle')}
            />
          </View>

          {/* Compact celebratory progress strip */}
          <View style={styles.telemetryFoot}>
            <Text style={styles.telemetryLabel}>
              {(level.sector ?? 'SOLAR GALAXY').toUpperCase()} ·{' '}
              {Math.min(
                100,
                Math.round(
                  (objectives.reduce((s, o) => s + (o.target > 0 ? Math.min(1, o.current / o.target) : 1), 0) /
                    Math.max(1, objectives.length)) *
                    100
                )
              )}
              %
            </Text>
          </View>
        </View>

        {/* Glossy Pause Modal */}
        <Modal visible={paused} transparent animationType="fade" onRequestClose={() => setPaused(false)}>
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>PAUSED</Text>
              <GlossyButton
                label="RESUME"
                variant="green"
                height={52}
                fontSize={17}
                onPress={() => setPaused(false)}
                style={{ width: '100%' }}
              />
              <GlossyButton
                label="RESTART LEVEL"
                variant="cyan"
                height={48}
                fontSize={15}
                onPress={() => {
                  setPaused(false);
                  navigation.replace('Game', { levelId: level.id });
                }}
                style={{ width: '100%' }}
              />
              <GlossyButton
                label="SETTINGS"
                variant="dark"
                height={48}
                fontSize={15}
                onPress={() => {
                  setPaused(false);
                  navigation.navigate('Settings');
                }}
                style={{ width: '100%' }}
              />
              <GlossyButton
                label="HOME"
                variant="dark"
                height={48}
                fontSize={15}
                onPress={() => {
                  setPaused(false);
                  navigation.navigate('Home');
                }}
                style={{ width: '100%' }}
              />
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </SpaceBackground>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    paddingTop: 6,
    paddingBottom: 10,
    justifyContent: 'space-between',
  },
  boardWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  armedBanner: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(255, 198, 41, 0.24)',
    borderWidth: 1.5,
    borderColor: COLORS.gold,
  },
  armedTip: {
    color: COLORS.gold,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.4,
    textAlign: 'center',
  },
  boosterDockWrap: {
    paddingHorizontal: 14,
    gap: 6,
  },
  boosterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  telemetryFoot: {
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
  },
  telemetryTrack: {
    width: '100%',
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(18, 28, 46, 0.85)',
    borderWidth: 0.5,
    borderColor: 'rgba(130, 166, 206, 0.35)',
    overflow: 'hidden',
  },
  telemetryFill: {
    height: '100%',
    backgroundColor: '#7CE4FF',
  },
  telemetryLabel: {
    color: '#A8BDD8',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 7, 22, 0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 320,
    borderRadius: RADII.xxl,
    padding: 26,
    backgroundColor: 'rgba(22, 30, 78, 0.96)',
    borderWidth: 2.5,
    borderColor: COLORS.panelBorderGold,
    gap: 10,
    alignItems: 'center',
    shadowColor: COLORS.gold,
    shadowOpacity: 0.28,
    shadowRadius: 20,
    elevation: 20,
  },
  modalTitle: {
    color: '#FFE052',
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 2,
    marginBottom: 8,
    textShadowColor: 'rgba(120, 48, 0, 0.8)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
});
