import * as THREE from 'three';
import { getLevelHeartPickup, type PlatformerLevelDef } from '../shared/platformer.ts';
import {
  createAvatarRig,
  createLabelSprite,
  createProceduralTextures,
  createStudioRenderer,
  disposeObject3D,
  type AvatarRig,
  type ProceduralTextures,
  type StudioRendererBundle,
} from './threeShared.ts';

export const PLAT_SCALE = 0.032;
export const PLAT_LOGICAL_W = 860;
export const PLAT_LOGICAL_H = 540;

export function pToX(px: number): number {
  return px * PLAT_SCALE;
}

export function pToY(py: number): number {
  return (PLAT_LOGICAL_H - py) * PLAT_SCALE;
}

export interface LivePlatformState {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'ground' | 'brick' | 'stone' | 'pipe' | 'moving';
}

export interface LiveBlockState {
  x: number;
  y: number;
  w: number;
  h: number;
  remaining: number;
  bumpOffset: number;
}

export interface LiveCoinState {
  x: number;
  y: number;
  value: number;
  collected: boolean;
}

export interface LiveEnemyState {
  x: number;
  y: number;
  w: number;
  h: number;
  dir: 1 | -1;
  kind: 'bichito' | 'escarabajo' | 'diablillo' | 'babosa';
  alive: boolean;
  squashTimer: number;
}

export interface LiveFireballState {
  id: number;
  x: number;
  y: number;
  r: number;
}

export interface LiveSlimeState {
  id: number;
  x: number;
  y: number;
  w: number;
  age: number;
  ttl: number;
}

export interface LivePopupState {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
  ttl: number;
}

export interface LivePartnerSnapshot {
  px: number;
  py: number;
  vx: number;
  facing: 1 | -1;
  onGround: boolean;
  invulnTimer: number;
  dead: boolean;
}

export interface PlatformerFrameSnapshot {
  elapsed: number;
  camX: number;
  px: number;
  py: number;
  vx: number;
  facing: 1 | -1;
  onGround: boolean;
  invulnTimer: number;
  spectating?: boolean;
  flagProgress: number;
  platforms: LivePlatformState[];
  blocks: LiveBlockState[];
  coins: LiveCoinState[];
  heartCollected?: boolean;
  enemies: LiveEnemyState[];
  fireballs?: LiveFireballState[];
  slimes?: LiveSlimeState[];
  popups: LivePopupState[];
  partner?: LivePartnerSnapshot | null;
}

