// Work cut into small pieces (generators), so that what is built as the explorer moves never holds up a frame.
/** Run `gen` until it ends or performance.now() passes `until`: {done, value}. At least one piece is done. */
export function advance(gen, until = Infinity) {
  for (;;) { const r = gen.next(); if (r.done) return r; if (until !== Infinity && performance.now() >= until) return { done: false }; }
}
