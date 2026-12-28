import * as THREE from 'three';
import type { ForestEnemyKind } from '../shared/lostForest.ts';

export interface ForestTexturePack {
  groundMap: THREE.CanvasTexture;
  groundNormal: THREE.CanvasTexture;
  groundRough: THREE.CanvasTexture;
  barkMap: THREE.CanvasTexture;
  barkNormal: THREE.CanvasTexture;
  stoneMap: THREE.CanvasTexture;
  stoneNormal: THREE.CanvasTexture;
  stoneRough: THREE.CanvasTexture;
  woodMap: THREE.CanvasTexture;
  leafSprayMap: THREE.CanvasTexture;
  fernMap: THREE.CanvasTexture;
  grassBladeMap: THREE.CanvasTexture;
  runeMap: THREE.CanvasTexture;
  waterMap: THREE.CanvasTexture;
  furMap: THREE.CanvasTexture;
  softGlowMap: THREE.CanvasTexture;
  mistMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvasTex(
  w: number,
  h: number,
  anisotropy: number,
  isColor: boolean,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = repeatX,
  clamp = false,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (!clamp) tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return tex;
}

/** Generate a tangent-space normal map from a grayscale height buffer */
function makeNormalFromHeight(
  w: number,
  h: number,
  anisotropy: number,
  heights: Float32Array,
  strength: number,
  repeat = 1,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    const ym = (y - 1 + h) % h;
    const yp = (y + 1) % h;
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w;
      const xp = (x + 1) % w;
      const dx = (heights[y * w + xp] - heights[y * w + xm]) * strength;
      const dy = (heights[yp * w + x] - heights[ym * w + x]) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz) || 1;
      const idx = (y * w + x) * 4;
      d[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = anisotropy;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

export function createForestTexturePack(anisotropy: number): ForestTexturePack {
  // 1) Rich multi-layer woodland floor (humus, moss, pebbles, fallen leaves) + normal + roughness
  const gw = 512;
  const gh = 512;
  const gHeights = new Float32Array(gw * gh);
  const groundMap = makeCanvasTex(gw, gh, anisotropy, true, (ctx, w, h) => {
    const rnd = makeRng(4201);
    ctx.fillStyle = '#33442b';
    ctx.fillRect(0, 0, w, h);
    // Soft soil & moss patches
    for (let i = 0; i < 650; i++) {
      const x = rnd() * w;
      const y = rnd() * h;
      const r = 10 + rnd() * 34;
      const pick = rnd();
      ctx.fillStyle =
        pick < 0.38
          ? 'rgba(56, 86, 42, 0.24)'
          : pick < 0.68
            ? 'rgba(66, 52, 34, 0.22)'
            : pick < 0.88
              ? 'rgba(32, 48, 28, 0.26)'
              : 'rgba(92, 114, 52, 0.18)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Fallen leaves & pine needles
    for (let i = 0; i < 2200; i++) {
      const x = rnd() * w;
      const y = rnd() * h;
      const ang = rnd() * Math.PI * 2;
      const pick = rnd();
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      if (pick < 0.45) {
        ctx.fillStyle = pick < 0.2 ? '#6e522d' : '#856534';
        ctx.beginPath();
        ctx.ellipse(0, 0, 4 + rnd() * 4, 2 + rnd() * 2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (pick < 0.78) {
        ctx.fillStyle = '#475c31';
        ctx.fillRect(-5, -0.7, 10, 1.4);
      } else {
        ctx.fillStyle = '#5e5b52';
        ctx.beginPath();
        ctx.arc(0, 0, 1.5 + rnd() * 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    // Populate height buffer for crisp normal map
    const img = ctx.getImageData(0, 0, w, h).data;
    for (let i = 0; i < w * h; i++) {
      gHeights[i] = (img[i * 4] * 0.299 + img[i * 4 + 1] * 0.587 + img[i * 4 + 2] * 0.114) / 255;
    }
  }, 18, 18);
  const groundNormal = makeNormalFromHeight(gw, gh, anisotropy, gHeights, 3.2, 18);
  const groundRough = makeCanvasTex(256, 256, anisotropy, false, (ctx, w, h) => {
    const rnd = makeRng(4209);
    ctx.fillStyle = '#dcdcdc';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) {
      const v = 165 + Math.floor(rnd() * 82);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.beginPath();
      ctx.arc(rnd() * w, rnd() * h, 6 + rnd() * 18, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 18, 18);

  // 2) Deeply furrowed ancient tree bark + normal map
  const bw = 256;
  const bh = 512;
  const bHeights = new Float32Array(bw * bh);
  const barkMap = makeCanvasTex(bw, bh, anisotropy, true, (ctx, w, h) => {
    const rnd = makeRng(8811);
    ctx.fillStyle = '#3a2b1e';
    ctx.fillRect(0, 0, w, h);
    for (let col = 0; col < 38; col++) {
      const baseX = (col / 38) * w;
      const rw = 5 + rnd() * 7;
      const shade = 48 + Math.floor(rnd() * 36);
      ctx.beginPath();
      ctx.moveTo(baseX, 0);
      for (let y = 0; y <= h; y += 32) {
        ctx.lineTo(baseX + Math.sin(y * 0.02 + col) * 6, y);
      }
      ctx.lineWidth = rw;
      ctx.strokeStyle = `rgb(${shade + 18}, ${shade + 4}, ${Math.max(18, shade - 10)})`;
      ctx.stroke();

      // Deep dark furrow beside ridge
      ctx.beginPath();
      ctx.moveTo(baseX + rw * 0.55, 0);
      for (let y = 0; y <= h; y += 32) {
        ctx.lineTo(baseX + rw * 0.55 + Math.sin(y * 0.02 + col) * 6, y);
      }
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = 'rgba(16, 10, 6, 0.72)';
      ctx.stroke();
    }
    // Lichen & moss streaks
    for (let i = 0; i < 110; i++) {
      ctx.fillStyle = `rgba(68, 102, 52, ${0.18 + rnd() * 0.34})`;
      ctx.beginPath();
      ctx.ellipse(rnd() * w, rnd() * h, 5 + rnd() * 14, 10 + rnd() * 28, (rnd() - 0.5) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    const img = ctx.getImageData(0, 0, w, h).data;
    for (let i = 0; i < w * h; i++) {
      bHeights[i] = (img[i * 4] * 0.4 + img[i * 4 + 1] * 0.4 + img[i * 4 + 2] * 0.2) / 255;
    }
  }, 2, 3);
  const barkNormal = makeNormalFromHeight(bw, bh, anisotropy, bHeights, 5.2, 2);

  // 3) Weathered mossy granite / ashlar stone + normal + roughness
  const sw = 256;
  const sh = 256;
  const sHeights = new Float32Array(sw * sh);
  const stoneMap = makeCanvasTex(sw, sh, anisotropy, true, (ctx, w, h) => {
    const rnd = makeRng(5123);
    ctx.fillStyle = '#4e544a';
    ctx.fillRect(0, 0, w, h);
    for (let r = 0; r < 6; r++) {
      const y = r * (h / 6);
      const bh2 = h / 6;
      const off = (r % 2) * 32;
      for (let c = -1; c < 5; c++) {
        const x = c * 64 + off;
        const v = 86 + Math.floor(rnd() * 36);
        ctx.fillStyle = `rgb(${v}, ${v + 4}, ${v - 4})`;
        ctx.fillRect(x + 2, y + 2, 60, bh2 - 4);
        ctx.strokeStyle = 'rgba(22, 28, 22, 0.58)';
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 1.5, y + 1.5, 61, bh2 - 3);
      }
    }
    for (let i = 0; i < 650; i++) {
      const isMoss = rnd() > 0.62;
      ctx.fillStyle = isMoss
        ? `rgba(54, 96, 48, ${0.22 + rnd() * 0.3})`
        : `rgba(28, 32, 28, ${0.14 + rnd() * 0.22})`;
      ctx.beginPath();
      ctx.arc(rnd() * w, rnd() * h, 2 + rnd() * 8, 0, Math.PI * 2);
      ctx.fill();
    }
    const img = ctx.getImageData(0, 0, w, h).data;
    for (let i = 0; i < w * h; i++) {
      sHeights[i] = (img[i * 4] * 0.3 + img[i * 4 + 1] * 0.4 + img[i * 4 + 2] * 0.3) / 255;
    }
  }, 2, 2);
  const stoneNormal = makeNormalFromHeight(sw, sh, anisotropy, sHeights, 4.4, 2);
  const stoneRough = makeCanvasTex(256, 256, anisotropy, false, (ctx, w, h) => {
    const rnd = makeRng(5199);
    ctx.fillStyle = '#cfcfcf';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 380; i++) {
      const v = 130 + Math.floor(rnd() * 110);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.beginPath();
      ctx.arc(rnd() * w, rnd() * h, 5 + rnd() * 16, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 2, 2);

  // 4) Aged timber wood planks
  const woodMap = makeCanvasTex(256, 256, anisotropy, true, (ctx, w, h) => {
    const rnd = makeRng(3311);
    ctx.fillStyle = '#5e3f27';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      const s = Math.floor((rnd() - 0.5) * 20);
      ctx.fillStyle = `rgb(${98 + s}, ${66 + s}, ${40 + s})`;
      ctx.fillRect(0, y + 1, w, 30);
      for (let g = 0; g < 8; g++) {
        ctx.fillStyle = 'rgba(34,20,10,0.22)';
        ctx.fillRect(0, y + 3 + rnd() * 24, w, 1.5);
      }
      ctx.fillStyle = 'rgba(18,10,5,0.65)';
      ctx.fillRect(0, y, w, 2);
    }
  }, 2, 2);

  // 5) Crisp alpha-cutout leaf spray cluster (NO more green icosahedron blobs!)
  const leafSprayMap = makeCanvasTex(512, 512, anisotropy, true, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const rnd = makeRng(7701);
    const cx = w * 0.5;
    const cy = h * 0.5;
    // Central delicate twigs
    ctx.strokeStyle = '#3d2e1e';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + (rnd() - 0.5) * 0.4;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.quadraticCurveTo(
        cx + Math.cos(a) * 90 + (rnd() - 0.5) * 30,
        cy + Math.sin(a) * 90 + (rnd() - 0.5) * 30,
        cx + Math.cos(a) * 185,
        cy + Math.sin(a) * 185,
      );
      ctx.stroke();
    }
    // 145 layered individual serrated woodland leaves radiating naturally
    for (let i = 0; i < 145; i++) {
      const a = rnd() * Math.PI * 2;
      const dist = Math.pow(rnd(), 0.62) * 212;
      const lx = cx + Math.cos(a) * dist;
      const ly = cy + Math.sin(a) * dist;
      const rot = a + (rnd() - 0.5) * 1.1;
      const len = 24 + rnd() * 28;
      const wid = 11 + rnd() * 12;
      const shade = rnd();
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rot);
      ctx.fillStyle =
        shade < 0.25
          ? '#234a26'
          : shade < 0.55
            ? '#336834'
            : shade < 0.82
              ? '#4b8641'
              : '#6ea34e';
      ctx.beginPath();
      ctx.moveTo(-len * 0.45, 0);
      ctx.quadraticCurveTo(0, -wid, len * 0.65, 0);
      ctx.quadraticCurveTo(0, wid, -len * 0.45, 0);
      ctx.fill();
      // Midrib vein highlight
      ctx.strokeStyle = 'rgba(155, 205, 115, 0.35)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-len * 0.35, 0);
      ctx.lineTo(len * 0.5, 0);
      ctx.stroke();
      ctx.restore();
    }
  }, 1, 1, true);

  // 6) Detailed fern frond alpha cutout
  const fernMap = makeCanvasTex(256, 512, anisotropy, true, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#2d5729';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(w / 2, h - 10);
    ctx.lineTo(w / 2, 22);
    ctx.stroke();
    for (let i = 0; i < 16; i++) {
      const t = i / 15;
      const y = h - 38 - t * (h - 74);
      const len = Math.sin(Math.pow(t, 0.72) * Math.PI * 0.92 + 0.14) * 108;
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.translate(w / 2, y);
        ctx.rotate(s * (-0.38 - (1 - t) * 0.15));
        ctx.fillStyle = i % 2 === 0 ? '#356d31' : '#438439';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(s * len * 0.5, -13, s * len, -2);
        ctx.quadraticCurveTo(s * len * 0.5, 11, 0, 4);
        ctx.fill();
        ctx.restore();
      }
    }
  }, 1, 1, true);

  // 7) Natural grass blade tuft alpha cutout
  const grassBladeMap = makeCanvasTex(256, 256, anisotropy, true, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const rnd = makeRng(2107);
    for (let i = 0; i < 15; i++) {
      const bx = 26 + (i / 14) * (w - 52) + (rnd() - 0.5) * 14;
      const tipX = bx + (rnd() - 0.5) * 68;
      const tipY = 24 + rnd() * 95;
      const bw2 = 10 + rnd() * 8;
      const grad = ctx.createLinearGradient(0, h, 0, tipY);
      grad.addColorStop(0, '#1f3e1e');
      grad.addColorStop(0.55, '#3b7333');
      grad.addColorStop(1, rnd() > 0.3 ? '#77aa4d' : '#96bd5f');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(bx - bw2 * 0.5, h);
      ctx.quadraticCurveTo((bx + tipX) * 0.5 - 6, (h + tipY) * 0.5, tipX, tipY);
      ctx.quadraticCurveTo((bx + tipX) * 0.5 + 8, (h + tipY) * 0.5, bx + bw2 * 0.5, h);
      ctx.closePath();
      ctx.fill();
    }
  }, 1, 1, true);

  // 8) Rune tablet texture
  const runeMap = makeCanvasTex(256, 256, anisotropy, true, (ctx, w, h) => {
    ctx.fillStyle = '#252e27';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#6ee7b7';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(128, 128, 86, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(128, 28);
    ctx.lineTo(128, 228);
    ctx.moveTo(58, 128);
    ctx.lineTo(128, 56);
    ctx.lineTo(198, 128);
    ctx.lineTo(128, 200);
    ctx.closePath();
    ctx.stroke();
  }, 1, 1, true);

  // 9) Water caustic texture
  const waterMap = makeCanvasTex(256, 256, anisotropy, true, (ctx, w, h) => {
    const rnd = makeRng(6111);
    ctx.fillStyle = '#186a7e';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) {
      ctx.strokeStyle = rnd() > 0.45 ? 'rgba(165, 243, 252, 0.28)' : 'rgba(12, 56, 72, 0.34)';
      ctx.lineWidth = 2 + rnd() * 4;
      ctx.beginPath();
      ctx.ellipse(rnd() * w, rnd() * h, 14 + rnd() * 24, 6 + rnd() * 8, rnd() * Math.PI, 0, Math.PI * 2);
      ctx.stroke();
    }
  }, 4, 4);

  // 10) Subtle speckled coat / organic creature fur texture
  const furMap = makeCanvasTex(256, 256, anisotropy, true, (ctx, w, h) => {
    const rnd = makeRng(9191);
    ctx.fillStyle = '#a4784d';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 1800; i++) {
      const x = rnd() * w;
      const y = rnd() * h;
      ctx.fillStyle =
        rnd() > 0.5 ? 'rgba(218, 186, 142, 0.16)' : 'rgba(66, 40, 22, 0.22)';
      ctx.fillRect(x, y, 2, 7 + rnd() * 9);
    }
    // Fawn spots
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = 'rgba(244, 226, 198, 0.32)';
      ctx.beginPath();
      ctx.arc(rnd() * w, rnd() * h, 4 + rnd() * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 1, 1);

  const softGlowMap = makeCanvasTex(128, 128, anisotropy, true, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, 'rgba(255, 255, 232, 1)');
    g.addColorStop(0.32, 'rgba(167, 243, 208, 0.65)');
    g.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }, 1, 1, true);

  const mistMap = makeCanvasTex(256, 256, anisotropy, true, (ctx) => {
    const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
    g.addColorStop(0, 'rgba(198, 242, 222, 0.36)');
    g.addColorStop(0.5, 'rgba(84, 152, 122, 0.16)');
    g.addColorStop(1, 'rgba(18, 44, 34, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }, 1, 1, true);

  return {
    groundMap,
    groundNormal,
    groundRough,
    barkMap,
    barkNormal,
    stoneMap,
    stoneNormal,
    stoneRough,
    woodMap,
    leafSprayMap,
    fernMap,
    grassBladeMap,
    runeMap,
    waterMap,
    furMap,
    softGlowMap,
    mistMap,
    dispose: () => {
      [
        groundMap, groundNormal, groundRough, barkMap, barkNormal,
        stoneMap, stoneNormal, stoneRough, woodMap, leafSprayMap,
        fernMap, grassBladeMap, runeMap, waterMap, furMap,
        softGlowMap, mistMap,
      ].forEach((t) => t.dispose());
    },
  };
}

/** Build a sculpted irregular natural boulder BufferGeometry (NO geometric polyhedrons!) */
export function buildSculptedRockGeo(seed = 1, radius = 1, flatRatio = 0.72): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, 18, 14);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const n1 = Math.sin(x * 2.1 + seed * 1.7) * Math.cos(z * 1.9 + seed * 0.9);
    const n2 = Math.sin(y * 3.4 + z * 2.3 + seed * 2.9) * 0.5;
    const n3 = Math.cos(x * 4.5 - y * 2.8 + seed * 4.1) * 0.25;
    const disp = 1 + n1 * 0.18 + n2 * 0.14 + n3 * 0.08;
    x *= disp;
    z *= disp * 1.08;
    y *= disp * flatRatio;
    // Stratified bevel flattening on bottom so boulders nest cleanly into terrain
    if (y < -radius * 0.25) y = -radius * 0.25 + (y + radius * 0.25) * 0.35;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Build a realistic crossed leaf-spray card cluster so tree canopies filter light naturally */
function addLeafSprayCanopy(
  parent: THREE.Object3D,
  center: THREE.Vector3,
  radius: number,
  leafCardMat: THREE.Material,
  cards = 6,
  seed = 1,
) {
  const rnd = makeRng(seed);
  const cardGeo = new THREE.PlaneGeometry(radius * 2.15, radius * 2.05);
  for (let i = 0; i < cards; i++) {
    const m = new THREE.Mesh(cardGeo, leafCardMat);
    const a = (i / cards) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
    const offR = radius * (0.18 + rnd() * 0.38);
    m.position.set(
      center.x + Math.cos(a) * offR,
      center.y + (rnd() - 0.35) * radius * 0.55,
      center.z + Math.sin(a) * offR,
    );
    m.rotation.set(
      (rnd() - 0.5) * 1.1 + (i < 2 ? Math.PI * 0.44 : 0),
      a + rnd() * 0.8,
      (rnd() - 0.5) * 0.8,
    );
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
  }
}

/** Build organic curved ancient trunk via CatmullRom + variable-radius flared buttresses */
export function buildHeroTree3D(
  barkMat: THREE.Material,
  leafCardMat: THREE.Material,
  scale = 1,
  variant: 'oak' | 'pine' | 'elder' = 'oak',
): THREE.Group {
  const g = new THREE.Group();
  const rnd = makeRng(Math.floor(scale * 1000) + variant.charCodeAt(0) * 37);

  const height = (variant === 'pine' ? 14.5 : variant === 'elder' ? 13.5 : 11.2) * scale;
  const bendX = (rnd() - 0.5) * 1.6 * scale;
  const bendZ = (rnd() - 0.5) * 1.6 * scale;

  // Tapered organic main trunk (LatheGeometry with root flare + subtle bend)
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const flare = t < 0.22 ? Math.pow((0.22 - t) / 0.22, 2.0) * 0.72 : 0;
    const r = (THREE.MathUtils.lerp(0.92, 0.26, Math.pow(t, 0.8)) + flare) * scale;
    pts.push(new THREE.Vector2(Math.max(0.12, r), t * height * 0.88));
  }
  const trunkGeo = new THREE.LatheGeometry(pts, 11);
  // Apply organic gentle S-curve lean
  const tPos = trunkGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < tPos.count; i++) {
    const py = tPos.getY(i);
    const u = py / (height * 0.88);
    tPos.setX(i, tPos.getX(i) + Math.sin(u * Math.PI * 1.2) * bendX * u);
    tPos.setZ(i, tPos.getZ(i) + Math.cos(u * Math.PI) * bendZ * u * 0.7);
  }
  trunkGeo.computeVertexNormals();
  const trunk = new THREE.Mesh(trunkGeo, barkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);

  // 5 spreading gnarled surface roots hugging ground
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + (rnd() - 0.5) * 0.4;
    const rc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.65 * scale, 2.3 * scale, Math.sin(a) * 0.65 * scale),
      new THREE.Vector3(Math.cos(a) * 1.75 * scale, 0.68 * scale, Math.sin(a) * 1.75 * scale),
      new THREE.Vector3(Math.cos(a) * 2.9 * scale, -0.2 * scale, Math.sin(a) * 2.9 * scale),
    ]);
    const root = new THREE.Mesh(new THREE.TubeGeometry(rc, 10, 0.24 * scale, 6, false), barkMat);
    root.castShadow = true;
    root.receiveShadow = true;
    g.add(root);
  }