export class PlatformerScene3D {
  private mountEl: HTMLElement;
  private studio: StudioRendererBundle;
  private textures: ProceduralTextures;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private movingMeshes: { index: number; mesh: THREE.Object3D; w: number; h: number }[] = [];
  private blockEntries: {
    mesh: THREE.Mesh;
    activeMat: THREE.MeshStandardMaterial;
    emptyMat: THREE.MeshStandardMaterial;
    w: number;
    h: number;
    depleted: boolean;
  }[] = [];
  private coinMeshes: THREE.Mesh[] = [];
  private heartGroup: THREE.Group | null = null;
  private heartBaseY = 0;
  private enemyGroups: THREE.Group[] = [];
  private flagMesh: THREE.Mesh;
  private flagBaseY = 0;
  private playerRig: AvatarRig;
  private partnerRig: AvatarRig | null = null;
  private partnerLabel: THREE.Sprite | null = null;
  private popupsGroup = new THREE.Group();
  private popupSprites = new Map<number, THREE.Sprite>();
  private clouds: THREE.Group[] = [];
  private torches: THREE.PointLight[] = [];
  private lavaMesh: THREE.Mesh | null = null;
  private embers: { mesh: THREE.Mesh; baseY: number; speed: number; phase: number }[] = [];
  private firebarGroups: { group: THREE.Group; speed: number; phase: number }[] = [];
  private blackHoleEntries: {
    group: THREE.Group;
    innerRing: THREE.Mesh;
    outerRing: THREE.Mesh;
    mode: 'pull' | 'warp';
  }[] = [];
  private fireballsGroup = new THREE.Group();
  private fireballMeshes = new Map<number, THREE.Group>();
  private fireballCoreGeo = new THREE.SphereGeometry(0.28, 10, 10);
  private fireballAuraGeo = new THREE.SphereGeometry(0.42, 10, 10);
  private fireballCoreMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  private fireballAuraMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xef4444,
    emissiveIntensity: 1.4,
    transparent: true,
    opacity: 0.72,
    roughness: 0.2,
  });

  private slimesGroup = new THREE.Group();
  private slimeMeshes = new Map<number, THREE.Mesh>();
  private slimeGeo = new THREE.BoxGeometry(1, 0.16, 1.55);
  private slimeMat = new THREE.MeshStandardMaterial({
    color: 0x84cc16,
    emissive: 0x4d7c0f,
    emissiveIntensity: 0.7,
    roughness: 0.18,
    metalness: 0.08,
    transparent: true,
    opacity: 0.9,
  });

  private width = 860;
  private height = 540;
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    mountEl: HTMLElement,
    level: PlatformerLevelDef,
    shirtColor: string,
    hatStyle: string,
    partnerConfig?: { name: string; shirtColor: string; hatStyle: string } | null,
  ) {
    this.mountEl = mountEl;
    this.studio = createStudioRenderer(mountEl);
    this.textures = createProceduralTextures(this.studio.maxAnisotropy);

    this.scene = new THREE.Scene();
    this.scene.environment = this.studio.envMap;

    const theme = level.theme;
    const isInfernal = level.world === 2;
    const isBurrapeca = level.world === 3;
    const bgHex =
      theme === 'sunny'
        ? '#7DD3FC'
        : theme === 'aqueduct'
          ? '#60A5FA'
          : theme === 'cave'
            ? '#1E1B4B'
            : theme === 'sunset'
              ? '#EA580C'
              : theme === 'infernal_brimstone'
                ? '#360B09'
                : theme === 'infernal_magma'
                  ? '#450E07'
                  : theme === 'infernal_obsidian'
                    ? '#1C0A18'
                    : theme === 'infernal_throne'
                      ? '#220506'
                      : theme === 'burrapeca_slime'
                        ? '#0D2114'
                        : theme === 'burrapeca_firestorm'
                          ? '#2B080A'
                          : theme === 'burrapeca_void'
                            ? '#130726'
                            : theme === 'burrapeca_chaos'
                              ? '#1E0829'
                              : '#080314';
    this.scene.background = new THREE.Color(bgHex);
    this.scene.fog = new THREE.Fog(bgHex, 26, 86);

    const rect = mountEl.getBoundingClientRect();
    this.width = Math.max(240, rect.width || 860);
    this.height = Math.max(180, rect.height || 540);
    this.camera = new THREE.PerspectiveCamera(40, this.width / this.height, 0.5, 160);

    // Lighting
    const hemi = new THREE.HemisphereLight(
      isBurrapeca
        ? theme === 'burrapeca_slime'
          ? 0xa3e635
          : 0xe879f9
        : isInfernal
          ? 0xfb7185
          : theme === 'cave'
            ? 0x818cf8
            : 0xe0f2fe,
      isBurrapeca
        ? 0x7c3aed
        : isInfernal
          ? 0xea580c
          : theme === 'sunset'
            ? 0x7c2d12
            : 0x6b5b45,
      isBurrapeca ? 0.72 : isInfernal ? 0.65 : theme === 'cave' ? 0.55 : 0.82,
    );
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(
      isBurrapeca
        ? theme === 'burrapeca_slime'
          ? 0xd9f99d
          : theme === 'burrapeca_firestorm'
            ? 0xfdba74
            : 0xf0abfc
        : isInfernal
          ? 0xff8c42
          : theme === 'sunset'
            ? 0xfdba74
            : theme === 'cave'
              ? 0xa5b4fc
              : 0xfff7ed,
      isBurrapeca ? 1.55 : isInfernal ? 1.45 : theme === 'cave' ? 0.95 : 1.75,
    );
    sun.position.set(22, 26, 20);
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(
      isBurrapeca ? 0x22d3ee : isInfernal ? 0xef4444 : 0x93c5fd,
      isBurrapeca ? 0.82 : isInfernal ? 0.72 : 0.45,
    );
    rim.position.set(-14, 10, -12);
    this.scene.add(rim);

    // Distant background scenery
    this.buildBackdrop(level);

    // Platforms
    const grassTopMat = new THREE.MeshStandardMaterial({
      color: isBurrapeca ? 0x84cc16 : 0xffffff,
      map: this.textures.grassTop,
      roughness: 0.85,
    });
    const soilMat = new THREE.MeshStandardMaterial({
      color: isBurrapeca ? 0x2e1065 : 0xffffff,
      map: this.textures.soilSide,
      roughness: 0.9,
    });
    const brickMat = new THREE.MeshStandardMaterial({
      color: isBurrapeca
        ? theme === 'burrapeca_slime'
          ? 0x3f6212
          : 0x701a75
        : isInfernal
          ? 0x991b1b
          : 0xffffff,
      map: this.textures.brick,
      roughness: 0.72,
    });
    const stoneMat = new THREE.MeshStandardMaterial({
      color: isBurrapeca
        ? 0x1e1b2e
        : isInfernal
          ? theme === 'infernal_obsidian'
            ? 0x2a1f2d
            : 0x3b2626
          : theme === 'cave'
            ? 0x64748b
            : 0xb5ada0,
      map: this.textures.stone,
      roughness: 0.8,
    });
    const stickyTopMat = new THREE.MeshStandardMaterial({
      color: 0xa3e635,
      emissive: 0x65a30d,
      emissiveIntensity: 0.75,
      roughness: 0.16,
      metalness: 0.08,
    });
    const movingMat = new THREE.MeshStandardMaterial({
      color: isBurrapeca ? 0x9333ea : isInfernal ? 0xdc2626 : 0xf59e0b,
      emissive: isBurrapeca ? 0x581c87 : isInfernal ? 0x7f1d1d : 0x000000,
      emissiveIntensity: isBurrapeca ? 0.55 : isInfernal ? 0.35 : 0,
      roughness: 0.3,
      metalness: 0.35,
    });
    const pipeMat = new THREE.MeshStandardMaterial({
      color: isBurrapeca ? 0x7e22ce : isInfernal ? 0x7f1d1d : 0x16a34a,
      roughness: 0.25,
      metalness: isBurrapeca ? 0.36 : isInfernal ? 0.32 : 0.14,
    });

    level.platforms.forEach((p, idx) => {
      const pw = p.w * PLAT_SCALE;
      const ph = p.h * PLAT_SCALE;
      const cx = pToX(p.x + p.w / 2);
      const cy = pToY(p.y + p.h / 2);

      if (p.kind === 'ground') {
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, 2.8), soilMat);
        body.receiveShadow = true;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.08, 0.38, 2.95), grassTopMat);
        cap.position.y = ph * 0.5 - 0.14;
        cap.receiveShadow = true;
        g.add(body, cap);
        g.position.set(cx, cy, 0);
        this.scene.add(g);
      } else if (p.kind === 'brick') {
        const g = new THREE.Group();
        const m = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, 2.1), brickMat);
        m.castShadow = true;
        m.receiveShadow = true;
        g.add(m);
        if (p.sticky) {
          const goo = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.06, 0.2, 2.18), stickyTopMat);
          goo.position.y = ph * 0.5 + 0.04;
          g.add(goo);
        }
        g.position.set(cx, cy, 0);
        this.scene.add(g);
      } else if (p.kind === 'stone') {
        if (isInfernal || isBurrapeca || p.sticky) {
          const g = new THREE.Group();
          const base = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, 2.2), stoneMat);
          base.castShadow = true;
          base.receiveShadow = true;
          const rimMat = p.sticky
            ? stickyTopMat
            : new THREE.MeshStandardMaterial({
                color: isBurrapeca ? 0xc026d3 : 0xf97316,
                emissive: isBurrapeca ? 0x9333ea : 0xea580c,
                emissiveIntensity: 0.48,
                roughness: 0.45,
              });
          const rimGlow = new THREE.Mesh(
            new THREE.BoxGeometry(pw + 0.06, p.sticky ? 0.22 : 0.16, 2.28),
            rimMat,
          );
          rimGlow.position.y = ph * 0.5 - (p.sticky ? 0.02 : 0.09);
          g.add(base, rimGlow);
          g.position.set(cx, cy, 0);
          this.scene.add(g);
        } else {
          const m = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, 2.2), stoneMat);
          m.position.set(cx, cy, 0);
          m.castShadow = true;
          m.receiveShadow = true;
          this.scene.add(m);
        }
      } else if (p.kind === 'moving') {
        const g = new THREE.Group();
        const slab = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, 2.0), movingMat);
        const trim = new THREE.Mesh(
          new THREE.BoxGeometry(pw - 0.25, 0.16, 2.06),
          new THREE.MeshStandardMaterial({
            color: isBurrapeca ? 0x67e8f9 : isInfernal ? 0xfdba74 : 0xfef3c7,
            emissive: isBurrapeca ? 0x06b6d4 : isInfernal ? 0xf97316 : 0x000000,
            emissiveIntensity: isBurrapeca ? 0.7 : isInfernal ? 0.55 : 0,
            roughness: 0.3,
          }),
        );
        trim.position.y = ph * 0.25;
        g.add(slab, trim);
        g.position.set(cx, cy, 0);
        this.scene.add(g);
        this.movingMeshes.push({ index: idx, mesh: g, w: p.w, h: p.h });
      } else if (p.kind === 'pipe') {
        const g = new THREE.Group();
        const r = Math.min(1.05, pw * 0.44);
        const bodyH = Math.max(0.4, ph - 0.55);
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(r, r, bodyH, 18), pipeMat);
        stem.position.y = -0.25;
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.18, r * 1.18, 0.56, 18), pipeMat);
        rim.position.y = ph * 0.5 - 0.28;
        const hole = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 0.85, r * 0.85, 0.08, 16),
          new THREE.MeshBasicMaterial({ color: 0x052e16 }),
        );
        hole.position.y = ph * 0.5 + 0.01;
        g.add(stem, rim, hole);
        g.position.set(cx, cy, 0);
        this.scene.add(g);
      }
    });

    // Springs
    const springBaseMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
    const springTopMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.35,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.2,
    });
    for (const sp of level.springs) {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.28, 1.3), springBaseMat);
      base.position.y = -0.1;
      const pad = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.32, 1.45), springTopMat);
      pad.position.y = 0.16;
      g.add(base, pad);
      g.position.set(pToX(sp.x + 19), pToY(sp.y + 8), 0);
      this.scene.add(g);
    }

    // Question '?' Blocks
    const activeQMat = new THREE.MeshStandardMaterial({
      map: this.textures.questionBlock,
      roughness: 0.4,
      metalness: 0.1,
    });
    const emptyQMat = new THREE.MeshStandardMaterial({
      color: 0x78716c,
      roughness: 0.85,
    });
    for (const b of level.bonusBlocks) {
      const bw = 36 * PLAT_SCALE;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bw, 1.45), activeQMat);
      mesh.position.set(pToX(b.x + 18), pToY(b.y + 18), 0);
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.blockEntries.push({
        mesh,
        activeMat: activeQMat,
        emptyMat: emptyQMat,
        w: 36,
        h: 36,
        depleted: false,
      });
    }

    // Spinning 3D Coins
    const coinGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.11, 16);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xb45309,
      emissiveIntensity: 0.35,
      metalness: 0.88,
      roughness: 0.18,
    });
    const bonusCoinMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xd97706,
      emissiveIntensity: 0.45,
      metalness: 0.9,
      roughness: 0.15,
    });
    for (const c of level.coins) {
      const m = new THREE.Mesh(coinGeo, c.value >= 3 ? bonusCoinMat : coinMat);
      m.position.set(pToX(c.x), pToY(c.y), 0);
      this.scene.add(m);
      this.coinMeshes.push(m);
    }

    // Mid-level collectible 3D heart pickup
    const heartPos = getLevelHeartPickup(level);
    const heartShape = new THREE.Shape();
    heartShape.moveTo(0, -0.32);
    heartShape.bezierCurveTo(0.45, -0.02, 0.56, 0.34, 0.25, 0.44);
    heartShape.bezierCurveTo(0.11, 0.49, 0.02, 0.39, 0, 0.3);
    heartShape.bezierCurveTo(-0.02, 0.39, -0.11, 0.49, -0.25, 0.44);
    heartShape.bezierCurveTo(-0.56, 0.34, -0.45, -0.02, 0, -0.32);
    const heartGeo = new THREE.ExtrudeGeometry(heartShape, {
      depth: 0.18,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.05,
      bevelThickness: 0.05,
    });
    heartGeo.center();
    const heartMesh = new THREE.Mesh(
      heartGeo,
      new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xbe123c,
        emissiveIntensity: 0.65,
        metalness: 0.2,
        roughness: 0.18,
      }),
    );
    const heartHalo = new THREE.Mesh(
      new THREE.RingGeometry(0.56, 0.69, 24),
      new THREE.MeshBasicMaterial({
        color: 0xfda4af,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const hGroup = new THREE.Group();
    hGroup.add(heartMesh, heartHalo);
    this.heartBaseY = pToY(heartPos.y);
    hGroup.position.set(pToX(heartPos.x), this.heartBaseY, 0);
    this.scene.add(hGroup);
    this.heartGroup = hGroup;

    // Goal Flagpole & Whitewashed Alcalá Caseta
    const gx = pToX(level.goalX);
    const gy = pToY(level.goalY);
    const poleH = 210 * PLAT_SCALE;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.13, poleH, 12),
      new THREE.MeshStandardMaterial({ color: 0xa8a29e, metalness: 0.5, roughness: 0.35 }),
    );
    pole.position.set(gx, gy + poleH / 2, 0);
    const finial = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 14, 14),
      new THREE.MeshStandardMaterial({ color: 0xfcd34d, metalness: 0.85, roughness: 0.2 }),
    );
    finial.position.set(gx, gy + poleH + 0.25, 0);
    this.flagBaseY = gy + poleH - 0.65;
    this.flagMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.95, 0.08),
      new THREE.MeshStandardMaterial({
        color: isInfernal ? 0xf97316 : 0x16a34a,
        emissive: isInfernal ? 0xc2410c : 0x000000,
        emissiveIntensity: isInfernal ? 0.35 : 0,
        roughness: 0.5,
      }),
    );
    this.flagMesh.position.set(gx + 0.92, this.flagBaseY, 0);
    this.scene.add(pole, finial, this.flagMesh);

    // Caseta behind flagpole
    const caseta = new THREE.Group();
    caseta.position.set(pToX(level.goalX + 82), gy, -0.4);
    const cBody = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 2.3, 2.0),
      new THREE.MeshStandardMaterial({
        color: isInfernal ? 0x291a1c : 0xfaf8f5,
        map: isInfernal ? this.textures.stone : this.textures.stucco,
        roughness: 0.85,
      }),
    );
    cBody.position.y = 1.15;
    const cRoof = new THREE.Mesh(
      new THREE.ConeGeometry(1.9, 1.05, 4),
      new THREE.MeshStandardMaterial({
        color: isInfernal ? 0x991b1b : 0xc2522c,
        map: this.textures.terracotta,
        roughness: 0.72,
      }),
    );
    cRoof.rotation.y = Math.PI / 4;
    cRoof.position.y = 2.82;
    const cDoor = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 1.25, 0.14),
      new THREE.MeshStandardMaterial({
        color: isInfernal ? 0xf97316 : 0x3b2f2f,
        emissive: isInfernal ? 0xea580c : 0x000000,
        emissiveIntensity: isInfernal ? 0.5 : 0,
        roughness: 0.85,
      }),
    );
    cDoor.position.set(0, 0.62, 1.02);
    caseta.add(cBody, cRoof, cDoor);
    this.scene.add(caseta);

    // Enemies
    for (const e of level.enemies) {
      const eg = new THREE.Group();
      const isImp = e.kind === 'diablillo';
      const shellMat = new THREE.MeshStandardMaterial({
        color: isImp ? 0xdc2626 : e.kind === 'escarabajo' ? 0x6b21a8 : 0x9a3412,
        emissive: isImp ? 0x7f1d1d : 0x000000,
        emissiveIntensity: isImp ? 0.35 : 0,
        roughness: 0.5,
      });
      const shell = new THREE.Mesh(
        new THREE.SphereGeometry(0.46, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
        shellMat,
      );
      shell.position.y = 0.22;
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.44, 0.3, 12),
        new THREE.MeshStandardMaterial({ color: isImp ? 0x1c1917 : 0x292524, roughness: 0.8 }),
      );
      body.position.y = 0.2;
      const eyeW = new THREE.MeshBasicMaterial({ color: isImp ? 0xfde047 : 0xffffff });
      const eyeB = new THREE.MeshBasicMaterial({ color: isImp ? 0x991b1b : 0x0f172a });
      for (const ex of [-0.15, 0.15]) {
        const w = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), eyeW);
        w.position.set(ex, 0.42, 0.38);
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), eyeB);
        p.position.set(ex, 0.42, 0.47);
        eg.add(w, p);
      }
      if (e.kind === 'escarabajo') {
        const crest = new THREE.Mesh(
          new THREE.ConeGeometry(0.16, 0.38, 8),
          new THREE.MeshStandardMaterial({ color: 0xc084fc, roughness: 0.4 }),
        );
        crest.position.set(0, 0.72, 0.08);
        eg.add(crest);
      } else if (isImp) {
        const hornMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.4 });
        for (const hx of [-0.22, 0.22]) {
          const horn = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.36, 7), hornMat);
          horn.position.set(hx, 0.72, 0.06);
          horn.rotation.z = hx < 0 ? 0.32 : -0.32;
          eg.add(horn);
        }
      }
      eg.add(body, shell);
      if (e.kind === 'babosa') {
        // Replace generic shell/body visually with a segmented glossy lime-purple slug
        eg.clear();
        const slugMat = new THREE.MeshStandardMaterial({
          color: 0x84cc16,
          emissive: 0x3f6212,
          emissiveIntensity: 0.5,
          roughness: 0.18,
          metalness: 0.08,
        });
        const bellyMat = new THREE.MeshStandardMaterial({
          color: 0x701a75,
          roughness: 0.45,
        });
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), slugMat);
        head.position.set(0, 0.32, 0.18);
        const torso = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 10), slugMat);
        torso.scale.set(1.0, 0.85, 1.3);
        torso.position.set(0, 0.28, -0.14);
        const tail = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), bellyMat);
        tail.position.set(0, 0.2, -0.48);
        const crestMat = new THREE.MeshBasicMaterial({ color: 0xd9f99d });
        const stalkMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.3 });
        for (const sx of [-0.14, 0.14]) {
          const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.34, 6), stalkMat);
          stalk.position.set(sx, 0.66, 0.28);
          stalk.rotation.z = sx < 0 ? 0.2 : -0.2;
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), crestMat);
          bulb.position.set(sx * 1.3, 0.84, 0.28);
          const pupil = new THREE.Mesh(
            new THREE.SphereGeometry(0.045, 6, 6),
            new THREE.MeshBasicMaterial({ color: 0xa21caf }),
          );
          pupil.position.set(sx * 1.3, 0.84, 0.36);
          eg.add(stalk, bulb, pupil);
        }
        eg.add(tail, torso, head);
      }
      eg.position.set(pToX(e.x + 15), pToY(e.y + 28), 0);
      this.scene.add(eg);
      this.enemyGroups.push(eg);
    }

    // Fire Shooters (3D Cannons)
    if (level.fireShooters?.length) {
      const cannonBodyMat = new THREE.MeshStandardMaterial({
        color: 0x1e1b2e,
        roughness: 0.45,
        metalness: 0.65,
      });
      const cannonCoreMat = new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xef4444,
        emissiveIntensity: 1.1,
        roughness: 0.25,
      });
      for (const fs of level.fireShooters) {
        const cg = new THREE.Group();
        const base = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.0, 1.1), cannonBodyMat);
        const aimAngle = fs.aimAtPlayer
          ? Math.PI
          : Math.atan2(-fs.vy, fs.vx);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.95, 12), cannonBodyMat);
        barrel.rotation.z = -Math.PI / 2;
        barrel.position.x = 0.45;
        const barrelPivot = new THREE.Group();
        barrelPivot.add(barrel);
        barrelPivot.rotation.z = aimAngle;
        const core = new THREE.Mesh(
          new THREE.SphereGeometry(0.26, 10, 10),
          fs.aimAtPlayer
            ? new THREE.MeshStandardMaterial({
                color: 0xe879f9,
                emissive: 0xc026d3,
                emissiveIntensity: 1.2,
              })
            : cannonCoreMat,
        );
        core.position.z = 0.52;
        cg.add(base, barrelPivot, core);
        cg.position.set(pToX(fs.x), pToY(fs.y), 0);
        this.scene.add(cg);
      }
    }

    // Spinning Firebars
    if (level.firebars?.length) {
      const hubMat = new THREE.MeshStandardMaterial({
        color: 0x27272a,
        metalness: 0.75,
        roughness: 0.35,
      });
      const orbGeo = new THREE.SphereGeometry(0.28, 10, 10);
      const orbMat = new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xf97316,
        emissiveIntensity: 1.35,
        roughness: 0.2,
      });
      for (const fb of level.firebars) {
        const fg = new THREE.Group();
        fg.position.set(pToX(fb.x), pToY(fb.y), 0.15);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.6, 12), hubMat);
        hub.rotation.x = Math.PI / 2;
        fg.add(hub);
        for (let i = 1; i <= fb.count; i++) {
          const orb = new THREE.Mesh(orbGeo, orbMat);
          orb.position.set(i * fb.spacing * PLAT_SCALE, 0, 0);
          fg.add(orb);
        }
        this.scene.add(fg);
        this.firebarGroups.push({ group: fg, speed: fb.speed, phase: fb.phase ?? 0 });
      }
    }

    // Black Holes (gravity wells & spatial warps)
    if (level.blackHoles?.length) {
      const horizonGeo = new THREE.SphereGeometry(0.7, 16, 14);
      const horizonMat = new THREE.MeshBasicMaterial({ color: 0x020105 });
      for (const bh of level.blackHoles) {
        const bg = new THREE.Group();
        bg.position.set(pToX(bh.x), pToY(bh.y), -0.1);
        const core = new THREE.Mesh(horizonGeo, horizonMat);
        const isWarp = bh.mode === 'warp';
        const innerRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.95, 0.11, 10, 28),
          new THREE.MeshBasicMaterial({ color: isWarp ? 0x22d3ee : 0xc026d3 }),
        );
        const outerRing = new THREE.Mesh(
          new THREE.TorusGeometry(isWarp ? 1.45 : 1.75, 0.06, 8, 32),
          new THREE.MeshBasicMaterial({
            color: isWarp ? 0xe879f9 : 0x7e22ce,
            transparent: true,
            opacity: 0.75,
          }),
        );
        outerRing.rotation.x = 0.45;
        bg.add(core, innerRing, outerRing);
        this.scene.add(bg);
        this.blackHoleEntries.push({
          group: bg,
          innerRing,
          outerRing,
          mode: bh.mode,
        });
      }
    }

    this.scene.add(this.slimesGroup);
    this.scene.add(this.fireballsGroup);

    // Player Avatar 3D Rig
    this.playerRig = createAvatarRig({
      shirtColor,
      hatStyle,
      scale: 0.56,
      castShadow: !this.studio.isSoftwareGl,
    });
    this.scene.add(this.playerRig.group);

    // Optional Co-op Partner 3D Rig + Nameplate
    if (partnerConfig) {
      this.partnerRig = createAvatarRig({
        shirtColor: partnerConfig.shirtColor,
        hatStyle: partnerConfig.hatStyle,
        scale: 0.56,
        castShadow: false,
      });
      this.partnerLabel = createLabelSprite(partnerConfig.name, {
        bg: 'rgba(15, 23, 42, 0.84)',
        border: '#38BDF8',
        color: '#E0F2FE',
        scale: 0.014,
      });
      this.partnerLabel.position.set(0, 2.35, 0);
      this.partnerRig.group.add(this.partnerLabel);
      this.scene.add(this.partnerRig.group);
    }

    this.scene.add(this.popupsGroup);

    if (!this.studio.isSoftwareGl) {
      this.studio.renderer.compile(this.scene, this.camera);
    }

    this.handleResize();
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.mountEl);
    }
    window.addEventListener('resize', this.handleResize);
  }

  private buildBackdrop(level: PlatformerLevelDef) {
    const theme = level.theme;
    const isInfernal = level.world === 2;
    const isBurrapeca = level.world === 3;
    const totalW = pToX(level.width) + 20;

    if (isBurrapeca) {
      const floorColor =
        theme === 'burrapeca_slime'
          ? 0x65a30d
          : theme === 'burrapeca_firestorm'
            ? 0xea580c
            : 0x7e22ce;
      const floorEmissive =
        theme === 'burrapeca_slime'
          ? 0x4d7c0f
          : theme === 'burrapeca_firestorm'
            ? 0xdc2626
            : 0x9333ea;
      const abyssFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(totalW + 24, 24),
        new THREE.MeshStandardMaterial({
          color: floorColor,
          emissive: floorEmissive,
          emissiveIntensity: 1.0,
          roughness: 0.25,
        }),
      );
      abyssFloor.rotation.x = -Math.PI / 2;
      abyssFloor.position.set(totalW * 0.46, pToY(525), -2);
      this.scene.add(abyssFloor);
      this.lavaMesh = abyssFloor;

      // Floating chaotic monoliths & twisted void spires
      const spireMat = new THREE.MeshStandardMaterial({ color: 0x120a24, roughness: 0.85 });
      for (let x = -4; x < totalW + 10; x += 7) {
        const spire = new THREE.Mesh(new THREE.OctahedronGeometry(2.6 + (x % 3), 0), spireMat);
        spire.scale.set(0.75, 2.2, 0.75);
        spire.position.set(x, 6.2 + ((x * 5) % 4), -13);
        spire.rotation.z = ((x % 5) - 2) * 0.14;
        this.scene.add(spire);
      }

      for (let x = 6; x < totalW - 4; x += 15) {
        const torch = new THREE.PointLight(
          theme === 'burrapeca_slime' ? 0x84cc16 : theme === 'burrapeca_firestorm' ? 0xff5500 : 0xd946ef,
          16,
          18,
          1.7,
        );
        torch.position.set(x, 8.8, -2.5);
        this.scene.add(torch);
        this.torches.push(torch);
      }

      const emberGeo = new THREE.SphereGeometry(0.11, 6, 6);
      const emberMat = new THREE.MeshBasicMaterial({
        color:
          theme === 'burrapeca_slime'
            ? 0xbef264
            : theme === 'burrapeca_firestorm'
              ? 0xfdba74
              : 0xf0abfc,
      });
      for (let i = 0; i < 42; i++) {
        const em = new THREE.Mesh(emberGeo, emberMat);
        const ex = (i / 42) * totalW;
        const baseY = 1.0 + (i % 5) * 1.4;
        em.position.set(ex, baseY, -1.5 - (i % 4) * 1.2);
        this.scene.add(em);
        this.embers.push({
          mesh: em,
          baseY,
          speed: 1.0 + (i % 5) * 0.34,
          phase: i * 1.3,
        });
      }
      return;
    }

    if (isInfernal) {
      // Glowing molten lava river along the abyss floor
      const lava = new THREE.Mesh(
        new THREE.PlaneGeometry(totalW + 24, 24),
        new THREE.MeshStandardMaterial({
          color: 0xf97316,
          emissive: 0xef4444,
          emissiveIntensity: 1.05,
          roughness: 0.25,
        }),
      );
      lava.rotation.x = -Math.PI / 2;
      lava.position.set(totalW * 0.46, pToY(525), -2);
      this.scene.add(lava);
      this.lavaMesh = lava;

      // Jagged volcanic peaks in background
      const peakMat = new THREE.MeshStandardMaterial({ color: 0x1e0e10, roughness: 0.94 });
      for (let x = -4; x < totalW + 10; x += 8) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(4.2 + (x % 3), 9.5 + (x % 5), 5), peakMat);
        cone.position.set(x, 4.2, -13);
        this.scene.add(cone);
      }

      // Ceiling volcanic stalactites + infernal torches
      const stalMat = new THREE.MeshStandardMaterial({ color: 0x260e0e, roughness: 0.92 });
      for (let x = 0; x < totalW; x += 4) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.4 + (x % 2), 6), stalMat);
        cone.rotation.x = Math.PI;
        cone.position.set(x, 16.5, -5);
        this.scene.add(cone);
      }
      for (let x = 6; x < totalW - 4; x += 15) {
        const torch = new THREE.PointLight(0xff5500, 18, 17, 1.7);
        torch.position.set(x, 8.5, -2.5);
        this.scene.add(torch);
        this.torches.push(torch);
      }

      // Drifting glowing embers
      const emberGeo = new THREE.SphereGeometry(0.11, 6, 6);
      const emberMat = new THREE.MeshBasicMaterial({ color: 0xfdba74 });
      for (let i = 0; i < 36; i++) {
        const em = new THREE.Mesh(emberGeo, emberMat);
        const ex = (i / 36) * totalW;
        const baseY = 1.0 + (i % 5) * 1.4;
        em.position.set(ex, baseY, -1.5 - (i % 4) * 1.2);
        this.scene.add(em);
        this.embers.push({
          mesh: em,
          baseY,
          speed: 0.8 + (i % 5) * 0.28,
          phase: i * 1.3,
        });
      }
      return;
    }

    // Distant rolling hills (World 1)
    const hillColor =
      theme === 'cave'
        ? 0x1e293b
        : theme === 'sunset'
          ? 0x431407
          : theme === 'aqueduct'
            ? 0x3b6e4c
            : 0x65a30d;
    const hillMat = new THREE.MeshStandardMaterial({ color: hillColor, roughness: 0.95 });
    for (let x = -4; x < totalW + 10; x += 9) {
      const h = new THREE.Mesh(new THREE.SphereGeometry(6.5 + (x % 3), 14, 10), hillMat);
      h.scale.set(1.4, 0.85, 0.7);
      h.position.set(x, 1.5, -13);
      this.scene.add(h);
    }

    // Clouds or Cave Stalactites
    if (theme !== 'cave') {
      const cloudMat = new THREE.MeshStandardMaterial({
        color: theme === 'sunset' ? 0xffedd5 : 0xffffff,
        roughness: 0.95,
      });
      for (let x = 2; x < totalW; x += 12) {
        const cg = new THREE.Group();
        const c1 = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 8), cloudMat);
        const c2 = new THREE.Mesh(new THREE.SphereGeometry(0.85, 10, 8), cloudMat);
        c2.position.set(0.95, -0.15, 0);
        const c3 = new THREE.Mesh(new THREE.SphereGeometry(0.8, 10, 8), cloudMat);
        c3.position.set(-0.9, -0.2, 0);
        cg.add(c1, c2, c3);
        cg.position.set(x, 12.5 + ((x * 3) % 3), -10);
        this.scene.add(cg);
        this.clouds.push(cg);
      }
    } else {
      const stalMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.92 });
      for (let x = 0; x < totalW; x += 3.5) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.5 + (x % 2), 6), stalMat);
        cone.rotation.x = Math.PI;
        cone.position.set(x, 16.5, -4);
        this.scene.add(cone);
      }
      // Flickering cave torches
      for (let x = 6; x < totalW - 4; x += 14) {
        const torch = new THREE.PointLight(0xf97316, 14, 15, 1.8);
        torch.position.set(x, 9, -2.5);
        this.scene.add(torch);
        this.torches.push(torch);
      }
    }

    // Aqueduct arches in Level 1-2
    if (theme === 'aqueduct') {
      const aqMat = new THREE.MeshStandardMaterial({ color: 0xe7e0d3, roughness: 0.85 });
      for (let x = 4; x < totalW; x += 6) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 8, 1.2), aqMat);
        pillar.position.set(x, 5.5, -8.5);
        const span = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.9, 1.3), aqMat);
        span.position.set(x + 3, 9.5, -8.5);
        this.scene.add(pillar, span);
      }
    }
  }

  public handleResize = () => {
    const rect = this.mountEl.getBoundingClientRect();
    const w = Math.max(240, rect.width || this.mountEl.clientWidth || 860);
    const h = Math.max(180, rect.height || this.mountEl.clientHeight || 540);
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.studio.renderer.setSize(w, h, false);
  };

  public renderFrame(snap: PlatformerFrameSnapshot) {
    // Moving platforms
    for (const m of this.movingMeshes) {
      const p = snap.platforms[m.index];
      if (!p) continue;
      m.mesh.position.set(pToX(p.x + m.w / 2), pToY(p.y + m.h / 2), 0);
    }

    // '?' blocks bump & empty swap
    for (let i = 0; i < this.blockEntries.length; i++) {
      const entry = this.blockEntries[i];
      const st = snap.blocks[i];
      if (!st) continue;
      entry.mesh.position.set(pToX(st.x + entry.w / 2), pToY(st.y - st.bumpOffset + entry.h / 2), 0);
      if (st.remaining <= 0 && !entry.depleted) {
        entry.depleted = true;
        entry.mesh.material = entry.emptyMat;
      }
    }

    // Coins spin & bob
    for (let i = 0; i < this.coinMeshes.length; i++) {
      const mesh = this.coinMeshes[i];
      const c = snap.coins[i];
      if (!c) continue;
      mesh.visible = !c.collected;
      if (!c.collected) {
        mesh.position.y = pToY(c.y) + Math.sin(snap.elapsed * 4.5 + c.x * 0.05) * 0.14;
        mesh.rotation.y = snap.elapsed * 3.8 + c.x * 0.03;
      }
    }

    // Mid-level heart pickup bob & spin
    if (this.heartGroup) {
      this.heartGroup.visible = !snap.heartCollected;
      if (!snap.heartCollected) {
        this.heartGroup.position.y = this.heartBaseY + Math.sin(snap.elapsed * 3.8) * 0.2;
        this.heartGroup.rotation.y = snap.elapsed * 2.2;
      }
    }

    // Flag slide
    this.flagMesh.position.y = this.flagBaseY - snap.flagProgress * 4.0;

    // Enemies
    for (let i = 0; i < this.enemyGroups.length; i++) {
      const eg = this.enemyGroups[i];
      const e = snap.enemies[i];
      if (!e) continue;
      eg.visible = e.alive || e.squashTimer > 0;
      if (!eg.visible) continue;
      eg.position.set(pToX(e.x + e.w / 2), pToY(e.y + e.h), 0);
      eg.rotation.y = e.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      if (!e.alive) {
        eg.scale.set(1.25, 0.3, 1.15);
      } else {
        eg.scale.set(1, 1 + Math.sin(snap.elapsed * 12 + i) * 0.05, 1);
      }
    }

    // Player
    const blink = snap.invulnTimer > 0 && Math.floor(snap.elapsed * 16) % 2 === 0;
    this.playerRig.group.visible = !snap.spectating && !blink;
    this.playerRig.group.position.set(pToX(snap.px + 14), pToY(snap.py + 38), 0);
    const yaw = snap.facing > 0 ? Math.PI / 2 : -Math.PI / 2;
    this.playerRig.animateWalk(snap.elapsed, Math.abs(snap.vx) > 20 && snap.onGround, yaw);

    // Co-op Partner
    if (this.partnerRig && snap.partner) {
      const pBlink = snap.partner.invulnTimer > 0 && Math.floor(snap.elapsed * 16) % 2 === 0;
      this.partnerRig.group.visible = !snap.partner.dead && !pBlink;
      this.partnerRig.group.position.set(
        pToX(snap.partner.px + 14),
        pToY(snap.partner.py + 38),
        0.28,
      );
      const pYaw = snap.partner.facing > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.partnerRig.animateWalk(
        snap.elapsed,
        Math.abs(snap.partner.vx) > 20 && snap.partner.onGround,
        pYaw,
      );
    } else if (this.partnerRig) {
      this.partnerRig.group.visible = false;
    }

    // Firebars spin
    for (let i = 0; i < this.firebarGroups.length; i++) {
      const fb = this.firebarGroups[i];
      fb.group.rotation.z = -(snap.elapsed * fb.speed + fb.phase);
    }

    // Black holes accretion rings pulse & spin
    for (let i = 0; i < this.blackHoleEntries.length; i++) {
      const bh = this.blackHoleEntries[i];
      bh.innerRing.rotation.z = snap.elapsed * 3.2;
      bh.outerRing.rotation.z = -snap.elapsed * 2.1;
      const pulse = 1 + Math.sin(snap.elapsed * 5 + i) * 0.08;
      bh.group.scale.set(pulse, pulse, 1);
    }

    // Slime puddles on ground
    const aliveSlimes = new Set<number>();
    for (const sl of snap.slimes ?? []) {
      aliveSlimes.add(sl.id);
      let sm = this.slimeMeshes.get(sl.id);
      if (!sm) {
        sm = new THREE.Mesh(this.slimeGeo, this.slimeMat);
        this.slimesGroup.add(sm);
        this.slimeMeshes.set(sl.id, sm);
      }
      const lifeRatio = Math.max(0.15, 1 - sl.age / sl.ttl);
      sm.scale.set(sl.w * PLAT_SCALE, lifeRatio, 1);
      sm.position.set(pToX(sl.x + sl.w / 2), pToY(sl.y) + 0.06, 0.08);
    }
    for (const [id, sm] of this.slimeMeshes.entries()) {
      if (!aliveSlimes.has(id)) {
        this.slimesGroup.remove(sm);
        this.slimeMeshes.delete(id);
      }
    }

    // Dynamic fireballs
    const aliveFbs = new Set<number>();
    for (const fb of snap.fireballs ?? []) {
      aliveFbs.add(fb.id);
      let fg = this.fireballMeshes.get(fb.id);
      if (!fg) {
        fg = new THREE.Group();
        const core = new THREE.Mesh(this.fireballCoreGeo, this.fireballCoreMat);
        const aura = new THREE.Mesh(this.fireballAuraGeo, this.fireballAuraMat);
        fg.add(aura, core);
        this.fireballsGroup.add(fg);
        this.fireballMeshes.set(fb.id, fg);
      }
      const sc = (fb.r / 9) * (1 + Math.sin(snap.elapsed * 18 + fb.id) * 0.14);
      fg.scale.setScalar(sc);
      fg.position.set(pToX(fb.x), pToY(fb.y), 0.12);
    }
    for (const [id, fg] of this.fireballMeshes.entries()) {
      if (!aliveFbs.has(id)) {
        this.fireballsGroup.remove(fg);
        this.fireballMeshes.delete(id);
      }
    }

    // Floating popups
    const aliveIds = new Set<number>();
    for (const pop of snap.popups) {
      aliveIds.add(pop.id);
      let spr = this.popupSprites.get(pop.id);
      if (!spr) {
        spr = createLabelSprite(pop.text, {
          bg: 'rgba(28, 25, 23, 0.85)',
          border: pop.color,
          color: pop.color,
          scale: 0.015,
        });
        this.popupsGroup.add(spr);
        this.popupSprites.set(pop.id, spr);
      }
      spr.position.set(pToX(pop.x), pToY(pop.y), 1.2);
      spr.material.opacity = Math.max(0, 1 - pop.age / pop.ttl);
    }
    for (const [id, spr] of this.popupSprites.entries()) {
      if (!aliveIds.has(id)) {
        this.popupsGroup.remove(spr);
        disposeObject3D(spr);
        this.popupSprites.delete(id);
      }
    }

    // Subtle cloud drift, lava pulse, rising embers & torch flicker
    for (let i = 0; i < this.clouds.length; i++) {
      this.clouds[i].position.y += Math.sin(snap.elapsed * 0.8 + i) * 0.002;
    }
    for (let i = 0; i < this.torches.length; i++) {
      this.torches[i].intensity = 14 + Math.sin(snap.elapsed * 11 + i * 2) * 3.8;
    }
    if (this.lavaMesh) {
      const lavaMat = this.lavaMesh.material as THREE.MeshStandardMaterial;
      lavaMat.emissiveIntensity = 0.92 + Math.sin(snap.elapsed * 3.2) * 0.2;
    }
    for (let i = 0; i < this.embers.length; i++) {
      const em = this.embers[i];
      const rise = ((snap.elapsed * em.speed + em.phase) % 10);
      em.mesh.position.y = em.baseY + rise;
      em.mesh.position.x += Math.sin(snap.elapsed * 2 + em.phase) * 0.004;
    }

    // Smooth camera tracking along X
    const camCenterX = pToX(snap.camX + PLAT_LOGICAL_W * 0.5);
    this.camera.position.set(camCenterX, 9.6, 22.8);
    this.camera.lookAt(camCenterX, 7.6, 0);

    this.studio.renderer.render(this.scene, this.camera);
  }

  public get isSoftwareGl(): boolean {
    return this.studio.isSoftwareGl;
  }

  public afterDraw(cb: () => void, setTimerId: (id: number) => void) {
    this.studio.afterDraw(cb, setTimerId);
  }

  public dispose() {
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();
    disposeObject3D(this.scene);
    this.fireballCoreGeo.dispose();
    this.fireballAuraGeo.dispose();
    this.fireballCoreMat.dispose();
    this.fireballAuraMat.dispose();
    this.slimeGeo.dispose();
    this.slimeMat.dispose();
    this.textures.dispose();
    this.studio.envMap.dispose();
    this.studio.renderer.dispose();
    const dom = this.studio.renderer.domElement;
    if (dom.parentNode === this.mountEl) {
      this.mountEl.removeChild(dom);
    }
  }
}
