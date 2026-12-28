import { ImageSourcePropType } from 'react-native';
import { GameObjectId, HazardType, PhenomenonId } from '../types/game';

export const DEEP_SPACE_BG = require('../../assets/celestial/deep_space_bg.jpg');

export const CELESTIAL_SPRITES = {
  spiral_galaxy: require('../../assets/celestial/spiral_galaxy.png'),
  black_hole: require('../../assets/celestial/black_hole.png'),
  pulsar: require('../../assets/celestial/pulsar.png'),
  ringed_gas_giant: require('../../assets/celestial/ringed_gas_giant.png'),
  planetary_nebula: require('../../assets/celestial/planetary_nebula.png'),
  supernova_remnant: require('../../assets/celestial/supernova_remnant.png'),
  comet_nucleus: require('../../assets/celestial/comet_nucleus.png'),
  magnetar: require('../../assets/celestial/magnetar.png'),
  quasar_jet: require('../../assets/celestial/quasar_jet.png'),
  gravitational_lens: require('../../assets/celestial/gravitational_lens.png'),
  coronal_mass_ejection: require('../../assets/celestial/coronal_mass_ejection.png'),
  sun_orb: require('../../assets/celestial/sun_orb.png'),
  warp_lens: require('../../assets/celestial/warp_lens.png'),
  gamma_ray_burst: require('../../assets/celestial/gamma_ray_burst.png'),
  cratered_asteroid: require('../../assets/celestial/cratered_asteroid.png'),
  rogue_planet: require('../../assets/celestial/rogue_planet.png'),
  deep_space_probe: require('../../assets/celestial/deep_space_probe.png'),
  plasma_ion_thruster: require('../../assets/celestial/plasma_ion_thruster.png'),
} as const;

export type CelestialSpriteKey = keyof typeof CELESTIAL_SPRITES;

/** Maps every playable GameObjectId to its photorealistic Hubble/JWST sprite key. */
export const OBJECT_SPRITE_KEY: Record<GameObjectId, CelestialSpriteKey> = {
  // Pulsar Field (Level 34) exact 1:1 mappings
  spiral_galaxy: 'spiral_galaxy',
  ringed_gas_giant: 'ringed_gas_giant',
  black_hole: 'black_hole',
  planetary_nebula: 'planetary_nebula',
  pulsar: 'pulsar',
  // Solar Galaxy levels mapped to distinct full-round celestial sprites
  blue_planet: 'ringed_gas_giant',
  red_planet: 'planetary_nebula',
  golden_star: 'sun_orb',
  purple_galaxy: 'spiral_galaxy',
  green_moon: 'magnetar',
  orange_solar: 'supernova_remnant',
};

export function getObjectSprite(id: GameObjectId): ImageSourcePropType {
  return CELESTIAL_SPRITES[OBJECT_SPRITE_KEY[id]];
}

export function getHazardSprite(type: HazardType): ImageSourcePropType {
  return type === 'rogue_planet'
    ? CELESTIAL_SPRITES.rogue_planet
    : CELESTIAL_SPRITES.cratered_asteroid;
}

export function getPhenomenonSprite(id: PhenomenonId): ImageSourcePropType {
  switch (id) {
    case 'quasar_jet':
      return CELESTIAL_SPRITES.quasar_jet;
    case 'gravitational_lens':
      return CELESTIAL_SPRITES.warp_lens;
    case 'coronal_mass_ejection':
      return CELESTIAL_SPRITES.sun_orb;
  }
}