  // Sweeping real forked limbs with dense layered alpha-cutout leaf spray crowns
  const limbCount = variant === 'pine' ? 7 : 5;
  for (let i = 0; i < limbCount; i++) {
    const a = (i / limbCount) * Math.PI * 2 + rnd() * 0.6;
    const startH =
      variant === 'pine'
        ? height * (0.34 + (i / limbCount) * 0.56)
        : height * (0.56 + rnd() * 0.24);
    const reach =
      variant === 'pine'
        ? (4.4 - (i / limbCount) * 2.5) * scale
        : (3.2 + rnd() * 1.9) * scale;
    const tipY =
      variant === 'pine' ? startH - 0.65 * scale : startH + (1.4 + rnd() * 1.8) * scale;
    const endX = Math.cos(a) * reach + bendX * 0.55;
    const endZ = Math.sin(a) * reach + bendZ * 0.55;
    const bc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(bendX * 0.35, startH, bendZ * 0.35),
      new THREE.Vector3(endX * 0.52, (startH + tipY) * 0.5 + 0.35 * scale, endZ * 0.52),
      new THREE.Vector3(endX, tipY, endZ),
    ]);
    const br = new THREE.Mesh(
      new THREE.TubeGeometry(bc, 9, (variant === 'pine' ? 0.14 : 0.22) * scale, 6, false),
      barkMat,
    );
    br.castShadow = true;
    g.add(br);

    addLeafSprayCanopy(
      g,
      new THREE.Vector3(endX, tipY + 0.3 * scale, endZ),
      (variant === 'pine' ? 1.85 : 2.55) * scale,
      leafCardMat,
      variant === 'pine' ? 5 : 6,
      i * 73 + 19,
    );
  }

  // Lush crown top spray
  addLeafSprayCanopy(
    g,
    new THREE.Vector3(bendX * 0.6, height * 0.94, bendZ * 0.6),
    (variant === 'pine' ? 2.2 : 3.2) * scale,
    leafCardMat,
    7,
    501,
  );
  return g;
}

export interface AncientHeartTreeRig {
  group: THREE.Group;
  faceGroup: THREE.Group;
  browL: THREE.Group;
  browR: THREE.Group;
  pupilL: THREE.Mesh;
  pupilR: THREE.Mesh;
  beardGroup: THREE.Group;
  eyelidL: THREE.Object3D;
  eyelidR: THREE.Object3D;
  mouthPivot: THREE.Object3D;
  eyeLight: THREE.PointLight;
  irisMat: THREE.MeshStandardMaterial;
  mouthGlowMat: THREE.MeshStandardMaterial;
  sealBarrier: THREE.Mesh;
  spores: { mesh: THREE.Mesh; angle: number; radius: number; y: number; speed: number }[];
}

