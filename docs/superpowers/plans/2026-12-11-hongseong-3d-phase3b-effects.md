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
> The numbers for particles below were written before the game's speeds were looked at (the car does 312 m/s, the jet 1248) and gave dots. What was built instead is in "결과" at the end; `effects.js` holds the values.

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

- [x] **Step 1: Write the failing tests:**
  - `emit fills up to the cap and then replaces the oldest`
  - `stepPool retires a particle when age >= life and keeps the live ones packed`
  - `a burst gives 40 particles that rise, fall and are gone by 1.2 s`
  - `a burst stepped at dt 1/120, 1/30, 1/10 has the same live count (±2) and mean height (±1 m) at 0.6 s`
  - `reduced: sparkle() emits nothing and turning reduced on clears live particles`
  - `stepPool allocates nothing` (the typed-array identities are unchanged after 1000 steps)
- [x] **Step 2: Run** `node --test app3d/tests/effects.test.js`. Expect FAIL.
- [x] **Step 3: Implement.**
  - Draw with two `THREE.Points` and one small radial-gradient `CanvasTexture`.
  - Use attributes for position, size and colour with alpha. Each frame, copy the live range into the attributes and set the draw range.
  - Size attenuation is on.
  - Wire the layer into `main.js`. `main.js` already knows the arrival moments; call `sparkle` exactly there.
- [x] **Step 4: Run** `npm run test:3d && npm test && npm run build`. Expect PASS.
- [x] **Step 5: Commit** `feat(3d): places sparkle when the explorer arrives`.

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

- [x] **Step 1: Write the failing tests:**
  - `dustRate is 0 for walk, bike, boat, a slow car and a flying plane, and grows with speed for car and supercar`
  - `trailRate is 0 on the ground and below half speed`
  - `emission by accumulated time: 1 s at dt 1/120 and at dt 1/10 emits the same count (±1)`
  - `dust puffs spawn behind the car (in the half-space opposite its heading)`
  - `reduced: no dust, no trail`
  - `low quality halves the emission`
- [x] **Step 2: Run** the effects tests. Expect FAIL.
- [x] **Step 3: Implement.** No emission during the ferry voyage: `main.js` passes `G.voyage`, or the layer is not updated with a player then.
- [x] **Step 4: Run** `npm run test:3d && npm test && npm run build`. Expect PASS.
- [x] **Step 5: Commit** `feat(3d): fast cars raise dust and planes draw cloud trails`.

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

- [x] **Step 1: Write the failing tests:**
  - `windOffset is 0 at the base (yRatio 0) and at most 1.2 m at the top`
  - `neighbouring phases differ` (two instance positions 20 m apart give different offsets at the same t)
  - `setWind(t, true) sets uWindAmp 0; setWind(t, false) sets 0.9`
  - `the tree material's onBeforeCompile injects the wind into begin_vertex` (run it on a stub shader and look for `uWindTime` in the output)
- [x] **Step 2: Run** `node --test app3d/tests/props.test.js`. Expect FAIL.
- [x] **Step 3: Implement.** The tree height for `yRatio` comes from the tree geometry's bounding box; compute it once. Keep `flatShading`; normals are not recomputed.
- [x] **Step 4: Run** `npm run test:3d && npm test && npm run build`. Expect PASS.
- [x] **Step 5: Commit** `feat(3d): trees sway in the wind`.

### Task 4: Effects in the smoke, preview frames, full smoke

**Files:**
- Modify: `app3d/tests/smoke.mjs`

- [x] **Step 1: Add smoke checks (desktop):**
  - **Arrival:** an arrival at a place makes the live particle count rise above 30 within 0.3 s and fall to 0 by 2 s. Read it through a read-only getter on `window.__hs3d`.
  - **Teleport:** no sparkle after a teleport.
  - **Car:** a car driven fast on a road has dust (live > 0). At rest it has none.
  - **Plane:** a plane flying fast has trails. On the ground it has none.
  - **Reduced:** with `움직임 줄이기` on, all of the above give 0, and the tree wind amplitude is 0.
  - **Frame time:** the 2 s frame-time median with effects on stays within 15 % of the same scene with effects off (`?fx=0` is not needed; compare reduced on and off).
  - **Preview shots:** `effects-sparkle.png`, `effects-dust.png`, `effects-trail.png`.
- [x] **Step 2: Run** `SMOKE_ONLY=desktop` until it passes. Then run the full smoke once at the four viewports (`SMOKE_OUT=<scratchpad>/p3b-final`).
- [x] **Step 3: Run** `npm test && npm run test:3d && npm run build && node tools/build/copy-2d.mjs --check`. Expect PASS.
- [x] **Step 4: Commit** `test(3d): smoke checks for effects; preview shots`.

## 진행 상황 (2026-12-11 04:20 KST)

3b는 브랜치 `claude/gracious-fermat-np3hcp`에서 진행 중이다. 4개 작업 중 3개를 끝냈고, 3개 모두 작업 리뷰를 통과했다(Critical과 Important는 0건). Task 3은 Task 2와 서로 기대지 않아서 먼저 했다.

- **Task 1** (deba98d..981340d): 입자 풀(최대 600개, 낮은 화질에서는 절반)을 만들었다. 장소에 도착하면 반짝이 40개가 터진다.
  - 도착하는 두 곳(걸어서 도착할 때, 배에서 내릴 때)에서만 터진다. 처음 시작할 때와 순간 이동할 때는 터지지 않는다.
  - 입자는 실제 프레임 시간으로 나이를 먹는다(한 번에 최대 0.5초). 장소 창이 열려 화면이 초당 10번만 그려질 때도 반짝임이 1.2초에 끝난다.
