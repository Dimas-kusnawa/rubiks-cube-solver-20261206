// Fixed-target two-phase search (own code, built on the kit baseline's tables).
// Searches for a solution of EXACTLY `target` moves: phase 1 to depth d1 (in the given d1 order),
// then phase 2 of exactly target-d1 moves. Node-budgeted, deterministic, no clock.
import { T } from './twophase.mjs';

const N_SLICE1 = 495;
const N_SLICE2 = 24;
const N_URFtoDLF = 20160;
const N_URtoDF = 20160;
const N_PARITY = 2;
const PARITY_MOVE = [
  [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1],
  [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
];
const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;
const NEXT1 = Array.from({ length: 7 }, (_, last) => {
  const out = [];
  for (let face = 0; face < 6; face++) if (last === 6 || (face !== last && face !== last - 3)) for (let p = 0; p < 3; p++) out.push(face * 3 + p);
  return Int8Array.from(out);
});
const NEXT2 = Array.from({ length: 7 }, (_, last) => Int8Array.from(MOVES2.filter((m) => last === 6 || (((m / 3) | 0) !== last && ((m / 3) | 0) !== last - 3))));

// Coordinate getters (cubejs's, reimplemented here from the cubie model).
function cornerParity(cube) {
  let s = 0;
  for (let i = 7; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (cube.cp[j] > cube.cp[i]) s++;
  return s % 2;
}
const Cnk = (n, k) => {
  if (n < k) return 0;
  if (k > n / 2) k = n - k;
  let s = 1;
  for (let i = n, j = 1; i !== n - k; i--, j++) { s *= i; s /= j; }
  return s;
};
const factorial = (n) => { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; };
const rotateLeft = (a, l, r) => { const t = a[l]; for (let i = l; i < r; i++) a[i] = a[i + 1]; a[r] = t; };

function permIndex(corners, start, end, cube) {
  const maxOur = end - start;
  const maxB = factorial(maxOur + 1);
  const maxAll = corners ? 7 : 11;
  const perm = cube[corners ? 'cp' : 'ep'];
  const our = new Array(maxOur + 1).fill(-1);
  let a = 0, b = 0, x = 0;
  for (let j = 0; j <= maxAll; j++) {
    if (start <= perm[j] && perm[j] <= end) { a += Cnk(j, x + 1); our[x] = perm[j]; x++; }
  }
  for (let j = maxOur; j >= 0; j--) {
    let k = 0;
    while (our[j] !== start + j) { rotateLeft(our, 0, j); k++; }
    b = (j + 1) * b + k;
  }
  return a * maxB + b;
}
function permIndexFromEnd(corners, start, end, cube) {
  const maxOur = end - start;
  const maxB = factorial(maxOur + 1);
  const maxAll = corners ? 7 : 11;
  const perm = cube[corners ? 'cp' : 'ep'];
  const our = new Array(maxOur + 1).fill(-1);
  let a = 0, b = 0, x = 0;
  for (let j = maxAll; j >= 0; j--) {
    if (start <= perm[j] && perm[j] <= end) { a += Cnk(maxAll - j, x + 1); our[maxOur - x] = perm[j]; x++; }
  }
  for (let j = maxOur; j >= 0; j--) {
    let k = 0;
    while (our[j] !== start + j) { rotateLeft(our, 0, j); k++; }
    b = (j + 1) * b + k;
  }
  return a * maxB + b;
}
const twistOf = (cube) => { let v = 0; for (let i = 0; i <= 6; i++) v = 3 * v + cube.co[i]; return v; };
const flipOf = (cube) => { let v = 0; for (let i = 0; i <= 10; i++) v = 2 * v + cube.eo[i]; return v; };

export function solveTarget(cube, target, nodes, d1Order) {
  const flip0 = flipOf(cube);
  const twist0 = twistOf(cube);
  const frtobr0 = permIndexFromEnd(false, 8, 11, cube);
  const slice0 = (frtobr0 / 24) | 0;
  const parity0 = cornerParity(cube);
  const urftodlf0 = permIndex(true, 0, 5, cube);
  const urtoul0 = permIndex(false, 0, 2, cube);
  const ubtodf0 = permIndex(false, 3, 5, cube);

  const path = new Int8Array(64);
  let spent = 0;
  let stop = false;
  let found = null;
  let foundD1 = null;

  const dist1 = (flip, twist, slice) => Math.max(T.sliceFlip[N_SLICE1 * flip + slice], T.sliceTwist[N_SLICE1 * twist + slice]);
  const dist2 = (urtodf, urftodlf, frtobr, parity) =>
    Math.max(T.sliceURtoDFParity[(N_SLICE2 * urtodf + frtobr) * 2 + parity], T.sliceURFtoDLFParity[(N_SLICE2 * urftodlf + frtobr) * 2 + parity]);

  function phase2(depth, togo, urtodf, urftodlf, frtobr, parity, last) {
    if (++spent > nodes) { stop = true; return false; }
    if (togo === 0) return dist2(urtodf, urftodlf, frtobr, parity) === 0;
    if (dist2(urtodf, urftodlf, frtobr, parity) > togo) return false;
    const next = NEXT2[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (phase2(depth + 1, togo - 1, T.URtoDF[urtodf * 18 + m], T.URFtoDLF[urftodlf * 18 + m], T.FRtoBR[frtobr * 18 + m], PARITY_MOVE[parity][m], (m / 3) | 0)) return true;
      if (stop) return false;
    }
    return false;
  }

  function startPhase2(d1) {
    let urftodlf = urftodlf0;
    let frtobr = frtobr0;
    let parity = parity0;
    let urtoul = urtoul0;
    let ubtodf = ubtodf0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      urftodlf = T.URFtoDLF[urftodlf * 18 + m];
      frtobr = T.FRtoBR[frtobr * 18 + m];
      parity = PARITY_MOVE[parity][m];
      urtoul = T.URtoUL[urtoul * 18 + m];
      ubtodf = T.UBtoDF[ubtodf * 18 + m];
    }
    const urtodf = T.merge[urtoul * 336 + ubtodf];
    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    const d2 = target - d1;
    if (dist2(urtodf, urftodlf, frtobr, parity) > d2) return false;
    return phase2(d1, d2, urtodf, urftodlf, frtobr, parity, last);
  }

  function phase1(depth, d1, flip, twist, slice, last) {
    if (stop) return false;
    if (++spent > nodes) { stop = true; return false; }
    if (depth === d1) {
      if (dist1(flip, twist, slice) === 0 && (depth === 0 || !IN_MOVES2[path[depth - 1]])) return startPhase2(depth);
      return false;
    }
    if (dist1(flip, twist, slice) > d1 - depth) return false;
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (phase1(depth + 1, d1, T.flip[flip * 18 + m], T.twist[twist * 18 + m], (T.FRtoBR[slice * 24 * 18 + m] / 24) | 0, (m / 3) | 0)) return true;
      if (stop) return false;
    }
    return false;
  }

  for (const d1 of d1Order) {
    if (d1 > target) continue;
    if (phase1(0, d1, flip0, twist0, slice0, 6)) { found = Array.from(path.subarray(0, target)); foundD1 = d1; break; }
    if (stop) break;
  }
  return { moves: found, nodes: Math.min(spent, nodes), d1: foundD1 };
}

export const d1Asc = (t) => Array.from({ length: t + 1 }, (_, i) => i);
export const d1Desc = (t) => Array.from({ length: t + 1 }, (_, i) => t - i);
export const d1Mid = (t) => {
  const mid = Math.round(t * 0.6);
  const out = [mid];
  for (let d = 1; out.length <= t; d++) {
    if (mid - d >= 0) out.push(mid - d);
    if (mid + d <= t) out.push(mid + d);
  }
  return out;
};
