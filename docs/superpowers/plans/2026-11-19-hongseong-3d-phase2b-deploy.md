# 홍성 탐험대 3D — Phase 2b: 2D and 3D Side by Side, Deploy Build — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The repo builds one static site where the 3D game sits at the root and the frozen 2D game (v1.3.6) sits at `/2d/`. A start check sends devices without WebGL2, or anyone who picks it, to the 2D. Vercel and GitHub Pages build that site with `npm ci && npm run build && checks`. This work stays on the branch, and the owner's merge is the live switch.

**Architecture:**
- The 2D source moves from `dist/` to `app2d/` (byte-identical, `git mv`). It stays the single source of places and quizzes, which the 3D reads through `#game/*`.
- `dist/` becomes build output, git-ignored. Vite builds `app3d` into `dist/`, and a copy step puts `app2d` into `dist/2d/`.
- The 3D entry becomes a tiny boot module that picks the view before it dynamically imports the game.

**Tech Stack:** Vite 8.3.5, Three.js 0.187.0, Node 22, `node --test`, Playwright (pre-installed Chromium) for the smoke.

**Spec:** `docs/superpowers/specs/2026-11-19-hongseong-3d-design.md`: §9 (2D fallback), §10 (deploy layout), §11 (tests), §13-1 (addresses, QR). Phase 2a carry-overs: `docs/superpowers/plans/2026-11-19-hongseong-3d-phase2a-followups.md`.

## Global Constraints

- **Branch:** work only on `claude/gracious-fermat-np3hcp`. Do not merge, push to `main` or touch the live site. Merging is the live switch and needs the owner's yes.
- **The 2D stays frozen at v1.3.6.**
  - `app2d/` is `git mv dist app2d` with every file byte-identical. No edits to 2D files in this phase.
  - The root `package.json` `version` stays `1.3.6`, because `tests/refresh.test.js` compares it with `RELEASE.version`.
- **Save rules are unchanged.**
  - `localStorage['hongseong-adventure-v1']` goes through `sanitizeState`. 3D-only values stay in `hongseong-3d-v1`.
  - `/2d/` is the same origin as `/`, so both games read the same save.
  - The new view choice key is `hongseong-view-v1`, with values `'2d'` or absent. All storage access is wrapped in try/catch.
- **Every URL in the built site is relative,** because GitHub Pages serves under `/hongseong-adventure/`:
  - the 2D is `./2d/`
  - assets are `./assets/…`
  - there are no absolute `/…` paths
- **No runtime CDN.** Versions are pinned exactly, with no `^`.
- **Copy:**
  - Korean.
  - The settings row is `가벼운 2D로 열기` (spec §9).
  - Body text ≥15 px, labels ≥13 px, controls ≥44 px at the four smoke viewports: 1280×760, 1024×768 coarse, 390×844, 844×390.
- **Address:** `https://doguri25.github.io/hongseong-adventure/` (spec §2, §13-1). The 3D QR points there. The frozen 2D keeps its own QR.
- **Commits:** end every commit with these trailers. No model names in code or commits.
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_018JbLAjM8NRuwy8st3ruvTE
  ```

## Review Focus

1. **Sub-path serving.** The built `dist/` must work when served under `/hongseong-adventure/`, not only at `/`. Both games must boot and the 2D link must resolve under the sub-path. The smoke serves `dist/` at a sub-path (Task 2).
2. **Shared progress.** Progress made in the 3D shows in `/2d/` and the reverse, in the same browser (Task 3 smoke).
3. **No WebGL2.** A device without WebGL2 lands in the 2D without downloading the Three.js bundle (Task 3 smoke checks requests).
4. **Return from the light 2D.** After `가벼운 2D로 열기`, the root keeps opening the 2D until `?view=3d`. `?view=3d` clears the choice and stays 3D on the next visit (Task 3 unit and smoke).
5. **A fresh clone builds in CI.** `rm -rf node_modules dist && npm ci && npm run build && npm test && npm run test:3d` passes with nothing prebuilt (Task 5).

---

### Task 1: Phase 2a residuals (ruling P32)

**Files:**
- Modify: `app3d/src/game/travel.js`, `app3d/src/main.js`, `app3d/src/input/controls.js`
- Test: `app3d/tests/travel.test.js`, `app3d/tests/input.test.js`

**Interfaces:** No new exports.

- [ ] **Step 1: Write the failing tests.**
  - `travel.test.js` `a repeated guided press for the same place replans and still opens the place at the route end`: start a trip, step partway, start the same trip again, then walk to the end. Expect the place to open, and `player.routeAccess` to be non-null at the end.
  - `input.test.js` `a still finger resting on the right half does not turn the other hand's later tap into a two-finger press`: finger A rests still for 1 s, then finger B taps quickly. Expect a tap. Two fingers landing within `TAP_MS` must stay multi.