/** Monumental Ancient Heart Tree (Aurelio) with organic braided trunk, glowing sap veins, sculpted Deku-inspired animated face & layered leaf canopy */
export function buildAncientHeartTree3D(
  barkMat: THREE.Material,
  glowMat: THREE.Material,
  leafCardMat: THREE.Material,
): AncientHeartTreeRig {
  const g = new THREE.Group();
  const darkRecessMat = new THREE.MeshStandardMaterial({ color: 0x1c140e, roughness: 0.98 });
  const browMat = new THREE.MeshStandardMaterial({ color: 0x433223, roughness: 0.94 });
  const beardMat = new THREE.MeshStandardMaterial({ color: 0x3b2c1e, roughness: 0.96 });
  const irisMat = new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    emissive: 0x6ee7b7,
    emissiveIntensity: 1.5,
    roughness: 0.22,
  });
  const mouthGlowMat = new THREE.MeshStandardMaterial({
    color: 0x3b2514,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.35,
    roughness: 0.72,
  });

  // Flared organic cathedral trunk
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const flare = t < 0.3 ? Math.pow((0.3 - t) / 0.3, 2.05) * 4.9 : 0;
    const r = THREE.MathUtils.lerp(5.5, 2.7, Math.pow(t, 0.72)) + flare + Math.sin(t * 9.5) * 0.38;
    pts.push(new THREE.Vector2(r, t * 24));
  }
  const trunk = new THREE.Mesh(new THREE.LatheGeometry(pts, 22), barkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);

  // Braided cathedral root buttresses + golden glowing spirit veins (skip direct front mouth path)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const sinA = Math.sin(a);
    const cosA = Math.cos(a);
    const spread = sinA > 0.72 && Math.abs(cosA) < 0.5 ? 1.0 : 1.0;
    if (Math.abs(a - Math.PI / 2) > 0.38) {
      const rc = new THREE.CatmullRomCurve3([
        new THREE.Vector3(cosA * 14.8 * spread, -0.6, sinA * 14.8),
        new THREE.Vector3(cosA * 8.4, 3.6, sinA * 8.4),
        new THREE.Vector3(cosA * 5.2, 10.8, sinA * 5.2),
        new THREE.Vector3(cosA * 7.1, 21.5, sinA * 7.1),
        new THREE.Vector3(cosA * 11.4, 25.0, sinA * 11.4),
      ]);
      const root = new THREE.Mesh(new THREE.TubeGeometry(rc, 22, 0.88, 8, false), barkMat);
      root.castShadow = true;
      g.add(root);

      const vc = new THREE.CatmullRomCurve3([
        new THREE.Vector3(cosA * 8.8, 2.4, sinA * 8.8),
        new THREE.Vector3(cosA * 5.55, 11.8, sinA * 5.55),
        new THREE.Vector3(cosA * 4.7, 17.8, sinA * 4.7),
      ]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(vc, 14, 0.14, 5, false), glowMat));
    }

    addLeafSprayCanopy(
      g,
      new THREE.Vector3(Math.cos(a + 0.35) * 11.8, 25.5, Math.sin(a + 0.35) * 11.8),
      7.2,
      leafCardMat,
      6,
      i * 113 + 7,
    );
  }
  addLeafSprayCanopy(g, new THREE.Vector3(0, 27.8, 0), 10.2, leafCardMat, 10, 999);

  // --- EXPRESSIVE SCULPTED ANCIENT TREE FACE (Integrated into trunk anatomy, +Z side) ---
  const faceGroup = new THREE.Group();
  faceGroup.position.set(0, 0, 5.25);

  // Recessed face cheek ridges & articulated eyebrows merging smoothly into trunk
  const makeBrow = (sx: number) => {
    const cheekRidge = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 3.1, 1.2, -0.55),
      new THREE.Vector3(sx * 2.85, 4.4, 0.35),
      new THREE.Vector3(sx * 2.65, 7.6, 0.48),
      new THREE.Vector3(sx * 1.4, 9.6, -0.15),
    ]);
    const cheek = new THREE.Mesh(new THREE.TubeGeometry(cheekRidge, 16, 0.68, 8, false), barkMat);
    cheek.castShadow = true;
    faceGroup.add(cheek);

    const browPivot = new THREE.Group();
    browPivot.position.set(sx * 1.38, 8.05, 0.92);
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * -1.06, -0.4, 0.13),
      new THREE.Vector3(sx * -0.03, 0.25, 0.30),
      new THREE.Vector3(sx * 1.1, -0.1, -0.04),
      new THREE.Vector3(sx * 1.74, -0.95, -0.67),
    ]);
    const brow = new THREE.Mesh(new THREE.TubeGeometry(browCurve, 14, 0.36, 7, false), browMat);
    brow.castShadow = true;
    browPivot.add(brow);
    addLeafSprayCanopy(browPivot, new THREE.Vector3(sx * 0.47, 0.42, 0.05), 1.3, leafCardMat, 3, sx > 0 ? 41 : 73);
    faceGroup.add(browPivot);
    return browPivot;
  };
  const browL = makeBrow(-1);
  const browR = makeBrow(1);

  // Deep recessed forehead hollow & ancient wise bark wrinkles
  for (let i = 0; i < 3; i++) {
    const wCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.45, 8.7 + i * 0.48, 0.65 - i * 0.14),
      new THREE.Vector3(0, 8.95 + i * 0.48, 0.85 - i * 0.16),
      new THREE.Vector3(1.45, 8.7 + i * 0.48, 0.65 - i * 0.14),
    ]);
    faceGroup.add(new THREE.Mesh(new THREE.TubeGeometry(wCurve, 10, 0.11, 5, false), browMat));
  }

  // Almond recessed eye sockets + glowing irises + animated blinking bark eyelids
  const makeEye = (sx: number) => {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.76, 12, 10), darkRecessMat);
    socket.scale.set(1.22, 0.72, 0.45);
    socket.position.set(sx * 1.38, 6.85, 0.68);
    faceGroup.add(socket);

    const eyeOrb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), irisMat);
    eyeOrb.scale.set(1.18, 0.78, 0.52);
    eyeOrb.position.set(sx * 1.38, 6.82, 0.86);
    faceGroup.add(eyeOrb);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), darkRecessMat);
    pupil.scale.set(1.0, 1.0, 0.5);
    pupil.position.set(sx * 1.38, 6.82, 1.06);
    faceGroup.add(pupil);

    const lidPivot = new THREE.Group();
    lidPivot.position.set(sx * 1.38, 7.12, 0.88);
    const lid = new THREE.Mesh(
      new THREE.SphereGeometry(0.56, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
      browMat,
    );
    lid.scale.set(1.22, 0.68, 0.62);
    lidPivot.add(lid);
    lidPivot.rotation.x = -0.52;
    faceGroup.add(lidPivot);
    return { lidPivot, pupil };
  };
  const eyeL = makeEye(-1);
  const eyeR = makeEye(1);
  const eyelidL = eyeL.lidPivot;
  const eyelidR = eyeR.lidPivot;
  const pupilL = eyeL.pupil;
  const pupilR = eyeR.pupil;

  // Prominent sculpted bark nose bridge & carved nostril flares
  const noseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 7.55, 0.88),
    new THREE.Vector3(0, 6.25, 1.55),
    new THREE.Vector3(0, 5.15, 1.72),
    new THREE.Vector3(0, 4.75, 1.38),
  ]);
  const nose = new THREE.Mesh(new THREE.TubeGeometry(noseCurve, 12, 0.42, 8, false), browMat);
  nose.scale.set(1.05, 1, 1.12);
  nose.castShadow = true;
  faceGroup.add(nose);
  for (const sx of [-1, 1]) {
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.32, 9, 8), browMat);
    nostril.scale.set(1.1, 0.72, 0.85);
    nostril.position.set(sx * 0.45, 5.05, 1.38);
    faceGroup.add(nostril);
  }

  // Sweeping root mustache curling downward into thick braided ancient beard (sways when speaking/breathing)
  const beardGroup = new THREE.Group();
  for (const sx of [-1, 1]) {
    const must = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.12, 4.42, 1.48),
      new THREE.Vector3(sx * 1.15, 4.18, 1.42),
      new THREE.Vector3(sx * 2.1, 3.45, 1.15),
      new THREE.Vector3(sx * 2.55, 1.85, 0.85),
    ]);
    beardGroup.add(new THREE.Mesh(new THREE.TubeGeometry(must, 14, 0.34, 7, false), beardMat));

    const sideBeard = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 2.45, 4.8, 0.65),
      new THREE.Vector3(sx * 2.7, 2.8, 0.8),
      new THREE.Vector3(sx * 2.35, 0.8, 1.1),
      new THREE.Vector3(sx * 2.95, -0.2, 1.8),
    ]);
    beardGroup.add(new THREE.Mesh(new THREE.TubeGeometry(sideBeard, 14, 0.38, 7, false), beardMat));
  }
  faceGroup.add(beardGroup);

  // Carved doorway mouth hollow (becomes glowing entrance to Cámara del Corazón!)
  const mouthFrameCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.55, 0.15, 0.92),
    new THREE.Vector3(-1.45, 2.85, 1.15),
    new THREE.Vector3(0, 3.72, 1.25),
    new THREE.Vector3(1.45, 2.85, 1.15),
    new THREE.Vector3(1.55, 0.15, 0.92),
  ]);
  faceGroup.add(new THREE.Mesh(new THREE.TubeGeometry(mouthFrameCurve, 18, 0.42, 8, false), browMat));

  const mouthInner = new THREE.Mesh(new THREE.PlaneGeometry(2.75, 3.45), mouthGlowMat);
  mouthInner.position.set(0, 1.82, 0.72);
  faceGroup.add(mouthInner);

  // Articulated lower jaw / talking lip arch
  const mouthPivot = new THREE.Group();
  mouthPivot.position.set(0, 3.25, 1.05);
  const upperLip = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.34, 0.55), browMat);
  upperLip.position.set(0, 0.18, 0.1);
  mouthPivot.add(upperLip);
  faceGroup.add(mouthPivot);

  // Arcane root seal barrier across the mouth (fades once Ancestral Key is unlocked!)
  const sealBarrier = new THREE.Mesh(
    new THREE.PlaneGeometry(2.85, 3.5),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  sealBarrier.position.set(0, 1.82, 1.02);
  faceGroup.add(sealBarrier);

  g.add(faceGroup);

  const eyeLight = new THREE.PointLight(0xfde68a, 3.8, 42, 1.45);
  eyeLight.position.set(0, 7.6, 10.5);
  g.add(eyeLight);

  // Orbiting golden spirit pollen spores around Aurelio's living face
  const spores: AncientHeartTreeRig['spores'] = [];
  const sporeGeo = new THREE.SphereGeometry(0.14, 6, 6);
  const sporeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.85 });
  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(sporeGeo, sporeMat);
    const angle = (i / 10) * Math.PI * 2;
    const radius = 5.4 + (i % 3) * 1.4;
    const y = 3.2 + (i % 5) * 1.8;
    m.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius + 3.0);
    g.add(m);
    spores.push({ mesh: m, angle, radius, y, speed: 0.28 + (i % 4) * 0.08 });
  }

  return {
    group: g,
    faceGroup,
    browL,
    browR,
    pupilL,
    pupilR,
    beardGroup,
    eyelidL,
    eyelidR,
    mouthPivot,
    eyeLight,
    irisMat,
    mouthGlowMat,
    sealBarrier,
    spores,
  };
}

export interface AltarOfSealsRig {
  group: THREE.Group;
  sealOrbs: Record<'raices' | 'aguas' | 'niebla', THREE.Mesh>;
  keyCrystal: THREE.Mesh;
  beamMesh: THREE.Mesh;
  altarLight: THREE.PointLight;
}

/** Monumental 3-Tier Altar of the Three Seals right along the starting trail (Sendero de los Susurros) */
export function buildAltarOfSeals3D(
  stoneMat: THREE.Material,
  goldMat: THREE.Material,
): AltarOfSealsRig {
  const group = new THREE.Group();

  // 3 stepped circular carved stone dais tiers
  const radii = [5.4, 4.1, 2.9];
  radii.forEach((r, idx) => {
    const tier = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.35, 0.38, 16), stoneMat);
    tier.position.y = 0.19 + idx * 0.36;
    tier.receiveShadow = true;
    tier.castShadow = true;
    group.add(tier);
  });

  // Glowing golden inlaid ring on top terrace
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.08, 8, 36), goldMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 1.12;
  group.add(ring);

  // Central carved altar pedestal cradling the forged Ancestral Key crystal
  const centerBase = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.92, 1.25, 10), stoneMat);
  centerBase.position.y = 1.72;
  centerBase.castShadow = true;
  group.add(centerBase);
  const centerCrown = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.07, 8, 20), goldMat);
  centerCrown.rotation.x = Math.PI / 2;
  centerCrown.position.y = 2.38;
  group.add(centerCrown);

  const keyCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.46, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.5,
      metalness: 0.72,
      roughness: 0.18,
    }),
  );
  keyCrystal.scale.set(0.75, 1.45, 0.75);
  keyCrystal.position.y = 3.1;
  group.add(keyCrystal);

  // 3 Flanking Seal Obelisk Sockets (Raíces = Emerald, Aguas = Sapphire, Niebla = Amethyst)
  const defs: { key: 'raices' | 'aguas' | 'niebla'; angle: number; color: number }[] = [
    { key: 'raices', angle: Math.PI * 0.8, color: 0x84cc16 },
    { key: 'aguas', angle: Math.PI * 0.2, color: 0x38bdf8 },
    { key: 'niebla', angle: -Math.PI * 0.5, color: 0xc084fc },
  ];
  const sealOrbs = {} as Record<'raices' | 'aguas' | 'niebla', THREE.Mesh>;
  for (const d of defs) {
    const ox = Math.cos(d.angle) * 3.45;
    const oz = Math.sin(d.angle) * 3.45;
    const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.52, 2.35, 8), stoneMat);
    obelisk.position.set(ox, 1.52, oz);
    obelisk.castShadow = true;
    group.add(obelisk);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.055, 7, 14), goldMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(ox, 2.68, oz);
    group.add(collar);
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.36, 0),
      new THREE.MeshStandardMaterial({
        color: d.color,
        emissive: d.color,
        emissiveIntensity: 0.2,
        roughness: 0.25,
        metalness: 0.5,
      }),
    );
    orb.position.set(ox, 3.2, oz);
    group.add(orb);
    sealOrbs[d.key] = orb;
  }

  // Skyward ritual light pillar (glows gently at 3/3 seals and erupts during the offering cinematic!)
  const beamMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 2.2, 28, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  beamMesh.position.y = 14.5;
  group.add(beamMesh);

  const altarLight = new THREE.PointLight(0xfde68a, 2.4, 24, 1.5);
  altarLight.position.set(0, 4.2, 0);
  group.add(altarLight);

  return { group, sealOrbs, keyCrystal, beamMesh, altarLight };
}

/** Articulated sculpted ancient treasure chest with iron ribs, hinged curved lid & glowing trim */
export function buildForestChest3D(
  rarity: 'normal' | 'especial' | 'secreto' | 'jefe',
  woodMat: THREE.Material,
  alreadyOpen: boolean,
  withPointLight = false,
): { group: THREE.Group; lidPivot: THREE.Group; glowLight: THREE.PointLight | null } {
  const group = new THREE.Group();
  const trimHex =
    rarity === 'jefe'
      ? 0xfbbf24
      : rarity === 'secreto'
        ? 0x67e8f9
        : rarity === 'especial'
          ? 0xd4a24c
          : 0x8d6e48;
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimHex,
    roughness: 0.28,
    metalness: 0.84,
  });

  // Tapered ornate wooden chest body
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.76, 0.96), woodMat);
  base.position.y = 0.38;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  for (const sx of [-0.66, 0, 0.66]) {
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(sx === 0 ? 0.1 : 0.14, 0.8, 1.02),
      trimMat,
    );
    band.position.set(sx, 0.4, 0);
    group.add(band);
  }
  const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.12), trimMat);
  clasp.position.set(0, 0.56, 0.52);
  group.add(clasp);

  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.76, -0.48);
  const lidCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.48, 0.48, 1.5, 16, 1, false, 0, Math.PI),
    woodMat,
  );
  lidCore.rotation.z = Math.PI / 2;
  lidCore.position.set(0, 0, 0.48);
  lidCore.castShadow = true;
  lidPivot.add(lidCore);
  for (const sx of [-0.66, 0.66]) {
    const arc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.51, 0.51, 0.13, 16, 1, false, 0, Math.PI),
      trimMat,
    );
    arc.rotation.z = Math.PI / 2;
    arc.position.set(sx, 0, 0.48);
    lidPivot.add(arc);
  }
  lidPivot.rotation.x = alreadyOpen ? -1.85 : 0;
  group.add(lidPivot);

  let glowLight: THREE.PointLight | null = null;
  if (withPointLight && rarity !== 'normal') {
    glowLight = new THREE.PointLight(trimHex, alreadyOpen ? 0.35 : 1.9, 8.5, 1.8);
    glowLight.position.set(0, 1.2, 0);
    group.add(glowLight);
  }
  return { group, lidPivot, glowLight };
}

