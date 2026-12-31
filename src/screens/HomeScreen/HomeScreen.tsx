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
import { SectorsModal } from '../../components/SectorsModal/SectorsModal';
import { SpaceIcon } from '../../components/ui/SpaceIcon';
import { CELESTIAL_SPRITES } from '../../data/celestialAssets';
import {
  ALL_SECTORS,
  getNextSector,
  getNextUnbuiltModule,
  getRestorationProgress,
  getSectorById,
  getSectorPerk,
  SectorModuleConfig,
} from '../../data/sectors';
import { getTransitFromSector } from '../../data/transits';
import { LEVELS } from '../../data/levels';
import { useProgress } from '../../hooks/useProgress';
import { audioService } from '../../services/audioService';
import { COLORS, RADII } from '../../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;

export function HomeScreen({ navigation }: Props) {
  const isFocused = useIsFocused();
  const {
    progress,
    buffs,
    getSupplyDropRemainingMs,
    claimSupplyDrop,
    setActiveSector,
    buildModule,
    claimSectorReward,
    nextLifeSeconds,
  } = useProgress();

  const sector = getSectorById(progress.activeSectorId);
  const nextSector = getNextSector(sector.sector_id);
  const builtIds = progress.builtModuleIdsBySector[sector.sector_id] ?? [];
  const sectorClaimed = Boolean(progress.sectorRewardsClaimed[sector.sector_id]);
  const stats = getRestorationProgress(sector, builtIds);
  const nextModule = getNextUnbuiltModule(sector, builtIds);
  const reducedMotion = Boolean(progress.settings.reducedMotion);
  const sectorRange = sector.level_range ?? [1, 20];
  const frontierLevelForSector = Math.max(
    sectorRange[0],
    Math.min(sectorRange[1], progress.unlockedLevel)
  );

  const [buildingModuleId, setBuildingModuleId] = useState<string | null>(null);
  const [buildProgress, setBuildProgress] = useState(0);
  const [displayPct, setDisplayPct] = useState(stats.percent);
  const [showSectors, setShowSectors] = useState(false);
  const [focusIncompleteSectors, setFocusIncompleteSectors] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [showRewardModal, setShowRewardModal] = useState(false);
  const [showNextSectorModal, setShowNextSectorModal] = useState(false);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [arrivalKey, setArrivalKey] = useState(0);
  const [supplyClock, setSupplyClock] = useState(0);
  const prevSectorIdRef = useRef(sector.sector_id);

  // Refresh 4-hour supply drop countdown every second when viewing a restored sector
  useEffect(() => {
    if (!stats.complete) return;
    const id = setInterval(() => setSupplyClock((c) => c + 1), 1000);
    return () => clearInterval(id);
  }, [stats.complete]);

  const sectorPerk = getSectorPerk(sector.sector_id);
  const supplyRemainingMs = stats.complete ? getSupplyDropRemainingMs(sector.sector_id) : Infinity;
  const supplyReady = stats.complete && supplyRemainingMs <= 0;
  // Tie supplyClock read so timer text refreshes smoothly
  void supplyClock;

  const formatCountdown = (ms: number) => {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleClaimSupplyDrop = () => {
    const gained = claimSupplyDrop(sector.sector_id);
    if (gained > 0) {
      audioService.play('star');
      audioService.hapticSuccess();
      flashToast(`+${gained} coins from ${sector.sector_name}!`);
      setSupplyClock((c) => c + 1);
    }
  };

  useEffect(() => {
    if (prevSectorIdRef.current !== sector.sector_id) {
      prevSectorIdRef.current = sector.sector_id;
      setArrivalKey((k) => k + 1);
    }
  }, [sector.sector_id]);

  const mountedRef = useRef(true);
  const rafRef = useRef<number | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const launchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const claimingRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (launchTimerRef.current) clearTimeout(launchTimerRef.current);
    };
  }, []);

  // Keep progress bar synced when not mid-weld
  useEffect(() => {
    if (!buildingModuleId) {
      setDisplayPct(stats.percent);
    }
  }, [stats.percent, buildingModuleId]);

  // Open Sector Complete reward modal automatically when 100% built & unclaimed
  useEffect(() => {
    if (stats.complete && !sectorClaimed && !buildingModuleId) {
      const t = setTimeout(() => {
        if (mountedRef.current) setShowRewardModal(true);
      }, 320);
      return () => clearTimeout(t);
    }
  }, [stats.complete, sectorClaimed, buildingModuleId, sector.sector_id]);

  const anyModalOpen = showSectors || showLog || showRewardModal || showNextSectorModal;
  const hubActive = isFocused && !anyModalOpen;

  const flashToast = useCallback((msg: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setStatusToast(msg);
    toastTimerRef.current = setTimeout(() => {
      toastTimerRef.current = null;
      if (mountedRef.current) setStatusToast(null);
    }, 2200);
  }, []);

  const handleBuild = useCallback(
    (mod: SectorModuleConfig) => {
      if (buildingModuleId) return; // Prevent double-taps while animating
      if (builtIds.includes(mod.id)) return;

      if (progress.availableStars < mod.star_cost) {
        audioService.play('invalid');
        audioService.hapticError();
        flashToast(`Need ${mod.star_cost - progress.availableStars} more ★ to build ${mod.label}`);
        return;
      }

      // Close Log drawer if triggered from there so user watches the weld sequence!
      setShowLog(false);

      const ok = buildModule(mod.id, mod.star_cost, sector.sector_id);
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
    [buildingModuleId, builtIds, progress.availableStars, buildModule, sector.sector_id, stats, reducedMotion, flashToast]
  );

  const handleClaimReward = () => {
    if (claimingRef.current) return;
    claimingRef.current = true;

    const targetSectorId = sector.sector_id;
    const targetSectorNumber = sector.sector_number;
    const ok = claimSectorReward(sector.completion_reward, targetSectorId);
    const transit = getTransitFromSector(targetSectorId);
    const alreadyFlown = transit ? Boolean(progress.completedTransits?.[transit.transit_id]) : false;

    setShowRewardModal(false);

    if (ok) {
      audioService.play('win');
      audioService.hapticSuccess();
    }

    if (transit) {
      // Wait for Android Modal Dialog teardown before pushing SkyTransit (prevents dropped navigation!)
      if (launchTimerRef.current) clearTimeout(launchTimerRef.current);
      launchTimerRef.current = setTimeout(() => {
        launchTimerRef.current = null;
        claimingRef.current = false;
        if (mountedRef.current) {
          navigation.navigate('SkyTransit', {
            transitId: transit.transit_id,
            isReplay: alreadyFlown,
          });
        }
      }, 90);
      return;
    }

    claimingRef.current = false;
    if (ok) {
      flashToast(`Sector ${targetSectorNumber} rewards claimed!`);
    }
  };

  const handlePlayPrimary = () => {
    audioService.play('button');
    audioService.hapticLight();
    if (sectorClaimed) {
      const transit = getTransitFromSector(sector.sector_id);
      if (transit) {
        const alreadyFlown = Boolean(progress.completedTransits?.[transit.transit_id]);
        navigation.navigate('SkyTransit', { transitId: transit.transit_id, isReplay: alreadyFlown });
        return;
      }
      if (nextSector) {
        setActiveSector(nextSector.sector_id);
        flashToast(`Welcome to Sector ${nextSector.sector_number}: ${nextSector.sector_name}`);
      } else {
        setShowNextSectorModal(true);
      }
      return;
    }
    if (progress.lives <= 0) {
      const m = Math.floor(nextLifeSeconds / 60);
      const s = nextLifeSeconds % 60;
      Alert.alert('Out of Lives', `Next life regenerates in ${m}:${String(s).padStart(2, '0')}.`);
      return;
    }
    navigation.navigate('Game', { levelId: frontierLevelForSector });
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
        builtModuleIds={builtIds}
        nextModule={nextModule}
        availableStars={progress.availableStars}
        unlockedLevel={progress.unlockedLevel}
        buildingModuleId={buildingModuleId}
        buildProgress={buildProgress}
        reducedMotion={reducedMotion}
        active={hubActive}
        arrivalKey={arrivalKey}
        onBuildPress={handleBuild}
        onInsufficientStars={(mod) => {
          audioService.play('button');
          audioService.hapticLight();
          flashToast(`Need ${mod.star_cost - progress.availableStars} more ★ — earn stars below`);
          setFocusIncompleteSectors(true);
          setShowSectors(true);
        }}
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
                <Text style={styles.metricText}>{progress.coins.toLocaleString()}</Text>
              </View>

              {isFocused ? (
                <Pressable
                  style={({ pressed }) => [styles.gearBtn, pressed && { opacity: 0.7 }]}
                  onPress={() => {
                    audioService.play('button');
                    navigation.navigate('Settings');
                  }}
                  hitSlop={8}
                >
                  <SpaceIcon name="settings" size={19} />
                </Pressable>
              ) : (
                <View style={styles.gearPlaceholder} />
              )}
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

        {/* LOWER PROGRESS PANEL + RESTORED SUPPLY DROP / PERK + BOTTOM LAUNCH ROW */}
        <View style={styles.bottomWrap}>
          {stats.complete && (
            <View style={styles.restoredActionsRow}>
              <Pressable
                disabled={!supplyReady}
                onPress={handleClaimSupplyDrop}
                style={({ pressed }) => [
                  styles.supplyPill,
                  { flex: 1, marginBottom: 0 },
                  supplyReady ? styles.supplyPillReady : styles.supplyPillCooling,
                  pressed && supplyReady && { opacity: 0.85, transform: [{ scale: 0.98 }] },
                ]}
              >
                <SpaceIcon name="coin" size={16} />
                <Text style={[styles.supplyText, supplyReady && { color: '#FFE49C' }]} numberOfLines={1}>
                  {supplyReady
                    ? `+${sectorPerk.supplyCoins} • ${sectorPerk.label}`
                    : `${sectorPerk.label} • ${formatCountdown(supplyRemainingMs)}`}
                </Text>
              </Pressable>

              {getTransitFromSector(sector.sector_id) && (
                <Pressable
                  onPress={() => {
                    const tr = getTransitFromSector(sector.sector_id)!;
                    audioService.play('button');
                    audioService.hapticLight();
                    navigation.navigate('SkyTransit', {
                      transitId: tr.transit_id,
                      isReplay: Boolean(progress.completedTransits?.[tr.transit_id]),
                    });
                  }}
                  style={({ pressed }) => [
                    styles.flyBtn,
                    pressed && { opacity: 0.84, transform: [{ scale: 0.96 }] },
                  ]}
                >
                  <SpaceIcon name="rocket" size={15} />
                  <Text style={styles.flyBtnText}>FLY TO S{sector.sector_number + 1}</Text>
                </Pressable>
              )}
            </View>
          )}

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
                setFocusIncompleteSectors(false);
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
                  sectorClaimed
                    ? ['#3C8CE0', '#1E54A4']
                    : ['#2D2A1E', '#181C28']
                }
                style={[
                  styles.playBtn,
                  !sectorClaimed && { borderColor: '#E9B958' },
                ]}
              >
                <Text style={styles.playText}>
                  {sectorClaimed
                    ? nextSector
                      ? `SECTOR ${nextSector.sector_number}`
                      : 'NEXT SECTOR'
                    : `PLAY LEVEL ${frontierLevelForSector}`}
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
              <SpaceIcon name="clipboard" size={22} />
              <Text style={styles.sideLabel}>LOG</Text>
              {nextModule && progress.availableStars >= nextModule.star_cost && (
                <View style={styles.readyDot} />
              )}
            </Pressable>
          </View>
        </View>
      </SafeAreaView>

      {/* SECTORS / LEVEL-SELECT OVERLAY (Concept B: Constellation Node Grid) */}
      <SectorsModal
        visible={showSectors}
        initialSectorId={sector.sector_id}
        focusIncomplete={focusIncompleteSectors}
        progress={progress}
        onClose={() => {
          setShowSectors(false);
          setFocusIncompleteSectors(false);
        }}
        onSelectSector={(sectorId) => setActiveSector(sectorId)}
        onLaunchLevel={(levelId, sectorId) => {
          setActiveSector(sectorId);
          handleLaunchLevel(levelId);
        }}
        onOpenStarChart={() => {
          setShowSectors(false);
          navigation.navigate('GalaxyMap');
        }}
      />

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
              <Text style={styles.overlayTitle}>{sector.sector_name.toUpperCase()} LOG</Text>
              <Pressable onPress={() => setShowLog(false)} hitSlop={10}>
                <Text style={styles.closeText}>CLOSE</Text>
              </Pressable>
            </View>
            <Text style={styles.logMeta}>
              {stats.builtCount}/{sector.modules.length} modules restored •{' '}
              {progress.availableStars} ★ available
            </Text>
            {buffs.activeLabels.length > 0 && (
              <Text style={[styles.logMeta, { color: COLORS.gold, marginTop: -4 }]}>
                Active Perks: {buffs.activeLabels.join(' • ')}
              </Text>
            )}

            <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
              {sector.modules.map((m) => {
                const isBuilt = builtIds.includes(m.id);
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

      {/* SECTOR COMPLETE REWARD MODAL */}
      <Modal
        visible={showRewardModal}
        transparent
        animationType="none"
        onRequestClose={handleClaimReward}
      >
        <View style={styles.modalBackdrop}>
          <Animated.View entering={ZoomIn.springify().damping(14)} style={styles.rewardCard}>
            <Text style={styles.rewardKicker}>100% RESTORED</Text>
            <Text style={styles.rewardTitle}>SECTOR {sector.sector_number} COMPLETE</Text>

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
              {(sector.completion_reward.probe_beam ?? 0) > 0 && (
                <View style={styles.rewardRow}>
                  <Image
                    source={CELESTIAL_SPRITES.deep_space_probe}
                    style={{ width: 28, height: 28 }}
                    resizeMode="contain"
                  />
                  <Text style={styles.rewardVal}>
                    +{sector.completion_reward.probe_beam} Probe Beam
                  </Text>
                </View>
              )}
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
                <Text style={styles.claimText}>
                  {getTransitFromSector(sector.sector_id) ? 'CLAIM & LAUNCH' : 'CLAIM REWARD'}
                </Text>
              </LinearGradient>
            </Pressable>
          </Animated.View>
        </View>
      </Modal>

      {/* ALL SECTORS RESTORED / NEXT SECTOR TEASER MODAL */}
      <Modal
        visible={showNextSectorModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowNextSectorModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.rewardCard}>
            <Image
              source={require('../../../assets/hub/sector_alien_concept.jpg')}
              style={{ width: 68, height: 112, borderRadius: 10, marginBottom: 8 }}
              resizeMode="contain"
            />
            <Text style={styles.rewardKicker}>COMING SOON</Text>
            <Text style={styles.rewardTitle}>SECTOR 7: ALIEN GALAXY</Text>
            <Text style={styles.nextDesc}>
              You restored all 6 sectors (Levels 1–120)! Replay any level for missing stars while Sector 7 prepares for launch.
            </Text>
            <Pressable
              style={[styles.claimWrap, { borderColor: COLORS.cyan }]}
              onPress={() => {
                setShowNextSectorModal(false);
                navigation.navigate('Game', { levelId: 120 });
              }}
            >
              <LinearGradient colors={['#3C98E0', '#1E54A4']} style={styles.claimBtn}>
                <Text style={[styles.claimText, { color: '#FFFFFF' }]}>REPLAY FORGE SOVEREIGN</Text>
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
    backgroundColor: 'rgba(13, 19, 32, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(148, 174, 206, 0.34)',
  },
  gearPlaceholder: {
    width: 30,
    height: 30,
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
  supplyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    borderWidth: 1.2,
    marginBottom: 8,
  },
  supplyPillReady: {
    backgroundColor: 'rgba(46, 33, 14, 0.94)',
    borderColor: '#F2C561',
    shadowColor: '#F2C561',
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 6,
  },
  supplyPillCooling: {
    backgroundColor: 'rgba(12, 22, 36, 0.88)',
    borderColor: 'rgba(124, 224, 255, 0.42)',
  },
  supplyText: {
    color: '#A9DDF5',
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  restoredActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  flyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(16, 40, 62, 0.94)',
    borderWidth: 1.2,
    borderColor: '#7CE0FF',
  },
  flyBtnText: {
    color: '#CCF6FF',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
});
