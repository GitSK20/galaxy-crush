# Sector 2 Design — Event Horizon (Levels 21–40)

Design specification for the second playable Observatory Hub restoration sector in **Galaxy Crush**, continuing directly from **Sector 1: Solar Galaxy**.

---

## 1. Visual Direction & Palette

| Token | Value | Purpose |
|---|---|---|
| `bg_deep` | `#04020B` | Deep interstellar void behind HUD & board |
| `bg_mid` | `#110926` | Subtle violet-indigo horizon haze |
| `accent_primary` | `#F5B84B` | Accretion-disk amber gold (`BUILD` chips, photon glow, completion modal) |
| `accent_secondary` | `#7CE0FF` | Blueprint wireframe cyan & pulsar relativistic beam accent |
| `danger_accent` | `#B56EFF` | Event-horizon distortion & gravitational hazard tint |

**Audio identity (already in `assets/sounds/`):**
- Ambient loop: **NASA Chandra Perseus Black Hole** (`nasa_perseus_blackhole.mp3`)
- Matches: **NASA Cassini Saturn Radio** (`nasa_saturn_match.wav`, `nasa_blackhole_match.wav`, `nasa_nebula_match.wav`, `nasa_combo_real.wav`) & **Saturn Lightning** (`nasa_lightning_pulsar.wav`)

---

## 2. Observatory Hub Restoration (36 Stars Total)

Mirroring Sector 1's 2-layer **Wireframe (`0%`) → Restored (`100%`)** Skia mask architecture ([`assets/data/sectors/sector_02_event_horizon.json`](assets/data/sectors/sector_02_event_horizon.json)):

| # | Module ID | Label | Cost | Anchor `(x, y)` | Station Component |
|---:|---|---|---:|---|---|
| 1 | `heat_shield` | **HEAT SHIELD** | `4 ★` | `[0.30, 0.44]` | Curved parabolic thermal shield facing the black hole |
| 2 | `tether_pylon` | **TETHER PYLON** | `5 ★` | `[0.49, 0.57]` | Lower vertical stabilization pylon below the core |
| 3 | `spectrometer` | **SPECTROMETER** | `6 ★` | `[0.66, 0.42]` | Upper-right gold-trussed spectrometer boom & dish |
| 4 | `lensing_array` | **LENSING ARRAY** | `6 ★` | `[0.73, 0.54]` | Right hexagonal mirror interferometer ring & mast |
| 5 | `time_vault` | **TIME VAULT** | `7 ★` | `[0.33, 0.56]` | Large pressurized atomic-clock vault module |
| 6 | `containment_ring` | **CONTAINMENT RING** | `8 ★` | `[0.49, 0.65]` | Superconducting lower toroidal magnetic ring |

