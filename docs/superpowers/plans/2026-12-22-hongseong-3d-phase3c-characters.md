# 홍성 탐험대 3D — Phase 3c: 3D Characters Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (native execution: one session implements, one independent final review). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the flat character pictures (8 directions × 4 frames) with real 3D characters that keep the same look, move with joints, and ride a real bicycle; and give the villagers the same treatment near the player. The owner asked for this on 2026-12-22: "계속 진행해주고 캐릭터도 고도화해줘".

**Architecture:** `app3d/src/world/figure/` sculpts each character in code into one skinned geometry (no model files, no licences, nothing to download). `motion.js` holds pure pose maths driven by the simulation's stride phase. `figure.js` draws a figure in three calls: a cel-shaded body, its ink outline, and a face decal. `actors.js` and `npcs.js` swap sprites for figures; the simulation is not touched.

**Tech Stack:** Three.js 0.187, Vite 8, `node --test`.

**Spec:** `docs/superpowers/specs/2026-11-19-hongseong-3d-design.md` §6. Its 캐릭터 line said to use the walking pictures as camera-facing cards. This plan replaces that line at the owner's request. "자전거는 새 모델" (§6 탈것) is done here.

## Design calls (rulings; each can be undone on its own)
- **Look.** Proportions, clothes and colours follow the 2D sheets: the explorer (pith helmet, green scarf and vest, backpack), the boy, the raccoon. Height 24 m; villagers 20 m.
- **Seen from above.** The default camera looks down 50°, where a hat hides the face. The spine leans away from the camera by `TILT = 0.55` of the pitch beyond 12°, feet in place. On the bike only the head does.
- **탐험복** recolours clothes only (vest, scarf, hat band, leaf, a tint of the hat, the helmet stripe), in the shop's own colours. Skin and hair keep theirs; the 2D filter turned them blue or green too. The raccoon puts a vest on when it wears one.
- **Motion.** One stride phase from the simulation drives legs, arms, spine, hat, scarf, pack and tail, so feet never step without distance. Standing: breath, weight shift, glances, blinks, and now and then a wave, a look-out or a stretch. Arrival: a jump with both arms up, with the sparkle.
- **움직임 줄이기** keeps the limbs (they show walking) and drops bounce, twist, flutter, breath, blinks and gestures.
- **Bicycle.** A model with turning wheels, cranks and bars. The chosen character rides it with a helmet (before, the bike always showed the explorer).
- **Villagers.** 12 looks after the 12 drawings. A figure shows within 520 m of the player, the drawing beyond. Near ones turn to the player and wave once. The talk dialog keeps the drawn portrait.
- **Loading.** The four walking and riding sheets (about 8 MB) are no longer loaded by the 3D game.

## Global Constraints
- Simulation, speeds, arrivals, saves and HUD are unchanged. No change to `app2d/`; root `package.json` `version` stays 1.3.6; pokju-edu is not touched.
- At most 3 draw calls per figure (plus one in the shadow pass); at most 25,000 triangles in a player's body geometry and 14,000 in a villager's (it is drawn twice, body and outline, and once more into the shadow map).
- No per-frame allocation in `apply`, `runPose`, `idlePose`, `ridePose`.
- A villager's geometry is built at most one per frame; nothing over 60 ms in one go on this container.
- Low-end tablets: 30 fps on 낮음 (spec §9) stays the target.

## Review Focus
1. A dialog freezes the game mid-stride: the character must settle and stand, not hang on one foot, and must not slide when play resumes.
2. Switching character, outfit, helmet and mode in any order never shows two bodies, none, or the wrong colours.
3. 움직임 줄이기 switched live, in both directions, mid-gesture.
4. The figure at every camera pitch (4–88°) and yaw: no flips from the lean, and the feet stay on the ground.
5. Villagers entering and leaving the 520 m line repeatedly: no flicker, no growing number of objects.

---

### Task 1: The figures
**Files:** create `app3d/src/world/figure/{sculpt,face,materials,looks,motion,figure,bike}.js`, test `app3d/tests/figure.test.js`.
- [x] Every look and gear builds: finite positions, indices in range, weights summing to 1, every palette slot known, triangles within the cap.
- [x] `runPose`: the lower sole is on the ground at every phase and pace; both legs half a cycle apart; `calm` has no bounce or twist.
- [x] `pedalLeg`: the ankle lands on the pedal at every crank angle; knees bend forward only.
- [x] Gestures start and end at the base pose; blinks are rare and short; same input, same output.
- [x] `tipFrom` keeps the feet and leans away from the camera for every facing and yaw.

