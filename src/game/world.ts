// Builds the three.js objects for Neymar Run. Browser only (uses canvas).
import * as THREE from "three";
import { BUS_LEN, LANE_W } from "./sim";
import type { PlayerSpec } from "./players";

export const CHUNK_LEN = 192;
const TILE = 12;

function tex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (g) draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

const lam = (color: string, map?: THREE.Texture) =>
  new THREE.MeshLambertMaterial(map ? { color, map } : { color });

function box(w: number, h: number, d: number, mat: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

// ---------- Characters ----------

export interface Character {
  group: THREE.Group;
  body: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  card: THREE.Mesh | null;
}

function shirtTex(p: PlayerSpec, back: boolean): THREE.CanvasTexture {
  return tex(256, 256, (g) => {
    g.fillStyle = p.shirt;
    g.fillRect(0, 0, 256, 256);
    if (p.stripes) {
      g.fillStyle = p.stripes;
      for (let i = 0; i < 5; i += 2) g.fillRect(i * 51.2, 0, 51.2, 256);
    }
    g.fillStyle = p.accent;
    g.fillRect(0, 0, 256, 18);
    g.fillRect(0, 240, 256, 16);
    g.fillStyle = p.text;
    g.textAlign = "center";
    g.textBaseline = "middle";
    if (back) {
      g.font = "900 34px Arial Black, Arial, sans-serif";
      g.fillText(p.shirtName, 128, 52, 236);
      g.font = "900 150px Arial Black, Arial, sans-serif";
      g.fillText(p.number, 128, 158);
    } else {
      g.font = "900 70px Arial Black, Arial, sans-serif";
      g.fillText(p.number, 128, 140);
    }
  });
}

function faceTex(p: PlayerSpec): THREE.CanvasTexture {
  return tex(64, 64, (g) => {
    g.fillStyle = p.skin;
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = "#1a1a1a";
    g.fillRect(14, 24, 9, 10);
    g.fillRect(41, 24, 9, 10);
    g.fillStyle = "#7a2f2f";
    g.fillRect(22, 46, 20, 5);
  });
}

export function makeCharacter(p: PlayerSpec, withCard = false): Character {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const skin = lam(p.skin);
  const shirt = lam(p.shirt);

  const torso = box(0.72, 0.7, 0.38, [shirt, shirt, shirt, shirt, lam("#ffffff", shirtTex(p, true)), lam("#ffffff", shirtTex(p, false))], 0, 1.2, 0);
  body.add(torso);
  body.add(box(0.74, 0.3, 0.4, lam(p.shorts), 0, 0.82, 0));
  const head = box(0.46, 0.46, 0.46, [skin, skin, skin, skin, skin, lam("#ffffff", faceTex(p))], 0, 1.8, 0);
  body.add(head);
  const hair = lam(p.hair);
  if (p.hairStyle === "mohawk") {
    body.add(box(0.2, 0.2, 0.5, hair, 0, 2.1, 0.01));
    body.add(box(0.48, 0.2, 0.1, lam("#3a2414"), 0, 1.95, 0.2));
  } else if (p.hairStyle === "curly") {
    body.add(box(0.6, 0.3, 0.6, hair, 0, 2.1, 0.02));
    body.add(box(0.6, 0.4, 0.16, hair, 0, 1.85, 0.26));
  } else if (p.hairStyle === "long") {
    body.add(box(0.5, 0.14, 0.5, hair, 0, 2.08, 0));
    body.add(box(0.52, 0.62, 0.14, hair, 0, 1.75, 0.25));
    body.add(box(0.5, 0.07, 0.5, lam("#ffffff"), 0, 1.99, 0)); // headband
  } else if (p.hairStyle === "tuft") {
    body.add(box(0.34, 0.1, 0.18, hair, 0, 2.07, -0.14));
  } else if (p.hairStyle === "short") {
    body.add(box(0.5, 0.14, 0.5, hair, 0, 2.08, 0));
    body.add(box(0.5, 0.26, 0.1, hair, 0, 1.92, 0.21));
  }

  const mkLeg = (x: number) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.8, 0);
    leg.add(box(0.24, 0.4, 0.24, skin, 0, -0.2, 0));
    leg.add(box(0.26, 0.3, 0.26, lam(p.socks), 0, -0.53, 0));
    leg.add(box(0.27, 0.13, 0.4, lam(p.boots), 0, -0.735, -0.06));
    body.add(leg);
    return leg;
  };
  const mkArm = (x: number) => {
    const arm = new THREE.Group();
    arm.position.set(x, 1.5, 0);
    arm.add(box(0.22, 0.28, 0.24, shirt, 0, -0.1, 0));
    arm.add(box(0.18, 0.42, 0.18, skin, 0, -0.44, 0));
    body.add(arm);
    return arm;
  };
  const legL = mkLeg(-0.2);
  const legR = mkLeg(0.2);
  const armL = mkArm(-0.48);
  const armR = mkArm(0.48);

  let card: THREE.Mesh | null = null;
  if (withCard) {
    card = box(0.22, 0.32, 0.03, new THREE.MeshBasicMaterial({ color: "#ffd900" }), 0, -0.78, 0);
    armR.add(card);
  }

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.55, 20),
    new THREE.MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.28, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  shadow.name = "shadow";
  group.add(shadow);

  return { group, body, legL, legR, armL, armR, card };
}

