# 홍성 탐험대 3D — Phase 3a: Natural Character Motion — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The explorer, the bike rider and the village NPCs move like living characters. Steps ease in and out, the body turns through its directions instead of snapping, the walk frames never flicker, a stopped walker settles into a standing pose and breathes, and NPCs idle and greet. Top speeds, routes, arrival and saves stay exactly as they are.

**Architecture:**
- **Feel in the simulation** (`app3d/src/sim/player.js`, pure and unit-tested):
  - The roads-mode walk and ride ramp their speed up and down along the route. Free mode already damps.
  - A new `facing` angle follows the motion heading at a limited turn rate. It is presentation state and is never saved.
- **Look in the presentation** (`app3d/src/world/actors.js`, `app3d/src/world/npcs.js`):
  - The sheet direction comes from `facing`, with hysteresis.
  - The walk frames settle on a stop.
  - Small step bounce, turn lean and idle breathing are added on the existing sprites. These sprites are the spec §6 character: 8 directions × 4 frames, a billboard facing the camera.
  - `움직임 줄이기` (`reduced`) turns every decorative motion off.

**Tech Stack:** Three.js 0.187.0, Vite 8.3.5, Node 22, `node --test`, Playwright (pre-installed Chromium) for the smoke.

**Spec:**
- `docs/superpowers/specs/2026-11-19-hongseong-3d-design.md` §6 (캐릭터: the walking sheet as a camera-facing billboard), §7 (sizes, speeds, roads/free walking), §12 step 3 (그래픽 다듬기).
- Owner request 2026-12-11: "캐릭터 움직임도 자연스럽게".
- Phase 3a is the first slice of step 3. The other §6 "더할 것" items follow in later 3x plans.

## Design calls (made by the controller; the owner can redirect)

- **Keep the sprites.** The spec fixes the character as the 2D walking sheet on a camera-facing billboard. "Natural" is reached by timing, easing and small secondary motion, not by new art or 3D rigs. If the owner later wants rigged 3D characters, that is a separate plan.
- **What reads as unnatural now:**
  - In roads mode the walker jumps to full speed and stops dead, and its heading snaps at every route corner (`player.js` walkStep sets `p.heading` from each step).
  - `actors.js pickDirection` snaps to 8 directions with no hysteresis, so a path near a 45° boundary or a slow camera turn flickers between two sheet rows.
  - Releasing the stick freezes the walker mid-stride for one frame, then pops to the stand frame.
  - Standing walkers and every NPC are perfectly still.
- **What does not change:**
  - cruise speed (`78 × state.speed × multiplier`) and the vehicles' handling
  - arrival radii, routes and guided trips (길 안내)
  - collision
  - the save format: `facing` is not saved

## Global Constraints

- **Branch:** work only on `claude/gracious-fermat-np3hcp`. `main` was fast-forwarded to `a3ca2a1` on 2026-12-11 at the owner's request. A later merge to `main` is again a live switch and needs the owner's yes.
- **The 2D stays frozen at v1.3.6.** No edits under `app2d/`. The root `package.json` `version` stays `1.3.6`.
- **Speeds and rules are unchanged.**
  - Walk and bike cruise speed equals today's `vmax` for every `state.speed` setting.
  - Guided trips still reach every one of the 223 mapped places in 길로만 mode.
  - Arrival radii, collision, water rules and save keys are untouched.
  - New player fields (`facing`, any ramp state) are not written to `hongseong-adventure-v1` or `hongseong-3d-v1`.