/** Articulated composite 3D NPC (sculpted flowing cloak, armored shoulders, face features, hood, lantern staff) */
export function buildForestNpc3D(cloakColor: string, accentColor: string, isMerchant = false): {
  group: THREE.Group;
  head: THREE.Object3D;
} {
  const g = new THREE.Group();
  const cloakMat = new THREE.MeshStandardMaterial({ color: cloakColor, roughness: 0.85, metalness: 0.05 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6c3a3, roughness: 0.7 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.4, metalness: 0.38 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.85 });

  // Flowing sculpted robe profile
  const robePts = [
    new THREE.Vector2(0.58, 0),
    new THREE.Vector2(0.46, 0.35),
    new THREE.Vector2(0.36, 0.85),
    new THREE.Vector2(0.32, 1.15),
    new THREE.Vector2(0.42, 1.38),
    new THREE.Vector2(0.18, 1.48),
  ];
  const robe = new THREE.Mesh(new THREE.LatheGeometry(robePts, 14), cloakMat);
  robe.castShadow = true;
  g.add(robe);

  // Leather sash belt + buckle
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.045, 7, 14), leatherMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.92;
  g.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.06), accentMat);
  buckle.position.set(0, 0.92, 0.36);
  g.add(buckle);

  // Draped shoulder mantle & hood collar
  const mantle = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.56, 0.38, 14), accentMat);
  mantle.position.y = 1.32;
  mantle.castShadow = true;
  g.add(mantle);

  // Articulated arms holding staff
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.58, 8), cloakMat);
    arm.position.set(s * 0.42, 1.1, 0.1);
    arm.rotation.z = s * 0.32;
    arm.rotation.x = -0.35;
    g.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), skinMat);
    hand.position.set(s * 0.5, 0.86, 0.24);
    g.add(hand);
  }

  // Head + eyes + sculpted nose + hood/traveler hat
  const head = new THREE.Group();
  head.position.set(0, 1.66, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), skinMat);
  skull.scale.set(0.92, 1.06, 1.0);
  head.add(skull);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.11, 6), skinMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, -0.02, 0.22);
  head.add(nose);
  for (const sx of [-0.075, 0.075]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), new THREE.MeshBasicMaterial({ color: 0x1c1917 }));
    eye.position.set(sx, 0.03, 0.19);
    head.add(eye);
  }
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.265, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65), cloakMat);
  hood.rotation.x = -0.22;
  head.add(hood);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.38, 8), cloakMat);
  tip.position.set(0, 0.16, -0.24);
  tip.rotation.x = -0.82;
  head.add(tip);
  g.add(head);

  // Carved curved wooden staff + caged glowing lantern
  const staffCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.55, 0, 0.18),
    new THREE.Vector3(0.54, 1.15, 0.22),
    new THREE.Vector3(0.56, 1.95, 0.16),
    new THREE.Vector3(0.46, 2.25, 0.3),
  ]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(staffCurve, 12, 0.035, 6, false), leatherMat));
  const orb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.11, 0),
    new THREE.MeshBasicMaterial({ color: isMerchant ? 0xfbbf24 : 0xa7f3d0 }),
  );
  orb.position.set(0.46, 2.12, 0.3);
  g.add(orb);

  if (isMerchant) {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.44), leatherMat);
    pack.position.set(0, 1.15, -0.45);
    g.add(pack);
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.78, 10), accentMat);
    roll.rotation.z = Math.PI / 2;
    roll.position.set(0, 1.56, -0.44);
    g.add(roll);
  }
  return { group: g, head };
}

/** Sculpted anatomy for ALL enemies & bosses (zero basic box/cylinder placeholders!) */
export interface EnemyRig {
  group: THREE.Group;
  body: THREE.Object3D;
  limbL: THREE.Object3D;
  limbR: THREE.Object3D;
  legL?: THREE.Object3D;
  legR?: THREE.Object3D;
  head?: THREE.Object3D;
  weakPoint?: THREE.Mesh;
  crystals?: THREE.Mesh[];
  tendrils?: THREE.Object3D[];
  auraHalo?: THREE.Object3D;
  floating?: boolean;
  hitMat: THREE.MeshStandardMaterial;
  baseColor: number;
}

function makeCurvedWingGeo(span: number, chord: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(span * 0.25, chord * 0.65, span * 0.78, chord * 0.85, span, chord * 0.25);
  s.bezierCurveTo(span * 0.88, -chord * 0.15, span * 0.65, -chord * 0.42, span * 0.48, -chord * 0.22);
  s.bezierCurveTo(span * 0.3, -chord * 0.55, span * 0.12, -chord * 0.4, 0, -chord * 0.1);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1 });
}

function makeCurvedBladeGeo(length: number, width: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-width * 0.45, 0);
  s.lineTo(width * 0.45, 0);
  s.quadraticCurveTo(width * 0.7, length * 0.55, width * 0.1, length);
  s.quadraticCurveTo(-width * 0.25, length * 0.55, -width * 0.45, 0);
  return new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 });
}

