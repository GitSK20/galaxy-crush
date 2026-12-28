import { createAudioPlayer, setAudioModeAsync, AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { GameObjectId } from '../types/game';

export type SoundEffectKey =
  | 'button'
  | 'swap'
  | 'invalid'
  | 'match'
  | 'match_1'
  | 'match_2'
  | 'match_3'
  | 'match_4'
  | 'match_5'
  | 'match_galaxy'
  | 'match_blackhole'
  | 'match_pulsar'
  | 'match_solar'
  | 'match_nebula'
  | 'combo'
  | 'rocket'
  | 'bomb'
  | 'blackhole'
  | 'ice'
  | 'asteroid'
  | 'booster'
  | 'weld'
  | 'star'
  | 'win'
  | 'fail';

const SOUND_SOURCES: Record<SoundEffectKey, number> = {
  button: require('../../assets/sounds/button.wav'),
  swap: require('../../assets/sounds/swap.wav'),
  invalid: require('../../assets/sounds/invalid.wav'),
  match: require('../../assets/sounds/match.wav'),
  match_1: require('../../assets/sounds/match_1.wav'),
  match_2: require('../../assets/sounds/match_2.wav'),
  match_3: require('../../assets/sounds/match_3.wav'),
  match_4: require('../../assets/sounds/match_4.wav'),
  match_5: require('../../assets/sounds/match_5.wav'),
  match_galaxy: require('../../assets/sounds/nasa_saturn_match.wav'),
  match_blackhole: require('../../assets/sounds/nasa_blackhole_match.wav'),
  match_pulsar: require('../../assets/sounds/nasa_lightning_pulsar.wav'),
  match_solar: require('../../assets/sounds/match_solar.wav'),
  match_nebula: require('../../assets/sounds/nasa_nebula_match.wav'),
  combo: require('../../assets/sounds/nasa_combo_real.wav'),
  rocket: require('../../assets/sounds/rocket.wav'),
  bomb: require('../../assets/sounds/bomb.wav'),
  blackhole: require('../../assets/sounds/nasa_blackhole_blast.wav'),
  ice: require('../../assets/sounds/ice.wav'),
  asteroid: require('../../assets/sounds/asteroid.wav'),
  booster: require('../../assets/sounds/booster.wav'),
  weld: require('../../assets/sounds/weld.wav'),
  star: require('../../assets/sounds/star.wav'),
  win: require('../../assets/sounds/win.wav'),
  fail: require('../../assets/sounds/fail.wav'),
};

const AMBIENT_SOURCE = require('../../assets/sounds/nasa_perseus_blackhole.mp3');

class AudioService {
  private soundEnabled = true;
  private musicEnabled = true;
  private vibrationEnabled = true;
  private initialized = false;
  private players: Partial<Record<SoundEffectKey, AudioPlayer>> = {};
  private ambientPlayer: AudioPlayer | null = null;

  async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
    try {
      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: false,
      });
    } catch {
      // Non-fatal on web or unsupported environments
    }
  }

  applySettings(settings: { soundEnabled: boolean; musicEnabled: boolean; vibrationEnabled: boolean }): void {
    this.soundEnabled = settings.soundEnabled;
    this.musicEnabled = settings.musicEnabled;
    this.vibrationEnabled = settings.vibrationEnabled;
    if (this.musicEnabled) {
      this.startMusic();
    } else {
      this.stopMusic();
    }
  }

  play(key: SoundEffectKey, volume = 1): void {
    if (!this.soundEnabled) return;
    try {
      let player = this.players[key];
      if (!player) {
        player = createAudioPlayer(SOUND_SOURCES[key]);
        this.players[key] = player;
      }
      player.volume = volume;
      player.seekTo(0);
      player.play();
    } catch {
      // Ignore transient playback failures
    }
  }

  /**
   * Plays ONE clean, cohesive sound per cascade step to avoid overlapping mud:
   * - Combo 1: signature pop + cosmic chime for the matched celestial object
   * - Combo 2+: ascending warm pentatonic pop-chime ladder (match_2 -> match_5)
   */
  playMatchSound(objectId: GameObjectId | null, comboCount: number): void {
    if (!this.soundEnabled) return;
    if (comboCount >= 2) {
      this.play('combo', 0.85);
      return;
    }

    switch (objectId) {
      case 'black_hole':
        this.play('match_blackhole', 0.88);
        break;
      case 'pulsar':
      case 'green_moon':
        this.play('match_pulsar', 0.88);
        break;
      case 'ringed_gas_giant':
      case 'blue_planet':
      case 'spiral_galaxy':
      case 'purple_galaxy':
        this.play('match_galaxy', 0.9);
        break;
      case 'golden_star':
      case 'orange_solar':
        this.play('match_solar', 0.88);
        break;
      case 'planetary_nebula':
      case 'red_planet':
        this.play('match_nebula', 0.88);
        break;
      default:
        this.play('match_galaxy', 0.85);
        break;
    }
  }

  startMusic(): void {
    if (!this.musicEnabled) return;
    try {
      if (!this.ambientPlayer) {
        this.ambientPlayer = createAudioPlayer(AMBIENT_SOURCE);
        this.ambientPlayer.loop = true;
        this.ambientPlayer.volume = 0.25;
      }
      this.ambientPlayer.play();
    } catch {
      // Ignore transient playback failures
    }
  }

  stopMusic(): void {
    try {
      this.ambientPlayer?.pause();
    } catch {
      // Ignore
    }
  }

  hapticLight(): void {
    if (!this.vibrationEnabled) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }

  hapticMedium(): void {
    if (!this.vibrationEnabled) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  }

  hapticSuccess(): void {
    if (!this.vibrationEnabled) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }

  hapticError(): void {
    if (!this.vibrationEnabled) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  }
}

export const audioService = new AudioService();
