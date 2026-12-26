import * as THREE from 'three';
import type { SupermarketProductDef } from '../shared/supermarket.ts';

export interface SupermarketSceneRefs {
  beltTexture: THREE.CanvasTexture;
  scannerLight: THREE.PointLight;
  scannerBeam: THREE.Mesh;
  easBeacons: THREE.MeshStandardMaterial[];
  posCanvas: HTMLCanvasElement;
  posCtx: CanvasRenderingContext2D;
  posTexture: THREE.CanvasTexture;
  doorLeft: THREE.Group;
  doorRight: THREE.Group;
  bagMesh: THREE.Group;
  disposables: { dispose: () => void }[];
}

function makeCanvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  opts?: { repeat?: [number, number]; srgb?: boolean; anisotropy?: number },
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = opts?.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (opts?.repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  }
  if (opts?.anisotropy) {
    tex.anisotropy = opts.anisotropy;
  }
  tex.needsUpdate = true;
  return tex;
}

function makeSignTexture(
  title: string,
  subtitle: string,
  bgColor: string,
  accentColor: string,
  textColor = '#ffffff',
  anisotropy = 4,
): THREE.CanvasTexture {
  return makeCanvasTexture(
    512,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = accentColor;
      ctx.fillRect(0, h - 14, w, 14);
      ctx.fillStyle = textColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 42px system-ui, -apple-system, sans-serif';
      ctx.fillText(title, w / 2, subtitle ? h * 0.41 : h * 0.48);
      if (subtitle) {
        ctx.font = '600 22px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.fillText(subtitle, w / 2, h * 0.72);
      }
    },
    { anisotropy },
  );
}

function createGroceryPackageTexture(base: string, accent: string, stripe = true, aniso = 4): THREE.CanvasTexture {
  return makeCanvasTexture(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);
      if (stripe) {
        ctx.fillStyle = accent;
        ctx.fillRect(0, 14, w, 30);
        ctx.fillRect(0, h - 22, w, 14);
      } else {
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, 34, 0, Math.PI * 2);
        ctx.fill();
      }
      // Fake clean brand bar + nutrition block
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.fillRect(16, 56, w - 32, 22);
      ctx.fillStyle = 'rgba(15,23,42,0.55)';
      ctx.fillRect(22, 63, w - 44, 8);
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.fillRect(20, 88, 34, 10);
      ctx.fillRect(72, 88, 36, 10);
    },
    { anisotropy: aniso },
  );
}

/** Update live cashier POS touchscreen texture on the 3D counter. */
export function updatePosScreen(
  refs: SupermarketSceneRefs,
  info: {
    status: string;
    scannedCount: number;
    totalItems: number;
    totalGzc: number;
    wave: number;
    alert?: boolean;
  },
) {
  const { posCtx: ctx, posCanvas: canvas, posTexture } = refs;
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = info.alert ? '#7f1d1d' : '#0f172a';
  ctx.fillRect(0, 0, w, h);

  // Header strip
  ctx.fillStyle = info.alert ? '#dc2626' : '#00754a';
  ctx.fillRect(0, 0, w, 46);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(info.alert ? '¡ALERTA SEGURIDAD!' : 'MERCADONA · CAJA 1', 16, 23);

  ctx.textAlign = 'right';
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillStyle = '#fde68a';
  ctx.fillText(`RITMO ${info.wave}`, w - 16, 23);

  // Status
  ctx.textAlign = 'left';
  ctx.fillStyle = info.alert ? '#fecaca' : '#cbd5e1';
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText(info.status, 18, 76);

  // Progress bar
  const barX = 18;
  const barY = 98;
  const barW = w - 36;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(barX, barY, barW, 20);
  const pct = info.totalItems > 0 ? Math.min(1, info.scannedCount / info.totalItems) : 0;
  ctx.fillStyle = info.alert ? '#f87171' : '#22c55e';
  ctx.fillRect(barX, barY, barW * pct, 20);

  // Item count + Total
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 22px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`ART: ${info.scannedCount}/${info.totalItems}`, 18, 152);

  ctx.fillStyle = '#4ade80';
  ctx.font = '900 34px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`${info.totalGzc} GZC`, w - 18, 152);

  posTexture.needsUpdate = true;
}

