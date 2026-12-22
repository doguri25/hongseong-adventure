# 학급 접속(함께 탐방) 계획

**목표:** 한 반 학생이 QR이나 링크로 같은 방에 들어와 홍성 3D 지도에서 함께 활동한다. 방식은 충남 디오라마(doguri25/cntour)와 같다.

**방법:** 새 서버를 만들지 않는다. 충남 디오라마가 쓰는 Firebase 프로젝트(cntour-tambang)의 Realtime Database(위치·깃발·상자·신호)와 Firestore(점수)를 REST로 그대로 쓴다. 경로, 필드 이름, 형식, 길이도 같게 둔다. 그래서 새로 가입하거나 설정할 것이 없다.

## 지킬 것
- 학생은 별명이나 모둠 이름(6자)과 캐릭터만 고른다. 로그인, 실명, 계정이 없다. 접속 기록(`p/<me>`)은 나갈 때 지운다.
- 혼자 하는 탐방의 저장 기록(`hongseong-adventure-v1`, `hongseong-3d-v1`)을 읽거나 덮어쓰지 않는다.
- 주소에 `room`이 있을 때만 학급 방식으로 연다. 없으면 지금까지와 똑같다.
- 2D(`app2d/`)는 고치지 않는다.
- 장식(상자·특산물 줍기)은 실제 자료로 소개하지 않는다. 특산물은 게임 자료에 이미 있는 것만 쓴다.

## 주고받는 값
- 위치 `p/<me>`: `{x, z, y, f, ts, n, c, t, e, sc, d, fin, tm}`. x·z·y는 게임 좌표를 10으로 나눠 소수 첫째 자리까지(1 m). `f`는 바라보는 방향(0.1 단위) + 탈것 번호 × 0.01.
- 깃발 `flags/<장소 번호>`(먼저 꽂기), `flags/<번호>_<k>`(땅 뺏기), 상자 `chests/<읍·면><k>`, 도장 수 `s/<me>`, 방 시작 `t0`, 선생님 신호 `ctl {pause, gt, gc}`.
- 점수 Firestore `scores/<id>` `{room, mode, name, score, time, done, ts}`.
- 장소 번호는 지도에 있는 장소 223곳 전체에서의 순서다.

## 파일
| 파일 | 하는 일 |
|---|---|
| `app3d/src/net/{config,room,scores}.js` | 주소, 방 연결(스트림, 안 되면 1.2초마다 읽기), 점수 올리고 불러오기 |
| `app3d/src/class/options.js` | 방식·요소·읍면 이름, 링크 읽고 만들기 |
| `app3d/src/class/wire.js` | 위치·방향·탈것·캐릭터 번호 바꾸기 |
| `app3d/src/class/plan.js` | 미션, 보물찾기 단서, 상자·특산물·사람 자리 |
| `app3d/src/class/engine.js` | 점수, 시간, 깃발·땅, 상자, 목표, 칭호, 깜짝 임무, 순위, 신호, 마침 |
| `app3d/src/class/presence.js` | 내 위치 보내기, 친구 위치 받아 부드럽게 잇기 |
| `app3d/src/class/riddles.js` | 마을 사람 퀴즈 |
| `app3d/src/world/{friends,class-things}.js` | 친구 캐릭터, 깃발·상자·특산물 |
| `app3d/src/ui/class-*.js`, `class.css` | 들어오기, 화면 표시, 미션 창, 돌발 퀴즈, 결과 |
| `app3d/src/class/play.js` | 위의 것을 게임 본체에 잇기 |
| `app3d/teacher.html`, `app3d/src/teacher/` | 선생님 페이지: 방식 고르기, QR, 신호, 순위표 |

## 확인
- 규칙과 연결은 `app3d/tests/class-*.test.js`.
- 가짜 서버(`app3d/tests/fake-rtdb.mjs`)로 학생 두 화면과 선생님 화면을 함께 열어 `app3d/tests/class-smoke.mjs`로 확인한다.
- 실제 서버는 주소가 허용된 뒤 시험 방으로 한 번 확인한다.
