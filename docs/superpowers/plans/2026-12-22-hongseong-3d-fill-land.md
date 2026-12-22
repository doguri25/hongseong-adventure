# 지형의 빈 곳 채우기

**요청:** 지형 중간에 빈 곳이 많으니 채워 넣는다.

**한 일**
- 읍내와 동쪽 면: OpenStreetMap에 없던 실제 건물 윤곽 약 1만 채를 East Asian Buildings(Shi 외, CC BY 4.0)에서 더했다. 넓힌 도로와 물길, 이미 있는 건물과 겹치지 않는 것만 세운다. 윤곽은 실제이고 높이와 지붕은 어림이다.
- 자료가 없는 서쪽(갈산·서부·결성)과 들: 마을 집, 비닐하우스, 축사, 회관을 장식으로 놓았다. 화면의 지도 자료 안내에 장식이라고 적는다.
- 평지는 작물이 다른 논밭 조각으로 칠하고, 탐험가 가까이에 숲, 길가 나무, 과수원, 짚단, 소를 둔다.

**파일**
- `tools/3d/{fetch_footprints.py,homes.mjs,prepare_homes.mjs,field.mjs}`: 자료를 받아 `app3d/public/data/homes.json`을 만든다. 순서는 `tools/3d/README.md`에 있다.
- `app3d/src/sim/{fields,greenery}.js`, `app3d/src/world/{buildings,greenery,paint,props}.js`: 그리기.

**지킨 것**
- 장식을 실제 자료처럼 소개하지 않는다.
- 새 건물도 지나갈 수 없다. 장소와 마을 사람 둘레, 길, 물 위에는 세우지 않는다.
- 가로등은 읍내 건물만 세어 놓는다. 채운 농가 때문에 가로등 수가 다 쓰이지 않게 했다.