- **Frame-rate independence:** every smoothing uses the existing exponential `damp(a, b, k, dt)` form or an equivalent closed form. A walk simulated at dt = 1/120, 1/30 and 1/10 ends within 2 m of the same place after the same time on a straight route.
- **`움직임 줄이기` (reduced motion)** switches off step bounce, lean, breathing, the stop settle easing and the NPC idle and greet. The walk frames themselves still advance with distance, as today.
- **Sizes:** explorer 24 m, bike 25 m, NPC 20 m (`EXPLORER_HEIGHT`, `BIKE_HEIGHT`, `NPC_HEIGHT`). Bounce and breathing amplitudes stay small: bounce ≤ 0.8 m, breathing ≤ 1.5 % of height, lean ≤ 0.12 rad.
- **Commits:** end every commit with these trailers. No model names in code or commits.
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_018JbLAjM8NRuwy8st3ruvTE
  ```

## Review Focus

1. **Guided trips still arrive.** With the speed ramp, a 길로만 trip neither stalls short of the route end nor overshoots it. The smoke's guided trips and the arrival checks stay green (Task 1 unit test; Task 4 smoke).
2. **No direction flicker.**
   - Walking along a road at 40–50° to the camera holds one sheet row.
   - Rotating the camera slowly while standing changes the row at most once per 45° of rotation (Task 2 unit test; Task 4 smoke).
3. **Clean stops.** Releasing the stick mid-stride shows no one-frame pop. The walker reaches the stand frame within 0.25 s and its feet do not skate: frames advance only with distance (Task 2 unit test).
4. **Reduced motion.** With `움직임 줄이기` on, the sprite's vertical offset, rotation and scale equal the plain values every frame, for the walker, the bike and NPCs (Tasks 2–3 unit tests; Task 4 smoke).
5. **Frame-rate independence.** The same walk at dt 1/120, 1/30 and 1/10 matches within 2 m, and `facing` converges the same way (Task 1 unit test).

---

### Task 1: Walk and ride feel in the simulation

**Files:**
- Modify: `app3d/src/sim/player.js` (walkStep roads branch and the shared tail of stepPlayer)
- Test: `app3d/tests/player.test.js`

**Interfaces:**
- Produces:
  - `player.facing`: radians, same convention as `heading` (0 = north, clockwise). Set by `createPlayer` to `heading`.
  - `stepPlayer` turns `facing` toward the motion heading at most `FACING_RATE` = 9 rad/s and eases with `damp(…, 14, dt)` near the target, wrapping through ±π the short way.
  - `facing` holds while not moving. For car, supercar, plane, slowplane and boat, `facing = heading` each step (they already have their own handling).
  - `export const FACING_RATE = 9` and `export const WALK_RAMP = 6` from `player.js`.
- Consumed by Task 2: `player.facing`, `player.speed`, `player.moving`, `player.phase`, `player.turnRate`. For walk and bike, `turnRate` becomes the signed rate of change of `facing`, so the bike can lean.

- [ ] **Step 1: Write the failing tests** in `app3d/tests/player.test.js`:
  - `roads-mode walk ramps up from rest and cruises at vmax`: the speed after 1 frame is < 0.5 vmax; after 0.6 s it is ≥ 0.95 vmax; the cruise speed never exceeds vmax.
  - `roads-mode tap trip eases to a stop at the route end and arrives`: the last 3 frames' speeds decrease; the final position is within 1 m of the route end; there is no backtracking (along-route distance never decreases).
  - `releasing the stick in roads mode slows over a few frames instead of stopping dead`: at least 3 frames of falling speed after release, and stopped within 0.5 s.
  - `facing turns through a 90° corner over several frames, never more than FACING_RATE × dt per frame`, and ends within 0.05 rad of the new heading.
  - `facing wraps the short way across ±π`.
  - `facing holds when the walker stops`.
  - `the same straight roads walk at dt 1/120, 1/30, 1/10 ends within 2 m`.
  - `free walk unchanged: the existing free-walk tests pass untouched`, as a sanity line in the report, not a new test.
- [ ] **Step 2: Run** `node --test app3d/tests/player.test.js`. Expect the new tests to FAIL.
- [ ] **Step 3: Implement.**
  - **Roads branch:**
    - The route budget becomes `p.speed × dt`, where `p.speed` damps toward a target with `WALK_RAMP`.
    - The target is `vmax × mag` for the stick, or `min(vmax, √(2 · DECEL · remaining))` near a tap or route end.
    - `DECEL` is chosen so a full-speed walker stops in about 0.35 s. Never let the target drop below a crawl of `0.12 × vmax` until within 1 m of the end, so a trip can't stall.
  - **Manual roads moves** use the same ramped speed for `navigator.move`'s distance.
  - **Shared tail:** update `facing` and the walk/bike `turnRate` from `facing`'s change.
  - Keep `p.heading` as the motion heading, as today, so cars, the minimap and saves are unaffected.
- [ ] **Step 4: Run** `node --test app3d/tests/player.test.js && npm run test:3d && npm test`. Expect PASS.
- [ ] **Step 5: Commit** `feat(3d): walking and riding ease in and out, and the body turns instead of snapping`.

### Task 2: The explorer and the bike rider on screen

**Files:**
- Modify: `app3d/src/world/actors.js`
- Test: `app3d/tests/actors.test.js`

**Interfaces:**
- Consumes: Task 1's `player.facing` (fallback: the velocity, as today, when `facing` is undefined), `speed`, `moving`, `phase`, `turnRate`.
- Produces pure helpers, exported for tests:
  - `sheetDir(facing, camYaw, current) -> index 0..7`. Converts the facing to the screen as `pickDirection` does today, then keeps `current` unless the screen angle is more than 22.5° + `DIR_HYSTERESIS` (8°) from `current`'s centre.
  - `walkPose(state, {moving, phase, dt, reduced}) -> {frame, settle}`. Moving: frame = phase quadrant, as today. On stop: the last frame holds until 0.25 s at most, unless the stand frame (1) comes first, then shows frame 1. Never a one-frame pop.
  - `bounce(phase, speedRatio, reduced) -> metres`. `|sin(phase)|`-shaped with two bumps per cycle, amplitude `0.8 × speedRatio`. 0 when reduced.
  - `breath(t, seed, reduced) -> scale factor`. `1 + 0.012 × sin(2π × 0.35 × t + seed)`. 1 when reduced.
  - `lean(turnRate, speedRatio, reduced) -> radians`. Clamped to ±0.12. For the bike, and a third of that for the walker. 0 when reduced.
- Applied in `Actors.update`:
  - The sprite's y gets `+ bounce`.
  - `sprite.material.rotation = lean`. The sprite centre is at the feet, so the body tilts about the feet.
  - `scale.y × breath` when standing; `scale.x × (2 − breath)` keeps the area.
  - The shadow scales slightly with the bounce (≤ 6 %).

- [ ] **Step 1: Write the failing tests** in `app3d/tests/actors.test.js`:
  - `sheetDir holds the row inside the hysteresis band and changes past it`
  - `a path at 44°–46° to the camera keeps one row`
  - `rotating the camera 90° while standing changes the row exactly twice`
  - `walkPose: stopping mid-stride holds then stands within 0.25 s, never a single-frame frame change`
  - `walkPose: frames advance only with phase (no time-driven stepping while moving)`
  - `bounce/breath/lean are 0 / 1 / 0 when reduced, and within the amplitude caps otherwise`
  - `update(): with reduced, the walker's sprite y, material.rotation and scale equal the plain values` (extend the existing `walker()` fixture)