/** Poses a character. run: stride phase; air/roll are 0..1 amounts. */
export function poseCharacter(c: Character, phase: number, y: number, rolling: number, fallen: number, raiseCard: boolean): void {
  const s = Math.sin(phase);
  const inAir = y > 0.05;
  c.legL.rotation.x = inAir ? -0.9 : s * 1.0;
  c.legR.rotation.x = inAir ? 0.5 : -s * 1.0;
  c.armL.rotation.x = inAir ? 2.4 : -s * 0.9;
  c.armR.rotation.x = raiseCard ? 2.9 : inAir ? 2.4 : s * 0.9;
  c.body.position.y = y + (inAir ? 0 : Math.abs(Math.cos(phase)) * 0.08);
  if (rolling > 0) {
    // Slide tackle ("carrinho"): feet first, lying back.
    c.body.rotation.x = 1.3;
    c.body.position.y = 0.2;
    c.legL.rotation.x = 0.2;
    c.legR.rotation.x = -0.3;
  } else {
    c.body.rotation.x = fallen * 1.35;
    c.body.position.y -= fallen * 0.25;
  }
  const sh = c.group.getObjectByName("shadow");
  if (sh) sh.scale.setScalar(Math.max(0.4, 1 - y * 0.25));
}

// ---------- World ----------

export interface World {
  root: THREE.Group;
  playerSlot: THREE.Group;
  refSlot: THREE.Group;
  update: (dist: number, t: number) => void;
  barriers: THREE.Object3D[];
  banners: THREE.Object3D[];
  buses: THREE.Object3D[];
  bolas: THREE.Object3D[];
  copas: THREE.Object3D[];
  coins: THREE.InstancedMesh;
  sky: THREE.Texture;
}

function roadTexture(): THREE.CanvasTexture {
  // 512 px across = 14.4 m: [calçadão 3.6 | 3 lanes 7.2 | calçadão 3.6]
  const t = tex(512, 512, (g) => {
    g.fillStyle = "#f3efe6";
    g.fillRect(0, 0, 512, 512);
    // Copacabana-style wave pavement
    g.fillStyle = "#22232a";
    for (const x0 of [0, 384]) {
      for (let k = 0; k < 4; k++) {
        g.beginPath();
        for (let y = 0; y <= 512; y += 4) {
          const x = x0 + 16 + k * 32 + Math.sin((y / 512) * Math.PI * 4) * 12;
          if (y === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        for (let y = 512; y >= 0; y -= 4) {
          g.lineTo(x0 + 30 + k * 32 + Math.sin((y / 512) * Math.PI * 4) * 12, y);
        }
        g.fill();
      }
    }
    g.fillStyle = "#3c3f4a";
    g.fillRect(128, 0, 256, 512);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.12)";
      g.fillRect(128 + Math.random() * 256, Math.random() * 512, 3, 3);
    }
    g.fillStyle = "#ffd900";
    g.fillRect(128, 0, 6, 512);
    g.fillRect(378, 0, 6, 512);
    g.fillStyle = "#f5f5f5";
    for (const x of [128 + 85.3, 128 + 170.6]) {
      g.fillRect(x - 3, 40, 6, 180);
      g.fillRect(x - 3, 296, 6, 180);
    }
  });
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 240 / TILE);
  return t;
}

