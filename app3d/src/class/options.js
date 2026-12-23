// What a class can choose, and the link that carries it: ?g=<modes>&r=<읍·면, none: the whole county>&min=<minutes>
// &x=<elements on, none: all>&room=<code>. A page with `room` in its address is class play; without it nothing changes.
export const MODES = { m: '미션 탐방', t: '도장 모으기', h: '보물찾기', z: '땅 뺏기' };
export const MODE_NOTES = {
  m: '도장 6개 모으기, 옛 건물과 유적 찾아가기처럼 정해진 일을 하나씩 마칩니다',
  t: '찾아간 곳에서 퀴즈를 맞히면 도장 하나, 100점입니다. 많이 모을수록 점수가 올라갑니다',
  h: '이름을 가린 설명을 읽고 어디인지 찾아갑니다. 보물 5개, 학생마다 순서가 다릅니다',
  z: '퀴즈를 맞히면 깃발을 꽂아 내 땅으로 만듭니다. 처음 꽂은 땅은 100점, 친구에게서 뺏은 땅은 50점입니다',
};
export const EXTRAS = [
  ['n', '동시접속', '친구들 캐릭터가 한 지도에 함께 보입니다'],
  ['o', '인사', '손 흔들기·박수·여기야 세 가지 (동시접속을 켜야 나옵니다)'],
  ['f', '깃발 꽂기·뺏기', '반에서 처음 맞히면 깃발을 꽂고 100점을 더 받습니다. 친구 깃발이 있는 곳에서 맞히면 깃발을 뺏고 50점을 더 받습니다. 새 깃발은 60초 동안 지켜지고, 깃발 위에 꽂은 학생의 별명이 보입니다 (땅 뺏기에서는 이 요소 없이도 깃발이 꽂힙니다)'],
  ['w', '오답 감점', '장소 퀴즈를 틀리면 20점, 마을 사람 퀴즈를 틀리면 10점이 깎입니다. 0점 아래로는 내려가지 않습니다. 이 요소를 꺼도 틀린 퀴즈는 20초를 기다려야 다시 풀 수 있습니다'],
  ['e', '돌발 미션', '10분에 한 번쯤 반 전체에 함께 나옵니다. 돌발 퀴즈도 켜면 둘이 번갈아 나옵니다. 「○○로 오면 점수 3배」가 한 번씩 걸러 나오고, 그 사이에 자연 장소 2배, 깃발 2배, 특산물 3배 같은 미션이 돌아가며 나옵니다'],
  ['c', '함께 여는 큰 상자', '두 명이 같이 서야 열리고 둘 다 100점. 꽝은 없습니다 (동시접속을 켜야 나옵니다)'],
  ['b', '보물 상자', '장소 근처에 빛기둥이 서 있는 상자. 혼자 열 수 있고 10점, 빨간 상자는 30점. 가끔 꽝이나 마이너스가 나옵니다'],
  ['v', '마을 사람', '처음 인사하면 10점, 간단한 퀴즈(가끔 넌센스)를 맞히면 20점'],
  ['g', '반 전체 목표', '반 도장 수를 함께 채웁니다'],
  ['p', '특산물 줍기', '길에 떨어진 홍성 특산물 하나에 10점'],
  ['t', '칭호', '많이 찾은 종류에 따라 이름 위에 칭호가 붙습니다'],
  ['d', '마지막 1분 두 배', '끝나기 1분 전부터 점수가 두 배입니다'],
  ['q', '돌발 퀴즈', '10분에 한 번쯤 다녀온 곳의 문제가 갑자기 나옵니다. 돌발 미션도 켜면 둘이 번갈아 나옵니다. 맞히면 40점이고 틀려도 깎이지 않습니다'],
  ['s', '실시간 순위', '1~3등은 머리 위에 등수가 보입니다'],
  ['r', '복습 퀴즈', '끝나면 다녀온 곳에서 세 문제를 다시 풉니다. 맞히면 50점씩'],
];
export const AREAS = ['홍성읍', '홍북읍', '광천읍', '금마면', '홍동면', '장곡면', '은하면', '결성면', '서부면', '갈산면', '구항면'];
export const MINUTES = [5, 10, 15, 20, 30];
export const COUNTY = '홍성군 전체';

const order = (g) => Object.keys(MODES).filter((c) => String(g).includes(c)).join('');
export const modeName = (g) => [...'mhtz'].filter((c) => g.includes(c)).map((c) => MODES[c]).join(' + ');
export const areaName = (regs) => (regs.length >= AREAS.length ? COUNTY : regs.length <= 3 ? regs.join('·') : `${regs[0]} 외 ${regs.length - 1}곳`);

const CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // no I, O, 0, 1: read aloud and typed by children
/** A new room code: HS and five letters. */
export const roomCode = (bytes = crypto.getRandomValues(new Uint8Array(5))) => 'HS' + Array.from(bytes, (b) => CODE[b % CODE.length]).join('');

/** The search part of a class link. regs or extras as good as all of them are left out of it. */
export function classSearch({ modes, regs = [], mins = 15, extras = null, room }) {
  const q = new URLSearchParams();
  q.set('g', order(modes) || 'm');
  if (regs.length && regs.length < AREAS.length) q.set('r', regs.join(','));
  q.set('min', String(mins));
  if (extras && extras.length < EXTRAS.length) q.set('x', extras.join('') || '-');
  q.set('room', room);
  return '?' + q;
}

/** The class a page address names, or null: {room, gs, has(mode), regs, whole, area, mins, extras, on(extra), title, mode}. */
export function classLink(search) {
  const q = new URLSearchParams(search), code = (q.get('room') || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 12);
  if (!code) return null;
  const gs = order(q.get('g') || '') || 'm', named = (q.get('r') || '').split(',').filter((r, i, a) => AREAS.includes(r) && a.indexOf(r) === i);
  const whole = !named.length || named.length === AREAS.length, regs = whole ? AREAS.slice() : named;
  const x = q.get('x'), extras = EXTRAS.map((e) => e[0]).filter((k) => x === null || x.includes(k));
  return {
    room: code.padEnd(4, '0'), gs, has: (m) => gs.includes(m), regs, whole, area: areaName(regs), mins: Math.min(60, Math.max(3, +q.get('min') || 15)),
    extras, on: (k) => extras.includes(k), title: modeName(gs), mode: `${gs}3${whole ? COUNTY : regs.join(',')}`.slice(0, 40),
  };
}

export const clock = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