- [ ] **Step 2: Run** `npm run test:3d`. Expect FAIL on the two new tests.
- [ ] **Step 3: Implement.**
  - `startTrip` also nulls `player.route` and `player.routeKey`, so the walk replans as 2D `walkTo` does.
  - In `controls.js`, `pointers.size > 0` counts as multi only when the earlier pointer went down within `TAP_MS`.
  - The false 배 타러 가는 길을 멈췄어요 note must not be set when the dialog being opened is the ferry dialog itself. Alternatively, clear `G.note` in `onBoard`.
- [ ] **Step 4: Run** `npm run test:3d && node --test tests/*.test.js && npm run build:3d`. Expect PASS. Don't run the full smoke here; Task 5 runs it.
- [ ] **Step 5: Commit** `fix(3d-ui): replan repeated guided trips, resting-finger taps, ferry note`.

### Task 2: Move the 2D to `app2d/` and build both into `dist/`

**Files:**
- Move: `dist/` → `app2d/`, with `git mv`, byte-identical.
- Create: `tools/build/copy-2d.mjs`.
- Modify:
  - `package.json`: `imports`, `scripts`
  - `.gitignore`: add `dist/`
  - `app3d/vite.config.js`: `outDir` becomes `../dist`
  - `tests/*.test.js`: `../dist/` becomes `../app2d/`, the path only
  - `tools/3d/prepare_world.py`: `dist` becomes `app2d`
  - `app3d/tests/smoke.mjs`: serve `dist/`
  - any other `build/app3d` / `dist/` reference in scripts

**Interfaces:**
- Produces:
  - `npm run build` builds the 3D into `dist/` (`index.html`, `assets/`, `data/`, `models/`), then copies `app2d/**` to `dist/2d/**` unchanged.
  - `#game/*` maps to `./app2d/*`.
  - `npm run build:3d` stays as the Vite-only step.
- The copy skips nothing. `dist/2d/index.html` must equal `app2d/index.html` byte for byte.

- [ ] **Step 1: Repoint the smoke and add the new checks.**
  - Point the smoke at `dist/` and have it serve the site under the sub-path `/hongseong-adventure/` (Review Focus 1).
  - Add a check that `/hongseong-adventure/2d/` loads the 2D page with no page errors. Its `<title>` starts with `홍성 모험 수첩`.
- [ ] **Step 2: Run the smoke** without the move. Expect FAIL, because `dist/` does not hold the 3D build yet.
- [ ] **Step 3: Move and repoint.**
  - `git mv dist app2d`.
  - Update the alias, tests, tools and Vite `outDir`.
  - Write `copy-2d.mjs`.
  - Ignore `dist/`.
  - `git status` must show 100% renames for every 2D file.
- [ ] **Step 4: Run** `npm test && npm run test:3d && npm run build`. Then run the full smoke with `SMOKE_OUT=<scratchpad>/p2b-t2`, then run `node tools/build/copy-2d.mjs --check`. Expect PASS. The `--check` mode exits non-zero if any `dist/2d` file differs from `app2d`.
- [ ] **Step 5: Commit** `build: move the frozen 2D to app2d and build 3D plus /2d/ into dist`.

### Task 3: Start choice — WebGL2 check, `?view=`, light 2D

**Files:**
- Create:
  - `app3d/src/boot.js`: the Vite entry
  - `app3d/src/game/view-choice.js`: pure
  - `app3d/tests/view-choice.test.js`
- Modify:
  - `app3d/index.html`: entry script
  - `app3d/src/main.js`: becomes the dynamically imported game
  - `app3d/src/ui/menu.js`: `LITE_2D = true`, row action
  - `app3d/src/ui/theme.css`
  - the smoke

