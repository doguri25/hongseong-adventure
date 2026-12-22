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
- At most 3 draw calls per figure (plus one in the shadow pass); at most 25,000 triangles per player figure and 14,000 per villager.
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
- [ ] Every look and gear builds: finite positions, indices in range, weights summing to 1, every palette slot known, triangles within the cap.
- [ ] `runPose`: the lower sole is on the ground at every phase and pace; both legs half a cycle apart; `calm` has no bounce or twist.
- [ ] `pedalLeg`: the ankle lands on the pedal at every crank angle; knees bend forward only.
- [ ] Gestures start and end at the base pose; blinks are rare and short; same input, same output.
- [ ] `tipFrom` keeps the feet and leans away from the camera for every facing and yaw.

### Task 2: The player
**Files:** `actors.js`, `outfit.js`, `actor-assets.js`, `main.js`, tests `actors.test.js`, `outfit.test.js`.
- [ ] `Actors` shows exactly one figure on foot or on the bike; `setCharacter`, `setOutfit` at once; `cheer(t)` on arrival; `prepare()` builds the helmet and bike when the game is idle.
- [ ] Frozen game: stands within 0.4 s. Trail, ring and shadow as before.

### Task 3: The pictures in 탈것 and 꾸미기
**Files:** `thumbs.js`, its tests in `shop.test.js`.
- [ ] Character cards and the walk and bike cards show the figure in the outfit being worn.

### Task 4: The villagers
**Files:** create `app3d/src/world/figure/folk.js`; `npcs.js`, `npc.test.js`.
- [ ] 12 looks; near figure, far drawing, with hysteresis; turn, wave, bubble; reduced motion plain.

### Task 5: Check it in the game
**Files:** `app3d/tests/smoke.mjs`, this plan's 결과.
- [ ] Smoke at desktop, phone, tablet and landscape; pictures at tilt and follow, day and night; draw calls and triangles before and after.
- [ ] One independent final review over the whole range, one fix wave.
