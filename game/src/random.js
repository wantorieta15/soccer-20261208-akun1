// random.js — the game's only source of chance: a seeded generator.
// The simulation never calls Math.random, Date.now or performance.now;
// every dice roll comes from one of these, seeded once per match, so the
// same seed and the same inputs always replay the same match.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Small helper object so call sites read like plain English.
export function makeRng(seed) {
  const next = mulberry32(seed);
  return {
    next,
    // Uniform float in [min, max).
    range(min, max) {
      return min + (max - min) * next();
    },
    // True with probability p (0..1).
    chance(p) {
      return next() < p;
    },
    // One element of a non-empty array, uniformly.
    pick(array) {
      return array[Math.floor(next() * array.length)];
    },
    // Integer in [min, max] inclusive.
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
  };
}