function grassTexture(): THREE.CanvasTexture {
  const t = tex(256, 256, (g) => {
    g.fillStyle = "#3fae4a";
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = "#49bd55";
    g.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 1500; i++) {
      g.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,0.07)" : "rgba(0,60,0,0.12)";
      g.fillRect(Math.random() * 256, Math.random() * 256, 2, 5);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(30, 240 / TILE);
  return t;
}

function skyTexture(): THREE.CanvasTexture {
  return tex(16, 512, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0, "#1e7fe0");
    gr.addColorStop(0.45, "#63bdf5");
    gr.addColorStop(0.62, "#ffe9b8");
    gr.addColorStop(1, "#ffe9b8");
    g.fillStyle = gr;
    g.fillRect(0, 0, 16, 512);
  });
}

function windowTexture(): THREE.CanvasTexture {
  return tex(128, 128, (g) => {
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = "#e9e2d6";
    g.fillRect(0, 118, 128, 10);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        g.fillStyle = "#2b4a6b";
        g.fillRect(12 + c * 40, 12 + r * 38, 24, 24);
        g.fillStyle = "#8fd0f0";
        g.fillRect(14 + c * 40, 14 + r * 38, 9, 20);
      }
    }
  });
}

const SEC = 48; // stands alternate with open street every SEC metres
const inStand = (z: number) => Math.floor(-z / SEC) % 2 === 1;
const SHIRTS = ["#ffd900", "#ffd900", "#ffd900", "#0a9a3c", "#1c46b0", "#ffffff", "#ffe45c"];
const SKINS = ["#c98f62", "#5b3a27", "#e6b592", "#8a5a3c", "#dba77f"];

function boardTexture(): THREE.CanvasTexture {
  const t = tex(1024, 64, (c) => {
    const cols = ["#1c46b0", "#ffd900", "#0a9a3c", "#e1202c"];
    const words = ["NEYMAR RUN", "GOOOL!", "JOGA BONITO", "É HEXA!"];
    c.font = "900 38px Arial Black, Arial, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    for (let k = 0; k < 4; k++) {
      c.fillStyle = cols[k] ?? "#fff";
      c.fillRect(k * 256, 0, 256, 64);
      c.fillStyle = k === 1 ? "#16161a" : "#ffffff";
      c.fillText(words[k] ?? "", k * 256 + 128, 34, 236);
    }
  });
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(2, 1);
  return t;
}

const HOUSE_COLORS = ["#ff7a59", "#ffc93c", "#4fc3f7", "#f06292", "#81c784", "#ba68c8", "#fff3e0", "#ff8a65", "#4db6ac"];

