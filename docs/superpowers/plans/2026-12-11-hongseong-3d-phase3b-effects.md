# 홍성 탐험대 3D — Phase 3b: Small Effects Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the spec's small effects. The place sparkles when you arrive. A fast car kicks up dust. A plane draws cloud trails from its wingtips. Trees sway in the wind.

**Architecture:** A new `app3d/src/world/effects.js` holds the particles. Its core is a pure, fixed-size pool with emit and step functions, tested with node. The pool draws as two `THREE.Points` objects: additive for sparkle, normal for dust and cloud. Each frame, `main.js` tells the layer about arrivals and passes the player's state. The tree wind is a vertex offset added to the trees' existing material with `onBeforeCompile`, driven by a time uniform.

**Tech Stack:** Three.js 0.187, Vite 8, `node --test`.

**Spec:** `docs/superpowers/specs/2026-11-19-hongseong-3d-design.md`
- §6 더할 것, 효과: "도착할 때 반짝임, 자동차 먼지, 비행기 구름 꼬리, 장소 빛기둥". The light pillars already exist in `places.js`.
- §6 더할 것, 나무: "바람에 흔들림". Tree kinds and season colours are left to a later slice.
- §12 step 3.

## Design calls
- **Particles.** All effects share one pool of at most `MAX_PARTICLES = 600`. Nothing is allocated per frame. When the pool is full, a new particle replaces the oldest one.
- **Arrival sparkle.** On arrival, 40 particles burst from 2 m to 30 m above the place's ground. They rise 8–20 m/s with a little spread, fall under gravity at 9 m/s², and fade over 1.2 s. Colour: the place's pin colour, mixed with white.
- **Car dust.** For `car` and `supercar` on the ground, while speed is above 0.35 × `speedMax`. Puffs leave from the two rear corners of the vehicle, about `rate = 30 /s × speedRatio`. Each puff grows from 3 m to 9 m and fades over 0.9 s. Colour: a warm grey (`#cbbd9f`) at opacity 0.35 at most.
- **Plane cloud trail.** For `slowplane` and `plane` while flying, when speed is above 0.5 × `speedMax`. Each wingtip leaves 20 particles per second. Each lives 1.6 s, starts at 2 m, grows to 5 m and fades from 0.55 opacity. Colour: white.
- **Tree wind.** Each vertex moves sideways by `amp × (y / treeHeight)² × sin(ωt + phase)`.
  - The phase comes from the instance's world x and z, so neighbouring trees are not in step.
  - The settings are `amp = 0.9 m`, `ω = 1.3 rad/s`, plus a second, smaller term: `0.3 m` at `ω = 2.9`.
  - The trunk base never moves.
- **Reduced motion** (`움직임 줄이기` or `prefers-reduced-motion`): no particles are emitted, live particles are cleared, and the wind amplitude is 0. The setting follows the same live flag as `Actors.reduced`.
- **Quality.** On `low` quality, half the emission and half the cap. The light pillars are left as they are.

## Global Constraints
- Simulation, speeds, arrivals, saves and the HUD are unchanged. Effects only read state.
- Frame-rate independence. A burst stepped at dt 1/120, 1/30 and 1/10 for 1 s ends with the same live count (±2) and the same mean height (±1 m). Emission is by accumulated time, not per frame.
- Never more than `MAX_PARTICLES` live. Nothing is allocated in the per-frame step.
- Particles never block input or the camera. They do not write depth: `depthWrite: false`.
- Don't edit `app2d/` (it is frozen). Root `package.json` `version` stays 1.3.6. Don't edit pokju-edu.

## Review Focus
1. Reduced motion: no new particles, live ones cleared at once, and tree sway 0.
2. The sparkle fires once per arrival. That includes the landing arrival (main.js ~l.571), but not every frame while the player is held at a place, and not after a teleport or at boot.
3. Dust only on the ground (car or supercar), and trails only while flying. Nothing for walk, bike or boat, and nothing during the ferry voyage.
4. The pool caps, and live counts stay the same across frame rates.
5. Trees: the trunk base is fixed, nothing jumps when the time wraps, and frame time does not change in a way you can measure.

---

### Task 1: The particle pool and the arrival sparkle

**Files:**
- Create: `app3d/src/world/effects.js`
- Create: `app3d/tests/effects.test.js`
- Modify: `app3d/src/main.js` (construct the layer next to `Actors`; call `update`; call `sparkle(place)` beside `G.ctl.onArrive` at ~l.439 and ~l.571; pass the live reduced flag at ~l.651)

**Interfaces:**
- Produces:
  - `export const MAX_PARTICLES = 600`
  - `createPool(cap) -> pool`. Typed arrays for position, velocity, age, life, size0, size1, alpha0, colour and kind, plus `live`.
  - `emit(pool, p) -> index`. It reuses the oldest particle when the pool is full.
  - `stepPool(pool, dt, gravity)`. It ages particles, moves them and retires the dead ones by swap-remove.
  - `burst(pool, at, color, rng) -> count`. The sparkle described in Design calls.
  - `class EffectsLayer`:
    - `constructor(scene, { reduced, quality })`
    - `sparkle(place)`
    - `update(player, dt, t)`
    - `set reduced(v)`
    - `setQuality(q)`
- An `rng` parameter is injectable for tests. The default is `Math.random`.

- [ ] **Step 1: Write the failing tests:**
  - `emit fills up to the cap and then replaces the oldest`
  - `stepPool retires a particle when age >= life and keeps the live ones packed`
  - `a burst gives 40 particles that rise, fall and are gone by 1.2 s`
  - `a burst stepped at dt 1/120, 1/30, 1/10 has the same live count (±2) and mean height (±1 m) at 0.6 s`
  - `reduced: sparkle() emits nothing and turning reduced on clears live particles`
  - `stepPool allocates nothing` (the typed-array identities are unchanged after 1000 steps)