- [ ] **Step 2: Run** `node --test app3d/tests/actors.test.js`. Expect FAIL.
- [ ] **Step 3: Implement.** Replace `pickDirection`'s body with `sheetDir`, keeping the method name for callers. Keep `showCell` as is.
- [ ] **Step 4: Run** `npm run test:3d && npm test`. Expect PASS.
- [ ] **Step 5: Commit** `feat(3d): the explorer and rider step, settle, lean and breathe; no direction flicker`.

### Task 3: Village NPCs idle and greet

**Files:**
- Modify: `app3d/src/world/npcs.js`
- Test: `app3d/tests/npc.test.js`

**Interfaces:**
- Consumes: Task 2's `breath(t, seed, reduced)`, imported from `actors.js`.
- Produces:
  - **Idle:** each NPC sprite breathes with a seed from its id, so they never move in unison, and sways by ≤ 0.03 rad with a slow period of 3–5 s, also seeded.
  - **Greet:** when the player first comes within `TALK_RADIUS`, that NPC does one small hop: up to 1.2 m, lasting 0.35 s, eased up and down. It hops again only after the player has left `BUBBLE_SHOW` and come back.
  - **Reduced:** no idle, no sway, no hop. Sprite y, rotation and scale equal the plain values. The existing bubble bob already respects `reduced`.
  - `NpcLayer.update(player, t)` keeps its signature. Pass `dt` only if needed, as an optional third argument.

- [ ] **Step 1: Write the failing tests:**
  - `NPCs breathe out of phase (two NPCs' scales differ at the same t)`
  - `the greet hop happens once on entering the talk radius and not again until the player has left BUBBLE_SHOW`
  - `the hop peaks ≤ 1.2 m and is over by 0.35 s`
  - `reduced: NPC sprite y, rotation and scale stay plain`
