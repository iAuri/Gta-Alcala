import * as THREE from 'three';
import { createLabelSprite } from './threeShared.ts';
import { getTerrainHeight, to3DX, to3DZ } from './alcalaModels3D.ts';

function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  isColor = true,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d')!;
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeCarreraArchBannerTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(1024, 256, (ctx, w, h) => {
    // Deep carbon-navy metallic gradient backdrop
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#091224');
    bg.addColorStop(0.5, '#0F254A');
    bg.addColorStop(1, '#091224');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle carbon weave diagonal stripes
    ctx.strokeStyle = 'rgba(255,255,255,0.035)';
    ctx.lineWidth = 2;
    for (let i = -h; i < w + h; i += 14) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + h * 0.5, h);
      ctx.stroke();
    }

    // Left & right checkered racing strips
    const sq = 16;
    for (let r = 0; r < h / sq; r++) {
      for (let col = 0; col < 3; col++) {
        ctx.fillStyle = (r + col) % 2 === 0 ? '#F8FAFC' : '#0F172A';
        ctx.fillRect(col * sq, r * sq, sq, sq);
        ctx.fillRect(w - (col + 1) * sq, r * sq, sq, sq);
      }
    }

    // Top racing accent bar (red -> amber -> emerald)
    const bar = ctx.createLinearGradient(48, 0, w - 48, 0);
    bar.addColorStop(0, '#EF4444');
    bar.addColorStop(0.5, '#F59E0B');
    bar.addColorStop(1, '#10B981');
    ctx.fillStyle = bar;
    ctx.fillRect(48, 0, w - 96, 12);
    ctx.fillRect(48, h - 12, w - 96, 12);

    // Inner glowing border
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 4;
    ctx.strokeRect(56, 20, w - 112, h - 40);

    // Route pill badge
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(78, 44, 148, 54);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    ctx.strokeRect(78, 44, 148, 54);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('A-375', 152, 72);

    // Main Title
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.font = '900 66px system-ui, sans-serif';
    ctx.fillText('CARRERA ONLINE', 252, 76);

    // Divider line
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(78, 122, w - 156, 5);

    // Subtitle
    ctx.fillStyle = '#6EE7B7';
    ctx.textAlign = 'center';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillText('SOLO & MULTIJUGADOR · HASTA 4 JUGADORES · +200 KM/H', w / 2, 166);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText('ENTRADA OFICIAL · SOLO COCHE PROPIO', w / 2, 206);
  });
}

function makeCheckeredFlagTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(128, 96, (ctx, w, h) => {
    const s = 16;
    for (let y = 0; y < h / s; y++) {
      for (let x = 0; x < w / s; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#F8FAFC' : '#0B0F17';
        ctx.fillRect(x * s, y * s, s, s);
      }
    }
  });
}

function makeCarbonNormalTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#8080ff';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 8) {
        for (let x = 0; x < w; x += 8) {
          const alt = ((x + y) / 8) % 2 === 0;
          ctx.fillStyle = alt ? '#9696ff' : '#6c6cff';
          ctx.fillRect(x, y, 4, 8);
          ctx.fillStyle = alt ? '#6e72ff' : '#9490ff';
          ctx.fillRect(x + 4, y, 4, 8);
        }
      }
    },
    false,
  );
}

function makeConcretePBR(): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const map = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#b4b7bc';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 4200; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const v = 148 + Math.floor(Math.random() * 58);
      ctx.fillStyle = `rgb(${v},${v},${v + 2})`;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.strokeStyle = 'rgba(60,65,72,0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w, h * 0.5);
    ctx.moveTo(w * 0.5, 0);
    ctx.lineTo(w * 0.5, h);
    ctx.stroke();
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const roughnessMap = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#d4d4d4';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 2500; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const v = 175 + Math.floor(Math.random() * 68);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 3, 3);
      }
    },
    false,
  );
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  return { map, roughnessMap };
}

function makeStartStripTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#141923';
    ctx.fillRect(0, 0, w, h);
    const cols = 16;
    const rows = 4;
    const cw = w / cols;
    const ch = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#111827';
        ctx.fillRect(c * cw, r * ch, cw, ch);
      }
    }
  });
}

export interface CarreraOnlineEntranceHandle {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  animate: (elapsed: number, nightFactor: number) => void;
}

/**
 * Builds a hyperrealistic PBR "CARRERA ONLINE" race start entrance arch directly
 * over the upper highway roundabout at world coordinates (-85, 778) without
 * obstructing the existing highway ramp or undersea tunnel.
 */
export function createCarreraOnlineEntranceGroup(
  spot: { x: number; y: number },
  landmarkData: Record<string, unknown>,
  isSoftwareGl: boolean,
): CarreraOnlineEntranceHandle {
  const group = new THREE.Group();
  const baseX = to3DX(spot.x);
  const baseZ = to3DZ(spot.y);
  const baseY = getTerrainHeight(spot.x, spot.y) + 0.14;
  group.position.set(baseX, baseY, baseZ);

  const concreteTex = makeConcretePBR();
  const carbonNorm = makeCarbonNormalTexture();
  carbonNorm.wrapS = carbonNorm.wrapT = THREE.RepeatWrapping;
  carbonNorm.repeat.set(3, 6);
  const bannerTex = makeCarreraArchBannerTexture();
  const flagTex = makeCheckeredFlagTexture();
  const stripTex = makeStartStripTexture();

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xd0d5dc,
    map: concreteTex.map,
    roughnessMap: concreteTex.roughnessMap,
    roughness: 0.86,
    metalness: 0.06,
  });
  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: 0x161b24,
    normalMap: carbonNorm,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.28,
    metalness: 0.72,
    clearcoat: isSoftwareGl ? 0 : 0.9,
    clearcoatRoughness: 0.14,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xb0bcc9,
    metalness: 0.9,
    roughness: 0.22,
  });
  const raceRedMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.34,
    metalness: 0.3,
  });
  const raceWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.38,
    metalness: 0.1,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x12151a,
    roughness: 0.94,
    metalness: 0.04,
  });
  const bannerMat = new THREE.MeshStandardMaterial({
    map: bannerTex,
    emissiveMap: bannerTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.35,
    roughness: 0.28,
    metalness: 0.18,
  });

  // 1) FIA red/white curved apex kerbs wrapping the roundabout perimeter (open on east road mouth!)
  const kerbCount = 18;
  const kerbR = 2.66;
  const kerbGeo = new THREE.BoxGeometry(0.46, 0.14, 0.28);
  for (let i = 0; i < kerbCount; i++) {
    const ang = 0.58 + (i / (kerbCount - 1)) * (Math.PI * 2 - 1.16);
    const kerb = new THREE.Mesh(kerbGeo, i % 2 === 0 ? raceRedMat : raceWhiteMat);
    kerb.position.set(Math.cos(ang) * kerbR, 0.07, Math.sin(ang) * kerbR);
    kerb.rotation.y = -ang + Math.PI / 2;
    kerb.receiveShadow = true;
    group.add(kerb);
  }

  // 2) Flush checkered start/finish strip at the east mouth joining the main road
  const startStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 3.0),
    new THREE.MeshStandardMaterial({
      map: stripTex,
      roughness: 0.65,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }),
  );
  startStrip.rotation.x = -Math.PI / 2;
  startStrip.rotation.z = Math.PI / 2;
  startStrip.position.set(2.35, 0.055, 0);
  startStrip.receiveShadow = true;
  group.add(startStrip);

  // Subtle painted starting grid boxes (4 slots) ahead on the east approach road
  const slotBorderMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  for (const [gx, gz] of [
    [3.8, -0.78],
    [3.8, 0.78],
    [5.6, -0.78],
    [5.6, 0.78],
  ]) {
    const gFront = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.72), slotBorderMat);
    gFront.rotation.x = -Math.PI / 2;
    gFront.position.set(gx - 0.36, 0.058, gz);
    const gSideL = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.07), slotBorderMat);
    gSideL.rotation.x = -Math.PI / 2;
    gSideL.position.set(gx - 0.14, 0.058, gz - 0.34);
    const gSideR = gSideL.clone();
    gSideR.position.z = gz + 0.34;
    group.add(gFront, gSideL, gSideR);
  }

  // 3) Monumental Sculpted PBR Gantry Arch spanning the roundabout cleanly (zero blocking of road!)
  const archX = 1.65;
  const pylonZ = 3.25;
  const archH = 4.65;

  for (const side of [-1, 1]) {
    // Heavy chamfered concrete pedestal plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.52, 1.05), concreteMat);
    plinth.position.set(archX, 0.24, side * pylonZ);
    plinth.castShadow = !isSoftwareGl;
    plinth.receiveShadow = true;
    group.add(plinth);

    // Tall brushed carbon-steel main tower leg (slight inward race-arch lean)
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.62, archH, 0.56), carbonMat);
    leg.position.set(archX, 0.45 + archH * 0.5, side * (pylonZ - 0.18));
    leg.rotation.x = side * 0.08;
    leg.castShadow = !isSoftwareGl;
    leg.receiveShadow = true;
    group.add(leg);

    // Glowing vertical racing accent strip on inner/outer face
    const accent = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, archH - 0.3, 0.6),
      new THREE.MeshBasicMaterial({ color: side < 0 ? 0xef4444 : 0x10b981 }),
    );
    accent.position.set(archX + 0.28, 0.45 + archH * 0.5, side * (pylonZ - 0.18));
    accent.rotation.x = side * 0.08;
    group.add(accent);

    // Angled tubular steel truss struts
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.2, 8), steelMat);
    strut.position.set(archX - 0.45, 3.6, side * (pylonZ - 0.38));
    strut.rotation.x = side * 0.55;
    strut.castShadow = !isSoftwareGl;
    group.add(strut);

    // Protective tire barrier stack OUTSIDE the roundabout driving surface
    const tireGeo = new THREE.TorusGeometry(0.28, 0.14, 10, 16);
    tireGeo.rotateX(Math.PI / 2);
    for (let stack = 0; stack < 3; stack++) {
      for (const offset of [-0.62, 0, 0.62]) {
        const tire = new THREE.Mesh(
          tireGeo,
          stack === 1 && offset === 0 ? raceRedMat : rubberMat,
        );
        tire.position.set(archX - 0.2 + offset, 0.14 + stack * 0.24, side * (pylonZ + 0.85));
        tire.castShadow = !isSoftwareGl;
        group.add(tire);
      }
    }

    // Floodlight mast on outer shoulder with glowing lamp head
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 5.4, 8), steelMat);
    mast.position.set(archX + 1.05, 2.7, side * (pylonZ + 0.6));
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, 0.36), carbonMat);
    head.position.set(archX + 1.05, 5.42, side * (pylonZ + 0.42));
    head.rotation.x = side * 0.55;
    const bulb = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.24),
      new THREE.MeshBasicMaterial({ color: 0xfff3d0, side: THREE.DoubleSide }),
    );
    bulb.position.set(archX + 1.05, 5.33, side * (pylonZ + 0.35));
    bulb.rotation.x = Math.PI / 2 + side * 0.55;
    group.add(mast, head, bulb);
  }

  // Upper horizontal steel gantry bridge & double-sided backlit banner
  const bridgeLen = pylonZ * 2 + 0.4;
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.65, bridgeLen), carbonMat);
  bridge.position.set(archX, archH + 0.38, 0);
  bridge.castShadow = !isSoftwareGl;
  group.add(bridge);

  const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.14, bridgeLen + 0.2), steelMat);
  railTop.position.set(archX, archH + 1.24, 0);
  const railBot = railTop.clone();
  railBot.position.y = archH - 0.48;
  group.add(railTop, railBot);

  const bannerGeo = new THREE.PlaneGeometry(bridgeLen - 0.35, 1.52);
  const bannerEast = new THREE.Mesh(bannerGeo, bannerMat);
  bannerEast.position.set(archX + 0.4, archH + 0.38, 0);
  bannerEast.rotation.y = Math.PI / 2;
  const bannerWest = bannerEast.clone();
  bannerWest.position.x = archX - 0.4;
  bannerWest.rotation.y = -Math.PI / 2;
  group.add(bannerEast, bannerWest);

  // 4) 5 realistic F1-style LED starting lights hanging below the bridge facing approaching cars
  const lightBox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 3.15), carbonMat);
  lightBox.position.set(archX + 0.42, archH - 0.85, 0);
  group.add(lightBox);
  const ledMats: THREE.MeshBasicMaterial[] = [];
  const ledGeo = new THREE.CircleGeometry(0.125, 14);
  for (let i = 0; i < 5; i++) {
    const lz = (i - 2) * 0.56;
    const mat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const led = new THREE.Mesh(ledGeo, mat);
    led.position.set(archX + 0.61, archH - 0.85, lz);
    led.rotation.y = Math.PI / 2;
    group.add(led);
    ledMats.push(mat);
  }

  // 5) Fluttering checkered racing flags atop both arch pylons
  const flagMeshes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const fPole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 2.2, 8), steelMat);
    fPole.position.set(archX, archH + 2.25, side * (pylonZ - 0.5));
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 0.72, 6, 1),
      new THREE.MeshStandardMaterial({
        map: flagTex,
        side: THREE.DoubleSide,
        roughness: 0.72,
      }),
    );
    flag.position.set(archX - 0.56, archH + 2.86, side * (pylonZ - 0.5));
    group.add(fPole, flag);
    flagMeshes.push(flag);
  }

  // 6) Pulsing emerald race entry ring flush on the roundabout center
  const pulseRingMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -5,
  });
  const pulseRing = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.56, 36), pulseRingMat);
  pulseRing.rotation.x = -Math.PI / 2;
  pulseRing.position.set(0, 0.07, 0);
  group.add(pulseRing);

  // Floating Crisp Map Label
  const label = createLabelSprite('Carrera Online · A-375', {
    bg: 'rgba(9, 18, 36, 0.94)',
    border: '#10B981',
    color: '#FFFFFF',
    scale: 0.028,
  });
  label.position.set(archX, archH + 2.85, 0);
  group.add(label);

  // Generous clickable hit proxy covering the roundabout & entrance arch
  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(8.5, 6.2, 8.2),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.set(0.8, 3.0, 0);
  hitProxy.layers.set(1);
  hitProxy.userData = { kind: 'landmark', landmark: landmarkData };
  group.add(hitProxy);

  const animate = (elapsed: number, nightFactor: number) => {
    // Cycle 5-LED race launch tree smoothly (red build-up -> all green GO!)
    const cycle = elapsed % 4.4;
    for (let i = 0; i < 5; i++) {
      if (cycle < 3.0) {
        const lit = cycle > i * 0.55;
        ledMats[i].color.setHex(lit ? 0xff2b2b : 0x3b1216);
      } else {
        ledMats[i].color.setHex(0x10f981);
      }
    }

    // Subtle pulsing emerald entry ring on the roundabout
    const p = 0.5 + 0.5 * Math.sin(elapsed * 2.8);
    pulseRingMat.opacity = 0.28 + p * 0.42;
    const sc = 0.96 + p * 0.14;
    pulseRing.scale.set(sc, sc, 1);

    // Gentle wind wave on both checkered flags
    for (let f = 0; f < flagMeshes.length; f++) {
      flagMeshes[f].rotation.y = Math.sin(elapsed * 3.1 + f * 1.4) * 0.24;
    }

    // Brighten backlit banner at dusk/night
    bannerMat.emissiveIntensity = 0.28 + nightFactor * 0.95;
  };

  return { group, hitProxy, animate };
}