**Total Stars Required:** `4 + 5 + 6 + 6 + 7 + 8 = 36 ★` *(escalating +33% from Sector 1's 27 stars)*.

**Sector 2 Completion Reward:**
- **`+750` Coins**
- **`+3` Ion Thruster** (`ion_hammer` / **CME Blast**)
- **`+2` Probe Beam** (`row_rocket` / **Quasar Jet**)
- **`+2` Warp Lens** (`warp_shuffle` / **Grav Lens**)

*(Unlocks placeholder teaser for **Sector 3: Neutron Drift**.)*

---

## 3. Active Board Tiles & Phenomena

All 20 Sector 2 levels run on the **deep-space astrophysics tile pool**:
- `spiral_galaxy` — Barred Spiral Galaxy (`7°/s` rotation)
- `ringed_gas_giant` — Ringed Gas Giant (`±3.5°` gentle sway)
- `black_hole` — Regular matchable Black Hole (`40°/s` spin)
- `planetary_nebula` — Planetary Nebula (soft breathe + shimmer)
- `pulsar` — Pulsar (`±5°` sway + `pow(sin, 4)` strobe flash)

**Bottom Phenomena Dock:**
- **`CME Blast`** (`coronal_mass_ejection`) — 3 × 3 solar flare shockwave
- **`Quasar Jet`** (`quasar_jet`) — Full-row relativistic beam
- **`Grav Lens`** (`gravitational_lens`) — Spacetime warp shuffle

---

## 4. Sector 2 Mechanics & Hazards

1. **Rogue Planets (1-HP & armored 2-HP)** — Existing immovable hazard already supported in engine (`hazards: [{ type: 'rogue_planet', cells, hp }]`).
2. **Double-Layer Cosmic Ice** — Represents frozen accretion shells protecting targets underneath.
3. **New Concept — Event Horizon Well (optional Phase 2 mechanic):**
   - 2–4 marked cells encircled by a faint violet Einstein ring.
   - Matching directly inside a well awards **`2×` points** and cracks adjacent Rogue Planets automatically.
4. **New Concept — Time-Dilation Move Boost (optional Phase 2 mechanic):**
   - Completing a **Black Hole + Supernova** combo restores **`+2` bonus moves** (once per level).

---

## 5. Planned Level Curve (Levels 21–40)

| Lvl | Name | Moves | Layout / Hazard Twist | Primary Targets |
|---:|---|---:|---|---|
| **21** | Outer Orbit | 20 | Clean intro board | `18` Black Holes + `16` Galaxies |
| **22** | Horizon Rim | 21 | 4× 1-HP Rogue Planets (corners) | `4` Rogue Planets + `16` Pulsars |
| **23** | Photon Ring | 22 | 1-layer Ice ring (12 cells) | `12` Ice + `18` Black Holes |
| **24** | Twin Jets | 22 | Clean board (high-combo tuning) | `20` Pulsars + `20` Nebulae |
| **25** | Tidal Barrier | 23 | Horizontal wall of 4× Rogue Planets | `4` Rogue Planets + `22` Gas Giants |
| **26** | Deep-Field Drop | 24 | `3` Voyager Probes + 2× Rogue Planets | `3` Probes + `2` Rogue Planets |
| **27** | Frozen Disk | 24 | 2-layer Ice arc across middle rows | `16` Ice hits + `18` Black Holes |
| **28** | Accretion Cross | 25 | X-pattern of 1-HP Rogue Planets (5) | `5` Rogue Planets + Score `5,200` |
| **29** | Relativistic Pulse | 24 | Clean high-speed board | `28` Pulsars + `24` Black Holes |
| **30** | **Mid-Boss: Dual Horizon** | 26 | 2× **2-HP** Rogue Planets + 12 Ice | `4` Rogue hits + `12` Ice + `20` Black Holes |
| **31** | Dark Drift | 25 | Scattered 6× 1-HP Rogue Planets | `6` Rogue Planets + `22` Nebulae |
| **32** | Lensing Corridor | 26 | 2 vertical columns of 1-layer Ice | `16` Ice + `24` Galaxies |
| **33** | Core Rescue | 26 | `4` Probes trapped above 4× Rogue Planets | `4` Probes + `4` Rogue Planets |
| **34** | **Pulsar Field *(Built)*** | 22 | 4× Rogue Planets (`[2,3],[2,4],[5,3],[5,4]`) | **`18` Black Holes + `14` Pulsars + `4` Rogue Planets** |
| **35** | Magnetar Rift | 25 | 4× **2-HP** Rogue Planets (diamond) | `8` Rogue hits + `22` Pulsars |
| **36** | Singularity Vault | 27 | 2-layer Ice core (2×4) guarding center | `16` Ice hits + `26` Black Holes |
| **37** | Hawking Array | 27 | `3` Probes + double Ice row at `r6` | `3` Probes + `12` Ice hits |
| **38** | Event Spiral | 28 | Spiral pattern of 8× 1-HP Rogue Planets | `8` Rogue Planets + Score `7,800` |
| **39** | Horizon Storm | 29 | 4× **2-HP** Rogue Planets + 16 Ice | `8` Rogue hits + `16` Ice + `24` Pulsars |
| **40** | **Finale: Gargantua** | 32 | Ice ring + 4× **2-HP** Rogue Planets + `3` Probes | `16` Ice + `8` Rogue hits + `3` Probes + `24` Black Holes |

---

## 6. Signature Board Layout Previews (8 × 8)

Legend: `.` = tile · `i` = 1-layer ice · `I` = 2-layer ice · `r` = 1-HP rogue planet · `R` = 2-HP rogue planet · `P` = probe spawn

```text
Level 30 — Dual Horizon     Level 35 — Magnetar Rift     Level 40 — Gargantua Finale
. . . . . . . .             . . . . . . . .              . P . P . P . .
. . i . . i . .             . . . . . . . .              . i i . . i i .
. i . R . . i .             . . R . . R . .              . i . R R . i .
. . . . . . . .             . . . . . . . .              . . . . . . . .
. . . . . . . .             . . . . . . . .              . . . . . . . .
. i . . R . i .             . . R . . R . .              . i . R R . i .
. . i . . i . .             . . . . . . . .              . i i . . i i .
. . . . . . . .             . . . . . . . .              . . . . . . . .
```

---

## 7. Implementation Checklist (When Ready to Build)

1. **Art pair:** Place cleaned `9:16` pixel-aligned twins into:
   - `assets/hub/hub_s2_wireframe.jpg` (0% cyan blueprint)
   - `assets/hub/hub_s2_restored.jpg` (100% restored station)
   - Adjust `mask_polygon` & `anchor_xy` in [`assets/data/sectors/sector_02_event_horizon.json`](assets/data/sectors/sector_02_event_horizon.json) using a grid overlay.
2. **State schema:** Track per-sector progress (`builtModuleIdsBySector: Record<string, string[]>`, `sectorRewardsClaimed: Record<string, boolean>`, `activeSectorId: string`) so players can switch freely between **Sector 1: Solar Galaxy** and **Sector 2: Event Horizon**.
3. **Levels:** Add Levels `21–33` and `35–40` to [`src/data/levels.ts`](src/data/levels.ts) (Level `34` is already implemented!).
4. **Hub switcher:** Wire **NEXT SECTOR** in [`HomeScreen.tsx`](src/screens/HomeScreen/HomeScreen.tsx) to switch `activeSectorId` to `event_horizon` instead of opening the coming-soon modal.
