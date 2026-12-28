# Galaxy Crush — Level Design & Reference Guide

Complete reference for all playable levels, celestial tiles, obstacles, boosters, scoring rules, and how to author new levels in **Galaxy Crush**.

**Source files:**
- Level definitions: [`src/data/levels.ts`](src/data/levels.ts)
- Sector / galaxy metadata: [`src/data/galaxies.ts`](src/data/galaxies.ts)
- Tile definitions & pools: [`src/data/gameObjects.ts`](src/data/gameObjects.ts)
- Photorealistic sprite mapping: [`src/data/celestialAssets.ts`](src/data/celestialAssets.ts)
- TypeScript schemas: [`src/types/game.ts`](src/types/game.ts)
- Progression, lives & booster costs: [`src/services/storageService.ts`](src/services/storageService.ts)

---

## 1. Board & Core Rules

- **Grid size:** 8 × 8 (`row` `0..7`, `col` `0..7`, `0,0` is top-left).
- **Initial generation:** No automatic starting 3-in-a-row matches; guaranteed at least one legal swap.
- **Gravity:** Surviving tiles fall vertically inside each column segment separated by immovable hazards (`asteroid` / `rogue_planet`).
- **Auto-shuffle:** If a move leaves zero legal swaps, the board automatically shuffles matchable tiles.
- **Lives:** Max `5` lives; `1` life regenerates every `15` minutes.
- **Starting resources:** `500` coins, `3× Ion Thruster`, `2× Probe Beam`, `3× Warp Lens`.
- **Move bonus:** Remaining moves convert to **`+150` points each** on level completion.

---

## 2. Celestial Tiles

### Solar Galaxy Pool (Levels 1–20)
Levels **1–6** use the first **5** tiles (`FIVE_OBJECTS`, excluding `orange_solar`). Levels **7–20** enable all **6** tiles (`SIX_OBJECTS`).

| `GameObjectId` | Display Name | Sprite Asset | Idle Animation |
|---|---|---|---|
| `blue_planet` | Blue Planet (Ringed Gas Giant) | `assets/celestial/ringed_gas_giant.png` | Gentle tilt sway & bob |
| `red_planet` | Red Planet (Planetary Nebula) | `assets/celestial/planetary_nebula.png` | Slow drifting sway & breathe |
| `golden_star` | Golden Star (Solar Orb) | `assets/celestial/sun_orb.png` | Slow solar rotation & pulse |
| `purple_galaxy` | Purple Galaxy (Barred Spiral) | `assets/celestial/spiral_galaxy.png` | Slow galactic spin |
| `green_moon` | Green Alien Moon (Magnetar) | `assets/celestial/magnetar.png` | Electromagnetic pulse & turn |
| `orange_solar` | Orange Solar Orb (Supernova Remnant) | `assets/celestial/supernova_remnant.png` | Slow counter-rotation |

### Pulsar Field Pool (Level 34)
Uses 5 dedicated deep-space astrophysics tiles (`PULSAR_FIELD_OBJECT_IDS`):

| `GameObjectId` | Display Name | Sprite Asset | Idle Animation |
|---|---|---|---|
| `spiral_galaxy` | Spiral Galaxy | `assets/celestial/spiral_galaxy.png` | Slow galactic spin |
| `ringed_gas_giant` | Ringed Gas Giant | `assets/celestial/ringed_gas_giant.png` | Gentle tilt sway & bob |
| `black_hole` | Black Hole *(matchable tile)* | `assets/celestial/black_hole.png` | Relativistic wobble & pulse |
| `planetary_nebula` | Planetary Nebula | `assets/celestial/planetary_nebula.png` | Slow drifting sway & breathe |
| `pulsar` | Pulsar | `assets/celestial/pulsar.png` | Continuous lighthouse spin |

> **Note:** Regular `black_hole` tiles (`objectId: 'black_hole'`) are matchable and count toward objectives. Special-power Black Hole orbs (`tile.special === 'black_hole'`) are created by matching 5 in a line and trigger board-clearing combos.

---

## 3. Obstacles, Hazards & Collectibles

| Type | Config Field | Strength / Behavior | Sprite |
|---|---|---|---|
| **Cosmic Ice** | `iceCells: [row, col, layers]` | `1` or `2` layers underneath a tile. Matching a tile on top cracks 1 layer. | Translucent frost overlay |
| **Asteroid** | `asteroidCells: [row, col, hp]` | `1` or `2` HP immovable blocker. Damaged by adjacent matches or blasts. | `cratered_asteroid.png` |
| **Rogue Planet** | `hazards: [{ type: 'rogue_planet', cells, hp }]` | `1` HP dark-blue immovable hazard. Damaged by adjacent matches or phenomena blasts. | `rogue_planet.png` |
| **Probe Collectible** | `componentCount: number` | Indestructible spaceship part spawned near the top. Falls down and is collected when reaching row `7`. | `deep_space_probe.png` |

---

## 4. Special Powers & Boosters