**Interfaces:**
- Produces: `chooseView({search, stored, webgl2}) -> {view: '2d'|'3d', store: '2d'|null|undefined}`. `undefined` means leave storage as is, and `null` means clear it.
- The rules, in order:
  1. `?view=2d` gives `{view:'2d', store:'2d'}`.
  2. `?view=3d` gives `{view:'3d', store:null}`.
  3. `stored==='2d'` gives `{view:'2d'}`.
  4. No WebGL2 gives `{view:'2d'}`, not remembered.
  5. Anything else gives `{view:'3d'}`.
- `boot.js` reads `location.search`, `localStorage['hongseong-view-v1']` and a WebGL2 probe on a throwaway canvas. It writes the store result, then either `location.replace('./2d/')` or `import('./main.js')`. Three.js and the world data must be fetched only on the 3D path.
- The 설정 row `가벼운 2D로 열기` stores `'2d'` and opens `./2d/`. Next to it, a line tells a teacher that `?view=3d` at the end of the address brings the 3D back.
- **Low-frame-rate suggestion (spec §9).** When auto quality is already at `low` and the measured frame rate stays below 20 for 10 s of play, show a glass card once per session. It holds two buttons, `가벼운 2D로 열기` and `3D로 계속하기`, and it is not shown behind dialogs.

- [ ] **Step 1: Write the failing tests.**
  - `view-choice.test.js` covers every rule above, plus a check that the `?view=` value is matched case-insensitively and other values are ignored.
  - Smoke:
    - `?view=2d` lands on the 2D page, and the 2D reads progress seeded in the 3D, by its discovery count text.
    - A later plain visit opens the 2D again.
    - `?view=3d` opens the 3D and clears the choice.
    - With `HTMLCanvasElement.prototype.getContext` patched to return null for `'webgl2'`, the root lands on `./2d/`, and no request for the 3D game chunk or `data/features.json` is made.
    - The 설정 row works.