function buildChunk(): THREE.Group {
  const g = new THREE.Group();
  const rnd = seeded(42);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const col = new THREE.Color();

  // Houses
  const n = 2 * (CHUNK_LEN / 6);
  const wall = lam("#ffffff", windowTexture());
  const roof = lam("#b5523b");
  const houses = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), [wall, wall, roof, roof, wall, wall], n);
  let i = 0;
  for (const side of [-1, 1]) {
    for (let k = 0; k < CHUNK_LEN / 6; k++) {
      const h = 4 + rnd() * 8;
      const d = 4.5 + rnd() * 3;
      m4.compose(
        new THREE.Vector3(side * (10.4 + d / 2 + rnd() * 1.5), h / 2, -k * 6 - 3),
        q,
        new THREE.Vector3(d, h, 5.8),
      );
      houses.setMatrixAt(i, m4);
      houses.setColorAt(i, col.set(HOUSE_COLORS[Math.floor(rnd() * HOUSE_COLORS.length)] ?? "#ffffff"));
      i++;
    }
  }
  g.add(houses);

  // Palm trees
  const pn = 2 * (CHUNK_LEN / 12);
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.22, 5, 6), lam("#9b7653"), pn);
  const leafGeo = new THREE.ConeGeometry(2, 1.1, 7);
  const leaves = new THREE.InstancedMesh(leafGeo, lam("#1f9d4d"), pn);
  const nuts = new THREE.InstancedMesh(new THREE.SphereGeometry(0.32, 6, 5), lam("#6b4a2b"), pn);
  i = 0;
  for (const side of [-1, 1]) {
    for (let k = 0; k < CHUNK_LEN / 12; k++) {
      const x = side * 8.6;
      const z = -k * 12 - (side > 0 ? 6 : 0);
      if (inStand(z)) continue;
      m4.compose(new THREE.Vector3(x, 2.5, z), q, new THREE.Vector3(1, 1, 1));
      trunks.setMatrixAt(i, m4);
      m4.compose(new THREE.Vector3(x, 5.3, z), q, new THREE.Vector3(1, 1, 1));
      leaves.setMatrixAt(i, m4);
      m4.compose(new THREE.Vector3(x, 4.9, z), q, new THREE.Vector3(1, 1, 1));
      nuts.setMatrixAt(i, m4);
      i++;
    }
  }
  trunks.count = leaves.count = nuts.count = i;
  g.add(trunks, leaves, nuts);

  // Stands full of fans, with ad boards along the road
  const stands = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), lam("#c9ced8"), 12);
  const perRow = Math.floor((SEC - 3) / 0.85);
  const total = perRow * 3 * 2 * (CHUNK_LEN / SEC / 2);
  const mkFans = (n: number) => {
    const grp = new THREE.Group();
    const bodies = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.7, 0.34), lam("#ffffff"), n);
    const heads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), lam("#ffffff"), n);
    const arms = new THREE.InstancedMesh(new THREE.BoxGeometry(0.72, 0.14, 0.14), lam("#ffffff"), n);
    grp.add(bodies, heads, arms);
    g.add(grp);
    return { grp, bodies, heads, arms, n: 0 };
  };
  const fansA = mkFans(Math.ceil(total / 2));
  const fansB = mkFans(Math.ceil(total / 2));
  const board = boardTexture();
  const boardMat = lam("#ffffff", board);
  const dark = lam("#16161a");
  let si = 0;
  let fi = 0;
  for (let sec = 1; sec < CHUNK_LEN / SEC; sec += 2) {
    const z0 = sec * SEC;
    for (const side of [-1, 1]) {
      for (let stepN = 0; stepN < 3; stepN++) {
        const h = 0.5 * (stepN + 1);
        const x = side * (8 + stepN * 0.9);
        m4.compose(new THREE.Vector3(x, h / 2, -(z0 + SEC / 2)), q, new THREE.Vector3(0.9, h, SEC - 1));
        stands.setMatrixAt(si++, m4);
        for (let j = 0; j < perRow; j++) {
          const f = fi++ % 2 === 0 ? fansA : fansB;
          const z = -(z0 + 1.5 + j * 0.85);
          const shirtC = SHIRTS[Math.floor(rnd() * SHIRTS.length)] ?? "#ffd900";
          const skinC = SKINS[Math.floor(rnd() * SKINS.length)] ?? "#c98f62";
          m4.makeTranslation(x, h + 0.35, z);
          f.bodies.setMatrixAt(f.n, m4);
          f.bodies.setColorAt(f.n, col.set(shirtC));
          m4.makeTranslation(x, h + 0.87, z);
          f.heads.setMatrixAt(f.n, m4);
          f.heads.setColorAt(f.n, col.set(skinC));
          // arms up for about half of the fans
          m4.makeTranslation(x, rnd() < 0.5 ? h + 1.02 : h + 0.5, z);
          f.arms.setMatrixAt(f.n, m4);
          f.arms.setColorAt(f.n, col.set(skinC));
          f.n++;
        }
      }
      g.add(box(0.14, 0.95, SEC - 1, [boardMat, boardMat, dark, dark, dark, dark], side * 7.38, 0.475, -(z0 + SEC / 2)));
    }
  }
  for (const f of [fansA, fansB]) f.bodies.count = f.heads.count = f.arms.count = f.n;
  g.add(stands);
  g.userData["fansA"] = fansA.grp;
  g.userData["fansB"] = fansB.grp;

  // Goal-shaped arch over the street
  const white = lam("#f7f7f7");
  const archZ = -(SEC * 2 - 1);
  for (const side of [-1, 1]) g.add(box(0.3, 5.6, 0.3, white, side * 7.3, 2.8, archZ));
  g.add(box(14.9, 0.3, 0.3, white, 0, 5.6, archZ));
  const sign = tex(512, 96, (c) => {
    c.fillStyle = "#0a9a3c";
    c.fillRect(0, 0, 512, 96);
    c.fillStyle = "#ffd900";
    c.fillRect(0, 0, 512, 8);
    c.fillRect(0, 88, 512, 8);
    c.font = "900 60px Arial Black, Arial, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("NEYMAR RUN", 256, 50);
  });
  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(7, 1.3),
    new THREE.MeshBasicMaterial({ map: sign, side: THREE.DoubleSide }),
  );
  signMesh.position.set(0, 4.75, archZ);
  g.add(signMesh);

  // Festive bunting across the street
  const flags = tex(512, 48, (c) => {
    c.clearRect(0, 0, 512, 48);
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, 512, 3);
    const cols = ["#0a9a3c", "#ffd900", "#1c46b0", "#ffd900"];
    for (let f = 0; f < 16; f++) {
      c.fillStyle = cols[f % 4] ?? "#fff";
      c.beginPath();
      c.moveTo(f * 32 + 3, 3);
      c.lineTo(f * 32 + 29, 3);
      c.lineTo(f * 32 + 16, 46);
      c.fill();
    }
  });
  const flagMat = new THREE.MeshBasicMaterial({ map: flags, transparent: true, side: THREE.DoubleSide, alphaTest: 0.3 });
  const flagGeo = new THREE.PlaneGeometry(17.5, 1.4);
  for (let k = 0; k < CHUNK_LEN / 32; k++) {
    const f = new THREE.Mesh(flagGeo, flagMat);
    f.position.set(0, 6.6, -k * 32 - 16);
    g.add(f);
  }
  return g;
}