/** Build a composite realistic 3D product mesh for shelves, customer hands & conveyor belt. */
export function createProductMesh3D(product: SupermarketProductDef, maxAnisotropy = 4): THREE.Group {
  const group = new THREE.Group();
  const baseColor = new THREE.Color(product.color);
  const accentColor = new THREE.Color(product.accentColor);

  if (product.shape === 'bottle') {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.125, 0.44, 14),
      new THREE.MeshPhysicalMaterial({
        color: baseColor,
        roughness: 0.18,
        metalness: 0.05,
        clearcoat: 0.9,
      }),
    );
    body.position.y = 0.22;
    body.castShadow = true;
    const shoulder = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.11, 0.11, 14),
      body.material,
    );
    shoulder.position.y = 0.49;
    const label = new THREE.Mesh(
      new THREE.CylinderGeometry(0.118, 0.122, 0.19, 14),
      new THREE.MeshStandardMaterial({
        map: createGroceryPackageTexture(product.color, product.accentColor, true, maxAnisotropy),
        roughness: 0.55,
      }),
    );
    label.position.y = 0.22;
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.052, 0.06, 12),
      new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.35 }),
    );
    cap.position.y = 0.57;
    group.add(body, shoulder, label, cap);
  } else if (product.shape === 'carton') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.46, 0.18),
      new THREE.MeshStandardMaterial({
        map: createGroceryPackageTexture(product.color, product.accentColor, true, maxAnisotropy),
        roughness: 0.55,
      }),
    );
    box.position.y = 0.23;
    box.castShadow = true;
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.07, 0.12),
      new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.5 }),
    );
    top.position.y = 0.49;
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.04, 10),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 }),
    );
    cap.position.set(0.05, 0.53, 0.02);
    group.add(box, top, cap);
  } else if (product.shape === 'box') {
    const tex = createGroceryPackageTexture(product.color, product.accentColor, true, maxAnisotropy);
    const main = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.44, 0.16),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62 }),
    );
    main.position.y = 0.22;
    main.castShadow = true;
    const rim = new THREE.Mesh(
      new THREE.BoxGeometry(0.325, 0.035, 0.165),
      new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.42 }),
    );
    rim.position.y = 0.43;
    group.add(main, rim);
  } else if (product.shape === 'bag') {
    const tex = createGroceryPackageTexture(product.color, product.accentColor, false, maxAnisotropy);
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.34, 0.14),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.32, metalness: 0.08 }),
    );
    body.position.y = 0.18;
    body.scale.set(1, 1.05, 0.92);
    body.castShadow = true;
    const crimpTop = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.045, 0.04),
      new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.3 }),
    );
    crimpTop.position.y = 0.37;
    group.add(body, crimpTop);
  } else if (product.shape === 'loaf') {
    const crust = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.11, 0.38, 6, 12),
      new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.85 }),
    );
    crust.rotation.z = Math.PI / 2;
    crust.position.y = 0.12;
    crust.castShadow = true;
    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.116, 0.116, 0.18, 12),
      new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.78 }),
    );
    sleeve.rotation.z = Math.PI / 2;
    sleeve.position.y = 0.12;
    group.add(crust, sleeve);
  } else if (product.shape === 'produce') {
    const tray = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.08, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.82 }),
    );
    tray.position.y = 0.04;
    tray.castShadow = true;
    group.add(tray);
    const fruitMat = new THREE.MeshPhysicalMaterial({
      color: baseColor,
      roughness: 0.38,
      clearcoat: 0.35,
    });
    const positions = [
      [-0.09, 0.14, -0.05],
      [0.08, 0.14, -0.04],
      [-0.04, 0.14, 0.07],
      [0.1, 0.14, 0.06],
      [0.0, 0.24, 0.0],
    ];
    for (const [fx, fy, fz] of positions) {
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 10), fruitMat);
      fruit.position.set(fx, fy, fz);
      fruit.castShadow = true;
      group.add(fruit);
    }
  } else {
    // Round produce (apples, tomatoes, lettuce, cheese wheel)
    const isCheese = product.slug === 'queso-curado';
    if (isCheese) {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 0.14, 18),
        new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.55 }),
      );
      wheel.position.y = 0.07;
      wheel.castShadow = true;
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.184, 0.184, 0.045, 18),
        new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.45 }),
      );
      band.position.y = 0.07;
      group.add(wheel, band);
    } else {
      const mat = new THREE.MeshPhysicalMaterial({
        color: baseColor,
        roughness: product.slug.includes('lechuga') ? 0.85 : 0.34,
        clearcoat: product.slug.includes('lechuga') ? 0.0 : 0.45,
      });
      const main = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), mat);
      main.position.y = 0.145;
      main.scale.set(1.04, 0.94, 1.04);
      main.castShadow = true;
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.02, 0.07, 6),
        new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.8 }),
      );
      stem.position.y = 0.29;
      group.add(main, stem);
    }
  }

  return group;
}

