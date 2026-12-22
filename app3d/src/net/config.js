// Where a class meets: the Firebase project of 충남 디오라마 (doguri25/cntour), reached over REST with nothing to download.
// Room codes are random, so the two games never share a room. The web key only names the project (the database rules
// guard the data); it is not a secret. Tests put `globalThis.__HS_NET` in place to talk to a local stand-in.
const PROJECT = 'cntour-tambang';
export const NET = {
  rtdb: 'https://cntour-tambang-default-rtdb.asia-southeast1.firebasedatabase.app',
  firestore: 'https://firestore.googleapis.com/v1',
  documents: `projects/${PROJECT}/databases/(default)/documents`,
  key: 'AIzaSyCjUNM3S4EVYirp_TvSV1D0x4y2sZFKouM',
};
export const net = () => ({ ...NET, ...(globalThis.__HS_NET || {}) });