export function buildEnemy3D(kind: ForestEnemyKind): EnemyRig {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  let limbL: THREE.Object3D = new THREE.Group();
  let limbR: THREE.Object3D = new THREE.Group();
  let legL: THREE.Object3D | undefined;
  let legR: THREE.Object3D | undefined;
  let headGroup: THREE.Object3D | undefined;
  let weakPoint: THREE.Mesh | undefined;
  const crystals: THREE.Mesh[] = [];
  const tendrils: THREE.Object3D[] = [];
  let auraHalo: THREE.Object3D | undefined;
  let floating = false;

  const colorMap: Record<ForestEnemyKind, number> = {
    trasgo: 0x4f7d3a,
    guerrero_corteza: 0x5c422c,
    bestia_musgosa: 0x3f5e36,
    polilla: 0x7dd3fc,
    murcielago: 0x3b2f4d,
    planta_fauce: 0x991b1b,
    hongo_espora: 0x8b5cf6,
    guardian_piedra: 0x6b7280,
    caballero_etereo: 0x4f46e5,
    boss_raices: 0x4a3520,
    boss_aguas: 0x0284c7,
    boss_niebla: 0x7e22ce,
    boss_malvorn: 0x2a1433,
  };
  const baseColor = colorMap[kind];
  const hitMat = new THREE.MeshStandardMaterial({
    color: baseColor,
    roughness: kind === 'guardian_piedra' || kind === 'caballero_etereo' ? 0.42 : 0.82,
    metalness: kind === 'guardian_piedra' || kind === 'caballero_etereo' ? 0.58 : 0.08,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x242822, roughness: 0.72, metalness: 0.25 });
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xdfd3b6, roughness: 0.65 });
  const glowColor =
    kind === 'boss_malvorn'
      ? 0xf43f5e
      : kind === 'boss_niebla' || kind === 'caballero_etereo'
        ? 0xc084fc
        : kind === 'boss_aguas' || kind === 'polilla'
          ? 0x67e8f9
          : 0xfde047;
  const eyeMat = new THREE.MeshBasicMaterial({ color: glowColor });

  if (kind === 'polilla' || kind === 'murcielago') {
    // Segmented sculpted thorax + abdomen + curved veined wings + antennae/ears
    const segPts = [
      new THREE.Vector2(0.02, -0.45),
      new THREE.Vector2(0.14, -0.2),
      new THREE.Vector2(0.18, 0.1),
      new THREE.Vector2(0.15, 0.35),
      new THREE.Vector2(0.05, 0.48),
    ];
    const torso = new THREE.Mesh(new THREE.LatheGeometry(segPts, 10), hitMat);
    torso.rotation.x = Math.PI / 2;
    body.add(torso);
    const wingGeo = makeCurvedWingGeo(1.35, 0.92);
    const wingMat = new THREE.MeshStandardMaterial({
      color: kind === 'polilla' ? 0x93c5fd : 0x4c1d95,
      emissive: kind === 'polilla' ? 0x0ea5e9 : 0x1e1b4b,
      emissiveIntensity: kind === 'polilla' ? 0.45 : 0.18,
      roughness: 0.55,
      side: THREE.DoubleSide,
    });
    const wl = new THREE.Mesh(wingGeo, wingMat);
    wl.rotation.x = Math.PI / 2;
    wl.scale.x = -1;
    const wr = new THREE.Mesh(wingGeo, wingMat);
    wr.rotation.x = Math.PI / 2;
    limbL.add(wl);
    limbR.add(wr);
    body.add(limbL, limbR);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), eyeMat);
      eye.position.set(s * 0.08, 0.06, 0.4);
      body.add(eye);
      const ant = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.04, 0.08, 0.42),
        new THREE.Vector3(s * 0.22, 0.24, 0.58),
      ]);
      body.add(new THREE.Mesh(new THREE.TubeGeometry(ant, 6, 0.015, 5, false), darkMat));
    }
    body.position.y = 2.25;
  } else if (kind === 'planta_fauce') {
    // Sinuous vine stalk + sculpted calyx petal collar + fanged curved upper/lower jaws
    const stalk = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.22, 0.65, -0.18),
      new THREE.Vector3(-0.1, 1.35, 0.05),
      new THREE.Vector3(0, 1.75, 0.18),
    ]);
    body.add(new THREE.Mesh(new THREE.TubeGeometry(stalk, 12, 0.22, 8, false), new THREE.MeshStandardMaterial({ color: 0x2a5c28, roughness: 0.88 })));
    const headPod = new THREE.Group();
    headPod.position.set(0, 1.78, 0.22);
    const jawTop = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), hitMat);
    jawTop.scale.set(0.95, 0.72, 1.35);
    const jawBot = new THREE.Mesh(new THREE.SphereGeometry(0.56, 12, 8, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52), hitMat);
    jawBot.scale.set(0.92, 0.65, 1.28);
    for (const s of [-0.28, -0.1, 0.1, 0.28]) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.28, 6), boneMat);
      fang.position.set(s, 0.04, 0.56 - Math.abs(s) * 0.4);
      fang.rotation.x = Math.PI;
      jawTop.add(fang);
    }
    limbL.add(jawTop);
    limbR.add(jawBot);
    headPod.add(limbL, limbR);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), eyeMat);
    bulb.position.set(0, 0.05, 0.12);
    headPod.add(bulb);
    body.add(headPod);
  } else if (kind === 'hongo_espora') {
    // Organic bulbous mushroom body with flared gill skirt & wide curved spotted cap
    const stemPts = [
      new THREE.Vector2(0.02, 0),
      new THREE.Vector2(0.46, 0.08),
      new THREE.Vector2(0.42, 0.5),
      new THREE.Vector2(0.28, 1.05),
      new THREE.Vector2(0.32, 1.28),
    ];
    const stem = new THREE.Mesh(
      new THREE.LatheGeometry(stemPts, 14),
      new THREE.MeshStandardMaterial({ color: 0xe6decb, roughness: 0.85 }),
    );
    stem.castShadow = true;
    body.add(stem);
    const capPts = [
      new THREE.Vector2(0.01, 0.65),
      new THREE.Vector2(0.48, 0.58),
      new THREE.Vector2(0.92, 0.34),
      new THREE.Vector2(1.12, 0.02),
      new THREE.Vector2(0.68, -0.06),
      new THREE.Vector2(0.24, 0.02),
    ];
    const cap = new THREE.Mesh(new THREE.LatheGeometry(capPts, 16), hitMat);
    cap.position.y = 1.18;
    cap.castShadow = true;
    body.add(cap);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 7), boneMat);
      spot.scale.set(1, 0.35, 1);
      spot.position.set(Math.cos(a) * 0.64, 1.56, Math.sin(a) * 0.64);
      body.add(spot);
    }
    for (const sx of [-0.16, 0.16]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), eyeMat);
      e.position.set(sx, 0.88, 0.34);
      body.add(e);
    }
  } else if (kind === 'bestia_musgosa') {
    // Anatomically arched muscular mossy forest boar/wolf beast with tusks & jointed 4 legs
    const spinePts = [
      new THREE.Vector2(0.05, -1.05),
      new THREE.Vector2(0.42, -0.78),
      new THREE.Vector2(0.48, -0.15),
      new THREE.Vector2(0.64, 0.45),
      new THREE.Vector2(0.56, 0.88),
      new THREE.Vector2(0.18, 1.05),
    ];
    const torso = new THREE.Mesh(new THREE.LatheGeometry(spinePts, 12), hitMat);
    torso.rotation.x = Math.PI / 2;
    torso.scale.set(1.05, 1, 0.92);
    torso.position.y = 1.1;
    torso.castShadow = true;
    body.add(torso);

    const head = new THREE.Group();
    head.position.set(0, 1.24, 1.05);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), hitMat);
    skull.scale.set(0.95, 0.88, 1.25);
    head.add(skull);
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 0.55, 8), darkMat);
    snout.rotation.x = Math.PI / 2 + 0.18;
    snout.position.set(0, -0.06, 0.52);
    head.add(snout);
    for (const s of [-1, 1]) {
      const tusk = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.2, -0.16, 0.42),
        new THREE.Vector3(s * 0.36, -0.08, 0.72),
        new THREE.Vector3(s * 0.32, 0.24, 0.82),
      ]);
      head.add(new THREE.Mesh(new THREE.TubeGeometry(tusk, 8, 0.055, 6, false), boneMat));
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.34, 6), hitMat);
      ear.position.set(s * 0.28, 0.38, -0.12);
      ear.rotation.z = s * -0.45;
      head.add(ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 7, 7), eyeMat);
      eye.position.set(s * 0.22, 0.12, 0.36);
      head.add(eye);
    }
    body.add(head);
    headGroup = head;

    for (const [lx, lz] of [[-0.4, 0.58], [0.4, 0.58], [-0.36, -0.62], [0.36, -0.62]]) {
      const lg = new THREE.Group();
      lg.position.set(lx, 0.88, lz);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.12, 0.52, 8), hitMat);
      upper.position.y = -0.22;
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.46, 7), darkMat);
      lower.position.set(0, -0.62, 0.04);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 6), darkMat);
      paw.scale.set(1.1, 0.55, 1.45);
      paw.position.set(0, -0.84, 0.08);
      lg.add(upper, lower, paw);
      if (lx < 0) limbL.add(lg);
      else limbR.add(lg);
    }
    body.add(limbL, limbR);
  } else if (kind === 'boss_raices') {
    // =========================================================================
    // BOSS I: GÓLEM DE CORTEZA — Colossal Ancient Bark & Moss Woodland Titan
    // =========================================================================
    const barkDarkMat = new THREE.MeshStandardMaterial({ color: 0x382819, roughness: 0.96, metalness: 0.04 });
    const mossMat = new THREE.MeshStandardMaterial({ color: 0x3d6e2e, roughness: 0.92, metalness: 0.02 });
    const emeraldGlow = new THREE.MeshStandardMaterial({ color: 0xa3e635, emissive: 0x4d7c0f, emissiveIntensity: 1.55, roughness: 0.25 });
    const amberEye = new THREE.MeshBasicMaterial({ color: 0xfde047 });

    // Thick pillar legs with gnarled root feet
    const makeLeg = (sx: number) => {
      const lg = new THREE.Group();
      lg.position.set(sx * 1.15, 2.15, 0);
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.56, 1.6, 10), hitMat);
      thigh.position.y = -0.6;
      thigh.castShadow = true;
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.78, 1.45, 10), barkDarkMat);
      shin.position.set(0, -1.55, 0.06);
      shin.castShadow = true;
      for (const ang of [-0.45, 0, 0.45]) {
        const toeCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(Math.sin(ang) * 0.22, -2.05, 0.25),
          new THREE.Vector3(Math.sin(ang) * 0.58, -2.18, 0.92),
        ]);
        lg.add(new THREE.Mesh(new THREE.TubeGeometry(toeCurve, 8, 0.2, 6, false), barkDarkMat));
      }
      lg.add(thigh, shin);
      return lg;
    };
    legL = makeLeg(-1);
    legR = makeLeg(1);
    body.add(legL, legR);

    // Massive barrel torso with curved wooden ribcage enclosing glowing emerald heart
    const torsoPts = [
      new THREE.Vector2(1.05, 1.95),
      new THREE.Vector2(1.42, 2.8),
      new THREE.Vector2(2.05, 4.15),
      new THREE.Vector2(1.88, 5.25),
      new THREE.Vector2(0.95, 5.65),
    ];
    const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 16), hitMat);
    torso.castShadow = true;
    body.add(torso);

    // Curved twisted root-ribs framing the exposed living core
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const yOff = 3.25 + i * 0.68;
        const rib = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx * 1.45, yOff, 0.3),
          new THREE.Vector3(sx * 1.15, yOff - 0.12, 1.45),
          new THREE.Vector3(sx * 0.45, yOff - 0.05, 1.85),
        ]);
        body.add(new THREE.Mesh(new THREE.TubeGeometry(rib, 10, 0.18, 7, false), barkDarkMat));
      }
      // Broad moss-draped boulder pauldrons
      const pld = new THREE.Mesh(new THREE.SphereGeometry(1.18, 12, 10), mossMat);
      pld.scale.set(1.25, 0.78, 1.05);
      pld.position.set(sx * 2.25, 4.95, 0.0);
      pld.castShadow = true;
      body.add(pld);
      const rockCap = new THREE.Mesh(new THREE.SphereGeometry(0.82, 10, 8), barkDarkMat);
      rockCap.scale.set(1.2, 0.52, 0.92);
      rockCap.position.set(sx * 2.38, 5.32, -0.05);
      body.add(rockCap);
      // Shoulder vine crest
      const spine = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 2.0, 5.4, 0),
        new THREE.Vector3(sx * 2.8, 6.2, -0.2),
        new THREE.Vector3(sx * 3.15, 7.0, 0.15),
      ]);
      body.add(new THREE.Mesh(new THREE.TubeGeometry(spine, 10, 0.14, 6, false), mossMat));
    }

    // Living pulsing emerald-amber heart core
    weakPoint = new THREE.Mesh(new THREE.SphereGeometry(0.76, 16, 14), emeraldGlow);
    weakPoint.position.set(0, 3.85, 1.55);
    body.add(weakPoint);
    const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.08, 8, 24), barkDarkMat);
    coreRing.position.set(0, 3.85, 1.5);
    body.add(coreRing);

    // Carved wooden helm mask + stag-antler root crown
    const head = new THREE.Group();
    head.position.set(0, 6.1, 0.35);
    const maskPts = [
      new THREE.Vector2(0.05, -0.68),
      new THREE.Vector2(0.68, -0.35),
      new THREE.Vector2(0.84, 0.25),
      new THREE.Vector2(0.62, 0.78),
      new THREE.Vector2(0.08, 0.92),
    ];
    const mask = new THREE.Mesh(new THREE.LatheGeometry(maskPts, 14), barkDarkMat);
    mask.scale.set(1.05, 1.0, 0.92);
    mask.castShadow = true;
    head.add(mask);
    for (const sx of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), amberEye);
      e.scale.set(1.3, 0.65, 0.6);
      e.position.set(sx * 0.34, 0.12, 0.72);
      head.add(e);
      // Sweeping branching stag antlers
      const antMain = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.42, 0.68, -0.1),
        new THREE.Vector3(sx * 1.25, 1.65, -0.35),
        new THREE.Vector3(sx * 1.95, 2.75, 0.1),
        new THREE.Vector3(sx * 1.65, 3.55, 0.45),
      ]);
      head.add(new THREE.Mesh(new THREE.TubeGeometry(antMain, 14, 0.15, 7, false), hitMat));
      const antFork = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 1.25, 1.65, -0.35),
        new THREE.Vector3(sx * 0.95, 2.45, 0.35),
      ]);
      head.add(new THREE.Mesh(new THREE.TubeGeometry(antFork, 8, 0.1, 6, false), mossMat));
    }
    body.add(head);
    headGroup = head;

    // Gargantuan root arms + Ironwood Maul
    for (const s of [-1, 1]) {
      const armG = new THREE.Group();
      armG.position.set(s * 2.55, 4.7, 0.1);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.42, 2.15, 10), hitMat);
      upper.position.y = -1.0;
      upper.castShadow = true;
      const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.44, 2.25, 10), barkDarkMat);
      fore.position.set(0, -2.55, 0.38);
      fore.rotation.x = -0.38;
      fore.castShadow = true;
      const fist = new THREE.Mesh(new THREE.SphereGeometry(0.68, 12, 10), mossMat);
      fist.scale.set(1.1, 0.92, 1.25);
      fist.position.set(0, -3.55, 0.85);
      armG.add(upper, fore, fist);
      if (s === 1) {
        // Colossal Ironwood Root Maul
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 4.6, 8), barkDarkMat);
        shaft.position.set(0, -3.4, 2.25);
        shaft.rotation.x = Math.PI * 0.48;
        const maulHead = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.92, 1.9, 10), mossMat);
        maulHead.rotation.z = Math.PI / 2;
        maulHead.position.set(0, -3.5, 4.1);
        const runeBand = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.08, 6, 18), emeraldGlow);
        runeBand.rotation.y = Math.PI / 2;
        runeBand.position.set(0, -3.5, 4.1);
        armG.add(shaft, maulHead, runeBand);
      }
      if (s === -1) limbL.add(armG);
      else limbR.add(armG);
    }
    body.add(limbL, limbR);

    for (let i = 0; i < 3; i++) {
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), emeraldGlow);
      orb.position.set(Math.cos((i / 3) * Math.PI * 2) * 4.1, 4.1, Math.sin((i / 3) * Math.PI * 2) * 4.1);
      crystals.push(orb);
      group.add(orb);
    }
  } else if (kind === 'boss_aguas') {
    // =========================================================================
    // BOSS II: NÁYADE DE OBSIDIANA — Abyssal Serpentine Aquatic Empress
    // =========================================================================
    floating = true;
    const obsMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.78 });
    const pearlMat = new THREE.MeshStandardMaterial({ color: 0xcffafe, roughness: 0.18, metalness: 0.55 });
    const aquaFinMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0891b2,
      emissiveIntensity: 0.95,
      transparent: true,
      opacity: 0.78,
      roughness: 0.18,
      side: THREE.DoubleSide,
    });
    const cyanGlow = new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x06b6d4, emissiveIntensity: 1.75, roughness: 0.12 });

    // Sinuous coiled serpentine obsidian water tail sweeping behind
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 2.55, 0),
      new THREE.Vector3(0.4, 1.35, -0.55),
      new THREE.Vector3(-0.95, 0.55, -1.65),
      new THREE.Vector3(0.35, 0.32, -3.15),
      new THREE.Vector3(1.55, 0.45, -3.95),
    ]);
    const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 26, 0.78, 12, false), obsMat);
    tail.castShadow = true;
    body.add(tail);

    // Sweeping translucent turquoise tail fin ribbon
    const tailFin = new THREE.Mesh(makeCurvedWingGeo(2.8, 1.6), aquaFinMat);
    tailFin.position.set(1.35, 0.45, -3.8);
    tailFin.rotation.y = -0.7;
    body.add(tailFin);

    // Sculpted hourglass obsidian cuirass torso
    const torsoPts = [
      new THREE.Vector2(0.85, 2.35),
      new THREE.Vector2(0.62, 3.1),
      new THREE.Vector2(1.05, 4.15),
      new THREE.Vector2(0.95, 4.78),
      new THREE.Vector2(0.38, 5.15),
    ];
    const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 18), obsMat);
    torso.castShadow = true;
    body.add(torso);

    // Sweeping fan-shaped aquatic shoulder fins & glowing mantle ribbons
    for (const sx of [-1, 1]) {
      const fin = new THREE.Mesh(makeCurvedWingGeo(2.35, 1.45), aquaFinMat);
      fin.position.set(sx * 0.92, 4.55, -0.15);
      fin.scale.x = sx;
      fin.rotation.y = sx * -0.45;
      fin.rotation.z = sx * 0.25;
      body.add(fin);
      const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.1, 8, 18, Math.PI), pearlMat);
      collarRing.position.set(sx * 0.75, 4.72, 0.08);
      collarRing.rotation.z = sx * -0.5;
      body.add(collarRing);

      // Flowing translucent mantle tendril
      const ribCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.75, 4.5, -0.35),
        new THREE.Vector3(sx * 1.45, 3.2, -1.25),
        new THREE.Vector3(sx * 1.15, 1.4, -1.95),
      ]);
      const ribMesh = new THREE.Mesh(new THREE.TubeGeometry(ribCurve, 14, 0.14, 6, false), aquaFinMat);
      tendrils.push(ribMesh);
      body.add(ribMesh);
    }

    // Glowing water-pearl core weak point
    weakPoint = new THREE.Mesh(new THREE.SphereGeometry(0.58, 18, 14), cyanGlow);
    weakPoint.position.set(0, 3.85, 0.98);
    body.add(weakPoint);

    // Regal sculpted head + tall coral & pearl tiara crown
    const head = new THREE.Group();
    head.position.set(0, 5.75, 0.15);
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 14), obsMat);
    face.scale.set(0.86, 1.08, 0.94);
    head.add(face);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), cyanGlow);
      eye.scale.set(1.4, 0.55, 0.6);
      eye.position.set(sx * 0.24, 0.08, 0.52);
      head.add(eye);
      // Coral horn spires of tiara
      const horn = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.35, 0.45, 0.1),
        new THREE.Vector3(sx * 0.85, 1.45, -0.15),
        new THREE.Vector3(sx * 0.62, 2.25, 0.08),
      ]);
      head.add(new THREE.Mesh(new THREE.TubeGeometry(horn, 10, 0.085, 6, false), pearlMat));
    }
    const centerCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 1), cyanGlow);
    centerCrest.position.set(0, 1.25, 0.18);
    centerCrest.scale.set(0.7, 1.8, 0.7);
    head.add(centerCrest);
    body.add(head);
    headGroup = head;

    // Graceful armored arms + ornate Crescent Abyssal Trident
    for (const s of [-1, 1]) {
      const armG = new THREE.Group();
      armG.position.set(s * 1.25, 4.45, 0);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 1.75, 10), obsMat);
      upper.position.y = -0.82;
      const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 1.75, 10), pearlMat);
      fore.position.set(0, -2.15, 0.32);
      fore.rotation.x = -0.45;
      armG.add(upper, fore);
      if (s === 1) {
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 5.8, 10), pearlMat);
        shaft.position.set(0, -2.2, 2.15);
        shaft.rotation.x = Math.PI * 0.48;
        const arc = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.09, 8, 22, Math.PI), cyanGlow);
        arc.position.set(0, -2.1, 4.55);
        arc.rotation.x = Math.PI / 2;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.35, 8), cyanGlow);
        tip.position.set(0, -2.1, 5.35);
        tip.rotation.x = Math.PI / 2;
        armG.add(shaft, arc, tip);
      }
      if (s === -1) limbL.add(armG);
      else limbR.add(armG);
    }
    body.add(limbL, limbR);

    for (let i = 0; i < 4; i++) {
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), cyanGlow);
      pearl.position.set(Math.cos((i / 4) * Math.PI * 2) * 3.9, 3.8, Math.sin((i / 4) * Math.PI * 2) * 3.9);
      crystals.push(pearl);
      group.add(pearl);
    }
  } else if (kind === 'boss_niebla') {
    // =========================================================================
    // BOSS III: ESPECTRO DEL VELO — Towering Hooded Phantom Reaper
    // =========================================================================
    floating = true;
    const shroudMat = new THREE.MeshStandardMaterial({
      color: 0x261742,
      emissive: 0x3b0764,
      emissiveIntensity: 0.42,
      roughness: 0.85,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.34, metalness: 0.82 });
    const violetGlow = new THREE.MeshStandardMaterial({ color: 0xd8b4fe, emissive: 0x9333ea, emissiveIntensity: 1.8, roughness: 0.15 });

    // Layered tattered spectral bell cloak hovering off floor
    const cloakPts = [
      new THREE.Vector2(1.95, 0.45),
      new THREE.Vector2(1.48, 1.95),
      new THREE.Vector2(1.05, 3.55),
      new THREE.Vector2(1.38, 4.95),
      new THREE.Vector2(0.85, 5.55),
    ];
    const cloak = new THREE.Mesh(new THREE.LatheGeometry(cloakPts, 18), shroudMat);
    cloak.castShadow = true;
    body.add(cloak);

    // Floating tattered violet ribbon tails descending from hem
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const rib = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * 1.45, 2.2, Math.sin(a) * 1.45),
        new THREE.Vector3(Math.cos(a) * 1.85, 1.25, Math.sin(a) * 1.85),
        new THREE.Vector3(Math.cos(a) * 1.65, 0.25, Math.sin(a) * 1.65),
      ]);
      const tMesh = new THREE.Mesh(new THREE.TubeGeometry(rib, 10, 0.14, 6, false), shroudMat);
      tendrils.push(tMesh);
      body.add(tMesh);
    }

    // Iron ribcage holding blazing violet soul lantern core
    for (let i = 0; i < 4; i++) {
      const ry = 3.25 + i * 0.45;
      const ribArc = new THREE.Mesh(new THREE.TorusGeometry(0.95 - i * 0.08, 0.065, 6, 16, Math.PI * 1.15), ironMat);
      ribArc.rotation.x = Math.PI / 2;
      ribArc.rotation.z = -Math.PI * 0.08;
      ribArc.position.set(0, ry, 0.35);
      body.add(ribArc);
    }
    weakPoint = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 14), violetGlow);
    weakPoint.position.set(0, 3.85, 0.92);
    body.add(weakPoint);

    // Jagged iron shoulder mantle & pointed cowl hood with ivory skull visor
    for (const sx of [-1, 1]) {
      const pld = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.92, 0.95, 8), ironMat);
      pld.position.set(sx * 1.58, 5.05, 0);
      pld.rotation.z = sx * -0.58;
      body.add(pld);
    }
    const head = new THREE.Group();
    head.position.set(0, 5.85, 0.18);
    const hoodPts = [
      new THREE.Vector2(0.88, -0.45),
      new THREE.Vector2(0.92, 0.35),
      new THREE.Vector2(0.55, 1.05),
      new THREE.Vector2(0.05, 1.55),
    ];
    const hood = new THREE.Mesh(new THREE.LatheGeometry(hoodPts, 14), shroudMat);
    head.add(hood);
    const skullMask = new THREE.Mesh(new THREE.SphereGeometry(0.54, 14, 12), boneMat);
    skullMask.scale.set(0.82, 1.12, 0.72);
    skullMask.position.set(0, 0.05, 0.35);
    head.add(skullMask);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), violetGlow);
      eye.scale.set(1.4, 0.55, 0.5);
      eye.position.set(sx * 0.2, 0.1, 0.72);
      head.add(eye);
    }
    body.add(head);
    headGroup = head;

    // Rotating iron spiked halo behind hood
    const halo = new THREE.Group();
    halo.position.set(0, 6.25, -0.75);
    halo.add(new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.08, 8, 28), ironMat));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.72, 6), violetGlow);
      sp.position.set(Math.cos(a) * 2.08, Math.sin(a) * 2.08, 0);
      sp.rotation.z = a - Math.PI / 2;
      halo.add(sp);
    }
    body.add(halo);
    auraHalo = halo;

    // Skeletal arms + colossal curved Spectral Executioner Scythe
    for (const s of [-1, 1]) {
      const armG = new THREE.Group();
      armG.position.set(s * 1.75, 4.78, 0);
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.55, 2.2, 10), shroudMat);
      sleeve.position.y = -1.0;
      const gauntlet = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), ironMat);
      gauntlet.position.set(0, -2.1, 0.35);
      armG.add(sleeve, gauntlet);
      if (s === 1) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 6.8, 8), ironMat);
        pole.position.set(0, -2.2, 2.45);
        pole.rotation.x = Math.PI * 0.48;
        const scytheCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, -2.0, 5.1),
          new THREE.Vector3(-1.35, -1.9, 5.55),
          new THREE.Vector3(-2.85, -1.8, 4.85),
          new THREE.Vector3(-3.65, -1.75, 3.65),
        ]);
        const blade = new THREE.Mesh(new THREE.TubeGeometry(scytheCurve, 18, 0.18, 6, false), violetGlow);
        armG.add(pole, blade);
      }
      if (s === -1) limbL.add(armG);
      else limbR.add(armG);
    }
    body.add(limbL, limbR);

    for (let i = 0; i < 4; i++) {
      const wisp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), violetGlow);
      wisp.position.set(Math.cos((i / 4) * Math.PI * 2) * 4.2, 4.2, Math.sin((i / 4) * Math.PI * 2) * 4.2);
      crystals.push(wisp);
      group.add(wisp);
    }
  } else if (kind === 'boss_malvorn') {
    // =========================================================================
    // BOSS IV (FINAL): MALVORN, LA RAÍZ SOMBRÍA — Monumental Corrupted Sovereign
    // =========================================================================
    const charBarkMat = new THREE.MeshStandardMaterial({ color: 0x1e1326, roughness: 0.92, metalness: 0.12 });
    const voidMetalMat = new THREE.MeshStandardMaterial({ color: 0x2a1a35, roughness: 0.34, metalness: 0.72 });
    const goldCorruptMat = new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0x92400e, emissiveIntensity: 0.45, metalness: 0.85, roughness: 0.25 });
    const roseHeartMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0xe11d48, emissiveIntensity: 2.0, roughness: 0.12 });

    // Titan rooted legs with curved dark talons
    const makeTitanLeg = (sx: number) => {
      const lg = new THREE.Group();
      lg.position.set(sx * 1.65, 3.05, 0);
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.72, 2.2, 12), charBarkMat);
      thigh.position.y = -0.9;
      thigh.castShadow = true;
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.05, 2.0, 12), voidMetalMat);
      shin.position.set(0, -2.25, 0.12);
      shin.castShadow = true;
      for (const a of [-0.5, 0, 0.5]) {
        const claw = new THREE.CatmullRomCurve3([
          new THREE.Vector3(Math.sin(a) * 0.35, -2.95, 0.35),
          new THREE.Vector3(Math.sin(a) * 0.85, -3.05, 1.35),
        ]);
        lg.add(new THREE.Mesh(new THREE.TubeGeometry(claw, 8, 0.24, 6, false), boneMat));
      }
      lg.add(thigh, shin);
      return lg;
    };
    legL = makeTitanLeg(-1);
    legR = makeTitanLeg(1);
    body.add(legL, legR);

    // Cathedral-scale gnarled obsidian-oak torso split by glowing crimson veins
    const torsoPts = [
      new THREE.Vector2(1.45, 2.6),
      new THREE.Vector2(1.92, 4.15),
      new THREE.Vector2(2.85, 6.25),
      new THREE.Vector2(2.55, 7.65),
      new THREE.Vector2(1.25, 8.25),
    ];
    const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 18), charBarkMat);
    torso.castShadow = true;
    body.add(torso);

    // Corrupted bone-and-thorn ribcage surrounding nested dark heart core
    for (let i = 0; i < 4; i++) {
      const yOff = 4.5 + i * 0.78;
      for (const sx of [-1, 1]) {
        const rib = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx * 1.9, yOff, 0.2),
          new THREE.Vector3(sx * 1.65, yOff - 0.18, 1.95),
          new THREE.Vector3(sx * 0.55, yOff, 2.55),
        ]);
        body.add(new THREE.Mesh(new THREE.TubeGeometry(rib, 12, 0.22, 7, false), boneMat));
      }
    }
    weakPoint = new THREE.Mesh(new THREE.SphereGeometry(1.08, 20, 16), roseHeartMat);
    weakPoint.position.set(0, 5.55, 2.08);
    body.add(weakPoint);
    const heartCage = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.11, 8, 28), goldCorruptMat);
    heartCage.position.set(0, 5.55, 2.05);
    body.add(heartCage);

    // Four monumental writhing corrupted root-wing tendrils arcing outward!
    for (let i = 0; i < 4; i++) {
      const side = i < 2 ? -1 : 1;
      const tier = i % 2;
      const tCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 1.85, 6.2 - tier * 1.4, -1.1),
        new THREE.Vector3(side * (4.1 + tier * 0.8), 7.6 - tier * 1.8, -2.4),
        new THREE.Vector3(side * (5.8 + tier * 0.9), 6.2 - tier * 2.2, -0.6),
        new THREE.Vector3(side * (4.9 + tier * 0.6), 4.1 - tier * 1.5, 1.35),
      ]);
      const tMesh = new THREE.Mesh(new THREE.TubeGeometry(tCurve, 18, 0.34 - tier * 0.06, 8, false), charBarkMat);
      tMesh.castShadow = true;
      const tipGlow = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), roseHeartMat);
      tipGlow.position.set(side * (4.9 + tier * 0.6), 4.1 - tier * 1.5, 1.35);
      const tGroup = new THREE.Group();
      tGroup.add(tMesh, tipGlow);
      tendrils.push(tGroup);
      body.add(tGroup);
    }

    // Crowned horned stag-skull head + broken eclipse golden halo
    const head = new THREE.Group();
    head.position.set(0, 8.95, 0.55);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(1.12, 16, 14), charBarkMat);
    skull.scale.set(0.88, 1.15, 1.18);
    head.add(skull);
    const jawPlate = new THREE.Mesh(new THREE.SphereGeometry(0.82, 12, 10), boneMat);
    jawPlate.scale.set(0.85, 0.58, 1.12);
    jawPlate.position.set(0, -0.58, 0.35);
    head.add(jawPlate);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), roseHeartMat);
      eye.scale.set(1.4, 0.55, 0.65);
      eye.position.set(sx * 0.45, 0.14, 1.05);
      head.add(eye);
      // Towering multi-tine sovereign antlers
      const ant1 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.55, 0.92, -0.15),
        new THREE.Vector3(sx * 1.85, 2.35, -0.35),
        new THREE.Vector3(sx * 2.95, 3.85, 0.25),
        new THREE.Vector3(sx * 2.45, 4.95, 0.65),
      ]);
      head.add(new THREE.Mesh(new THREE.TubeGeometry(ant1, 16, 0.22, 8, false), voidMetalMat));
      const ant2 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 1.85, 2.35, -0.35),
        new THREE.Vector3(sx * 1.45, 3.55, 0.65),
      ]);
      head.add(new THREE.Mesh(new THREE.TubeGeometry(ant2, 10, 0.15, 7, false), goldCorruptMat));
    }
    body.add(head);
    headGroup = head;

    const halo = new THREE.Group();
    halo.position.set(0, 9.65, -0.95);
    halo.add(new THREE.Mesh(new THREE.TorusGeometry(2.85, 0.14, 10, 36), goldCorruptMat));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.05, 6), roseHeartMat);
      spike.position.set(Math.cos(a) * 3.35, Math.sin(a) * 3.35, 0);
      spike.rotation.z = a - Math.PI / 2;
      halo.add(spike);
    }
    body.add(halo);
    auraHalo = halo;

    // Monumental thorny arms + Sovereign Blade of Corrupted Roots
    for (const s of [-1, 1]) {
      const armG = new THREE.Group();
      armG.position.set(s * 3.25, 7.15, 0.15);
      const pld = new THREE.Mesh(new THREE.SphereGeometry(1.25, 14, 12), voidMetalMat);
      pld.scale.set(1.25, 0.85, 1.15);
      armG.add(pld);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.48, 2.9, 12), charBarkMat);
      upper.position.y = -1.45;
      upper.castShadow = true;
      const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.48, 2.9, 12), voidMetalMat);
      fore.position.set(0, -3.45, 0.48);
      fore.rotation.x = -0.35;
      armG.add(upper, fore);
      if (s === 1) {
        const blade = new THREE.Mesh(makeCurvedBladeGeo(7.6, 1.12), roseHeartMat);
        blade.position.set(0, -4.45, 0.85);
        blade.rotation.x = Math.PI * 0.48;
        const guard = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.36, 0.42), goldCorruptMat);
        guard.position.set(0, -4.35, 0.85);
        armG.add(blade, guard);
      }
      if (s === -1) limbL.add(armG);
      else limbR.add(armG);
    }
    body.add(limbL, limbR);

    for (let i = 0; i < 4; i++) {
      const rune = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), roseHeartMat);
      rune.position.set(Math.cos((i / 4) * Math.PI * 2) * 5.6, 5.5, Math.sin((i / 4) * Math.PI * 2) * 5.6);
      crystals.push(rune);
      group.add(rune);
    }
  } else {
    // Articulated Humanoid Warriors (trasgo, guerrero_corteza, guardian_piedra, caballero_etereo)
    const h = kind === 'trasgo' ? 0.82 : kind === 'guardian_piedra' ? 1.32 : 1.08;
    const isGoblin = kind === 'trasgo';
    const torsoPts = [
      new THREE.Vector2(0.26 * h, 0.78 * h),
      new THREE.Vector2(0.24 * h, 1.02 * h),
      new THREE.Vector2(0.38 * h, 1.48 * h),
      new THREE.Vector2(0.22 * h, 1.68 * h),
    ];
    const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 10), hitMat);
    torso.castShadow = true;
    body.add(torso);

    // Belt + tunic skirt
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.27 * h, 0.4 * h, 0.34 * h, 10), darkMat);
    skirt.position.y = 0.72 * h;
    body.add(skirt);

    // Head with distinct silhouette
    const headG = new THREE.Group();
    headG.position.set(0, 1.88 * h, 0.04 * h);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.24 * h, 12, 10), hitMat);
    skull.scale.set(0.92, 1.04, 1.08);
    headG.add(skull);
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.048 * h, 7, 7), eyeMat);
      e.position.set(s * 0.1 * h, 0.02 * h, 0.21 * h);
      headG.add(e);
      if (isGoblin) {
        // Pointed goblin ears
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.065 * h, 0.34 * h, 6), hitMat);
        ear.position.set(s * 0.28 * h, 0.04 * h, -0.02 * h);
        ear.rotation.z = s * -1.18;
        headG.add(ear);
      } else {
        // Knight shoulder pauldron
        const pld = new THREE.Mesh(new THREE.SphereGeometry(0.2 * h, 8, 7), darkMat);
        pld.scale.set(1.2, 0.75, 1.0);
        pld.position.set(s * 0.44 * h, 1.48 * h, 0);
        body.add(pld);
      }
    }
    if (isGoblin) {
      const snout = new THREE.Mesh(new THREE.ConeGeometry(0.075 * h, 0.22 * h, 6), hitMat);
      snout.rotation.x = Math.PI / 2;
      snout.position.set(0, -0.04 * h, 0.28 * h);
      headG.add(snout);
    } else {
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.08 * h, 0.34 * h, 0.36 * h), eyeMat);
      crest.position.set(0, 0.26 * h, -0.02 * h);
      headG.add(crest);
    }
    body.add(headG);
    headGroup = headG;

    // Articulated legs
    legL = new THREE.Group();
    legL.position.set(-0.18 * h, 0.72 * h, 0);
    legR = new THREE.Group();
    legR.position.set(0.18 * h, 0.72 * h, 0);
    for (const lg of [legL, legR]) {
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * h, 0.085 * h, 0.72 * h, 8), darkMat);
      thigh.position.y = -0.36 * h;
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16 * h, 0.12 * h, 0.28 * h), darkMat);
      boot.position.set(0, -0.68 * h, 0.06 * h);
      lg.add(thigh, boot);
    }
    body.add(legL, legR);

    // Articulated arms + curved sword + heater shield
    limbR.position.set(0.46 * h, 1.42 * h, 0);
    const rArm = new THREE.Mesh(new THREE.CylinderGeometry(0.085 * h, 0.07 * h, 0.62 * h, 7), hitMat);
    rArm.position.set(0.05 * h, -0.25 * h, 0.12 * h);
    rArm.rotation.x = -0.45;
    const weapBlade = new THREE.Mesh(makeCurvedBladeGeo(1.15 * h, 0.16 * h), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.24 }));
    weapBlade.position.set(0.08 * h, -0.42 * h, 0.34 * h);
    weapBlade.rotation.x = -0.82;
    limbR.add(rArm, weapBlade);

    limbL.position.set(-0.46 * h, 1.42 * h, 0);
    const lArm = new THREE.Mesh(new THREE.CylinderGeometry(0.085 * h, 0.07 * h, 0.6 * h, 7), hitMat);
    lArm.position.set(-0.04 * h, -0.25 * h, 0.12 * h);
    lArm.rotation.x = -0.35;
    limbL.add(lArm);
    if (kind === 'guerrero_corteza' || kind === 'caballero_etereo' || kind === 'guardian_piedra') {
      const shS = new THREE.Shape();
      shS.moveTo(-0.32 * h, 0.42 * h);
      shS.lineTo(0.32 * h, 0.42 * h);
      shS.lineTo(0.3 * h, -0.05 * h);
      shS.quadraticCurveTo(0.24 * h, -0.36 * h, 0, -0.48 * h);
      shS.quadraticCurveTo(-0.24 * h, -0.36 * h, -0.3 * h, -0.05 * h);
      shS.closePath();
      const shield = new THREE.Mesh(
        new THREE.ExtrudeGeometry(shS, { depth: 0.08 * h, bevelEnabled: true, bevelSize: 0.02 * h, bevelThickness: 0.02 * h, bevelSegments: 1 }),
        darkMat,
      );
      shield.position.set(-0.14 * h, -0.28 * h, 0.36 * h);
      limbL.add(shield);
    }
    body.add(limbL, limbR);
  }

  return { group, body, limbL, limbR, legL, legR, head: headGroup, weakPoint, crystals, tendrils, auraHalo, floating, hitMat, baseColor };
}