/**
 * Builds the entire realistic 3D Mercadona interior scene around the cashier POV:
 * - Cashier stands behind the counter at z ≈ +3.6 looking north (-Z).
 * - Checkout belt lies right in front of the player (x: -1.4..1.4, z: 2.15).
 * - Produce stands sit left-front (-6.8..-3.4, z: -2.2..-6.5).
 * - Processed food gondolas fill center-back (-1.5..4.0, z: -3.6..-9.8).
 * - Dairy & chilled cabinets line the back wall (z: -11.4).
 * - Bakery rack stands mid-right (x: 6.2..9.4, z: -4.2..-7.8).
 * - Glass sliding exit door + EAS antitheft arches sit on the right wall (x: 8.6, z: 1.8).
 */
export function buildSupermarketInterior3D(
  scene: THREE.Scene,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): SupermarketSceneRefs {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  // --- Shared procedural PBR textures ---
  const floorColorTex = track(
    makeCanvasTexture(
      512,
      512,
      (ctx, w, h) => {
        ctx.fillStyle = '#e7e5df';
        ctx.fillRect(0, 0, w, h);
        // 4x4 terrazzo ceramic tiles
        const step = w / 4;
        for (let y = 0; y < 4; y++) {
          for (let x = 0; x < 4; x++) {
            const shade = (x + y) % 2 === 0 ? '#ebe9e3' : '#e2dfd8';
            ctx.fillStyle = shade;
            ctx.fillRect(x * step + 2, y * step + 2, step - 4, step - 4);
            // Subtle stone flecks
            for (let i = 0; i < 36; i++) {
              const rx = x * step + 6 + ((i * 73 + x * 19 + y * 41) % (step - 12));
              const ry = y * step + 6 + ((i * 37 + y * 53 + x * 29) % (step - 12));
              ctx.fillStyle = i % 3 === 0 ? 'rgba(120,113,108,0.2)' : 'rgba(255,255,255,0.45)';
              ctx.fillRect(rx, ry, 2.5, 2.5);
            }
          }
        }
        // Subtle grout lines
        ctx.strokeStyle = '#c6c2b8';
        ctx.lineWidth = 3;
        for (let i = 0; i <= 4; i++) {
          ctx.beginPath();
          ctx.moveTo(i * step, 0);
          ctx.lineTo(i * step, h);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, i * step);
          ctx.lineTo(w, i * step);
          ctx.stroke();
        }
      },
      { repeat: [7, 6], anisotropy: maxAnisotropy },
    ),
  );

  const beltTexture = track(
    makeCanvasTexture(
      256,
      128,
      (ctx, w, h) => {
        ctx.fillStyle = '#181c22';
        ctx.fillRect(0, 0, w, h);
        for (let x = 0; x < w; x += 32) {
          ctx.fillStyle = '#262d36';
          ctx.fillRect(x, 0, 8, h);
          ctx.fillStyle = '#101318';
          ctx.fillRect(x + 8, 0, 2, h);
        }
        // Subtle edge wear lines
        ctx.fillStyle = '#334155';
        ctx.fillRect(0, 6, w, 4);
        ctx.fillRect(0, h - 10, w, 4);
      },
      { repeat: [3.2, 1], anisotropy: maxAnisotropy },
    ),
  );

  const wallColorTex = track(
    makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = '#f5f2ea';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#ece7dc';
        for (let x = 0; x < w; x += 64) {
          ctx.fillRect(x, 0, 2, h);
        }
      },
      { repeat: [6, 1], anisotropy: maxAnisotropy },
    ),
  );

  // Materials
  const floorMat = track(
    new THREE.MeshPhysicalMaterial({
      map: floorColorTex,
      roughness: 0.24,
      metalness: 0.04,
      clearcoat: 0.45,
      clearcoatRoughness: 0.22,
    }),
  );
  const wallMat = track(
    new THREE.MeshStandardMaterial({
      map: wallColorTex,
      roughness: 0.85,
      metalness: 0.0,
    }),
  );
  const mercGreenMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x00754a,
      roughness: 0.38,
      metalness: 0.1,
    }),
  );
  const mercOrangeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xea580c,
      roughness: 0.42,
      metalness: 0.05,
    }),
  );
  const darkMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x222933,
      roughness: 0.34,
      metalness: 0.78,
    }),
  );
  const steelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.22,
      metalness: 0.86,
    }),
  );
  const woodMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x9a6b3f,
      roughness: 0.74,
      metalness: 0.0,
    }),
  );
  const ceilingMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe2e4e6,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );

  // --- Shell: Floor, Ceiling, Back & Side Walls ---
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(26, 20), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -3.2);
  floor.receiveShadow = true;
  scene.add(floor);

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(26, 20), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, 6.2, -3.2);
  scene.add(ceiling);

  // Back wall (-Z)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(26, 6.2, 0.4), wallMat);
  backWall.position.set(0, 3.1, -12.8);
  backWall.receiveShadow = true;
  scene.add(backWall);

  // Iconic green top frieze band on back wall
  const backFrieze = new THREE.Mesh(new THREE.BoxGeometry(26, 0.92, 0.46), mercGreenMat);
  backFrieze.position.set(0, 5.1, -12.75);
  scene.add(backFrieze);
  const backStripe = new THREE.Mesh(new THREE.BoxGeometry(26, 0.14, 0.48), mercOrangeMat);
  backStripe.position.set(0, 4.58, -12.73);
  scene.add(backStripe);

  // Left wall
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.2, 20), wallMat);
  leftWall.position.set(-12.8, 3.1, -3.2);
  leftWall.receiveShadow = true;
  scene.add(leftWall);
  const leftFrieze = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.88, 20), mercGreenMat);
  leftFrieze.position.set(-12.75, 5.1, -3.2);
  scene.add(leftFrieze);

  // Right wall with front-right glazed exit opening
  const rightWallBack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.2, 13.6), wallMat);
  rightWallBack.position.set(12.2, 3.1, -6.2);
  scene.add(rightWallBack);
  const rightHeader = new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.8, 6.8), mercGreenMat);
  rightHeader.position.set(12.18, 5.3, 3.5);
  scene.add(rightHeader);

  // Sunny exterior vista behind the glass exit door
  const outdoorGround = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 18),
    new THREE.MeshStandardMaterial({ color: 0x6b8f5e, roughness: 0.95 }),
  );
  outdoorGround.rotation.x = -Math.PI / 2;
  outdoorGround.position.set(19, -0.05, 1.8);
  scene.add(outdoorGround);

  const asphalt = new THREE.Mesh(
    new THREE.PlaneGeometry(9, 14),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.82 }),
  );
  asphalt.rotation.x = -Math.PI / 2;
  asphalt.position.set(16.6, 0.01, 2.0);
  scene.add(asphalt);

  // --- Ceiling LED Light Panels ---
  const ledPanelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xf8fafc,
      emissiveIntensity: 1.55,
      roughness: 0.2,
    }),
  );
  const ledRows = [-9.8, -5.8, -1.8, 2.1];
  const ledCols = [-7.5, -2.5, 2.5, 7.5];
  for (const lz of ledRows) {
    for (const lx of ledCols) {
      const fixture = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.09, 0.55), ledPanelMat);
      fixture.position.set(lx, 6.08, lz);
      scene.add(fixture);
    }
  }

  // --- Wall Signage & Hanging Aisle Signs ---
  const addWallSign = (title: string, subtitle: string, bg: string, acc: string, x: number, y: number, z: number, ry = 0, w = 4.6, h = 1.15) => {
    const tex = track(makeSignTexture(title, subtitle, bg, acc, '#ffffff', maxAnisotropy));
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42 }),
    );
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    scene.add(mesh);
  };
  addWallSign('MERCADONA', 'SUPERMERCADO DE ALCALÁ', '#00754a', '#f97316', 0, 5.1, -12.48, 0, 6.6, 1.35);
  addWallSign('FRUTAS Y VERDURAS', 'HUERTA FRESCA', '#15803d', '#facc15', -7.2, 4.35, -12.48, 0, 4.1, 0.96);
  addWallSign('LÁCTEOS Y FRÍO', 'REFRIGERADOS', '#0369a1', '#38bdf8', 7.2, 4.35, -12.48, 0, 4.1, 0.96);
  addWallSign('SALIDA / EXIT', 'GRACIAS POR SU VISITA', '#b91c1c', '#fbbf24', 11.88, 4.2, 2.3, -Math.PI / 2, 3.6, 0.86);

  // Hanging overhead aisle signs
  const addHangingSign = (title: string, bg: string, acc: string, x: number, z: number, ry = 0) => {
    const signGroup = new THREE.Group();
    const tex = track(makeSignTexture(title, '', bg, acc, '#ffffff', maxAnisotropy));
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.56, 0.08),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.38 }),
    );
    const wireL = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.75, 6), steelMat);
    wireL.position.set(-0.95, 1.15, 0);
    const wireR = wireL.clone();
    wireR.position.x = 0.95;
    signGroup.add(board, wireL, wireR);
    signGroup.position.set(x, 4.1, z);
    signGroup.rotation.y = ry;
    scene.add(signGroup);
  };
  addHangingSign('FRUTAS · VERDURAS', '#15803d', '#facc15', -6.8, -4.4);
  addHangingSign('COMIDA PROCESADA', '#c2410c', '#fde047', -1.2, -5.0);
  addHangingSign('ACEITE · PASTA', '#00754a', '#fb923c', 3.0, -5.0);
  addHangingSign('PANADERÍA', '#92400e', '#fcd34d', 8.0, -5.0);

  // --- 1. PRODUCE SECTION (FRUTERÍA & VERDULERÍA — Left Side) ---
  const buildProduceTable = (x: number, z: number, fruitColors: number[]) => {
    const table = new THREE.Group();
    table.position.set(x, 0, z);

    const base = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.88, 1.75), woodMat);
    base.position.y = 0.44;
    base.castShadow = true;
    base.receiveShadow = true;
    table.add(base);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(3.42, 0.12, 1.86), mercGreenMat);
    trim.position.y = 0.92;
    table.add(trim);

    // 2 rows x 3 crates filled with colorful fruits/vegetables
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.72 });
    const rows = [-0.42, 0.42];
    const cols = [-1.05, 0, 1.05];
    let idx = 0;
    for (const rz of rows) {
      for (const cx of cols) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, 0.7), crateMat);
        crate.position.set(cx, 1.06 + (rz < 0 ? 0.16 : 0.0), rz);
        crate.rotation.x = rz < 0 ? 0.22 : 0.12;
        crate.castShadow = true;
        table.add(crate);

        const fruitMat = new THREE.MeshPhysicalMaterial({
          color: fruitColors[idx % fruitColors.length],
          roughness: 0.36,
          clearcoat: 0.3,
        });
        for (let fi = 0; fi < 10; fi++) {
          const item = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), fruitMat);
          const ox = -0.3 + (fi % 5) * 0.15;
          const oz = Math.floor(fi / 5) * 0.22 - 0.11;
          item.position.set(cx + ox, 1.19 + (rz < 0 ? 0.16 : 0) + (fi % 2) * 0.04, rz + oz);
          item.castShadow = !isSoftwareGl;
          table.add(item);
        }
        idx++;
      }
    }

    // Small chalkboard price posts
    const postMat = darkMetalMat;
    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.75, 8), postMat);
    postL.position.set(-1.35, 1.32, -0.78);
    const card = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.32, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 }),
    );
    card.position.set(-1.35, 1.72, -0.78);
    table.add(postL, card);

    scene.add(table);
  };

  // Produce tables positioned cleanly left of the main sightline
  buildProduceTable(-7.8, -3.2, [0xf97316, 0xdc2626, 0xfacc15, 0x4ade80, 0xef4444, 0x65a30d]);
  buildProduceTable(-7.8, -6.9, [0x7e22ce, 0x16a34a, 0xeab308, 0xfb923c, 0xef4444, 0x22c55e]);

  // --- 2. CENTRAL PROCESSED FOOD GONDOLA AISLES ---
  const buildGondolaAisle = (x: number, z: number, length: number, palette: string[]) => {
    const aisle = new THREE.Group();
    aisle.position.set(x, 0, z);

    // Central spine board
    const spine = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 2.35, length),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.52 }),
    );
    spine.position.y = 1.18;
    spine.castShadow = true;
    spine.receiveShadow = true;
    aisle.add(spine);

    // Kickplate base
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.16, length + 0.06), darkMetalMat);
    base.position.y = 0.08;
    aisle.add(base);

    // Front endcap sign stripe
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.35, 0.08), mercGreenMat);
    cap.position.set(0, 1.18, length / 2 + 0.04);
    aisle.add(cap);
    const capAccent = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.24, 0.1), mercOrangeMat);
    capAccent.position.set(0, 2.26, length / 2 + 0.05);
    aisle.add(capAccent);

    // 4 shelf tiers on each side stocked with colorful procedural product cartons
    const shelfHeights = [0.22, 0.78, 1.34, 1.9];
    const packGeos = [
      new THREE.BoxGeometry(0.28, 0.36, 0.24),
      new THREE.BoxGeometry(0.24, 0.42, 0.3),
      new THREE.CylinderGeometry(0.11, 0.11, 0.36, 10),
    ];
    const packMats = palette.map((hex, i) =>
      track(
        new THREE.MeshStandardMaterial({
          map: createGroceryPackageTexture(hex, palette[(i + 2) % palette.length], i % 2 === 0, maxAnisotropy),
          roughness: 0.48,
        }),
      ),
    );
    const priceStripMat = track(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 }));

    for (let si = 0; si < shelfHeights.length; si++) {
      const sy = shelfHeights[si];
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.05, length), steelMat);
      shelf.position.y = sy;
      shelf.receiveShadow = true;
      aisle.add(shelf);

      const stripL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.045, length), priceStripMat);
      stripL.position.set(-0.58, sy, 0);
      const stripR = stripL.clone();
      stripR.position.x = 0.58;
      aisle.add(stripL, stripR);

      // Stock colorful boxes on both sides
      const count = Math.floor(length / 0.42);
      for (let i = 0; i < count; i++) {
        const pz = -length / 2 + 0.28 + i * 0.42;
        const mat = packMats[(i + si * 3) % packMats.length];
        const geo = packGeos[(i + si) % packGeos.length];
        for (const side of [-1, 1]) {
          const item = new THREE.Mesh(geo, mat);
          item.position.set(side * 0.34, sy + 0.21, pz);
          aisle.add(item);
        }
      }
    }

    scene.add(aisle);
  };

  buildGondolaAisle(-2.0, -5.6, 5.4, ['#f59e0b', '#dc2626', '#1d4ed8', '#eab308', '#84cc16', '#f97316']);
  buildGondolaAisle(2.6, -5.6, 5.4, ['#0284c7', '#b91c1c', '#65a30d', '#f8fafc', '#ea580c', '#7c3aed']);

  // --- 3. BACK WALL REFRIGERATED DAIRY / CHILLER CABINETS ---
  const cooler = new THREE.Group();
  cooler.position.set(0, 0, -11.7);
  const coolerFrame = new THREE.Mesh(new THREE.BoxGeometry(19.6, 3.1, 1.2), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.65 }));
  coolerFrame.position.y = 1.55;
  cooler.add(coolerFrame);

  const coolerGlowBack = new THREE.Mesh(
    new THREE.PlaneGeometry(18.6, 2.55),
    new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      emissive: 0xbae6fd,
      emissiveIntensity: 0.72,
      roughness: 0.35,
    }),
  );
  coolerGlowBack.position.set(0, 1.58, 0.52);
  cooler.add(coolerGlowBack);

  const dairyColors = [0xf8fafc, 0x38bdf8, 0xfb923c, 0xfef08a, 0x4ade80, 0xfb7185];
  for (let row = 0; row < 4; row++) {
    const sy = 0.55 + row * 0.58;
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(18.6, 0.05, 0.65), steelMat);
    shelf.position.set(0, sy, 0.36);
    cooler.add(shelf);
    for (let x = -8.6; x <= 8.6; x += 0.62) {
      const mat = new THREE.MeshStandardMaterial({
        color: dairyColors[(Math.round((x + 10) * 3) + row) % dairyColors.length],
        roughness: 0.38,
      });
      const carton = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.24), mat);
      carton.position.set(x, sy + 0.21, 0.45);
      cooler.add(carton);
    }
  }
  // Subtle glass sliding doors & mullions
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.16,
      roughness: 0.08,
      metalness: 0.15,
      depthWrite: false,
    }),
  );
  const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(18.8, 2.65), glassMat);
  glassPane.position.set(0, 1.58, 0.64);
  glassPane.renderOrder = 3;
  cooler.add(glassPane);
  for (let mx = -9; mx <= 9; mx += 3) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.7, 0.08), steelMat);
    mullion.position.set(mx, 1.58, 0.65);
    cooler.add(mullion);
  }
  scene.add(cooler);

  // --- 4. BAKERY WOOD RACK (Right Midground) ---
  const bakery = new THREE.Group();
  bakery.position.set(8.2, 0, -5.6);
  const bBody = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.1, 4.4), woodMat);
  bBody.position.y = 1.05;
  bBody.castShadow = true;
  bakery.add(bBody);
  const bCanopy = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.28, 4.65), mercOrangeMat);
  bCanopy.position.y = 2.24;
  bakery.add(bCanopy);
  const breadMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.88 });
  for (let r = 0; r < 2; r++) {
    for (let bz = -1.6; bz <= 1.6; bz += 0.65) {
      const loaf = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.42, 6, 10), breadMat);
      loaf.rotation.z = Math.PI / 2;
      loaf.position.set(-1.18, 0.92 + r * 0.56, bz);
      bakery.add(loaf);
    }
  }
  scene.add(bakery);

  // --- 5. EXIT SLIDING GLASS DOORS & EAS ANTITHEFT SECURITY GATES (Right Side) ---
  const doorLeft = new THREE.Group();
  const doorRight = new THREE.Group();
  const doorFrameMat = darkMetalMat;
  const doorGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.28,
      roughness: 0.08,
      metalness: 0.2,
      depthWrite: false,
    }),
  );

  for (const [grp, offsetZ] of [
    [doorLeft, -1.0],
    [doorRight, 1.0],
  ] as const) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.6, 2.0), doorFrameMat);
    frame.position.set(0, 1.8, 0);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3.1, 1.72), doorGlassMat);
    pane.position.set(0, 1.8, 0);
    const sticker = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 1.75), mercGreenMat);
    sticker.position.set(0, 1.4, 0);
    grp.add(frame, pane, sticker);
    grp.position.set(12.15, 0, 2.25 + offsetZ);
    scene.add(grp);
  }

  // EAS Antitheft security arches right before the glass exit
  const easBeacons: THREE.MeshStandardMaterial[] = [];
  for (const az of [0.95, 2.25, 3.55]) {
    const gate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.65, 0.72), steelMat);
    gate.position.set(10.1, 0.825, az);
    gate.castShadow = true;
    scene.add(gate);
    const beaconMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        emissive: 0xef4444,
        emissiveIntensity: 0.05,
        roughness: 0.2,
      }),
    );
    easBeacons.push(beaconMat);
    const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.76), beaconMat);
    beacon.position.set(10.1, 1.76, az);
    scene.add(beacon);
  }

  // --- 6. HERO FOREGROUND: CHECKOUT COUNTER, MOVING BELT, LASER SCANNER & POS ---
  const checkout = new THREE.Group();
  checkout.position.set(0, 0, 2.1);

  // Main counter cabinet
  const counterBase = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 0.94, 1.38),
    new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.42, metalness: 0.1 }),
  );
  counterBase.position.set(-0.2, 0.47, 0);
  counterBase.castShadow = true;
  counterBase.receiveShadow = true;
  checkout.add(counterBase);

  // Orange corporate bottom accent stripe
  const counterAccent = new THREE.Mesh(new THREE.BoxGeometry(6.86, 0.12, 1.42), mercOrangeMat);
  counterAccent.position.set(-0.2, 0.12, 0);
  checkout.add(counterAccent);

  // Brushed stainless countertop deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(6.95, 0.08, 1.52), steelMat);
  deck.position.set(-0.2, 0.98, 0);
  deck.receiveShadow = true;
  checkout.add(deck);

  // Moving dark rubber conveyor belt
  const beltMat = track(
    new THREE.MeshStandardMaterial({
      map: beltTexture,
      roughness: 0.72,
      metalness: 0.05,
    }),
  );
  const belt = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.03, 0.92), beltMat);
  belt.position.set(-1.35, 1.03, 0.02);
  belt.receiveShadow = true;
  checkout.add(belt);

  // Integrated glass barcode scanner plate
  const scannerPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.04, 0.62),
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0xdc2626,
      emissiveIntensity: 0.35,
      roughness: 0.15,
      metalness: 0.4,
    }),
  );
  scannerPlate.position.set(1.12, 1.03, 0.02);
  checkout.add(scannerPlate);

  // Vertical laser beam flash (visible on scan!)
  const scannerBeam = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.46, 0.04),
    track(
      new THREE.MeshBasicMaterial({
        color: 0xff2a2a,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      }),
    ),
  );
  scannerBeam.position.set(1.12, 1.28, 0.02);
  checkout.add(scannerBeam);

  const scannerLight = new THREE.PointLight(0xff2a2a, 0, 2.8, 2);
  scannerLight.position.set(1.12, 1.35, 0.1);
  checkout.add(scannerLight);

  // POS Touchscreen Monitor facing the cashier (+Z)
  const posCanvas = document.createElement('canvas');
  posCanvas.width = 512;
  posCanvas.height = 192;
  const posCtx = posCanvas.getContext('2d')!;
  const posTexture = track(new THREE.CanvasTexture(posCanvas));
  posTexture.colorSpace = THREE.SRGBColorSpace;
  posTexture.anisotropy = maxAnisotropy;

  const posStand = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 0.56, 12), darkMetalMat);
  posStand.position.set(1.75, 1.28, 0.44);
  checkout.add(posStand);

  const posHousing = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.56, 0.08), darkMetalMat);
  posHousing.position.set(1.75, 1.56, 0.42);
  posHousing.rotation.x = -0.26;
  checkout.add(posHousing);

  const posScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.46),
    new THREE.MeshBasicMaterial({ map: posTexture }),
  );
  posScreen.position.set(1.75, 1.56, 0.465);
  posScreen.rotation.x = -0.26;
  checkout.add(posScreen);

  // Cash drawer & card terminal
  const cardReader = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.09, 0.34), darkMetalMat);
  cardReader.position.set(1.55, 1.06, -0.35);
  checkout.add(cardReader);

  // Bagging area paper shopping bag
  const bagMesh = new THREE.Group();
  bagMesh.position.set(2.55, 1.02, 0.06);
  const bagBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.56, 0.38),
    new THREE.MeshStandardMaterial({ color: 0xc29b61, roughness: 0.9 }),
  );
  bagBody.position.y = 0.28;
  bagBody.castShadow = true;
  const bagStripe = new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.12, 0.39), mercGreenMat);
  bagStripe.position.y = 0.3;
  bagMesh.add(bagBody, bagStripe);
  checkout.add(bagMesh);

  // Tall illuminated "CAJA 1" marker pole
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.35, 10), steelMat);
  pole.position.set(-3.15, 2.15, 0.48);
  checkout.add(pole);
  const cajaTex = track(makeSignTexture('CAJA 1', 'ABIERTA', '#00754a', '#f97316', '#ffffff', maxAnisotropy));
  const cajaBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.45, 0.24),
    new THREE.MeshStandardMaterial({
      map: cajaTex,
      emissive: 0x064e3b,
      emissiveIntensity: 0.35,
      roughness: 0.28,
    }),
  );
  cajaBox.position.set(-3.15, 3.35, 0.48);
  checkout.add(cajaBox);

  scene.add(checkout);

  // --- Warm/Cool Balanced Supermarket Studio Lighting ---
  const hemi = new THREE.HemisphereLight(0xf8fafc, 0xa8a29e, 1.05);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.35);
  keyLight.position.set(6.5, 12, 8.5);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 34;
    keyLight.shadow.camera.left = -13;
    keyLight.shadow.camera.right = 13;
    keyLight.shadow.camera.top = 12;
    keyLight.shadow.camera.bottom = -12;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
  }
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.55);
  fillLight.position.set(-9, 7, -4);
  scene.add(fillLight);

  const bakeryWarm = new THREE.PointLight(0xfed7aa, 3.8, 11, 2);
  bakeryWarm.position.set(7.6, 3.5, -5.2);
  scene.add(bakeryWarm);

  const refs: SupermarketSceneRefs = {
    beltTexture,
    scannerLight,
    scannerBeam,
    easBeacons,
    posCanvas,
    posCtx,
    posTexture,
    doorLeft,
    doorRight,
    bagMesh,
    disposables,
  };

  updatePosScreen(refs, {
    status: 'Esperando clientes…',
    scannedCount: 0,
    totalItems: 0,
    totalGzc: 0,
    wave: 1,
  });

  return refs;
}