- **Task 3** (981340d..e643b49): 나무가 바람에 흔들린다.
  - 밑동은 움직이지 않고, 꼭대기가 1.2 m까지 흔들린다(나무 크기만큼 비례한다).
  - 그림자도 같이 흔들린다.
  - `움직임 줄이기`를 켜면 멈춘다.
- **Task 2** (e643b49..60ee87a): 빠른 차(최고 속도의 35 % 넘게)는 뒷바퀴 쪽에서 먼지를 일으킨다. 빠른 비행기(50 % 넘게)는 양 날개 끝에서 구름 꼬리를 남긴다.
  - 걷기, 자전거, 배, 배 타기 항해 중에는 아무것도 나오지 않는다.
  - 멈춘 탈것도 아무것도 내지 않는다.
- **중간 확인**: 단위 테스트는 3D 322/322, 2D 91/91이다. 기존 데스크톱 스모크(20b294a)는 392 ok, 0 FAIL이다. 새 효과는 이 스모크가 검사하지 않는다.
- **남은 것**: Task 4가 남았다(스모크 검사, 미리보기 사진, 네 화면 전체 스모크). 그다음 브랜치 전체를 최종 리뷰하고, 한 번에 몰아서 고친 뒤 고친 곳만 다시 리뷰한다.
  - 최종 리뷰에서 걸러 볼 작은 지적:
    - 낮에는 반짝이가 하얗게만 보일 수 있다.
    - 가까이서 입자 크기에 상한이 없다.
    - 나무 흔들림의 위상 차가 작아서 숲이 큰 물결처럼 함께 흔들린다.
    - 비행기가 기수를 들어도 꼬리 위치는 따라가지 않는다.
  - Task 4에서 할 일:
    - 자동 화질이 낮음으로 내려가면 반짝이가 20개라서, 화질을 높음으로 고정하고 본다.
    - 낮의 반짝이 색, 멀리서 본 구름 꼬리, 먼지와 날개 끝 위치를 사진으로 본다.

### 결정 (3b)
- Q1: 나무 종류와 계절색, 날씨는 3b에 넣지 않는다. — 틀리면: 작은 계획을 하나 더 쓴다.
- Q2: main 병합은 주인이 다시 확인한다(3a 결정 그대로). — 틀리면: 주인이 병합을 요청한다.
- Q3: Task 3(나무 바람)을 Task 2보다 먼저 했다. 입자 풀에 기대지 않아서 마감 전에 끝낼 수 있었다. — 틀리면: 비용 없음.

---

## 결과 (2026-12-22)

네 작업과 최종 검토를 마쳤다. 3c(캐릭터)와 합쳐서 확인했다.

**계획과 달라진 것 (판단, 까닭, 틀렸을 때의 비용)**
- **먼지와 구름 꼬리는 시간이 아니라 달린 거리로 나온다.** 자동차 4 m, 느린 비행기 6 m, 빠른 비행기 14 m마다 하나씩. 크기는 22~38 m(옅고 넓게 퍼져 한 덩어리로 보인다), 8~20 m, 14~36 m. 계획의 값(1초에 20~30개, 2~9 m)으로는 10~60 m씩 떨어진 점으로 보였다. — `effects.js`의 상수만 바꾸면 된다.
- **도착 반짝임은 핀 색의 별**이다. 밤에는 빛나고 낮에는 밝은 땅을 가린다(미리 곱한 알파).
- **장소 창은 도착하고 0.9초 뒤에 보인다.** 창은 전처럼 바로 열리지만(놀이가 멈추고 소리와 알림도 그대로) 반짝임과 만세를 가려서 그동안 보이지 않고 눌리지도 않는다. `움직임 줄이기`에서는 바로 보인다. — `main.js`의 `MOMENT`를 0으로 하면 된다.
- 낮은 화질은 입자가 절반이고 크기가 1.4배다.
- Task 4의 작업 리뷰는 최종 검토에 합쳤고, 네 화면 스모크는 합친 버전으로 돌렸다. — 비용 없음.

**최종 검토** (deba98d..3869ddc): Critical 0, Important 1, Minor 10. 함께 고쳤다.
- Important: 창 뒤에서 초당 10번만 그리는 제한이 첫 도착 전까지 꺼져 있었다(`momentUntil` 초기값). 스모크가 이제 이것을 확인한다.
- Minor: 느린 기기에서 먼지가 촘촘해지던 것, 땅에 잘리던 먼지, 안 보이는 창이 키를 받던 것, 셰이더의 `smoothstep` 순서, 셰이더 오류를 놓치던 스모크, 창이 뜨는 시각을 재는 방법, `latecomer` 시험, 낮은 화질의 점, 문서와 주석.

**남겨 둔 작은 것** (검토자도 남겨도 된다고 봄): 한 번에 여러 장소에 닿으면 각각 반짝인다. 화질을 낮출 때 오래된 입자가 아니라 뒤쪽 입자가 사라진다. 비행기가 기수를 들어도 꼬리 위치는 따라가지 않는다(최대 8 m). 나무 정점마다 행렬을 한 번 더 곱한다. `dispose()`가 없다.

**재검토**: 지적은 모두 고쳐졌고, 새 스모크 점검 하나가 결함을 못 잡는다고 나와 옮겼다. 첫 도착 전, 시작 메뉴 뒤에서 잰다. 고치기 전 빌드에서는 20장 중 20장을 그려 실패하고, 지금은 4장이라 통과한다.

**그리는 시간**: 효과를 켜면 +7.2 % (한도 15 %, 데스크톱 스모크. 앞선 실행에서는 +1.7 %였다). 실제 태블릿에서는 재지 못했다.
