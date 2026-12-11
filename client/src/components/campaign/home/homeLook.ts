/**
 * The lands the Início can stand on: the art of one card (Scryfall's art crop, unaltered), graded with a palette, with its own mist and drifting
 * particles. One is drawn at each visit. When the art cannot be loaded the palette alone paints the scene.
 */

export type ParticleKind = 'fireflies' | 'embers' | 'sparks' | 'ash' | 'snow' | 'petals' | 'stars' | 'aether' | 'motes' | 'spores' | 'neon';

export interface HomeLook {
  /** The card whose art is the landscape (an English card name). */
  art: string;
  /** Sky and light, the land in between, the shadow at the bottom (hex). */
  sky: string;
  mid: string;
  deep: string;
  /** Glows and highlights. */
  accent: string;
  /** The mist that drifts over the land (rgb triplet "r, g, b"). */
  mist: string;
  particles: ParticleKind;
}

export const HOME_LOOKS: Readonly<Record<string, HomeLook>> = {
  oldmirrodin: { art: 'Darksteel Citadel', sky: '#f2c9a0', mid: '#6b5a4a', deep: '#0d0a08', accent: '#ffb070', mist: '235, 205, 180', particles: 'sparks' },
  kamigawa: { art: "Minamo, School at Water's Edge", sky: '#ffd6e6', mid: '#3a4f6b', deep: '#060a12', accent: '#ffc2da', mist: '225, 210, 235', particles: 'petals' },
  oldravnica: { art: 'Vitu-Ghazi, the City-Tree', sky: '#e8d9a8', mid: '#4a5a3a', deep: '#0a0d08', accent: '#ffd27a', mist: '220, 215, 190', particles: 'spores' },
  timespiral: { art: 'Academy Ruins', sky: '#bfe0ff', mid: '#4a3f6b', deep: '#08061a', accent: '#9fd0ff', mist: '200, 210, 240', particles: 'motes' },
  lorwyn: { art: 'Gilt-Leaf Palace', sky: '#f3d27a', mid: '#3e6b2f', deep: '#0b140a', accent: '#ffe08a', mist: '214, 232, 170', particles: 'fireflies' },
  alara: { art: 'Arcane Sanctum', sky: '#ffc27a', mid: '#6b3d7a', deep: '#0f0816', accent: '#ffcf8a', mist: '255, 214, 170', particles: 'motes' },
  zendikar: { art: 'Misty Rainforest', sky: '#a8ecff', mid: '#2a6f6a', deep: '#051314', accent: '#8ff0ff', mist: '190, 235, 240', particles: 'motes' },
  mirrodin: { art: 'Inkmoth Nexus', sky: '#d9e6ee', mid: '#4d5d6b', deep: '#090d12', accent: '#b9f5c9', mist: '200, 215, 225', particles: 'sparks' },
  innistrad: { art: 'Moorland Haunt', sky: '#cfc8ff', mid: '#2c2547', deep: '#06050c', accent: '#d8d0ff', mist: '190, 185, 225', particles: 'ash' },
  ravnica: { art: 'Hallowed Fountain', sky: '#ffdcaa', mid: '#5a4a3a', deep: '#100c08', accent: '#ffd690', mist: '235, 220, 200', particles: 'motes' },
  theros: { art: 'Nykthos, Shrine to Nyx', sky: '#fff2c2', mid: '#2f4f8f', deep: '#040716', accent: '#bcd2ff', mist: '170, 190, 255', particles: 'stars' },
  tarkir: { art: 'Flooded Strand', sky: '#ffd08f', mid: '#8a4b2a', deep: '#140905', accent: '#ffb46b', mist: '255, 210, 170', particles: 'embers' },
  eldrazi: { art: 'Sea Gate Wreckage', sky: '#c4b0ff', mid: '#3b2a55', deep: '#07040e', accent: '#c6a8ff', mist: '190, 170, 235', particles: 'ash' },
  kaladesh: { art: "Inventors' Fair", sky: '#9ff5ff', mid: '#9a6a34', deep: '#0a1214', accent: '#7ff2ff', mist: '180, 240, 245', particles: 'aether' },
  ixalan: { art: 'Dragonskull Summit', sky: '#c4ffaa', mid: '#2f6b3a', deep: '#04110a', accent: '#ffd36b', mist: '190, 235, 190', particles: 'spores' },
  war: { art: 'Interplanar Beacon', sky: '#ffb990', mid: '#6a2f2f', deep: '#120505', accent: '#ff9a6b', mist: '240, 190, 170', particles: 'embers' },
  tales: { art: 'Castle Ardenvale', sky: '#ffe3f1', mid: '#6d4f8f', deep: '#0b0713', accent: '#ffc4e4', mist: '245, 215, 235', particles: 'petals' },
  planes2021: { art: 'Axgard Armory', sky: '#d6ecff', mid: '#3d5a7a', deep: '#060b13', accent: '#bfe3ff', mist: '215, 230, 245', particles: 'snow' },
  newplanes: { art: 'Otawara, Soaring City', sky: '#ff8ad9', mid: '#3a2f6b', deep: '#070513', accent: '#7ff0ff', mist: '230, 190, 245', particles: 'neon' },
  bloomburrow: { art: 'Three Tree City', sky: '#ffe2a8', mid: '#5a7a3a', deep: '#0c1208', accent: '#ffd98a', mist: '240, 225, 180', particles: 'fireflies' },
  dragonstorm: { art: 'Mistrise Village', sky: '#c8d8ff', mid: '#4a3a6b', deep: '#080614', accent: '#ffb46b', mist: '210, 205, 240', particles: 'embers' },
  newera: { art: 'Ba Sing Se', sky: '#fff0c8', mid: '#3a6b5a', deep: '#06110d', accent: '#9ff0d0', mist: '220, 240, 225', particles: 'stars' },
  endofera: { art: 'The Mycosynth Gardens', sky: '#d4ffd4', mid: '#3d4a3d', deep: '#040705', accent: '#b8ffb0', mist: '205, 240, 205', particles: 'spores' },
};
