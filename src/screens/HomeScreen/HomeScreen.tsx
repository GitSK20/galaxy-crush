import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { RootStackParamList } from '../../types/game';
import { HubViewport } from '../../components/HubViewport/HubViewport';
import { SpaceIcon } from '../../components/ui/SpaceIcon';
import { CELESTIAL_SPRITES } from '../../data/celestialAssets';
import {
  getNextUnbuiltModule,
  getRestorationProgress,
  SECTOR_01_SOLAR_GALAXY,
  SectorModuleConfig,
} from '../../data/sectors';
import { LEVELS } from '../../data/levels';
import { useProgress } from '../../hooks/useProgress';
import { audioService } from '../../services/audioService';
import { COLORS, RADII } from '../../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;

export function HomeScreen({ navigation }: Props) {
  const isFocused = useIsFocused();
  const { progress, buildModule, claimSectorReward, nextLifeSeconds } = useProgress();

  const sector = SECTOR_01_SOLAR_GALAXY;
  const stats = getRestorationProgress(sector, progress.builtModuleIds);
  const nextModule = getNextUnbuiltModule(sector, progress.builtModuleIds);
  const reducedMotion = Boolean(progress.settings.reducedMotion);

  const [buildingModuleId, setBuildingModuleId] = useState<string | null>(null);
  const [buildProgress, setBuildProgress] = useState(0);
  const [displayPct, setDisplayPct] = useState(stats.percent);
  const [showSectors, setShowSectors] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [showRewardModal, setShowRewardModal] = useState(false);
  const [showNextSectorModal, setShowNextSectorModal] = useState(false);
  const [statusToast, setStatusToast] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Keep progress bar synced when not mid-weld
  useEffect(() => {
    if (!buildingModuleId) {
      setDisplayPct(stats.percent);
    }
  }, [stats.percent, buildingModuleId]);

  // Open Sector 1 Complete reward modal automatically when 100% built & unclaimed
  useEffect(() => {
    if (stats.complete && !progress.sectorRewardClaimed && !buildingModuleId) {
      const t = setTimeout(() => {
        if (mountedRef.current) setShowRewardModal(true);
      }, 320);
      return () => clearTimeout(t);
    }
  }, [stats.complete, progress.sectorRewardClaimed, buildingModuleId]);

  const anyModalOpen = showSectors || showLog || showRewardModal || showNextSectorModal;
  const hubActive = isFocused && !anyModalOpen;

  const flashToast = useCallback((msg: string) => {
    setStatusToast(msg);
    setTimeout(() => {
      if (mountedRef.current) setStatusToast(null);
    }, 2200);
  }, []);

  const handleBuild = useCallback(
    (mod: SectorModuleConfig) => {
      if (buildingModuleId) return; // Prevent double-taps while animating
      if (progress.builtModuleIds.includes(mod.id)) return;

      if (progress.availableStars < mod.star_cost) {
        audioService.play('invalid');
        audioService.hapticError();
        flashToast(`Need ${mod.star_cost - progress.availableStars} more ★ to build ${mod.label}`);
        return;
      }

      // Close Log drawer if triggered from there so user watches the weld sequence!
      setShowLog(false);

      const ok = buildModule(mod.id, mod.star_cost);
      if (!ok) return;

      audioService.play('weld');
      audioService.hapticMedium();
      setBuildingModuleId(mod.id);
      setBuildProgress(0);

      const startPct = stats.percent;
      const targetPct = Math.min(
        100,
        Math.round(((stats.spentStars + mod.star_cost) / stats.totalStars) * 100)
      );
      const durationMs = reducedMotion ? 220 : 720;
      const startTime = Date.now();

      const step = () => {
        if (!mountedRef.current) return;
        const p = Math.min(1, (Date.now() - startTime) / durationMs);
        const eased = 1 - Math.pow(1 - p, 3);
        setBuildProgress(eased);
        setDisplayPct(Math.round(startPct + (targetPct - startPct) * eased));
        if (p < 1) {
          rafRef.current = requestAnimationFrame(step);
        } else {
          rafRef.current = null;
          setBuildingModuleId(null);
          setBuildProgress(0);
          setDisplayPct(targetPct);
          audioService.play('star');
          audioService.hapticSuccess();
        }
      };
      rafRef.current = requestAnimationFrame(step);
    },
    [buildingModuleId, progress.builtModuleIds, progress.availableStars, buildModule, stats, reducedMotion, flashToast]
  );

  const handleClaimReward = () => {
    const ok = claimSectorReward(sector.completion_reward);
    setShowRewardModal(false);
    if (ok) {
      audioService.play('win');
      audioService.hapticSuccess();
      flashToast('Sector 1 rewards claimed!');
    }
  };

  const handlePlayPrimary = () => {
    audioService.play('button');
    audioService.hapticLight();
    if (progress.sectorRewardClaimed) {
      setShowNextSectorModal(true);
      return;
    }
    if (progress.lives <= 0) {
      const m = Math.floor(nextLifeSeconds / 60);
      const s = nextLifeSeconds % 60;
      Alert.alert('Out of Lives', `Next life regenerates in ${m}:${String(s).padStart(2, '0')}.`);
      return;
    }
    navigation.navigate('Game', { levelId: progress.unlockedLevel });
  };

  const handleLaunchLevel = (levelId: number) => {
    setShowSectors(false);
    audioService.play('button');
    if (progress.lives <= 0) {
      Alert.alert('Out of Lives', 'Wait a bit for lives to regenerate!');
      return;
    }
    navigation.navigate('Game', { levelId });
  };

  return (
    <View style={styles.root}>
      {/* Full edge-to-edge Observatory Hub Skia Viewport (bleeds behind system bars) */}
      <HubViewport
        sector={sector}
        builtModuleIds={progress.builtModuleIds}
        nextModule={nextModule}
        availableStars={progress.availableStars}
        buildingModuleId={buildingModuleId}
        buildProgress={buildProgress}
        reducedMotion={reducedMotion}
        active={hubActive}
        onBuildPress={handleBuild}
      />

      {/* Safe-Area Padded Interactive Smoked-Glass HUD (Android 15/16 Edge-to-Edge) */}
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']} pointerEvents="box-none">
        {/* TOP HUD CARD */}
        <View style={styles.topWrap}>
          <View style={styles.topCard}>
            <Text style={styles.hubHeading}>DEEP-SPACE OBSERVATORY HUB</Text>
            <View style={styles.metricsRow}>
              <View style={styles.metricItem}>
                <SpaceIcon name="heart" size={18} />
                <Text style={styles.metricText}>
                  {progress.lives}/{progress.maxLives}
                </Text>
              </View>

              <View style={styles.metricItem}>
                <SpaceIcon name="star" size={18} />
                <Text style={[styles.metricText, { color: COLORS.gold }]}>
                  {progress.availableStars}
                </Text>
              </View>

              <View style={styles.metricItem}>
                <SpaceIcon name="coin" size={18} />
                <Text style={styles.metricText}>{progress.coins}</Text>
              </View>

              <Pressable
                style={({ pressed }) => [styles.gearBtn, pressed && { opacity: 0.7 }]}
                onPress={() => {
                  audioService.play('button');
                  navigation.navigate('Settings');
                }}
                hitSlop={8}
              >
                <SpaceIcon name="settings" size={20} />
              </Pressable>
            </View>
          </View>

          <View style={styles.sectorPill}>
            <Text style={styles.sectorSub}>
              SECTOR {sector.sector_number} • {sector.sector_name.toUpperCase()}
            </Text>
          </View>

          {buildingModuleId && (
            <Animated.View entering={ZoomIn.duration(150)} style={styles.buildingBanner}>
              <Text style={styles.buildingText}>★ SPENT • BUILDING...</Text>
            </Animated.View>
          )}

          {statusToast && !buildingModuleId && (
            <Animated.View entering={ZoomIn.duration(150)} style={styles.toastBanner}>
              <Text style={styles.toastText}>{statusToast}</Text>
            </Animated.View>
          )}
        </View>

        {/* LOWER PROGRESS PANEL + BOTTOM LAUNCH ROW */}
        <View style={styles.bottomWrap}>
          <View style={styles.progressCard}>
            <Text style={styles.progressLabel}>
              {sector.sector_name.toUpperCase()} • {displayPct}% RESTORED
            </Text>
            <View style={styles.progressTrack}>
              <LinearGradient
                colors={['#F5C968', '#E9A232']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={[styles.progressFill, { width: `${displayPct}%` }]}
              />
            </View>
          </View>

          <View style={styles.navRow}>
            <Pressable
              onPress={() => {
                audioService.play('button');
                setShowSectors(true);
              }}
              style={({ pressed }) => [styles.sideBtn, pressed && { opacity: 0.8 }]}
            >
              <Image
                source={CELESTIAL_SPRITES.spiral_galaxy}
                style={styles.sideIcon}
                resizeMode="contain"
              />
              <Text style={styles.sideLabel}>SECTORS</Text>
            </Pressable>

            <Pressable
              onPress={handlePlayPrimary}
              style={({ pressed }) => [
                styles.playBtnWrap,
                pressed && { opacity: 0.86, transform: [{ scale: 0.98 }] },
              ]}
            >
              <LinearGradient
                colors={
                  progress.sectorRewardClaimed
                    ? ['#3C8CE0', '#1E54A4']
                    : ['#2D2A1E', '#181C28']
                }
                style={[
                  styles.playBtn,
                  !progress.sectorRewardClaimed && { borderColor: '#E9B958' },
                ]}
              >
                <Text style={styles.playText}>
                  {progress.sectorRewardClaimed
                    ? 'NEXT SECTOR'
                    : `PLAY LEVEL ${progress.unlockedLevel}`}
                </Text>
                <SpaceIcon name="play" size={16} />
              </LinearGradient>
            </Pressable>

            <Pressable
              onPress={() => {
                audioService.play('button');
                setShowLog(true);
              }}
              style={({ pressed }) => [styles.sideBtn, pressed && { opacity: 0.8 }]}
            >
              <SpaceIcon name="crown" size={22} />
              <Text style={styles.sideLabel}>LOG</Text>
              {nextModule && progress.availableStars >= nextModule.star_cost && (
                <View style={styles.readyDot} />
              )}
            </Pressable>
          </View>
        </View>
      </SafeAreaView>

      {/* SECTORS / LEVEL-SELECT OVERLAY */}
      <Modal
        visible={showSectors}
        transparent
        animationType="fade"
        onRequestClose={() => setShowSectors(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.overlayCard}>
            <View style={styles.overlayHeader}>
              <Text style={styles.overlayTitle}>SECTORS & LEVELS</Text>
              <Pressable onPress={() => setShowSectors(false)} hitSlop={10}>
                <Text style={styles.closeText}>CLOSE</Text>
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
              {/* Featured Level 34 Pulsar Field */}
              <Pressable
                style={[styles.lvlRow, styles.lvlFeatured]}
                onPress={() => handleLaunchLevel(34)}
              >
                <Image
                  source={CELESTIAL_SPRITES.pulsar}
                  style={{ width: 28, height: 28 }}
                  resizeMode="contain"
                />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.lvlName, { color: COLORS.cyan }]}>
                    Lvl 34 • Pulsar Field
                  </Text>
                  <Text style={styles.lvlSub}>Black Holes, Pulsars & Rogue Planets</Text>
                </View>
                <View style={styles.lvlStars}>
                  {[1, 2, 3].map((n) => (
                    <SpaceIcon
                      key={n}
                      name="star"
                      size={13}
                      dim={n > (progress.completedLevels[34]?.stars ?? 0)}
                    />
                  ))}
                </View>
              </Pressable>

              {LEVELS.filter((l) => l.galaxyId === 'solar').map((lvl) => {
                const unlocked = lvl.id <= progress.unlockedLevel;
                const earned = progress.completedLevels[lvl.id]?.stars ?? 0;
                return (
                  <Pressable
                    key={lvl.id}
                    disabled={!unlocked}
                    style={[styles.lvlRow, !unlocked && { opacity: 0.45 }]}
                    onPress={() => handleLaunchLevel(lvl.id)}
                  >
                    <View style={styles.lvlNumBox}>
                      <Text style={styles.lvlNum}>{lvl.id}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.lvlName}>{lvl.name}</Text>
                      <Text style={styles.lvlSub}>
                        {unlocked ? `${lvl.moves} moves • ${earned}/3 ★` : 'Locked'}
                      </Text>
                    </View>
                    {unlocked ? (
                      <View style={styles.lvlStars}>
                        {[1, 2, 3].map((n) => (
                          <SpaceIcon key={n} name="star" size={13} dim={n > earned} />
                        ))}
                      </View>
                    ) : (
                      <SpaceIcon name="lock" size={16} />
                    )}
                  </Pressable>
                );
              })}
            </ScrollView>

            <Pressable
              style={styles.fullMapLink}
              onPress={() => {
                setShowSectors(false);
                navigation.navigate('GalaxyMap');
              }}
            >
              <Text style={styles.fullMapLinkText}>OPEN FULL STAR CHART</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* RESTORATION LOG CHECKLIST OVERLAY */}
      <Modal
        visible={showLog}
        transparent
        animationType="fade"
        onRequestClose={() => setShowLog(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.overlayCard}>
            <View style={styles.overlayHeader}>
              <Text style={styles.overlayTitle}>SOLAR GALAXY LOG</Text>
              <Pressable onPress={() => setShowLog(false)} hitSlop={10}>
                <Text style={styles.closeText}>CLOSE</Text>
              </Pressable>
            </View>
            <Text style={styles.logMeta}>
              {stats.builtCount}/{sector.modules.length} modules restored •{' '}
              {progress.availableStars} ★ available
            </Text>

            <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
              {sector.modules.map((m) => {
                const isBuilt = progress.builtModuleIds.includes(m.id);
                const isNext = nextModule?.id === m.id;
                const canAfford = !isBuilt && isNext && progress.availableStars >= m.star_cost;
                return (
                  <View
                    key={m.id}
                    style={[styles.logRow, isBuilt && styles.logRowBuilt]}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.logName}>{m.label}</Text>
                      <Text style={styles.logDesc}>{m.description}</Text>
                    </View>
                    {isBuilt ? (
                      <View style={styles.builtBadge}>
                        <Text style={styles.builtBadgeText}>DONE</Text>
                      </View>
                    ) : canAfford ? (
                      <Pressable style={styles.logBuildBtn} onPress={() => handleBuild(m)}>
                        <Text style={styles.logBuildText}>BUILD {m.star_cost}★</Text>
                      </Pressable>
                    ) : (
                      <View style={styles.logCostPill}>
                        <Text style={styles.logCostText}>{m.star_cost} ★</Text>
                      </View>
                    )}
                  </View>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* SECTOR 1 COMPLETE REWARD MODAL */}
      <Modal
        visible={showRewardModal}
        transparent
        animationType="fade"
        onRequestClose={handleClaimReward}
      >
        <View style={styles.modalBackdrop}>
          <Animated.View entering={ZoomIn.springify().damping(14)} style={styles.rewardCard}>
            <Text style={styles.rewardKicker}>100% RESTORED</Text>
            <Text style={styles.rewardTitle}>SECTOR 1 COMPLETE</Text>

            <View style={styles.rewardItems}>
              <View style={styles.rewardRow}>
                <SpaceIcon name="coin" size={24} />
                <Text style={styles.rewardVal}>+{sector.completion_reward.coins} Coins</Text>
              </View>
              <View style={styles.rewardRow}>
                <Image
                  source={CELESTIAL_SPRITES.plasma_ion_thruster}
                  style={{ width: 28, height: 28 }}
                  resizeMode="contain"
                />
                <Text style={styles.rewardVal}>
                  +{sector.completion_reward.ion_thruster} Ion Thruster
                </Text>
              </View>
              <View style={styles.rewardRow}>
                <Image
                  source={CELESTIAL_SPRITES.warp_lens}
                  style={{ width: 26, height: 26 }}
                  resizeMode="contain"
                />
                <Text style={styles.rewardVal}>
                  +{sector.completion_reward.warp_lens} Warp Lens
                </Text>
              </View>
            </View>

            <Pressable
              onPress={handleClaimReward}
              style={({ pressed }) => [styles.claimWrap, pressed && { opacity: 0.86 }]}
            >
              <LinearGradient colors={['#F2C561', '#BE8020']} style={styles.claimBtn}>
                <Text style={styles.claimText}>CLAIM REWARD</Text>
              </LinearGradient>
            </Pressable>
          </Animated.View>
        </View>
      </Modal>

      {/* SECTOR 2 PLACEHOLDER MODAL */}
      <Modal
        visible={showNextSectorModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowNextSectorModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.rewardCard}>
            <Image
              source={CELESTIAL_SPRITES.black_hole}
              style={{ width: 78, height: 62, marginBottom: 8 }}
              resizeMode="contain"
            />
            <Text style={styles.rewardKicker}>COMING SOON</Text>
            <Text style={styles.rewardTitle}>SECTOR 2: EVENT HORIZON</Text>
            <Text style={styles.nextDesc}>
              You restored the Solar Galaxy Observatory! Replay sectors or jump into Level 34: Pulsar Field while Sector 2 prepares for launch.
            </Text>
            <Pressable
              style={[styles.claimWrap, { borderColor: COLORS.cyan }]}
              onPress={() => {
                setShowNextSectorModal(false);
                navigation.navigate('Game', { levelId: 34 });
              }}
            >
              <LinearGradient colors={['#3C98E0', '#1E54A4']} style={styles.claimBtn}>
                <Text style={[styles.claimText, { color: '#FFFFFF' }]}>PLAY PULSAR FIELD</Text>
              </LinearGradient>
            </Pressable>
            <Pressable
              style={styles.closeBtnPlain}
              onPress={() => setShowNextSectorModal(false)}
            >
              <Text style={styles.closeText}>CLOSE</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#060914',
  },
  safe: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 10,
  },
  topWrap: {
    alignItems: 'center',
    gap: 6,
  },
  topCard: {
    width: '100%',
    borderRadius: RADII.md,
    backgroundColor: 'rgba(13, 19, 32, 0.86)',
    borderWidth: 1,
    borderColor: 'rgba(148, 174, 206, 0.36)',
    paddingHorizontal: 14,
    paddingVertical: 9,
    gap: 7,
  },
  hubHeading: {
    color: '#D8E5F8',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.8,
    textAlign: 'center',
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metricItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  metricText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  gearBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(28, 38, 56, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(148, 174, 206, 0.3)',
  },
  sectorPill: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(12, 18, 30, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(148, 174, 206, 0.3)',
  },
  sectorSub: {
    color: '#B8CBE4',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.6,
  },
  buildingBanner: {
    marginTop: 4,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(42, 32, 16, 0.92)',
    borderWidth: 1,
    borderColor: '#F2C15A',
  },
  buildingText: {
    color: '#FFE08A',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  toastBanner: {
    marginTop: 4,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(16, 22, 34, 0.9)',
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
  },
  toastText: {
    color: '#E8F0FC',
    fontSize: 11.5,
    fontWeight: '700',
  },
  bottomWrap: {
    gap: 10,
  },
  progressCard: {
    borderRadius: RADII.md,
    backgroundColor: 'rgba(12, 18, 30, 0.86)',
    borderWidth: 1,
    borderColor: 'rgba(148, 174, 206, 0.34)',
    paddingHorizontal: 14,
    paddingVertical: 9,
    gap: 6,
  },
  progressLabel: {
    color: '#E4ECF8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
    textAlign: 'center',
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(6, 10, 18, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(148, 174, 206, 0.25)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 8,
  },
  sideBtn: {
    width: 72,
    borderRadius: RADII.md,
    backgroundColor: 'rgba(14, 20, 32, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(148, 174, 206, 0.38)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    gap: 3,
    position: 'relative',
  },
  sideIcon: {
    width: 24,
    height: 24,
  },
  sideLabel: {
    color: '#C8D8EC',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  readyDot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#F2C15A',
  },
  playBtnWrap: {
    flex: 1,
    borderRadius: RADII.md,
    overflow: 'hidden',
  },
  playBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: RADII.md,
    borderWidth: 1.4,
    borderColor: '#7CC6FF',
  },
  playText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '900',
    letterSpacing: 1.4,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 7, 14, 0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  overlayCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: RADII.lg,
    backgroundColor: 'rgba(14, 20, 32, 0.96)',
    borderWidth: 1,
    borderColor: 'rgba(148, 174, 206, 0.42)',
    padding: 18,
    gap: 10,
  },
  overlayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  overlayTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 1.6,
  },
  closeText: {
    color: COLORS.cyan,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
  },
  logMeta: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  lvlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: RADII.sm,
    backgroundColor: 'rgba(22, 30, 48, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(148, 174, 206, 0.22)',
    marginBottom: 7,
  },
  lvlFeatured: {
    borderColor: 'rgba(110, 212, 245, 0.58)',
    backgroundColor: 'rgba(18, 34, 54, 0.88)',
  },
  lvlNumBox: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(12, 18, 30, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(148, 174, 206, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lvlNum: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  lvlName: {
    color: '#F4F8FF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  lvlSub: {
    color: COLORS.textMuted,
    fontSize: 11,
  },
  lvlStars: {
    flexDirection: 'row',
    gap: 1,
  },
  fullMapLink: {
    paddingVertical: 11,
    borderRadius: RADII.sm,
    backgroundColor: 'rgba(28, 38, 56, 0.86)',
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
    alignItems: 'center',
  },
  fullMapLinkText: {
    color: '#D8E5F8',
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
    borderRadius: RADII.sm,
    backgroundColor: 'rgba(22, 30, 48, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(148, 174, 206, 0.24)',
    marginBottom: 8,
  },
  logRowBuilt: {
    borderColor: 'rgba(67, 224, 152, 0.45)',
    backgroundColor: 'rgba(14, 34, 28, 0.72)',
  },
  logName: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  logDesc: {
    color: COLORS.textSecondary,
    fontSize: 10.5,
    lineHeight: 14,
  },
  builtBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.sm,
    backgroundColor: 'rgba(67, 224, 152, 0.16)',
    borderWidth: 1,
    borderColor: COLORS.emerald,
  },
  builtBadgeText: {
    color: COLORS.emerald,
    fontSize: 10.5,
    fontWeight: '800',
  },
  logBuildBtn: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADII.sm,
    backgroundColor: '#C98924',
    borderWidth: 1,
    borderColor: '#FFE8A3',
  },
  logBuildText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
  },
  logCostPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.sm,
    backgroundColor: 'rgba(12, 18, 30, 0.86)',
    borderWidth: 1,
    borderColor: 'rgba(148, 174, 206, 0.3)',
  },
  logCostText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  rewardCard: {
    width: '100%',
    maxWidth: 340,
    borderRadius: RADII.lg,
    backgroundColor: 'rgba(14, 20, 32, 0.96)',
    borderWidth: 1.4,
    borderColor: '#E9B958',
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  rewardKicker: {
    color: '#E9B958',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 2,
  },
  rewardTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 1.4,
    textAlign: 'center',
  },
  rewardItems: {
    width: '100%',
    marginVertical: 10,
    padding: 14,
    borderRadius: RADII.md,
    backgroundColor: 'rgba(8, 12, 22, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(148, 174, 206, 0.24)',
    gap: 10,
  },
  rewardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  rewardVal: {
    color: '#F4F8FF',
    fontSize: 16,
    fontWeight: '800',
  },
  claimWrap: {
    width: '100%',
    marginTop: 6,
    borderRadius: RADII.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#FFE8A3',
  },
  claimBtn: {
    paddingVertical: 14,
    alignItems: 'center',
  },
  claimText: {
    color: '#1A1104',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 1.8,
  },
  nextDesc: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 8,
  },
  closeBtnPlain: {
    marginTop: 6,
    paddingVertical: 6,
  },
});