### Match-Created Special Powers
- **4 in a row/column:** `rocket_h` / `rocket_v` — clears an entire row or column.
- **L / T intersection:** `supernova` — blasts a 3 × 3 area.
- **5 in a straight line:** `black_hole` — clears all tiles of the swapped color.
- **Special + Special combos:** `Cross Rocket`, `Plasma Cross` (3 rows + 3 cols), `Mega Supernova` (5 × 5), `Singularity Storm`, and `Cosmic Wipe` (Black Hole + Black Hole clears the whole board).

### Bottom Booster Dock (and Pulsar Field Phenomena)

| Slot (`BoosterId`) | Solar Galaxy Name | Cost | Effect | Pulsar Field (`availablePhenomena`) | Pulsar Field Effect |
|---|---|---:|---|---|---|
| `ion_hammer` | Ion Thruster | `100` | Zaps 1 target tile | `coronal_mass_ejection` (**CME Blast**) | **3 × 3** solar flare shockwave |
| `row_rocket` | Probe Beam | `150` | Clears 1 entire row | `quasar_jet` (**Quasar Jet**) | Clears 1 entire row |
| `warp_shuffle` | Warp Lens | `80` | Shuffles all matchable tiles | `gravitational_lens` (**Grav Lens**) | Shuffles using active pool |

---

## 5. Complete Playable Level Table (21 Levels)

All star thresholds are `[1-star, 2-star, 3-star]`. Completing all objectives always awards at least **1 star**.

### Solar Galaxy (Levels 1–20)

| Lvl | Name | Moves | Tiles | Obstacles / Layout | Objectives | Star Thresholds | Reward (+3★ Bonus) |
|---:|---|---:|---:|---|---|---|---|
| **1** | Starlight Launch | 18 | 5 | Clean board | Score `1,400` | 1,400 / 2,400 / 3,800 | 80 (+50) |
| **2** | Golden Shower | 20 | 5 | Clean board | `18` Golden Stars | 1,600 / 2,800 / 4,200 | 90 (+55) |
| **3** | Frost Orbit | 20 | 5 | Ice `r3–4, c2–5` (1-layer, 8 cells) | Break `8` Ice | 1,800 / 3,100 / 4,600 | 100 (+60) |
| **4** | Twin Worlds | 22 | 5 | Clean board | `18` Blue + `18` Red | 2,200 / 3,600 / 5,200 | 110 (+65) |
| **5** | Rock Field | 22 | 5 | 6 Asteroids (1 HP) | Destroy `6` Asteroids | 2,400 / 3,900 / 5,600 | 120 (+70) |
| **6** | Shuttle Parts | 24 | 5 | `3` Probes spawned at top | Collect `3` Parts | 2,500 / 4,200 / 6,000 | 130 (+75) |
| **7** | Glacier Belt | 24 | 6 | Ice `r2–5, c2–5` (1-layer, 16 cells) | Break `16` Ice | 2,800 / 4,600 / 6,600 | 135 (+80) |
| **8** | Solar Flare | 24 | 6 | Clean board | `22` Solar + `22` Stars | 3,000 / 4,900 / 7,000 | 140 (+80) |
| **9** | Meteor Ring | 25 | 6 | 8 Asteroids forming center ring | Destroy `8` Asteroids + Score `3,200` | 3,200 / 5,200 / 7,400 | 145 (+85) |
| **10** | Alien Signal | 25 | 6 | Clean board | `24` Moons + `24` Galaxies | 3,400 / 5,500 / 7,800 | 160 (+90) |
| **11** | Cryo Core | 26 | 6 | Ice `r2–5, c3–4` (**2-layer**, 16 hits) | Break `16` Ice | 3,600 / 5,900 / 8,400 | 165 (+95) |
| **12** | Supply Drop | 26 | 6 | `4` Probes + Ice bar `r6, c1–6` | Collect `4` Parts + Break `6` Ice | 3,800 / 6,200 / 8,800 | 170 (+95) |
| **13** | Boulder Barrier | 26 | 6 | Horizontal wall: 4× 2-HP + 4× 1-HP Asteroids | Destroy `12` Asteroid hits | 4,000 / 6,500 / 9,200 | 175 (+100) |
| **14** | Star Cluster | 26 | 6 | Clean board | Score `5,000` + `26` Stars | 5,000 / 7,600 / 10,600 | 185 (+105) |
| **15** | Frozen Fortress | 27 | 6 | 4 corner Ice blocks (2×2 each, 16 cells) | Break `16` Ice + `26` Red | 4,600 / 7,400 / 10,500 | 195 (+110) |
| **16** | Debris Drift | 28 | 6 | `3` Probes + 2× 2-HP & 4× 1-HP Asteroids | Collect `3` Parts + `8` Asteroid hits | 4,800 / 7,800 / 11,000 | 205 (+115) |
| **17** | Nova Storm | 27 | 6 | Ice `r3–4, c3–4` (**2-layer**) | `28` Blue + `28` Solar | 5,400 / 8,400 / 12,000 | 215 (+120) |
| **18** | Ice Titan | 28 | 6 | Outer ring: 1- & **2-layer** Ice (16 hits) | Break `16` Ice | 5,600 / 8,800 / 12,600 | 225 (+125) |
| **19** | Asteroid Citadel | 29 | 6 | 4× 2-HP + 2× 1-HP Asteroids | `10` Asteroid hits + `28` Stars | 6,000 / 9,400 / 13,400 | 240 (+135) |
| **20** | Solar Nexus | 32 | 6 | Ice core (`2-layer`) + 4 Asteroids + `3` Probes | Break `16` Ice + `6` Asteroid hits + `3` Parts | 7,200 / 11,200 / 15,800 | 350 (+200) |