### Task 2: The player
**Files:** `actors.js`, `outfit.js`, `actor-assets.js`, `main.js`, tests `actors.test.js`, `outfit.test.js`.
- [x] `Actors` shows exactly one figure on foot or on the bike; `setCharacter`, `setOutfit` at once; `cheer()` on arrival; `prepare()` builds the helmet and bike when the game is idle.
- [x] Frozen game: stands within 0.4 s of the clock. Trail, ring and shadow as before.

### Task 3: The pictures in 탈것 and 꾸미기
**Files:** `thumbs.js`, its tests in `shop.test.js`.
- [x] Character cards and the walk and bike cards show the figure in the outfit being worn.

### Task 4: The villagers
**Files:** create `app3d/src/world/figure/folk.js`; `npcs.js`, `npc.test.js`.
- [x] 12 looks; near figure, far drawing, with hysteresis; turn, wave, bubble; reduced motion plain.

### Task 5: Check it in the game
**Files:** `app3d/tests/smoke.mjs`, this plan's 결과.
- [ ] Smoke at desktop, phone, tablet and landscape; pictures at tilt and follow, day and night; draw calls and triangles before and after.
- [ ] One independent final review over the whole range, one fix wave.

---

## 결과 (2026-12-22)

**들어간 것.** 주인공 3명(모자·헬멧·탐험복), 새 3D 자전거, 마을 사람 12가지 모습, 탈것·꾸미기 카드 그림. 걷기·서 있기·타기·몸짓은 모두 `figure/motion.js`의 계산으로 움직인다. 시뮬레이션, 저장, 화면 배치는 그대로다.

**계획과 달라진 것 (판단과 까닭)**
- 몸을 기울이는 몫은 가슴 55 %, 머리 45 %. 처음에는 엉덩이도 나눠 가졌는데 다리가 엉덩이에 달려 있어 발이 움직였다.
- 밝은 옷이 햇빛에서 번져(bloom) 보여, 캐릭터 색의 밝기에 부드러운 윗선을 두었다(`materials.js`).
- 그림자를 끄는 화질에서는 발밑에 둥근 그림자를 진하게 깐다(주인공과 가까운 마을 사람).
- `talk` 표정은 쓰는 곳이 없어 뺐다.

**그리는 양** (화질 보통, 960 × 540, 같은 두 자리에서)

| 자리 | 그리기 횟수 전 → 후 | 삼각형 전 → 후 |
|---|---|---|
| 혼자, 가까이 / 멀리 | 41 → 44 / 45 → 48 | 30.3만 → 37.3만 / 33.3만 → 40.4만 |
| 마을 사람 옆, 가까이 / 멀리 | 54 → 60 / 60 → 66 | 39.1만 → 48.9만 / 39.7만 → 49.5만 |

받는 파일은 약 8 MB 줄었다(걷기·타기 그림 4장). 낮은 사양 태블릿의 실제 프레임은 이 환경에서 잴 수 없었다.

**검토** (독립 검토 1회, 22ec809 이전 05181a4부터 8e97ae8까지): Critical 없음, Important 2, Minor 7. 모두 고쳤고, `effects.js`의 낡은 주석 하나는 3b와 합치면서 고친다.
- 달릴 때 뒷발 끝이 최대 2 m 묻히던 것: 발뒤꿈치·앞꿈치·발끝을 따져 엉덩이를 내리고 발목을 굽힌다. 그려지는 신발 꼭짓점으로 재서 ±0.35 m 안(실제 묻힘은 0.14 m까지).
- 몸짓 도중에 걸으면 자세가 한 번에 바뀌던 것: 하던 자리에서 0.35초에 걸쳐 풀린다.

**같이 고친 옛 문제.** 자동 화질이 한 단계 내려갈 때 화면이 한 번 까맣게 비던 것(그린 뒤에 캔버스 크기를 바꿨다). 이제 그리기 전에 바꾼다. 스모크 `checkNoBlank`가 지킨다(옛 버전은 세 번 가운데 세 번 비었다).
