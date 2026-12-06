// Whole-cube orientations (own implementation from the kit net's geometry).
// A rotation R maps 3D coordinates; a facelet at position p moves to R(p) and its letter is
// relabelled by sigma: the centre colour that sat on face f now sits on face R(f).
// rotateFacelets(facelets, rot) -> facelet string of the rotated cube.
// unrotateMoves(moves, rot) -> the same solving sequence expressed on the original cube.

const FACES = 'URFDLB';

// (x right, y up, z out of F), from the net: U's bottom row is F, D's top row is F,
// B is seen from behind (columns run R to L), R's columns run F to B, L's run B to F.
function coord(face, r, c) {
  switch (face) {
    case 0: return [c - 1, 1, r - 1]; // U
    case 1: return [1, 1 - r, 1 - c]; // R
    case 2: return [c - 1, 1 - r, 1]; // F
    case 3: return [c - 1, -1, 1 - r]; // D
    case 4: return [-1, 1 - r, c - 1]; // L
    case 5: return [1 - c, 1 - r, -1]; // B
  }
  return [0, 0, 0];
}
const NORMALS = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];
const faceOfCoord = ([x, y, z]) => {
  if (y === 1) return 0;
  if (y === -1) return 3;
  if (x === 1) return 1;
  if (x === -1) return 4;
  if (z === 1) return 2;
  return 5; // z === -1
};
function rcOf(face, [x, y, z]) {
  switch (face) {
    case 0: return [z + 1, x + 1]; // U: r = z+1, c = x+1
    case 1: return [1 - y, 1 - z]; // R: r = 1-y, c = 1-z
    case 2: return [1 - y, x + 1]; // F: r = 1-y, c = x+1
    case 3: return [1 - z, x + 1]; // D: r = 1-z, c = x+1
    case 4: return [1 - y, z + 1]; // L: r = 1-y, c = z+1
    case 5: return [1 - y, 1 - x]; // B: r = 1-y, c = 1-x
  }
  return [0, 0];
}

// All 24 rotations: signed axis permutations with determinant +1.
// A rotation is stored as [ax, ay, az]: the image of e_x, e_y, e_z, each a signed basis vector
// encoded as s*(axis+1) with sign, i.e. value v means axis |v|-1 with sign of v.
function allRotations() {
  const rots = [];
  const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  const parity = [1, -1, -1, 1, 1, -1]; // sign of each permutation
  for (let pi = 0; pi < 6; pi++) {
    const p = perms[pi];
    for (let s = 0; s < 8; s++) {
      const signs = [s & 1 ? -1 : 1, s & 2 ? -1 : 1, s & 4 ? -1 : 1];
      if (parity[pi] * signs[0] * signs[1] * signs[2] !== 1) continue; // det must be +1
      // image of e_x is signs[0] * e_{p[0]}, etc.
      const img = [0, 1, 2].map((i) => signs[i] * (p[i] + 1));
      rots.push(img);
    }
  }
  return rots;
}
const applyRot = (img, [x, y, z]) => {
  const out = [0, 0, 0];
  const vs = [x, y, z];
  for (let i = 0; i < 3; i++) {
    const v = img[i];
    out[Math.abs(v) - 1] += (v < 0 ? -1 : 1) * vs[i];
  }
  return out;
};

function buildRotation(img) {
  const pos = new Int8Array(54); // pos[old] = new
  const sigma = new Int8Array(6); // sigma[oldFace] = newFace
  for (let f = 0; f < 6; f++) {
    sigma[f] = faceOfCoord(applyRot(img, NORMALS[f]));
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const nc = applyRot(img, coord(f, r, c));
      const nf = sigma[f]; // the face follows the normal, not the position: a corner
      // point sits on three faces, so the position alone cannot name its face.
      const [nr, nco] = rcOf(nf, nc);
      pos[f * 9 + r * 3 + c] = nf * 9 + nr * 3 + nco;
    }
  }
  return { pos, sigma };
}

export function rotations() {
  return allRotations().map(buildRotation);
}

export function rotateFacelets(facelets, rot) {
  const out = new Array(54);
  for (let p = 0; p < 54; p++) out[rot.pos[p]] = FACES[rot.sigma[FACES.indexOf(facelets[p])]];
  return out.join('');
}

export function unrotateMoves(moves, rot) {
  const inv = new Int8Array(6);
  for (let f = 0; f < 6; f++) inv[rot.sigma[f]] = f;
  return moves.map((m) => inv[(m / 3) | 0] * 3 + (m % 3));
}

// Inverse cube facelets: solving the inverse with M solves the original with M^-1.
export function inverseFacelets(facelets, Cube) {
  const c = Cube.fromFacelets(facelets);
  const cp = new Array(8);
  const co = new Array(8);
  const ep = new Array(12);
  const eo = new Array(12);
  for (let i = 0; i < 8; i++) { cp[c.cp[i]] = i; co[c.cp[i]] = (3 - c.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { ep[c.ep[i]] = i; eo[c.ep[i]] = c.eo[i]; }
  const inv = new Cube();
  inv.cp = cp; inv.co = co; inv.ep = ep; inv.eo = eo;
  return inv.toFacelets();
}
export function invertMoves(moves) {
  return moves.slice().reverse().map((m) => ((m / 3) | 0) * 3 + (m % 3 === 1 ? 1 : 2 - (m % 3)));
}