/** Graceful anatomically sculpted forest deer (with articulated multi-segment legs, ears, muzzle, tail & branching antlers!) */
export function buildDeer3D(
  spectral = false,
  furTex?: THREE.CanvasTexture,
): { group: THREE.Group; legs: THREE.Object3D[]; headPivot: THREE.Group } {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    map: spectral ? undefined : furTex,
    color: spectral ? 0xa5f3fc : 0xb38252,
    emissive: spectral ? new THREE.Color(0x38bdf8) : new THREE.Color(0x000000),
    emissiveIntensity: spectral ? 1.15 : 0,
    transparent: spectral,
    opacity: spectral ? 0.72 : 1,
    roughness: spectral ? 0.3 : 0.82,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: spectral ? 0xe0f2fe : 0xe9d8bc,
    transparent: spectral,
    opacity: spectral ? 0.72 : 1,
    roughness: 0.86,
  });
  const hoofMat = new THREE.MeshStandardMaterial({ color: spectral ? 0x67e8f9 : 0x26201a, roughness: 0.6 });

  // Sculpted chest-waist-haunch torso profile
  const torsoPts = [
    new THREE.Vector2(0.06, -0.78),
    new THREE.Vector2(0.28, -0.58),
    new THREE.Vector2(0.32, -0.18),
    new THREE.Vector2(0.26, 0.25),
    new THREE.Vector2(0.35, 0.62),
    new THREE.Vector2(0.14, 0.82),
  ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 14), mat);
  torso.rotation.x = Math.PI / 2;
  torso.scale.set(0.88, 1, 1.06);
  torso.position.y = 1.18;
  torso.castShadow = !spectral;
  g.add(torso);

  // Fluffy pale tail
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), bellyMat);
  tail.scale.set(0.75, 1.35, 0.9);
  tail.position.set(0, 1.24, -0.76);
  tail.rotation.x = 0.5;
  g.add(tail);

  // Articulated neck + wedge head + snout + ears + branching antlers!
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.28, 0.54);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 0.76, 10), mat);
  neck.position.set(0, 0.34, 0.16);
  neck.rotation.x = 0.44;
  headPivot.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 0.68, 0.38);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), mat);
  skull.scale.set(0.88, 0.92, 1.22);
  head.add(skull);
  const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.11, 0.32, 8), bellyMat);
  snout.rotation.x = Math.PI / 2 + 0.12;
  snout.position.set(0, -0.04, 0.24);
  head.add(snout);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 7, 7), hoofMat);
  nose.position.set(0, -0.04, 0.39);
  head.add(nose);

  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 7, 7), new THREE.MeshBasicMaterial({ color: spectral ? 0xffffff : 0x111827 }));
    eye.position.set(s * 0.12, 0.04, 0.1);
    head.add(eye);
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 6), mat);
    ear.position.set(s * 0.15, 0.16, -0.08);
    ear.rotation.z = s * -0.68;
    ear.rotation.x = -0.3;
    head.add(ear);

    // Branching multi-tine curved antlers
    const mainAnt = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.08, 0.14, -0.02),
      new THREE.Vector3(s * 0.28, 0.42, -0.08),
      new THREE.Vector3(s * 0.38, 0.72, 0.08),
    ]);
    head.add(new THREE.Mesh(new THREE.TubeGeometry(mainAnt, 8, 0.022, 5, false), hoofMat));
    const tine = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.24, 0.38, -0.04),
      new THREE.Vector3(s * 0.18, 0.56, 0.22),
    ]);
    head.add(new THREE.Mesh(new THREE.TubeGeometry(tine, 6, 0.015, 4, false), hoofMat));
  }
  headPivot.add(head);
  g.add(headPivot);

  // 4 slender jointed legs with hooves
  const legs: THREE.Object3D[] = [];
  for (const [lx, lz] of [[-0.2, 0.48], [0.2, 0.48], [-0.19, -0.48], [0.19, -0.48]]) {
    const leg = new THREE.Group();
    leg.position.set(lx, 1.02, lz);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.055, 0.54, 8), mat);
    upper.position.y = -0.24;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.036, 0.52, 7), mat);
    shin.position.set(0, -0.72, lz < 0 ? 0.03 : -0.02);
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 0.08, 6), hoofMat);
    hoof.position.set(0, -0.99, lz < 0 ? 0.03 : -0.02);
    leg.add(upper, shin, hoof);
    legs.push(leg);
    g.add(leg);
  }
  return { group: g, legs, headPivot };
}

