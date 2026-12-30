import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Canvas, Circle, Line, vec } from '@shopify/react-native-skia';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { LevelConfig, PlayerProgress } from '../../types/game';
import {
  ALL_SECTORS,
  getPreviousSector,
  getSectorPerk,
  isSectorUnlocked,
  SectorConfig,
  SUPPLY_DROP_INTERVAL_MS,
} from '../../data/sectors';
import { LEVELS } from '../../data/levels';
import { CELESTIAL_SPRITES } from '../../data/celestialAssets';
import { SpaceIcon } from '../ui/SpaceIcon';
import { audioService } from '../../services/audioService';
import { COLORS, RADII } from '../../theme';

interface Props {
  visible: boolean;
  initialSectorId: string;
  focusIncomplete?: boolean;
  progress: PlayerProgress;
  onClose: () => void;
  onSelectSector: (sectorId: string) => void;
  onLaunchLevel: (levelId: number, sectorId: string) => void;
  onOpenStarChart: () => void;
}

const COLS = 4;
const ROW_HEIGHT = 86;
const NODE_DIAM = 50;

function sectorLevels(sector: SectorConfig): LevelConfig[] {
  const [start, end] = sector.level_range ?? [1, 20];
  return LEVELS.filter((l) => l.id >= start && l.id <= end).sort((a, b) => a.id - b.id);
}

function sectorThumb(sectorId: string) {
  switch (sectorId) {
    case 'event_horizon':
      return CELESTIAL_SPRITES.black_hole;
    case 'neutron_drift':
      return CELESTIAL_SPRITES.pulsar;
    case 'cryo_ring':
      return require('../../../assets/hub/sector_04/hub_s4_layer2_cryo_bg.jpg');
    case 'quantum_rift':
      return require('../../../assets/hub/sector_05/hub_s5_layer2_wormhole_bg.jpg');
    case 'magma_forge':
      return require('../../../assets/hub/sector_06/hub_s6_layer2_volcano_bg.jpg');
    default:
      return CELESTIAL_SPRITES.ringed_gas_giant;
  }
}

function sectorLabelShort(sector: SectorConfig): string {
  return `S${sector.sector_number}: ${sector.sector_name.toUpperCase()}`;
}

function isLevelUnlocked(lvl: LevelConfig, sector: SectorConfig, unlockedLevel: number): boolean {
  const [start] = sector.level_range ?? [1, 20];
  return lvl.id <= unlockedLevel || lvl.id === start;
}

/** Tiny Skia vector constellation icon for footer CTA */
function ConstellationIcon({ size = 18 }: { size?: number }) {
  const pts = [
    [size * 0.16, size * 0.72],
    [size * 0.42, size * 0.30],
    [size * 0.68, size * 0.62],
    [size * 0.86, size * 0.22],
  ];
  return (
    <Canvas style={{ width: size, height: size }}>
      <Line p1={vec(pts[0][0], pts[0][1])} p2={vec(pts[1][0], pts[1][1])} color="#F2C561" strokeWidth={1.3} />
      <Line p1={vec(pts[1][0], pts[1][1])} p2={vec(pts[2][0], pts[2][1])} color="#7CE0FF" strokeWidth={1.3} />
      <Line p1={vec(pts[2][0], pts[2][1])} p2={vec(pts[3][0], pts[3][1])} color="#F2C561" strokeWidth={1.3} />
      {pts.map(([x, y], i) => (
        <Circle key={i} cx={x} cy={y} r={i % 2 === 0 ? 2.1 : 1.7} color={i % 2 === 0 ? '#FFE49C' : '#FFFFFF'} />
      ))}
    </Canvas>
  );
}