function buildBackdrop(): THREE.Group {
  const g = new THREE.Group();
  const far = (c: string) => new THREE.MeshBasicMaterial({ color: c, fog: false, toneMapped: false });
  const hill = (x: number, r: number, h: number, c: string, z = -230) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), far(c));
    m.scale.y = h / r;
    m.position.set(x, -1, z);
    g.add(m);
  };
  hill(-150, 90, 70, "#3f8f77");
  hill(-55, 45, 95, "#5aa58a"); // Pão de Açúcar
  hill(-95, 40, 42, "#4a9a80");
  hill(60, 70, 60, "#4a9a80");
  hill(150, 95, 85, "#3f8f77");
  hill(105, 34, 105, "#5aa58a", -245); // Corcovado
  // Christ statue silhouette on top
  const white = far("#f4f1ea");
  g.add(box(2.4, 13, 2.4, white, 105, 110, -245));
  g.add(box(13, 2, 2, white, 105, 113.5, -245));
  const cloud = far("#ffffff");
  const cr = seeded(7);
  for (let k = 0; k < 9; k++) {
    const cx = -170 + k * 42 + cr() * 20;
    const cy = 60 + cr() * 45;
    for (let j = 0; j < 3; j++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(7 + cr() * 5, 10, 8), cloud);
      puff.scale.y = 0.5;
      puff.position.set(cx + (j - 1) * 9, cy + (j === 1 ? 2.5 : 0), -225);
      g.add(puff);
    }
  }
  const sun = new THREE.Mesh(new THREE.CircleGeometry(16, 32), far("#fff6c9"));
  sun.position.set(20, 78, -260);
  g.add(sun);
  return g;
}

function makeBarrier(): THREE.Group {
  const g = new THREE.Group();
  const stripe = tex(128, 64, (c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, 128, 64);
    c.fillStyle = "#e1202c";
    for (let k = -1; k < 5; k++) {
      c.beginPath();
      c.moveTo(k * 32, 64);
      c.lineTo(k * 32 + 16, 64);
      c.lineTo(k * 32 + 48, 0);
      c.lineTo(k * 32 + 32, 0);
      c.fill();
    }
  });
  g.add(box(2.1, 0.55, 0.22, lam("#ffffff", stripe), 0, 0.72, 0));
  g.add(box(0.16, 1, 0.3, lam("#444a55"), -0.9, 0.5, 0));
  g.add(box(0.16, 1, 0.3, lam("#444a55"), 0.9, 0.5, 0));
  return g;
}