/**
 * First-person Hero Equipment Viewmodels:
 *  - Master-Sword-inspired legendary fantasy blade (beveled silver-blue steel,
 *    central fuller, golden-crest winged royal-blue crossguard, fluted blue grip,
 *    faceted pommel, held by an armored gauntlet right forearm!)
 *  - Heraldic pointed heater shield (cobalt face, golden trim, embossed emblem)
 *  - Recurve Yew Bow with nocked arrow
 *  - Glowing Ancient Echo Relic
 */
export function buildViewModels(): {
  root: THREE.Group;
  swordGroup: THREE.Group;
  shieldGroup: THREE.Group;
  bowGroup: THREE.Group;
  relicGroup: THREE.Group;
  slashArcMesh: THREE.Mesh;
  bladeMat: THREE.MeshStandardMaterial;
} {
  const root = new THREE.Group();

  // --- LEGENDARY SWORD (Inspired by Link's Master Sword, 100% original geometry) ---
  const swordGroup = new THREE.Group();
  // Natural diagonal hero RPG stance — clearly a sword, NEVER a vertical spear!
  swordGroup.position.set(0.42, -0.34, -0.58);
  swordGroup.rotation.set(-0.34, -0.46, 0.28);

  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xcbe3ff,
    emissive: 0x1e3a5f,
    emissiveIntensity: 0.16,
    metalness: 0.94,
    roughness: 0.14,
  });
  const royalBlueMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a8a,
    metalness: 0.45,
    roughness: 0.34,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe6b84c,
    metalness: 0.92,
    roughness: 0.2,
  });
  const wrapMat = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    roughness: 0.62,
    metalness: 0.18,
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xdfb793, roughness: 0.72 });
  const tunicMat = new THREE.MeshStandardMaterial({ color: 0x1e6036, roughness: 0.85 });

  // Sculpted beveled double-edge blade with flared ricasso base & crisp spear point
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.044, 0.0);
  bladeShape.lineTo(0.044, 0.0);
  bladeShape.lineTo(0.056, 0.08);
  bladeShape.lineTo(0.036, 0.12);
  bladeShape.lineTo(0.032, 0.66);
  bladeShape.lineTo(0.0, 0.86);
  bladeShape.lineTo(-0.032, 0.66);
  bladeShape.lineTo(-0.036, 0.12);
  bladeShape.lineTo(-0.056, 0.08);
  bladeShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  bladeGeo.translate(0, 0.14, -0.006);
  const bladeMesh = new THREE.Mesh(bladeGeo, bladeMat);
  swordGroup.add(bladeMesh);

  // Crisp glowing central fuller groove along the blade
  const fuller = new THREE.Mesh(
    new THREE.BoxGeometry(0.014, 0.54, 0.022),
    new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0284c7, emissiveIntensity: 0.35, metalness: 0.9, roughness: 0.18 }),
  );
  fuller.position.set(0, 0.44, 0.001);
  swordGroup.add(fuller);

  // Iconic sweeping winged royal-blue crossguard
  const wingShape = new THREE.Shape();
  wingShape.moveTo(-0.04, 0.0);
  wingShape.lineTo(0.04, 0.0);
  wingShape.quadraticCurveTo(0.11, 0.015, 0.165, 0.085);
  wingShape.quadraticCurveTo(0.19, 0.135, 0.145, 0.15);
  wingShape.quadraticCurveTo(0.085, 0.085, 0.038, 0.068);
  wingShape.lineTo(0, 0.088);
  wingShape.lineTo(-0.038, 0.068);
  wingShape.quadraticCurveTo(-0.085, 0.085, -0.145, 0.15);
  wingShape.quadraticCurveTo(-0.19, 0.135, -0.165, 0.085);
  wingShape.quadraticCurveTo(-0.11, 0.015, -0.04, 0.0);
  wingShape.closePath();

  const guardGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.034,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  guardGeo.translate(0, 0.085, -0.017);
  const guardMesh = new THREE.Mesh(guardGeo, royalBlueMat);
  swordGroup.add(guardMesh);

  // Golden center emblem diamond on both sides of the guard
  const crestGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.03, 0), goldMat);
  crestGem.scale.set(1.0, 1.35, 0.72);
  crestGem.position.set(0, 0.125, 0.024);
  swordGroup.add(crestGem);
  const crestGemBack = crestGem.clone();
  crestGemBack.position.z = -0.024;
  swordGroup.add(crestGemBack);

  // Fluted royal-blue wrapped grip with golden rings
  const gripPts = [
    new THREE.Vector2(0.02, -0.14),
    new THREE.Vector2(0.023, -0.06),
    new THREE.Vector2(0.026, 0.02),
    new THREE.Vector2(0.024, 0.085),
  ];
  const grip = new THREE.Mesh(new THREE.LatheGeometry(gripPts, 10), wrapMat);
  swordGroup.add(grip);
  for (const ry of [-0.12, -0.03, 0.055]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.0055, 6, 12), goldMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    swordGroup.add(ring);
  }

  // Faceted golden pommel
  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.034, 0), goldMat);
  pommel.scale.set(1.05, 1.15, 0.9);
  pommel.position.y = -0.165;
  swordGroup.add(pommel);

  // Right hand + emerald adventurer tunic sleeve gripping the hilt
  const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), skinMat);
  hand.scale.set(1.05, 0.95, 1.15);
  hand.position.set(0.0, -0.02, 0.01);
  swordGroup.add(hand);
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.054, 0.24, 10), tunicMat);
  wrist.rotation.x = Math.PI / 2 + 0.35;
  wrist.position.set(0.03, -0.12, 0.14);
  swordGroup.add(wrist);

  root.add(swordGroup);

  // Glowing metallic slash arc trail (shown during sword swings!)
  const slashGeo = new THREE.RingGeometry(0.45, 0.88, 22, 1, -Math.PI * 0.45, Math.PI * 0.9);
  const slashArcMesh = new THREE.Mesh(
    slashGeo,
    new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  slashArcMesh.position.set(0.05, -0.06, -0.82);
  root.add(slashArcMesh);

  // --- HERALDIC HEATER SHIELD (Left Hand) ---
  const shieldGroup = new THREE.Group();
  shieldGroup.position.set(-0.46, -0.34, -0.56);
  shieldGroup.rotation.set(0.06, 0.38, -0.06);

  const shShape = new THREE.Shape();
  shShape.moveTo(-0.22, 0.26);
  shShape.lineTo(0.22, 0.26);
  shShape.lineTo(0.21, -0.02);
  shShape.quadraticCurveTo(0.16, -0.22, 0, -0.32);
  shShape.quadraticCurveTo(-0.16, -0.22, -0.21, -0.02);
  shShape.closePath();

  const shBody = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shShape, { depth: 0.028, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2 }),
    royalBlueMat,
  );
  const shTrim = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shShape, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.018, bevelSegments: 1 }),
    goldMat,
  );
  shTrim.position.z = -0.006;
  const shEmblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), goldMat);
  shEmblem.scale.set(1.0, 1.35, 0.45);
  shEmblem.position.set(0, 0.02, 0.042);
  shieldGroup.add(shTrim, shBody, shEmblem);
  root.add(shieldGroup);

  // --- RECURVE YEW BOW ---
  const bowGroup = new THREE.Group();
  bowGroup.position.set(0.32, -0.22, -0.58);
  const bowCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.44, -0.08),
    new THREE.Vector3(0, -0.24, 0.14),
    new THREE.Vector3(0, 0, 0.08),
    new THREE.Vector3(0, 0.24, 0.14),
    new THREE.Vector3(0, 0.44, -0.08),
  ]);
  const bowLimb = new THREE.Mesh(
    new THREE.TubeGeometry(bowCurve, 20, 0.02, 8, false),
    new THREE.MeshStandardMaterial({ color: 0x7a4c28, roughness: 0.65 }),
  );
  const bowString = new THREE.Mesh(
    new THREE.CylinderGeometry(0.004, 0.004, 0.88, 4),
    new THREE.MeshBasicMaterial({ color: 0xe5e7eb }),
  );
  bowString.position.z = -0.08;
  const nockedArrow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.008, 0.68, 6),
    new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.7 }),
  );
  nockedArrow.rotation.x = Math.PI / 2;
  nockedArrow.position.z = -0.24;
  bowGroup.add(bowLimb, bowString, nockedArrow);
  bowGroup.visible = false;
  root.add(bowGroup);

  // --- ANCIENT ECHO RELIC ---
  const relicGroup = new THREE.Group();
  relicGroup.position.set(0.34, -0.24, -0.56);
  const relicCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.11, 0),
    new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 1.5, metalness: 0.6, roughness: 0.2 }),
  );
  const relicRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.17, 0.015, 8, 24),
    goldMat,
  );
  relicGroup.add(relicCore, relicRing);
  relicGroup.visible = false;
  root.add(relicGroup);

  return { root, swordGroup, shieldGroup, bowGroup, relicGroup, slashArcMesh, bladeMat };
}