- [ ] **Step 2: Run** `node --test app3d/tests/effects.test.js`. Expect FAIL.
- [ ] **Step 3: Implement.**
  - Draw with two `THREE.Points` and one small radial-gradient `CanvasTexture`.
  - Use attributes for position, size and colour with alpha. Each frame, copy the live range into the attributes and set the draw range.
  - Size attenuation is on.
  - Wire the layer into `main.js`. `main.js` already knows the arrival moments; call `sparkle` exactly there.
- [ ] **Step 4: Run** `npm run test:3d && npm test && npm run build`. Expect PASS.
- [ ] **Step 5: Commit** `feat(3d): places sparkle when the explorer arrives`.

### Task 2: Car dust and plane cloud trails

**Files:**
- Modify: `app3d/src/world/effects.js`
- Modify: `app3d/tests/effects.test.js`

**Interfaces:**
- Consumes:
  - Task 1's pool.
  - `player.mode`, `speed`, `h`, `heading`, `x` and `y`.
  - `speedMax(p)` from `sim/player.js`.
  - The rendered vehicle position. Read it from the same transform `Actors` uses (`toRender`). Do not duplicate the maths.
- Produces:
  - `dustRate(player) -> particles/s`. It is 0 unless the mode is car or supercar, on the ground, with speed above 0.35 × `speedMax`.
  - `trailRate(player) -> particles/s per wingtip`. It is 0 unless the player is flying with speed above 0.5 × `speedMax`.
  - `EffectsLayer.update` emits by accumulated time.

- [ ] **Step 1: Write the failing tests:**
  - `dustRate is 0 for walk, bike, boat, a slow car and a flying plane, and grows with speed for car and supercar`
  - `trailRate is 0 on the ground and below half speed`
  - `emission by accumulated time: 1 s at dt 1/120 and at dt 1/10 emits the same count (±1)`
  - `dust puffs spawn behind the car (in the half-space opposite its heading)`
  - `reduced: no dust, no trail`
  - `low quality halves the emission`
- [ ] **Step 2: Run** the effects tests. Expect FAIL.
- [ ] **Step 3: Implement.** No emission during the ferry voyage: `main.js` passes `G.voyage`, or the layer is not updated with a player then.
- [ ] **Step 4: Run** `npm run test:3d && npm test && npm run build`. Expect PASS.
- [ ] **Step 5: Commit** `feat(3d): fast cars raise dust and planes draw cloud trails`.

### Task 3: Trees sway in the wind

**Files:**
- Modify: `app3d/src/world/props.js` (the tree material, ~l.59)
- Modify: `app3d/tests/props.test.js`
- Modify: `app3d/src/main.js` (pass `t` and the reduced flag)

**Interfaces:**
- Produces:
  - `windOffset(yRatio, t, phase, amp) -> metres`. This is the JS twin of the shader formula, exported for tests.
  - `Props.setWind(t, reduced)`. It sets the uniforms `uWindTime` and `uWindAmp`.
  - The shader injection goes through `treeMat.onBeforeCompile`. It uses `instanceMatrix` for the world-space phase.

- [ ] **Step 1: Write the failing tests:**
  - `windOffset is 0 at the base (yRatio 0) and at most 1.2 m at the top`
  - `neighbouring phases differ` (two instance positions 20 m apart give different offsets at the same t)
  - `setWind(t, true) sets uWindAmp 0; setWind(t, false) sets 0.9`
  - `the tree material's onBeforeCompile injects the wind into begin_vertex` (run it on a stub shader and look for `uWindTime` in the output)
- [ ] **Step 2: Run** `node --test app3d/tests/props.test.js`. Expect FAIL.
- [ ] **Step 3: Implement.** The tree height for `yRatio` comes from the tree geometry's bounding box; compute it once. Keep `flatShading`; normals are not recomputed.
- [ ] **Step 4: Run** `npm run test:3d && npm test && npm run build`. Expect PASS.
- [ ] **Step 5: Commit** `feat(3d): trees sway in the wind`.

### Task 4: Effects in the smoke, preview frames, full smoke

**Files:**
- Modify: `app3d/tests/smoke.mjs`

- [ ] **Step 1: Add smoke checks (desktop):**
  - **Arrival:** an arrival at a place makes the live particle count rise above 30 within 0.3 s and fall to 0 by 2 s. Read it through a read-only getter on `window.__hs3d`.
  - **Teleport:** no sparkle after a teleport.
  - **Car:** a car driven fast on a road has dust (live > 0). At rest it has none.
  - **Plane:** a plane flying fast has trails. On the ground it has none.
  - **Reduced:** with `움직임 줄이기` on, all of the above give 0, and the tree wind amplitude is 0.
  - **Frame time:** the 2 s frame-time median with effects on stays within 15 % of the same scene with effects off (`?fx=0` is not needed; compare reduced on and off).
  - **Preview shots:** `effects-sparkle.png`, `effects-dust.png`, `effects-trail.png`.
- [ ] **Step 2: Run** `SMOKE_ONLY=desktop` until it passes. Then run the full smoke once at the four viewports (`SMOKE_OUT=<scratchpad>/p3b-final`).
- [ ] **Step 3: Run** `npm test && npm run test:3d && npm run build && node tools/build/copy-2d.mjs --check`. Expect PASS.
- [ ] **Step 4: Commit** `test(3d): smoke checks for effects; preview shots`.