### Pulsar Field Sector (Featured Level 34)

| Lvl | Name | Moves | Tiles | Hazards | Phenomena | Objectives | Star Thresholds | Reward (+3★ Bonus) |
|---:|---|---:|---:|---|---|---|---|---|
| **34** | Pulsar Field | 22 | 5 (`PULSAR_FIELD_OBJECT_IDS`) | 4× `rogue_planet` at `[2,3], [2,4], [5,3], [5,4]` | `quasar_jet`, `gravitational_lens`, `coronal_mass_ejection` | `18` Black Holes + `14` Pulsars + `4` Rogue Planets | 3,200 / 5,400 / 8,200 | 260 (+160) |

*(Accessible immediately from the Home screen via **Level 34 · Pulsar Field** or **Galaxy Map → Featured Sector · Pulsar Field**.)*

---

## 6. Signature Board Layouts (8 × 8)

Legend: `.` = normal tile · `i` = 1-layer ice · `I` = 2-layer ice · `a` = 1-HP asteroid · `A` = 2-HP asteroid · `R` = rogue planet · `P` = probe spawn row

```text
Level 11 — Cryo Core       Level 13 — Boulder Barrier    Level 18 — Ice Titan
. . . . . . . .            . . . . . . . .               . . . . . . . .
. . . . . . . .            . . . . . . . .               . . i I I i . .
. . . I I . . .            . . . . . . . .               . i . . . . i .
. . . I I . . .            . A a . . a A .               . . . . . . . .
. . . I I . . .            . . A a a A . .               . . . . . . . .
. . . I I . . .            . . . . . . . .               . i . . . . i .
. . . . . . . .            . . . . . . . .               . . i I I i . .
. . . . . . . .            . . . . . . . .               . . . . . . . .

Level 20 — Solar Nexus     Level 34 — Pulsar Field
. P . P . P . .            . . . . . . . .
. . . . . . . .            . . . . . . . .
. a . . . . a .            . . . R R . . .
. . I I I I . .            . . . . . . . .
. . I I I I . .            . . . . . . . .
. A . . . . A .            . . . R R . . .
. . . . . . . .            . . . . . . . .
. . . . . . . .            . . . . . . . .
```

---

## 7. Galaxy / Sector Roadmap

| Galaxy ID | Name | Level Range | Status |
|---|---|---|---|
| `solar` | Solar Galaxy | `1–20` | Playable |
| `ice` | Ice Galaxy | `21–35` | Planned |
| `pulsar_field` | Pulsar Field | `34` | Playable (Featured) |
| `volcano` | Volcano Galaxy | `36–50` | Planned |
| `alien` | Alien Galaxy | `51–65` | Planned |
| `dark` | Dark Galaxy | `66–80` | Planned |
| `crystal` | Crystal Galaxy | `81–95` | Planned |
| `quantum` | Quantum Galaxy | `96–110` | Planned |

---

## 8. How to Add a New Level

Append a `LevelConfig` object to `LEVELS` in [`src/data/levels.ts`](src/data/levels.ts):

```ts
{
  id: 35,
  galaxyId: 'pulsar_field',
  sector: 'Pulsar Field',
  name: 'Magnetar Rift',
  subtitle: 'Break rogue worlds & gather Pulsars',
  moves: 24,
  starThresholds: [3800, 6200, 9400],
  coinReward: 270,
  threeStarBonus: 170,
  availableObjects: PULSAR_FIELD_OBJECT_IDS,
  availablePhenomena: ['quasar_jet', 'gravitational_lens', 'coronal_mass_ejection'],
  hazards: [
    { type: 'rogue_planet', cells: [[2, 2], [2, 5], [5, 2], [5, 5]], hp: 1 },
  ],
  objectives: [
    { id: 'obj_pulsar', type: 'clear_object', target: 18, objectId: 'pulsar', label: 'Pulsar' },
    { id: 'obj_rogue', type: 'destroy_asteroids', target: 4, label: 'Rogue' },
  ],
}
```

### Recommended Next Variety Upgrades
- **Custom board silhouettes:** Add an optional `blockedCells?: [number, number][]` mask to carve diamond, ring, hourglass, or island board shapes.
- **Per-sector sky backdrops:** Pair each upcoming galaxy with its own subtle tint/nebula asset.
- **Progression unlock cap:** Update the `Math.min(20, levelId + 1)` cap in [`src/hooks/useProgress.tsx`](src/hooks/useProgress.tsx) when adding contiguous levels beyond Level 20.
