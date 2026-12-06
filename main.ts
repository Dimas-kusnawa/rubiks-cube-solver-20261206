// Rubik's Cube solver for rubiks-cube-solver-01-run-20261206: Herbert Kociemba's two-phase algorithm (the kit
// baseline's coordinates, move and pruning tables in twophase.mjs), driven harder than the house baseline and from
// more angles than one. The house baseline takes the FIRST solution of at most 22 moves. This entry instead hunts
// for the shortest solution it can find within fixed node budgets:
//   1. a first solution of at most 22 moves, as a fallback that always answers;
//   2. a fixed-target search for a solution of exactly 20 moves in the base orientation (target.mjs);
//   3. when that finds nothing, the same fixed-target search on the INVERSE cube — the inverse cube's two-phase
//      tree is a different tree, and a 20-move solution can hide there when the base orientation has none
//      (the practice set's hardest cube only yields its 20 this way);
//   4. an improvement round: 20 -> 19 in the base orientation, then on the inverse, then in twelve whole-cube
//      orientations (orient.mjs), and 19 -> 18 in the base orientation and on the inverse.
// Every search counts nodes, never the clock, so two executions write the same bytes. Node 22 runs this file
// directly (erasable TypeScript only); no network, no files outside the input/output dirs.
//
// Local run on the practice set:
//   mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';
import { solveTarget, d1Asc } from './target.mjs';
import { rotations, rotateFacelets, unrotateMoves, inverseFacelets, invertMoves } from './orient.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** Node budgets. Fixed counts, not time: the same work on every run, whatever the machine. */
const T20_NODES = 20000000; // fixed-target search for exactly 20 moves
const T19_NODES = 20000000; // fixed-target search for exactly 19 moves, base orientation
const T19_INV_NODES = 10000000; // the same, on the inverse cube
const T18_NODES = 10000000; // fixed-target search for exactly 18 moves
const ROT_NODES = 1000000; // fixed-target search for 19 moves, per whole-cube orientation

const ROTS = rotations();
const ROTS12 = ROTS.slice(0, 12); // the multi-angle improvement tries the first twelve orientations only:
// each costs a million nodes, and twelve already cover the orientations that tend to yield a shorter solution.

/** The shortest solution found for one cube, as move numbers (face * 3 + power). Never null: the fallback always
 *  answers, and a failure anywhere else still leaves an (empty, answered) solution. */
function solveCube(facelets) {
  const cube = Cube.fromFacelets(facelets);
  if (cube === null) throw new Error('cube.txt names no cube');

  // 1. Fallback: the first solution of at most 22 moves (the house baseline's answer). Fast, always solves.
  const first = solve(cube, { maxLength: 22, first: true });
  let best = first.moves;

  // 2. Fixed-target search for exactly 20 moves in the base orientation.
  const t20 = solveTarget(cube, 20, T20_NODES, d1Asc(20));
  if (t20.moves !== null) best = t20.moves;

  // 3. Rescue: no 20-move solution in the base orientation — try the inverse cube, whose two-phase tree differs.
  if (t20.moves === null) {
    const inv = inverseFacelets(facelets, Cube);
    const ri = solveTarget(Cube.fromFacelets(inv), 20, T20_NODES, d1Asc(20));
    if (ri.moves !== null) best = invertMoves(ri.moves);
  }

  // 4. Improvement: 20 -> 19 in the base orientation, then on the inverse cube, then in twelve whole-cube
  // orientations; a 19 found in a rotated cube maps back through the inverse rotation.
  if (best !== null && best.length === 20) {
    const r19 = solveTarget(cube, 19, T19_NODES, d1Asc(19));
    if (r19.moves !== null) {
      best = r19.moves;
    } else {
      const inv = inverseFacelets(facelets, Cube);
      const ri19 = solveTarget(Cube.fromFacelets(inv), 19, T19_INV_NODES, d1Asc(19));
      if (ri19.moves !== null) {
        best = invertMoves(ri19.moves);
      } else {
        for (const rot of ROTS12) {
          const rotated = Cube.fromFacelets(rotateFacelets(facelets, rot));
          const rr = solveTarget(rotated, 19, ROT_NODES, d1Asc(19));
          if (rr.moves !== null) {
            best = unrotateMoves(rr.moves, rot);
            break;
          }
        }
      }
    }
  }

  // 5. Improvement: 19 -> 18 in the base orientation, then on the inverse cube.
  if (best !== null && best.length === 19) {
    const r18 = solveTarget(cube, 18, T18_NODES, d1Asc(18));
    if (r18.moves !== null) {
      best = r18.moves;
    } else {
      const inv = inverseFacelets(facelets, Cube);
      const ri18 = solveTarget(Cube.fromFacelets(inv), 18, T18_NODES, d1Asc(18));
      if (ri18.moves !== null) best = invertMoves(ri18.moves);
    }
  }

  // Last resort: a longer first solution, so the cube is still answered with a solving sequence.
  if (best === null) {
    const longer = solve(cube, { maxLength: 24, first: true });
    best = longer.moves;
  }
  return best;
}

initTables();
for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  let moves = null;
  try {
    moves = solveCube(facelets);
  } catch {
    moves = null; // never leave an instance unanswered because one cube failed
  }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), (moves ?? []).map(moveName).join(' ') + '\n');
}