function makeBanner(): THREE.Group {
  const g = new THREE.Group();
  const sign = tex(256, 96, (c) => {
    c.fillStyle = "#ffd900";
    c.fillRect(0, 0, 256, 96);
    c.strokeStyle = "#16161a";
    c.lineWidth = 8;
    c.strokeRect(4, 4, 248, 88);
    c.fillStyle = "#16161a";
    c.font = "900 56px Arial Black, Arial, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("FALTA!", 128, 50);
  });
  const face = lam("#ffffff", sign);
  const side = lam("#16161a");
  g.add(box(2.2, 0.9, 0.2, [side, side, side, side, face, face], 0, 1.95, 0));
  g.add(box(0.14, 2.4, 0.14, lam("#d7dbe2"), -1.05, 1.2, 0));
  g.add(box(0.14, 2.4, 0.14, lam("#d7dbe2"), 1.05, 1.2, 0));
  return g;
}

function makeBus(color: string): THREE.Group {
  const g = new THREE.Group();
  const sideTex = tex(512, 128, (c) => {
    c.fillStyle = color;
    c.fillRect(0, 0, 512, 128);
    c.fillStyle = "#ffffff";
    c.fillRect(0, 84, 512, 10);
    c.fillStyle = "#12324a";
    for (let k = 0; k < 6; k++) c.fillRect(18 + k * 82, 18, 66, 44);
  });
  const backTex = tex(128, 128, (c) => {
    c.fillStyle = color;
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = "#12324a";
    c.fillRect(14, 16, 100, 46);
    c.fillStyle = "#ff3b30";
    c.fillRect(10, 92, 22, 14);
    c.fillRect(96, 92, 22, 14);
    c.fillStyle = "#ffffff";
    c.font = "900 16px Arial, sans-serif";
    c.textAlign = "center";
    c.fillText("SELEÇÃO", 64, 84);
  });
  const s = lam("#ffffff", sideTex);
  const b = lam("#ffffff", backTex);
  const top = lam(color);
  g.add(box(2.15, 2.5, BUS_LEN, [s, s, top, top, b, b], 0, 1.6, 0));
  const wheel = lam("#16161a");
  for (const z of [-2.6, 2.6]) g.add(box(2.25, 0.7, 1, wheel, 0, 0.36, z));
  return g;
}

const GOLD = () => new THREE.MeshLambertMaterial({ color: "#ffc61a", emissive: "#a86a00" });

function glowSprite(): THREE.Sprite {
  const t = tex(128, 128, (c) => {
    const gr = c.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, "rgba(255,240,170,0.9)");
    gr.addColorStop(1, "rgba(255,220,80,0)");
    c.fillStyle = gr;
    c.fillRect(0, 0, 128, 128);
  });
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: t, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
  );
  sp.scale.setScalar(3);
  return sp;
}

/** A golden football on a stand. */
function makeGoldenBall(): THREE.Group {
  const g = new THREE.Group();
  const patches = tex(256, 128, (c) => {
    c.fillStyle = "#ffcf2e";
    c.fillRect(0, 0, 256, 128);
    c.fillStyle = "#c98a00";
    for (let r = 0; r < 4; r++) {
      for (let k = 0; k < 8; k++) {
        c.beginPath();
        c.arc(k * 32 + (r % 2) * 16 + 8, r * 32 + 16, 8, 0, Math.PI * 2);
        c.fill();
      }
    }
  });
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 20, 14),
    new THREE.MeshLambertMaterial({ map: patches, emissive: "#7a4d00" }),
  );
  ball.position.y = 0.3;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.32, 0.26, 12), lam("#22232a"));
  base.position.y = -0.3;
  g.add(glowSprite(), ball, base);
  return g;
}

/** A golden winners' cup. */
function makeCup(): THREE.Group {
  const g = new THREE.Group();
  const pts = [
    [0.3, 0], [0.32, 0.1], [0.2, 0.16], [0.1, 0.34], [0.09, 0.52], [0.17, 0.7],
    [0.3, 0.84], [0.34, 1], [0.29, 1.12], [0.16, 1.2], [0, 1.22],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const cup = new THREE.Mesh(new THREE.LatheGeometry(pts, 16), GOLD());
  cup.position.y = -0.6;
  for (const y of [-0.52, -0.42]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.05, 16), lam("#0a9a3c"));
    band.position.y = y;
    g.add(band);
  }
  g.add(glowSprite(), cup);
  g.scale.setScalar(1.15);
  return g;
}

const CONFETTI = 260;