/** Sculpted woodland songbird with teardrop Lathe body, fan tail, beak & swept wings */
export function buildForestBird3D(featherHex = 0x38bdf8): {
  group: THREE.Group;
  wingL: THREE.Object3D;
  wingR: THREE.Object3D;
} {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: featherHex, roughness: 0.56 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0xeef2f6, roughness: 0.7 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 });

  const bPts = [
    new THREE.Vector2(0.01, -0.22),
    new THREE.Vector2(0.09, -0.1),
    new THREE.Vector2(0.125, 0.04),
    new THREE.Vector2(0.095, 0.16),
    new THREE.Vector2(0.045, 0.24),
  ];
  const body = new THREE.Mesh(new THREE.LatheGeometry(bPts, 10), bodyMat);
  body.rotation.x = Math.PI / 2;
  group.add(body);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), bellyMat);
  belly.scale.set(0.85, 0.75, 1.3);
  belly.position.set(0, -0.045, 0.01);
  group.add(belly);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.072, 9, 8), bodyMat);
  head.position.set(0, 0.08, 0.18);
  group.add(head);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.085, 5), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.075, 0.265);
  group.add(beak);

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
  for (const sx of [-0.045, 0.045]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.013, 5, 5), eyeMat);
    e.position.set(sx, 0.1, 0.22);
    group.add(e);
  }

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.24, 5), bodyMat);
  tail.rotation.x = -Math.PI * 0.42;
  tail.scale.set(1.2, 1, 0.25);
  tail.position.set(0, 0.04, -0.26);
  group.add(tail);

  const wingGeo = makeCurvedWingGeo(0.42, 0.2);
  const wingL = new THREE.Group();
  const wlMesh = new THREE.Mesh(wingGeo, bodyMat);
  wlMesh.rotation.x = Math.PI / 2;
  wlMesh.scale.x = -1;
  wingL.add(wlMesh);
  wingL.position.set(-0.06, 0.04, 0.02);

  const wingR = new THREE.Group();
  const wrMesh = new THREE.Mesh(wingGeo, bodyMat);
  wrMesh.rotation.x = Math.PI / 2;
  wingR.add(wrMesh);
  wingR.position.set(0.06, 0.04, 0.02);

  group.add(wingL, wingR);
  return { group, wingL, wingR };
}

/** Bespoke sculpted magical collectible pickups (fairy, light seed, rune shard, relic crest) */
export function buildCollectible3D(itemId: string): THREE.Group {
  const g = new THREE.Group();
  if (itemId === 'hada_errante') {
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xfce7f3 }),
    );
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.025, 6, 18),
      new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.72 }),
    );
    halo.rotation.x = Math.PI * 0.35;
    const wingGeo = makeCurvedWingGeo(0.36, 0.22);
    const wingMat = new THREE.MeshBasicMaterial({ color: 0xfbcfe8, transparent: true, opacity: 0.78, side: THREE.DoubleSide });
    const wl = new THREE.Mesh(wingGeo, wingMat);
    wl.scale.x = -1;
    wl.position.set(-0.05, 0.04, 0);
    const wr = new THREE.Mesh(wingGeo, wingMat);
    wr.position.set(0.05, 0.04, 0);
    g.add(core, halo, wl, wr);
  } else if (itemId === 'semilla_luz') {
    const pts = [
      new THREE.Vector2(0.01, -0.26),
      new THREE.Vector2(0.19, -0.04),
      new THREE.Vector2(0.16, 0.16),
      new THREE.Vector2(0.02, 0.36),
    ];
    const seed = new THREE.Mesh(
      new THREE.LatheGeometry(pts, 12),
      new THREE.MeshStandardMaterial({ color: 0x6ee7b7, emissive: 0x10b981, emissiveIntensity: 1.35, roughness: 0.22 }),
    );
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.34, 0.022, 6, 20),
      new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xd97706, emissiveIntensity: 0.85, metalness: 0.8, roughness: 0.2 }),
    );
    ring.rotation.x = Math.PI / 2.2;
    g.add(seed, ring);
  } else if (itemId === 'piedra_runica') {
    const shard = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.22, 0.62, 6),
      new THREE.MeshStandardMaterial({ color: 0x60a5fa, emissive: 0x2563eb, emissiveIntensity: 1.1, roughness: 0.28, metalness: 0.45 }),
    );
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.02, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.22 }),
    );
    band.rotation.z = Math.PI * 0.22;
    g.add(shard, band);
  } else if (itemId === 'seta_bosque') {
    // Sculpted crimson forest mushroom cluster (1 mushroom = +1 heart when eaten!)
    const stemMat = new THREE.MeshStandardMaterial({ color: 0xf5ebd2, roughness: 0.85 });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.35,
      roughness: 0.42,
    });
    const gillMat = new THREE.MeshStandardMaterial({ color: 0xeadec0, roughness: 0.9, side: THREE.DoubleSide });
    const spotMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.55 });

    const makeMushroom = (sx: number, ox: number, oz: number, tilt: number) => {
      const m = new THREE.Group();
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * sx, 0.16 * sx, 0.42 * sx, 10), stemMat);
      stem.position.y = 0.21 * sx;
      stem.castShadow = true;
      const gills = new THREE.Mesh(new THREE.CircleGeometry(0.30 * sx, 12), gillMat);
      gills.rotation.x = Math.PI / 2;
      gills.position.y = 0.40 * sx;
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.34 * sx, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
        capMat,
      );
      cap.position.y = 0.36 * sx;
      cap.scale.set(1.06, 0.82, 1.06);
      cap.castShadow = true;
      m.add(stem, gills, cap);
      const spots: [number, number, number][] = [
        [0, 0.61 * sx, 0],
        [0.18 * sx, 0.53 * sx, 0.13 * sx],
        [-0.17 * sx, 0.52 * sx, 0.14 * sx],
        [0.06 * sx, 0.50 * sx, -0.21 * sx],
      ];
      for (const [px, py, pz] of spots) {
        const sp = new THREE.Mesh(new THREE.SphereGeometry(0.055 * sx, 7, 6), spotMat);
        sp.position.set(px, py, pz);
        sp.scale.set(1, 0.45, 1);
        m.add(sp);
      }
      m.position.set(ox, 0, oz);
      m.rotation.z = tilt;
      g.add(m);
    };
    makeMushroom(1.15, 0, 0, 0.05);
    makeMushroom(0.72, 0.30, 0.12, -0.18);
    makeMushroom(0.58, -0.26, -0.10, 0.16);
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.54, 18),
      new THREE.MeshBasicMaterial({ color: 0xfca5a5, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.04;
    g.add(halo);
  } else {
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.26, 0),
      new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 1.2, metalness: 0.72, roughness: 0.18 }),
    );
    gem.scale.set(0.85, 1.3, 0.85);
    const orbit = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.022, 6, 20),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.88, roughness: 0.2 }),
    );
    g.add(gem, orbit);
  }
  return g;
}

/** Weathered carved rune stele / obelisk with stepped plinth, bevel cap & subtle lantern glow */
export function buildInscriptionStele3D(stoneMat: THREE.Material, runeMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.36, 0.92), stoneMat);
  base.position.y = 0.18;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.26, 0.68), stoneMat);
  plinth.position.y = 0.49;
  g.add(plinth);

  const shaftShape = new THREE.Shape();
  shaftShape.moveTo(-0.56, 0);
  shaftShape.lineTo(0.56, 0);
  shaftShape.lineTo(0.46, 1.85);
  shaftShape.lineTo(0, 2.28);
  shaftShape.lineTo(-0.46, 1.85);
  shaftShape.closePath();
  const shaftGeo = new THREE.ExtrudeGeometry(shaftShape, {
    depth: 0.34,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  shaftGeo.translate(0, 0.6, -0.17);
  const shaft = new THREE.Mesh(shaftGeo, stoneMat);
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  g.add(shaft);

  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 1.32), runeMat);
  plaque.position.set(0, 1.52, 0.23);
  g.add(plaque);
  const plaqueBack = plaque.clone();
  plaqueBack.rotation.y = Math.PI;
  plaqueBack.position.z = -0.23;
  g.add(plaqueBack);

  const crown = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.14, 0),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc }),
  );
  crown.position.set(0, 3.05, 0);
  g.add(crown);
  return g;
}

/** Monumental carved stone archway portal with glowing arcane veil & stepped base */
export function buildStonePortal3D(
  stoneMat: THREE.Material,
  colorHex: string | number,
  withPointLight = false,
): THREE.Group {
  const g = new THREE.Group();
  const col = new THREE.Color(colorHex);

  const step = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 0.36, 12), stoneMat);
  step.position.y = 0.18;
  step.receiveShadow = true;
  g.add(step);

  for (const sx of [-2.25, 2.25]) {
    const pBase = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.6, 1.15), stoneMat);
    pBase.position.set(sx, 0.56, 0);
    g.add(pBase);
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.84, 3.8, 0.88), stoneMat);
    pil.position.set(sx, 2.65, 0);
    pil.castShadow = true;
    g.add(pil);
  }

  for (let i = 0; i < 9; i++) {
    const t = (i / 8 - 0.5) * 2;
    const vx = t * 2.25;
    const vy = 4.45 + (1 - Math.abs(t) ** 1.45) * 1.45;
    const voussoir = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.78, 0.96), stoneMat);
    voussoir.position.set(vx, vy, 0);
    voussoir.rotation.z = -t * 0.52;
    g.add(voussoir);
  }

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.92, 0.12, 10, 28),
    new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.45, roughness: 0.25 }),
  );
  ring.position.y = 2.45;
  g.add(ring);

  const veil = new THREE.Mesh(
    new THREE.CircleGeometry(1.86, 26),
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }),
  );
  veil.position.y = 2.45;
  g.add(veil);

  if (withPointLight) {
    const pl = new THREE.PointLight(col, 2.2, 12, 1.6);
    pl.position.set(0, 2.5, 0.6);
    g.add(pl);
  }
  return g;
}

/** Fluted stone altar pedestal with metallic prongs cradling a levitating crystal switch */
export function buildPuzzlePedestal3D(
  stoneMat: THREE.Material,
  orbMat: THREE.MeshStandardMaterial,
  already: boolean,
): { group: THREE.Group; orb: THREE.Mesh } {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.88, 0.28, 10), stoneMat);
  base.position.y = 0.14;
  g.add(base);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.48, 0.92, 8), stoneMat);
  col.position.y = 0.72;
  col.castShadow = true;
  g.add(col);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.4, 0.18, 8), stoneMat);
  rim.position.y = 1.24;
  g.add(rim);

  const metalMat = new THREE.MeshStandardMaterial({ color: already ? 0xfbbf24 : 0x64748b, metalness: 0.82, roughness: 0.28 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const prong = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.52, 5), metalMat);
    prong.position.set(Math.cos(a) * 0.38, 1.48, Math.sin(a) * 0.38);
    prong.rotation.z = Math.cos(a) * 0.28;
    prong.rotation.x = -Math.sin(a) * 0.28;
    g.add(prong);
  }

  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), orbMat);
  orb.scale.set(0.85, 1.25, 0.85);
  orb.position.y = 1.78;
  g.add(orb);
  return { group: g, orb };
}