/** Pulsing frontier reticle for the current playable level node */
function FrontierPulseRing({ size, active }: { size: number; active: boolean }) {
  const p = useSharedValue(0);
  useEffect(() => {
    if (!active) {
      p.value = 0;
      return;
    }
    p.value = withRepeat(withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [active, p]);

  const anim = useAnimatedStyle(() => ({
    opacity: 0.48 + p.value * 0.48,
    transform: [{ scale: 1 + p.value * 0.08 }],
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          width: size + 12,
          height: size + 12,
          borderRadius: (size + 12) / 2,
          borderWidth: 2,
          borderColor: '#7CE0FF',
          shadowColor: '#F2C561',
          shadowOpacity: 0.85,
          shadowRadius: 8,
        },
        anim,
      ]}
    />
  );
}

export function SectorsModal({
  visible,
  initialSectorId,
  focusIncomplete = false,
  progress,
  onClose,
  onSelectSector,
  onLaunchLevel,
  onOpenStarChart,
}: Props) {
  const { width: winW } = useWindowDimensions();
  const [selectedSectorId, setSelectedSectorId] = useState(initialSectorId);
  const [selectedLevelId, setSelectedLevelId] = useState<number>(1);
  const [gridWidth, setGridWidth] = useState(Math.max(240, winW - 60));
  const gridScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  // Sync modal tab cleanly whenever modal opens (scrolling to <3★ levels when requested)
  useEffect(() => {
    if (!visible) return;
    setSelectedSectorId(initialSectorId);
    const sec = ALL_SECTORS.find((s) => s.sector_id === initialSectorId) ?? ALL_SECTORS[0];
    const lvls = sectorLevels(sec);
    const targetLvl = focusIncomplete
      ? lvls.find((l) => isLevelUnlocked(l, sec, progress.unlockedLevel) && (progress.completedLevels[l.id]?.stars ?? 0) < 3) ??
        lvls[0]
      : lvls.find((l) => isLevelUnlocked(l, sec, progress.unlockedLevel) && !(progress.completedLevels[l.id]?.stars)) ??
        lvls[0];
    if (targetLvl) {
      setSelectedLevelId(targetLvl.id);
      if (focusIncomplete) {
        const idx = lvls.findIndex((l) => l.id === targetLvl.id);
        const row = Math.max(0, Math.floor(idx / COLS));
        const t = setTimeout(() => {
          gridScrollRef.current?.scrollTo({ y: Math.max(0, row * ROW_HEIGHT - 24), animated: true });
        }, 120);
        return () => clearTimeout(t);
      }
    }
  }, [visible, initialSectorId, focusIncomplete, progress.unlockedLevel, progress.completedLevels]);

  const activeSector = useMemo(
    () => ALL_SECTORS.find((s) => s.sector_id === selectedSectorId) ?? ALL_SECTORS[0],
    [selectedSectorId]
  );

  const levels = useMemo(() => sectorLevels(activeSector), [activeSector]);
  const [rangeStart, rangeEnd] = activeSector.level_range ?? [1, 20];

  const sectorStats = useMemo(() => {
    const out: Record<string, { earned: number; max: number; pct: number; complete: boolean }> = {};
    for (const s of ALL_SECTORS) {
      const lvls = sectorLevels(s);
      const max = lvls.length * 3;
      const earned = lvls.reduce((sum, l) => sum + (progress.completedLevels[l.id]?.stars ?? 0), 0);
      const pct = max > 0 ? Math.min(100, Math.round((earned / max) * 100)) : 0;
      out[s.sector_id] = { earned, max, pct, complete: pct >= 100 };
    }
    return out;
  }, [progress.completedLevels]);

  const activeStats = sectorStats[activeSector.sector_id] ?? { earned: 0, max: 60, pct: 0, complete: false };
  const activeSectorUnlocked = isSectorUnlocked(
    activeSector,
    progress.builtModuleIdsBySector,
    progress.completedLevels
  );
  const prevSectorForLock = getPreviousSector(activeSector.sector_id);
  const activePerk = getSectorPerk(activeSector.sector_id);

  const selectedLevel = useMemo(
    () => levels.find((l) => l.id === selectedLevelId) ?? levels[0],
    [levels, selectedLevelId]
  );

  const selectedEarned = selectedLevel ? progress.completedLevels[selectedLevel.id]?.stars ?? 0 : 0;

  const handleTabPress = (sec: SectorConfig) => {
    audioService.play('button');
    setSelectedSectorId(sec.sector_id);
    if (isSectorUnlocked(sec, progress.builtModuleIdsBySector, progress.completedLevels)) {
      onSelectSector(sec.sector_id);
    }
    const lvls = sectorLevels(sec);
    const frontier =
      lvls.find((l) => isLevelUnlocked(l, sec, progress.unlockedLevel) && !(progress.completedLevels[l.id]?.stars)) ??
      lvls[0];
    if (frontier) setSelectedLevelId(frontier.id);
  };

  // Precompute snake-path node center coordinates for Skia connector lines
  const rows = Math.ceil(levels.length / COLS);
  const canvasH = Math.max(120, rows * ROW_HEIGHT);
  const colWidth = gridWidth / COLS;

  const nodePositions = useMemo(() => {
    return levels.map((lvl, idx) => {
      const row = Math.floor(idx / COLS);
      const colInRow = idx % COLS;
      const col = row % 2 === 0 ? colInRow : COLS - 1 - colInRow;
      return {
        lvl,
        row,
        col,
        cx: col * colWidth + colWidth / 2,
        cy: row * ROW_HEIGHT + ROW_HEIGHT / 2 - 4,
      };
    });
  }, [levels, colWidth]);

  // First unlocked uncompleted level in this sector = current frontier
  const frontierId = useMemo(() => {
    const f = levels.find(
      (l) => isLevelUnlocked(l, activeSector, progress.unlockedLevel) && !(progress.completedLevels[l.id]?.stars)
    );
    return f?.id ?? null;
  }, [levels, activeSector, progress.unlockedLevel, progress.completedLevels]);

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <SafeAreaView style={styles.safeWrap} edges={['top', 'bottom']}>
          <View style={styles.card}>
            {/* Header */}
            <View style={styles.header}>
              <Text style={styles.title}>SECTORS & LEVELS</Text>
              <Pressable
                onPress={() => {
                  audioService.play('button');
                  onClose();
                }}
                hitSlop={10}
                style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.72, transform: [{ scale: 0.94 }] }]}
              >
                <Text style={styles.closeGlyph}>×</Text>
              </Pressable>
            </View>

            {/* Horizontal Scrollable Celestial Thumbnail Sector Tabs */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.tabRow}
            >
              {ALL_SECTORS.map((sec) => {
                const isSelected = sec.sector_id === activeSector.sector_id;
                const st = sectorStats[sec.sector_id] ?? { pct: 0, complete: false };
                const unlockedSec = isSectorUnlocked(
                  sec,
                  progress.builtModuleIdsBySector,
                  progress.completedLevels
                );
                const secBuiltCount = progress.builtModuleIdsBySector[sec.sector_id]?.length ?? 0;
                const secHubDone = secBuiltCount >= sec.modules.length;
                const lastClaim = progress.lastSupplyClaimBySector?.[sec.sector_id] ?? 0;
                const hasSupplyReady =
                  secHubDone && (lastClaim <= 0 || Date.now() - lastClaim >= SUPPLY_DROP_INTERVAL_MS);
                return (
                  <Pressable
                    key={sec.sector_id}
                    onPress={() => handleTabPress(sec)}
                    style={styles.tabOuter}
                  >
                    {isSelected && <View style={styles.activeTopDot} />}
                    <View style={[styles.tabCard, isSelected && styles.tabCardActive, !unlockedSec && { opacity: 0.72 }]}>
                      <Image
                        source={sectorThumb(sec.sector_id)}
                        style={[
                          sec.sector_number >= 4 ? styles.tabArtCover : styles.tabArt,
                          (!isSelected || !unlockedSec) && { opacity: 0.55 },
                        ]}
                        resizeMode={sec.sector_number >= 4 ? 'cover' : 'contain'}
                      />
                      {(!isSelected || !unlockedSec) && (
                        <View style={[StyleSheet.absoluteFill, styles.tabDimScrim]} pointerEvents="none" />
                      )}
                      {!unlockedSec && (
                        <View style={styles.tabLockCorner}>
                          <SpaceIcon name="lock" size={12} />
                        </View>
                      )}
                      {unlockedSec && hasSupplyReady && (
                        <View style={styles.tabSupplyDot}>
                          <SpaceIcon name="coin" size={10} />
                        </View>
                      )}
                      <LinearGradient
                        colors={['rgba(6, 10, 18, 0)', 'rgba(6, 10, 18, 0.90)']}
                        style={styles.tabScrimGrad}
                        pointerEvents="none"
                      />
                      <View style={styles.tabTextWrap}>
                        <Text style={[styles.tabName, isSelected && { color: '#FFE49C' }]} numberOfLines={2}>
                          {sectorLabelShort(sec)}
                        </Text>
                        <View style={styles.tabPctRow}>
                          {st.complete && (
                            <View style={styles.tabCheck}>
                              <SpaceIcon name="check" size={9} />
                            </View>
                          )}
                          <Text style={[styles.tabPct, st.complete && { color: '#F2C561' }]}>
                            {st.pct}%
                          </Text>
                        </View>
                        <View style={styles.tabBarTrack}>
                          <View
                            style={[
                              styles.tabBarFill,
                              { width: `${st.pct}%` },
                              st.complete && { backgroundColor: '#F2C561' },
                            ]}
                          />
                        </View>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Compact Sector Sub-Header + Full-Width Thin Progress Bar */}
            <View style={styles.subHeaderWrap}>
              <View style={styles.subHeaderRow}>
                <View style={styles.subLeft}>
                  <View style={[styles.subDot, !activeSectorUnlocked && { backgroundColor: '#7D90AA' }]} />
                  <Text style={styles.subTitle} numberOfLines={1}>
                    {activeSector.sector_name.toUpperCase()} • {activePerk.label}
                  </Text>
                </View>
                <View style={styles.subRight}>
                  <Text style={styles.subStars}>
                    {activeStats.earned}/{activeStats.max}
                  </Text>
                  <SpaceIcon name="star" size={13} />
                </View>
              </View>
              <View style={styles.sectorProgressTrack}>
                <LinearGradient
                  colors={['#F5C968', '#7CE0FF']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[styles.sectorProgressFill, { width: `${activeStats.pct}%` }]}
                />
              </View>
            </View>

            {/* Warp Gate Lock Banner when previous sector isn't 100% restored */}
            {!activeSectorUnlocked && prevSectorForLock && (
              <View style={styles.warpLockBanner}>
                <SpaceIcon name="lock" size={14} />
                <Text style={styles.warpLockText}>
                  Restore {prevSectorForLock.sector_name} (100%) to unlock this Warp Gate
                </Text>
                <Pressable
                  onPress={() => handleTabPress(prevSectorForLock)}
                  style={styles.warpLockBtn}
                >
                  <Text style={styles.warpLockBtnText}>GO</Text>
                </Pressable>
              </View>
            )}

            {/* Scrollable 4-Column Constellation Node Grid (Snake Path) */}
            <View style={styles.gridPanel}>
              <ScrollView
                ref={gridScrollRef}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingVertical: 8 }}
              >
                <View
                  style={{ height: canvasH, width: '100%', position: 'relative' }}
                  onLayout={(e) => {
                    const w = e.nativeEvent.layout.width;
                    if (w > 40 && Math.abs(w - gridWidth) > 2) setGridWidth(w);
                  }}
                >
                  {/* Skia Constellation Snake Connector Lines */}
                  <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
                    {nodePositions.slice(0, -1).map((from, i) => {
                      const to = nodePositions[i + 1];
                      const completed = (progress.completedLevels[from.lvl.id]?.stars ?? 0) > 0;
                      return (
                        <Line
                          key={`ln_${from.lvl.id}`}
                          p1={vec(from.cx, from.cy)}
                          p2={vec(to.cx, to.cy)}
                          strokeWidth={completed ? 2 : 1.4}
                          color={completed ? 'rgba(242, 197, 97, 0.72)' : 'rgba(116, 146, 182, 0.34)'}
                        />
                      );
                    })}
                  </Canvas>

                  {/* Level Nodes */}
                  {nodePositions.map(({ lvl, cx, cy }) => {
                    const unlocked = activeSectorUnlocked && isLevelUnlocked(lvl, activeSector, progress.unlockedLevel);
                    const earned = progress.completedLevels[lvl.id]?.stars ?? 0;
                    const isFrontier = lvl.id === frontierId;
                    const isSelected = selectedLevel?.id === lvl.id;
                    const isBoss = lvl.id % 10 === 0;
                    const isBonus = !isBoss && lvl.id % 5 === 0;
                    const diam = isBoss ? NODE_DIAM + 8 : NODE_DIAM;

                    return (
                      <View
                        key={lvl.id}
                        style={[
                          styles.nodeWrap,
                          {
                            left: cx - (diam + 16) / 2,
                            top: cy - diam / 2 - 4,
                            width: diam + 16,
                          },
                        ]}
                      >
                        <Pressable
                          disabled={!unlocked}
                          onPress={() => {
                            audioService.play('button');
                            setSelectedLevelId(lvl.id);
                          }}
                          style={({ pressed }) => [
                            styles.nodeCircle,
                            { width: diam, height: diam, borderRadius: diam / 2 },
                            earned > 0 && styles.nodeCompleted,
                            isBonus && unlocked && styles.nodeBonus,
                            isBoss && unlocked && styles.nodeBoss,
                            isFrontier && styles.nodeFrontier,
                            !unlocked && styles.nodeLocked,
                            isSelected && unlocked && styles.nodeSelected,
                            pressed && unlocked && { transform: [{ scale: 0.92 }] },
                          ]}
                        >
                          {isFrontier && <FrontierPulseRing size={diam} active={visible} />}
                          {isBonus && unlocked && earned === 0 && !isFrontier ? (
                            <SpaceIcon name="gift" size={20} />
                          ) : (
                            <Text
                              style={[
                                styles.nodeNum,
                                isBoss && { fontSize: 17 },
                                !unlocked && { color: '#7D90AA' },
                                isFrontier && { color: '#FFFFFF' },
                              ]}
                            >
                              {lvl.id}
                            </Text>
                          )}
                        </Pressable>

                        {/* Compact State Tag / Mini Stars / Lock below node */}
                        <View style={styles.nodeMeta}>
                          {!unlocked ? (
                            <SpaceIcon name="lock" size={12} />
                          ) : isFrontier ? (
                            <View style={styles.tagPlay}>
                              <Text style={styles.tagPlayText}>PLAY</Text>
                            </View>
                          ) : isBoss ? (
                            <View style={styles.tagBoss}>
                              <Text style={styles.tagBossText}>BOSS</Text>
                            </View>
                          ) : isBonus && earned === 0 ? (
                            <View style={styles.tagBonus}>
                              <Text style={styles.tagBonusText}>BONUS</Text>
                            </View>
                          ) : earned > 0 ? (
                            <View style={styles.miniStars}>
                              {[1, 2, 3].map((n) => (
                                <View
                                  key={n}
                                  style={[
                                    styles.miniStarDot,
                                    n <= earned ? styles.miniStarLit : styles.miniStarDim,
                                  ]}
                                />
                              ))}
                            </View>
                          ) : null}
                        </View>
                      </View>
                    );
                  })}
                </View>
              </ScrollView>
            </View>

            {/* Compact Preview Strip for Selected Level */}
            {selectedLevel && (
              <View style={styles.previewStrip}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.previewTitle} numberOfLines={1}>
                    LEVEL {selectedLevel.id} • {selectedLevel.name.toUpperCase()}
                  </Text>
                  <View style={styles.previewMetaRow}>
                    <Text style={styles.previewSub}>
                      {selectedLevel.moves} moves • {selectedEarned}/3
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 3, marginLeft: 3 }}>
                      {[1, 2, 3].map((n) => (
                        <SpaceIcon key={n} name="star" size={12} dim={n > selectedEarned} />
                      ))}
                    </View>
                  </View>
                </View>
                <Pressable
                  disabled={!activeSectorUnlocked}
                  onPress={() => onLaunchLevel(selectedLevel.id, activeSector.sector_id)}
                  style={({ pressed }) => [
                    styles.playStripBtn,
                    !activeSectorUnlocked && { opacity: 0.45, borderColor: 'rgba(148,174,206,0.4)' },
                    pressed && activeSectorUnlocked && { opacity: 0.85, transform: [{ scale: 0.96 }] },
                  ]}
                >
                  <Text style={styles.playStripText}>{activeSectorUnlocked ? 'PLAY' : 'LOCKED'}</Text>
                  <SpaceIcon name={activeSectorUnlocked ? 'play' : 'lock'} size={13} />
                </Pressable>
              </View>
            )}

            {/* Footer CTA: Smoked-Glass Full Star Chart Button */}
            <Pressable
              onPress={onOpenStarChart}
              style={({ pressed }) => [styles.footerBtn, pressed && { opacity: 0.82 }]}
            >
              <ConstellationIcon size={18} />
              <Text style={styles.footerBtnText}>OPEN FULL STAR CHART</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(3, 6, 14, 0.84)',
    justifyContent: 'center',
  },
  safeWrap: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  card: {
    flexShrink: 1,
    maxHeight: '100%',
    borderRadius: 20,
    backgroundColor: 'rgba(13, 19, 32, 0.96)',
    borderWidth: 1.1,
    borderColor: 'rgba(128, 162, 198, 0.36)',
    padding: 14,
    gap: 11,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.6,
    shadowRadius: 24,
    elevation: 18,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    color: '#F4F8FF',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(26, 36, 54, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(148, 174, 206, 0.36)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeGlyph: {
    color: '#DCE8F8',
    fontSize: 22,
    fontWeight: '500',
    lineHeight: 24,
    marginTop: -1,
  },
  tabRow: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 5,
    paddingBottom: 2,
    paddingHorizontal: 1,
  },
  tabOuter: {
    width: 102,
    position: 'relative',
  },
  tabCard: {
    height: 106,
    borderRadius: 12,
    backgroundColor: '#0A101E',
    borderWidth: 1,
    borderColor: 'rgba(124, 152, 186, 0.28)',
    overflow: 'hidden',
    position: 'relative',
  },
  tabCardActive: {
    borderWidth: 1.6,
    borderColor: '#F2C561',
    shadowColor: '#F2C561',
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 6,
  },
  activeTopDot: {
    position: 'absolute',
    top: -4,
    alignSelf: 'center',
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#7CE0FF',
    borderWidth: 1.5,
    borderColor: '#F2C561',
    zIndex: 4,
  },
  tabArt: {
    position: 'absolute',
    top: -2,
    alignSelf: 'center',
    width: '92%',
    height: 70,
  },
  tabArtCover: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  tabDimScrim: {
    backgroundColor: 'rgba(4, 8, 18, 0.38)',
  },
  tabScrimGrad: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 62,
  },
  tabTextWrap: {
    position: 'absolute',
    left: 6,
    right: 6,
    bottom: 6,
    gap: 2,
  },
  tabName: {
    color: '#D5E3F5',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.3,
    lineHeight: 11.5,
  },
  tabPctRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  tabCheck: {
    width: 13,
    height: 13,
    borderRadius: 6.5,
    backgroundColor: 'rgba(242, 197, 97, 0.25)',
    borderWidth: 0.8,
    borderColor: '#F2C561',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabPct: {
    color: '#9FB6D4',
    fontSize: 9.5,
    fontWeight: '800',
  },
  tabBarTrack: {
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.12)',
    overflow: 'hidden',
  },
  tabBarFill: {
    height: '100%',
    borderRadius: 2,
    backgroundColor: '#7CE0FF',
  },
  subHeaderWrap: {
    gap: 5,
  },
  subHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  subLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  subDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#7CE0FF',
  },
  subTitle: {
    color: '#E7F1FF',
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.7,
    flexShrink: 1,
  },
  subRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  subStars: {
    color: '#F2C561',
    fontSize: 12,
    fontWeight: '800',
  },
  sectorProgressTrack: {
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(130, 158, 192, 0.22)',
    overflow: 'hidden',
  },
  sectorProgressFill: {
    height: '100%',
    borderRadius: 2,
  },
  gridPanel: {
    flexShrink: 1,
    maxHeight: 280,
    borderRadius: 14,
    backgroundColor: 'rgba(7, 11, 22, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(116, 148, 188, 0.26)',
    paddingHorizontal: 6,
  },
  nodeWrap: {
    position: 'absolute',
    alignItems: 'center',
  },
  nodeCircle: {
    backgroundColor: 'rgba(20, 29, 46, 0.94)',
    borderWidth: 1.4,
    borderColor: 'rgba(138, 168, 204, 0.42)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  nodeCompleted: {
    borderColor: '#F2C561',
    backgroundColor: 'rgba(42, 33, 16, 0.92)',
  },
  nodeBonus: {
    borderColor: '#F5B84B',
    backgroundColor: 'rgba(46, 32, 14, 0.94)',
  },
  nodeBoss: {
    borderWidth: 2,
    borderColor: '#7CE0FF',
    backgroundColor: 'rgba(14, 34, 58, 0.95)',
    shadowColor: '#7CE0FF',
    shadowOpacity: 0.55,
    shadowRadius: 8,
    elevation: 6,
  },
  nodeFrontier: {
    borderWidth: 2,
    borderColor: '#F2C561',
    backgroundColor: 'rgba(28, 38, 58, 0.96)',
  },
  nodeLocked: {
    backgroundColor: 'rgba(14, 20, 32, 0.72)',
    borderColor: 'rgba(110, 134, 166, 0.24)',
    opacity: 0.75,
  },
  nodeSelected: {
    shadowColor: '#7CE0FF',
    shadowOpacity: 0.8,
    shadowRadius: 10,
    elevation: 8,
  },
  nodeNum: {
    color: '#E8F2FF',
    fontSize: 15,
    fontWeight: '900',
  },
  nodeMeta: {
    marginTop: 4,
    height: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniStars: {
    flexDirection: 'row',
    gap: 3,
  },
  miniStarDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  miniStarLit: {
    backgroundColor: '#F2C561',
  },
  miniStarDim: {
    backgroundColor: 'rgba(148, 174, 206, 0.28)',
  },
  tagPlay: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    backgroundColor: '#F2C561',
  },
  tagPlayText: {
    color: '#10141E',
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  tagBoss: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    backgroundColor: 'rgba(124, 224, 255, 0.2)',
    borderWidth: 0.8,
    borderColor: '#7CE0FF',
  },
  tagBossText: {
    color: '#9BE8FF',
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  tagBonus: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    backgroundColor: 'rgba(245, 184, 75, 0.22)',
    borderWidth: 0.8,
    borderColor: '#F5B84B',
  },
  tagBonusText: {
    color: '#FFD982',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  previewStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(18, 26, 42, 0.90)',
    borderWidth: 1,
    borderColor: 'rgba(128, 162, 198, 0.3)',
  },
  previewTitle: {
    color: '#F4F8FF',
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  previewMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  previewSub: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  playStripBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: 'rgba(46, 35, 16, 0.92)',
    borderWidth: 1.4,
    borderColor: '#F2C561',
  },
  playStripText: {
    color: '#FFE49C',
    fontSize: 12.5,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  footerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(18, 28, 44, 0.90)',
    borderWidth: 1.1,
    borderColor: 'rgba(124, 224, 255, 0.44)',
  },
  footerBtnText: {
    color: '#E9F4FF',
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  tabLockCorner: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(8, 12, 22, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(148, 174, 206, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
  },
  tabSupplyDot: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: 'rgba(46, 33, 14, 0.92)',
    borderWidth: 1,
    borderColor: '#F2C561',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
  },
  warpLockBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(30, 22, 14, 0.90)',
    borderWidth: 1,
    borderColor: 'rgba(242, 197, 97, 0.5)',
  },
  warpLockText: {
    flex: 1,
    color: '#FFE49C',
    fontSize: 11,
    fontWeight: '700',
  },
  warpLockBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#F2C561',
  },
  warpLockBtnText: {
    color: '#141008',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
});