export function buildWorld(): World {
  const root = new THREE.Group();
  const road = roadTexture();
  const grass = grassTexture();

  const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(14.4, 240), lam("#ffffff", road));
  roadMesh.rotation.x = -Math.PI / 2;
  roadMesh.position.set(0, 0, -100);
  const grassMesh = new THREE.Mesh(new THREE.PlaneGeometry(360, 240), lam("#ffffff", grass));
  grassMesh.rotation.x = -Math.PI / 2;
  grassMesh.position.set(0, -0.05, -100);
  root.add(grassMesh, roadMesh);

  const a = buildChunk();
  const b = buildChunk();
  root.add(a, b, buildBackdrop());

  const pool = (n: number, make: (i: number) => THREE.Object3D) =>
    Array.from({ length: n }, (_, i) => {
      const o = make(i);
      o.visible = false;
      root.add(o);
      return o;
    });
  const busColors = ["#0a9a3c", "#1c46b0", "#ffb300"];
  const barriers = pool(14, makeBarrier);
  const banners = pool(14, makeBanner);
  const buses = pool(9, (i) => makeBus(busColors[i % 3] ?? "#0a9a3c"));

  const coinGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.09, 18);
  coinGeo.rotateX(Math.PI / 2);
  const coins = new THREE.InstancedMesh(
    coinGeo,
    new THREE.MeshLambertMaterial({ color: "#ffcf1a", emissive: "#b37400" }),
    90,
  );
  coins.frustumCulled = false;
  coins.count = 0;
  root.add(coins);

  const bolas = pool(3, makeGoldenBall);
  const copas = pool(3, makeCup);

  // Confetti falling over the street
  const cPos = new Float32Array(CONFETTI * 3);
  const cBase = new Float32Array(CONFETTI * 3);
  const cCol = new Float32Array(CONFETTI * 3);
  const cr2 = seeded(99);
  const cc = new THREE.Color();
  const confCols = ["#ffd900", "#0a9a3c", "#1c46b0", "#ffffff", "#ff4fa3"];
  for (let i = 0; i < CONFETTI; i++) {
    cBase[i * 3] = (cr2() - 0.5) * 18;
    cBase[i * 3 + 1] = cr2() * 12;
    cBase[i * 3 + 2] = cr2() * 46;
    cc.set(confCols[i % confCols.length] ?? "#fff");
    cCol[i * 3] = cc.r;
    cCol[i * 3 + 1] = cc.g;
    cCol[i * 3 + 2] = cc.b;
  }
  const cGeo = new THREE.BufferGeometry();
  cGeo.setAttribute("position", new THREE.BufferAttribute(cPos, 3));
  cGeo.setAttribute("color", new THREE.BufferAttribute(cCol, 3));
  const confetti = new THREE.Points(cGeo, new THREE.PointsMaterial({ size: 0.2, vertexColors: true }));
  confetti.frustumCulled = false;
  root.add(confetti);

  const playerSlot = new THREE.Group();
  const refSlot = new THREE.Group();
  root.add(playerSlot, refSlot);

  const update = (dist: number, t: number) => {
    for (const ch of [a, b]) {
      const fa = ch.userData["fansA"] as THREE.Group;
      const fb = ch.userData["fansB"] as THREE.Group;
      fa.position.y = Math.abs(Math.sin(t * 5)) * 0.22;
      fb.position.y = Math.abs(Math.cos(t * 5)) * 0.22;
    }
    for (let i = 0; i < CONFETTI; i++) {
      const bx = cBase[i * 3] ?? 0;
      const by = cBase[i * 3 + 1] ?? 0;
      const bz = cBase[i * 3 + 2] ?? 0;
      cPos[i * 3] = bx + Math.sin(t * 2 + i) * 0.35;
      cPos[i * 3 + 1] = (((by - t * 1.6) % 12) + 12) % 12;
      cPos[i * 3 + 2] = ((bz + dist) % 46) - 42;
    }
    cGeo.attributes["position"]!.needsUpdate = true;
    road.offset.y = (dist / TILE) % 1;
    grass.offset.y = (dist / TILE) % 1;
    const s = dist % CHUNK_LEN;
    a.position.z = 12 + s;
    b.position.z = 12 + s - CHUNK_LEN;
  };

  return { root, playerSlot, refSlot, update, barriers, banners, buses, bolas, copas, coins, sky: skyTexture() };
}

export const laneX = (lane: number) => lane * LANE_W;