- [ ] **Step 2: Run** `node --test app3d/tests/npc.test.js`. Expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm run test:3d && npm test`. Expect PASS.
- [ ] **Step 5: Commit** `feat(3d): village NPCs breathe, sway and greet the explorer`.

### Task 4: Motion checks in the smoke, full smoke, preview frames

**Files:**
- Modify: `app3d/tests/smoke.mjs`

**Interfaces:**
- Consumes: Tasks 1–3. Read live values through the same page hooks the smoke already uses for the player and actors. If a value is not reachable, expose a read-only getter on the existing debug hook. Do not add a new global.

- [ ] **Step 1: Add smoke checks** (desktop pass, plus phone for the stop check):
  - **Diagonal walk:** walk along a road at about 45° to the camera for 3 s. The sheet row changes at most once.
  - **Camera turn:** rotate the camera 90° while standing. The row changes at most twice.
  - **Stop:** release the stick mid-stride. Within 0.25 s the frame is the stand frame, with no frame shown for only a single rendered frame.
  - **Reduced:** with `움직임 줄이기` on, the walker's sprite y offset, rotation and scale are plain over 2 s of walking, and an NPC near the player is plain.
  - **Guided trips:** the existing guided-trip and arrival checks still pass. Do not loosen them.
  - **Preview frames:** save a strip of 8 screenshots, 120 ms apart, of the walker starting, walking and stopping, as `motion-strip-*.png` in `SMOKE_OUT`.
- [ ] **Step 2: Run** the new checks with `SMOKE_ONLY=desktop,phone` until they pass. Then run the full smoke once at the four viewports:
  - command: `SMOKE_OUT=<scratchpad>/p3a-final node app3d/tests/smoke.mjs`
  - start it in the background and wait for it
- [ ] **Step 3: Run** `npm test && npm run test:3d && npm run build && node tools/build/copy-2d.mjs --check`. Expect PASS.
- [ ] **Step 4: Commit** `test(3d): smoke checks for natural motion; preview strip`.

## 결과 (2026-12-11 KST)

3a는 브랜치 `claude/gracious-fermat-np3hcp`에서 끝났다. main 병합(실제 사이트 전환)은 아직 하지 않았고, 주인의 확인이 필요하다.

- **Task 1** (f4a7380..3af6b27): 걷기와 자전거의 몸이 방향을 바꿀 때 초당 9 rad로 돌아간다(뚝 꺾이지 않는다).
  - 반대로 돌 때(120° 넘게)는 3배 빠르게 돌아서 뒷걸음질하지 않는다.
  - '길로만'에서 속도가 부드럽게 붙고 줄어든다. 손을 떼면 미끄러지듯 멈춘다.
  - 경로 끝에는 정확히 선다. 프레임 빠르기(dt 1/120, 1/30, 1/10)와 상관없이 같은 곳에서 끝난다.
- **Task 2** (3af6b27..d7ac211): 화면 속 탐험가와 자전거.
  - 방향 그림 줄은 경계에서 8°를 더 넘어야 바뀐다. 그래서 대각선으로 걸어도 깜빡이지 않는다.
  - 멈추면 마지막 걸음을 0.2초 보여 준 뒤 선 자세로 바뀐다. 한 프레임만 나오는 그림이 없다.
  - 걸음마다 살짝 튄다(≤ 0.8 m, 자전거는 바퀴가 길에 붙어 있도록 튀지 않는다).
  - 서 있으면 숨을 쉰다(1.2 %).
  - 돌 때 화면 기준으로 기운다(자전거 ≤ 0.12 rad, 걷기는 그 1/3).
  - 그림자는 튈 때 6 %까지 줄어든다.
  - `움직임 줄이기`를 켜면 이 효과가 모두 꺼진다.
  - 시작할 때(새 게임, 불러오기 포함) 탐험가가 앞모습을 보인다.
- **Task 3** (d7ac211..867e9c5): 마을 NPC.
  - 저마다 다른 박자로 숨을 쉬고, 3–5초 주기로 0.03 rad 안에서 흔들린다.
  - 탐험가가 대화 거리(80 m) 안에 처음 들어오면 한 번 폴짝 인사한다(≤ 1.2 m, 0.35초). 말풍선 거리(450 m) 밖으로 나갔다 와야 다시 인사한다.
  - 같은 그림을 쓰는 NPC가 함께 흔들리지 않도록 NPC마다 재질을 따로 둔다.
- **Task 4** (867e9c5..88b27a4): 스모크에 동작 검사를 넣었다.
  - 시작할 때 앞모습인지 본다.
  - 방향 경계(22.5°)를 따라 걸을 때 줄이 한 번만 바뀌는지 본다.
  - 카메라를 90° 돌릴 때 줄이 두 번만 바뀌는지 본다.
  - 키보드와 터치로 멈출 때 0.25초 안에 선 자세가 되는지 본다.
  - 움직임 줄이기를 켰을 때 탐험가와 NPC가 그대로인지 본다.
  - 미리보기 사진 8장(`motion-strip-*.png`)을 남긴다.
- **최종 검토 수정** (88b27a4..7a43518)
  - 몸을 돌린 직후 비행기로 바꾸면 비행기가 혼자 돌고 기울던 문제를 고쳤다. 지상에서 탈것을 바꿀 때 회전 속도를 0으로 둔다.
  - '길로만'에서 터치로 이동하면 목적지 12 m 앞에서 뚝 멈추던 문제를 고쳤다. 이제 경로 끝에서 멈춘다.
  - 시작 앞모습 검사는 저장에서 차나 비행기가 돌아오면 건너뛴다.
- **마지막 검사**
  - 2D 91/91, 3D 302/302이고, `copy-2d --check`도 일치한다.
  - 전체 스모크(네 화면, 88b27a4)는 1648 ok, 0 FAIL이다.
  - 수정 후 스모크(데스크톱과 폰, 7a43518에서 다시 빌드)는 824 ok, 0 FAIL이다.

### 결정 (3a)
- Q1: 스프라이트 빌보드를 그대로 쓴다. 자연스러움은 가감속, 멈춤, 방향 줄 머무름, 숨쉬기와 기울기로 낸다. — 틀리면: 3D 뼈대 캐릭터는 따로 계획을 세운다.
- Q2: 브랜치에 두고, main 병합은 주인이 다시 확인한다. — 틀리면: 주인이 병합을 요청한다.
- Q3: 전체 스모크는 Task 4에서만 돌린다. — 틀리면: 화면 문제를 Task 4에서 늦게 찾는다.
- Q4: 120° 넘게 반대로 돌 때는 몸이 3배 빠르게 돈다(180°에 약 0.12초). 뒷걸음질 대신 몸을 휙 돌린다. — 틀리면: 더 느린 회전으로 되돌린다.
- Q5: 시작할 때, 새 게임과 불러오기에서는 탐험가가 카메라를 본다(앞모습). — 틀리면: main.js 한 줄을 지우면 뒷모습이 된다.
- Q6: NPC마다 재질을 따로 둔다(그림은 같이 쓴다). 불러올 때는 인사하지 않는다. 폴짝은 0.35초 동안 sin 모양이다. — 틀리면: 재질을 다시 같이 쓴다(흔들림은 같이 움직인다).
- Q7: 깜빡임 검사는 45°가 아니라 줄 경계인 22.5°로 걷는다. 45°는 줄 한가운데라 아무것도 잡지 못한다. — 틀리면: 비용 없음(45°는 같은 검사의 약한 경우다).
- Q8: Task 4 구현자는 데스크톱과 폰만 돌리고, 네 화면 전체 스모크는 관리자가 최종 검토와 함께 돌린다. — 틀리면: 스모크 코드 문제로 다시 맡긴다.
- Q9: '길로만'에서 경로가 있는 걷기와 자전거 이동은 경로가 끝날 때 끝난다(12 m 반경이 아니라 브레이크가 끝나는 곳). '자유'와 경로 없는 이동은 12 m 규칙을 그대로 쓴다. — 틀리면: 길 위 이동이 약 12 m, 0.2–0.3초 늦게 끝난다. 도착이 늦게 느껴지면 반경으로 되돌린다.

### 남은 것
- 실제 기기에서 느낌을 확인한다. 걷기의 기울기(최대 0.04 rad)는 거의 보이지 않으니 조정할 수 있다.
- NPC는 차나 비행기가 80 m 안으로 지나가도 인사한다(spec에는 말이 없고 해는 없다).
- 다음 단계(3b 이후)는 spec §6의 나머지다: 길, 건물, 나무, 물, 효과, 날씨, 탈것.