- [ ] **Step 2: Run** `npm run test:3d`. Expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test && npm run test:3d && npm run build`, then the full smoke (`SMOKE_OUT=<scratchpad>/p2b-t3`). Expect PASS.
- [ ] **Step 5: Commit** `feat(3d): start choice between the 3D and the light 2D`.

### Task 4: Deploy config, QR address, download links

**Files:**
- Modify:
  - `vercel.json`
  - `.github/workflows/deploy-pages.yml`
  - `app3d/src/ui/qr.js`
  - `app3d/src/ui/help.js`
  - `app3d/tests/help.test.js`
  - the smoke
- Create:
  - `tools/build/make-qr.py`: a one-off generator that documents how the image was made, run in a throwaway venv with a pinned `segno`
  - `app3d/src/assets/qr-pages.png`: committed output
  - `app3d/tests/deploy.test.js`

**Interfaces:**
- `vercel.json`: `installCommand: "npm ci"`, `buildCommand: "npm run build && npm test && npm run test:3d"`, `outputDirectory: "dist"`.
- `deploy-pages.yml`:
  - **Triggers:** push to `main` on `app2d/**`, `app3d/**`, `tools/build/**`, `tests/**`, `package.json`, `package-lock.json`, and the workflow file itself. Also `workflow_dispatch`.
  - **Source check:** test for `app2d/index.html`.
  - **Steps:** `npm ci`, `npm run build`, `npm test`, `npm run test:3d`, `touch dist/.nojekyll`, upload `dist`.
  - **The other workflows** (`apply-v1.3.x`, `import-source`) are one-shot historical patches that run only on edits to their own files or on dispatch. Leave them unchanged, and name them in the report.
- `qr.js` shows `qr-pages.png` and copies `https://doguri25.github.io/hongseong-adventure/`, with the 2D QR wording otherwise.
- **Help download links (ruling P27):** link to the deployed 2D copies, for example `./2d/map-county.json`, instead of bundling them, so the build drops about 9 MB. There must be no `#game/` left in any `href`.
- `deploy.test.js` asserts:
  - the `vercel.json` fields
  - the Pages workflow runs `npm ci`, `npm run build`, both test commands, and uploads `dist`
  - `package.json` `scripts.build` exists and `version === '1.3.6'`

- [ ] **Step 1: Write the failing tests.**
  - `deploy.test.js`.
  - The `help.test.js` download assertions use `./2d/` paths.
  - A smoke check confirms every help download link resolves with HTTP 200 under the sub-path and none contains `#game/`. The QR image decodes; check its size and that the copy button copies the Pages URL.
- [ ] **Step 2: Run.** Expect FAIL.
- [ ] **Step 3: Implement.** Generate the QR once and commit the PNG. Do not add a runtime QR dependency.
- [ ] **Step 4: Run** `npm test && npm run test:3d && npm run build`. Expect PASS. Report the new `dist/` size.
- [ ] **Step 5: Commit** `build: deploy both games from dist on Vercel and Pages; QR to the Pages address`.

### Task 5: Clean build and final smoke

**Files:**
- Modify: `README.md` (a short "3D판과 2D판" section covering the layout, the commands, `?view=`, and that merging switches the live site)
- Modify: the smoke, only if it needs to record first-load bytes

**Interfaces:** none.

- [ ] **Step 1: Run a clean build.**
  ```bash
  rm -rf node_modules dist && npm ci && npm run build && npm test && npm run test:3d && node tools/build/copy-2d.mjs --check
  ```
  Expect PASS.
- [ ] **Step 2: Run the full smoke** against `dist/` under the sub-path at four viewports (`SMOKE_OUT=<scratchpad>/p2b-final`). Expect PASS.
- [ ] **Step 3: Record first-load bytes.** Log the bytes fetched until the 3D is ready on the desktop viewport (spec §13-1 aims at about 10 MB; record the number, no gate).
- [ ] **Step 4: Update the README section.**
- [ ] **Step 5: Commit** `docs: how the 3D and 2D games are built and served`.

---

## 결과 (2026-11-27 KST)

2b는 브랜치 `claude/gracious-fermat-np3hcp`에서 끝났다. main 병합(실제 사이트 전환)은 아직 하지 않았고, 주인의 확인이 필요하다.

- **Task 1** (22108d8..87277b2): 같은 장소로 길 안내를 다시 누르면 경로를 새로 짠다. 가만히 둔 손가락이 다른 손의 탭을 막지 않는다. 배 타기 창은 "멈췄어요" 안내를 남기지 않는다.
- **Task 2** (87277b2..dfa5404): 2D판을 `dist/`에서 `app2d/`로 옮겼다(135개 파일, 내용 그대로). `npm run build`가 3D를 `dist/`에, 2D를 `dist/2d/`에 만든다.
- **Task 3** (1566132..cf76390): 시작 선택.
  - `?view=2d`와 `?view=3d`를 받는다.
  - 기억된 가벼운 2D 선택은 `hongseong-view-v1`에 둔다.
  - WebGL2가 없으면 3D 묶음을 받지 않고 2D로 간다.
  - 설정에 `가벼운 2D로 열기`가 있다.
  - 느린 기기에는 2D를 권하는 카드를 띄운다.
- **Task 4** (cf76390..2636d91): Vercel과 GitHub Pages가 둘 다 `dist/`를 배포한다. QR은 `https://doguri25.github.io/hongseong-adventure/`를 가리킨다. 도움말 내려받기 링크는 `./2d/`를 가리켜서 빌드가 약 9 MB 줄었다.
- **Task 5** (2636d91..57e9b6d): 깨끗한 빌드를 통과했다.
  - 네 화면 크기로 전체 스모크를 돌렸다.
  - 첫 로딩 크기를 기록했다.
  - README와 DEPLOYMENT.md를 고쳤다.
  - 3D 오류 화면에 2D 링크를 넣었다.
  - 선생님 안내의 주소가 `github.io/` 뒤에서만 줄바꿈된다.
- **최종 검토 수정** (57e9b6d..0f1f684): 기록을 보호하는 수정과 작은 문제 정리.
  - '뒤로'로 되살아난 3D 페이지는 새로 불러온다.
  - 되살아나는 동안에는 저장하지 않아서 2D에서 쌓은 기록을 덮어쓰지 않는다.
  - 쓴 `?view=`는 주소에서 지운다.
  - 설정의 주소가 `github.io/` 뒤에서만 줄바꿈된다.
  - README의 버전 표기를 고쳤다.
  - `engines.node`를 적었다.
- **마지막 검사:** 2D 91/91, 3D 275/275, `copy-2d --check` 일치. 전체 스모크는 1623 ok, 0 FAIL이다.

### 결정 (2b)
- Q1: 도움말 내려받기 링크는 `./2d/<파일>`을 가리키고, 빌드된 `dist/`에서만 검사한다. `vite dev`에서는 404가 난다. — 틀리면: 개발용 별칭을 추가한다.
- Q2: 얼린 2D판에는 3D로 돌아가는 단추를 두지 않는다. 돌아올 때는 `?view=3d`를 쓰고, 이 방법을 설정 줄 옆에 적는다. — 틀리면: 2D 쪽에 링크를 추가한다.
- Q3: 예전 일회용 작업 흐름(apply-v1.3.5/6, import-source)은 그대로 둔다. — 틀리면: 누가 수동으로 돌리면 무해하게 실패한다.
- Q4: 전체 스모크는 Task 2·3·5에서만 돌린다. — 틀리면: 화면 문제를 한 작업 늦게 발견한다.
- Q5: Task 4의 스모크는 데스크톱 화면만 돌린다. — 틀리면: 휴대폰 화면 문제를 Task 5에서 발견한다.
- Q6: 3D QR은 공개 주소를 가리키고, 2D QR에 있던 "비공개 버전" 두 줄을 뺀다. — 틀리면: 두 줄을 되살린다.
- Q7: 3D 오류 화면에 `가벼운 2D로 열기` 링크를 둔다. — 틀리면: 링크 하나를 뺀다.
- Q8: 선생님 안내의 열람 줄은 공개 주소를 알린다. 나머지 다섯 줄은 2D와 글자 그대로 같다. — 틀리면: 한 문장을 되돌린다.
- Q9: DEPLOYMENT.md는 Task 5에서 고친다. — 틀리면: 문서만 다시 고치면 된다.
- Q10: 주소는 `github.io/` 뒤에서만 줄바꿈한다. — 틀리면: 줄바꿈 모양만 바뀐다.
- Q11: 오류 화면 검사에서 드러난 두 버그(WebGL 안내가 덮어써짐, 낱말 중간 줄바꿈)를 Task 5에서 고친다. — 틀리면: 작은 수정 두 개를 되돌린다.
- Q12: 최종 검토의 중요 1건과 작은 문제 4건을 한 번에 고친다. — 틀리면: 작은 수정을 되돌린다.
- Q13: `vercel.json`의 `trailingSlash`는 보류한다. 슬래시 없이 `/2d`를 직접 쳤을 때만 문제가 된다. — 틀리면: Vercel에서 그 경우 2D가 깨진다.
- Q14: 첫 로딩은 압축해서 약 13 MB로, 목표 약 10 MB보다 크다. 지금은 기록만 한다. — 틀리면: 나중에 그림 파일 크기를 줄인다.

### 병합 전에 볼 것
- 실제 태블릿·휴대폰에서 확인한다. 3D에서 `가벼운 2D로 열기`를 누르고, 2D에서 장소를 하나 찾은 뒤 '뒤로'를 누른다. 찾은 장소가 남아 있어야 한다. 헤드리스 Chromium은 뒤로-캐시를 쓰지 않아서 이 경우를 실제로 시험하지 못했다.
- 반대 방향은 막지 못했다. 얼린 2D 페이지가 '뒤로'로 되살아나면 3D 기록을 덮어쓸 수 있다. 2D판은 이번 단계에서 고칠 수 없다.
- 병합은 수업 시간이 아닐 때 한다. 병합 뒤에는 Actions의 deploy 작업이 끝났는지 확인하고, `/`, `/2d/`, `?view=2d`, `?view=3d`를 열어 보고, QR을 찍어 본다.

### 보류한 작은 문제 (2b)
- 스모크의 요청 누락 검사가 전체에서 1회만 돈다. `check2d`가 1500 ms를 고정으로 기다린다. `scripts/` 자료 스크립트 5개는 경로만 바꾸고 실행해 보지 않았다. 실행하면 `app2d/`에 써서 얼린 상태가 깨진다.
- 2D로 가는 길에 3D 로딩 화면이 약 240 ms 보인다. 느린 기기 카드는 진행 중인 길 안내를 끝낸다. `#open-2d`를 Ctrl-클릭하면 선택은 저장되고 새 탭이 열린다. `#lite-body p` 규칙이 중복이다. 스모크는 느린 렌더러에 기댄다.
- `deploy.test.js`가 YAML을 직접 읽는다. 스모크를 돌리려면 Playwright가 필요한데 npm 의존성에는 없다.
