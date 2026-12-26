import React, { useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  MINE_BOUNDS,
  MINE_ORES_BY_TYPE,
  MINE_SPAWN_POS,
  MINE_STALL_POS,
  computeBreakDurationSeconds,
  getBaseBlockAt,
  isMineBedrock,
  isMineInBounds,
  isMineSafeZoneProtectedBlock,
  isMineableBlock,
  mineCoordKey,
  type MineBlockType,
  type MineOreType,
  type MinePickaxeSlug,
} from '../shared/mine.ts';
import type { MineRemotePlayer, MineWeeklyRankingEntry } from '../shared/types.ts';
import {
  createMineMaterialSet,
  createPickaxe3D,
  createRemoteMinerRig,
  makeMineRankingBoardTexture,
  makeMineSignTexture,
  type RemoteMinerRig,
} from '../game/mineGraphics3D.ts';
import { detectSoftwareGl } from '../game/threeShared.ts';
import { sfx } from '../lib/audio.ts';

export type MineNearStation = 'exit' | 'shop' | 'sell' | 'ranking' | null;

export interface MineTargetInfo {
  x: number;
  y: number;
  z: number;
  blockType: MineBlockType;
  progress: number; // 0..1
  canHarvest: boolean;
  requiredPickaxeName: string | null;
}

export interface MineCave3DHandle {
  applyRemoteBlockBroken: (x: number, y: number, z: number, oreType?: string) => void;
  restoreBlock: (x: number, y: number, z: number) => void;
  syncRemotePlayers: (players: MineRemotePlayer[]) => void;
  upsertRemotePlayer: (player: MineRemotePlayer) => void;
  removeRemotePlayer: (uid: string) => void;
  triggerRemoteSwing: (uid: string) => void;
  teleportToSpawn: () => void;
  setTouchMove: (dx: number, dy: number) => void;
  addTouchLook: (dx: number, dy: number) => void;
  setTouchMining: (mining: boolean) => void;
  triggerJump: () => void;
  exitPointerLock: () => void;
  updateRankingBoard: (entries: MineWeeklyRankingEntry[]) => void;
}

export interface MineCave3DProps {
  dayKey: string;
  initialMinedCoords: [number, number, number][];
  equippedPickaxe: string;
  uiLocked: boolean;
  practiceMode?: boolean;
  weeklyRanking?: MineWeeklyRankingEntry[];
  onAttemptBreak: (x: number, y: number, z: number, blockType: MineOreType) => void;
  onPracticeBreak?: (x: number, y: number, z: number, blockType: MineOreType) => void;
  onTargetChange: (target: MineTargetInfo | null) => void;
  onNearStationChange: (station: MineNearStation) => void;
  onDepthChange: (depth: number) => void;
  onPointerLockChange: (locked: boolean) => void;
  onMoveSync: (x: number, y: number, z: number, yaw: number, pitch: number) => void;
  onSwingSync: () => void;
}

interface BreakParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

const SOLID_TYPES: Exclude<MineBlockType, 'air'>[] = [
  'stone',
  'deepslate',
  'coal',
  'bronze',
  'iron',
  'silver',
  'gold',
  'emerald',
  'ruby',
  'diamond',
  'amethyst',
  'safe_stone',
  'bedrock',
];

const _tmpMatrix = new THREE.Matrix4();
const _tmpOrigin = new THREE.Vector3();
const _tmpDir = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();

export const MineCave3D = React.forwardRef<MineCave3DHandle, MineCave3DProps>(
  (
    {
      dayKey,
      initialMinedCoords,
      equippedPickaxe,
      uiLocked,
      practiceMode,
      weeklyRanking,
      onAttemptBreak,
      onPracticeBreak,
      onTargetChange,
      onNearStationChange,
      onDepthChange,
      onPointerLockChange,
      onMoveSync,
      onSwingSync,
    },
    ref,
  ) => {
    const mountRef = useRef<HTMLDivElement | null>(null);

    const propsRef = useRef({
      dayKey,
      equippedPickaxe,
      uiLocked,
      practiceMode,
      weeklyRanking,
      onAttemptBreak,
      onPracticeBreak,
      onTargetChange,
      onNearStationChange,
      onDepthChange,
      onPointerLockChange,
      onMoveSync,
      onSwingSync,
    });
    propsRef.current = {
      dayKey,
      equippedPickaxe,
      uiLocked,
      practiceMode,
      weeklyRanking,
      onAttemptBreak,
      onPracticeBreak,
      onTargetChange,
      onNearStationChange,
      onDepthChange,
      onPointerLockChange,
      onMoveSync,
      onSwingSync,
    };

    // Imperative hooks bridge
    const engineRef = useRef<{
      applyRemoteBlockBroken: (x: number, y: number, z: number, oreType?: string) => void;
      restoreBlock: (x: number, y: number, z: number) => void;
      syncRemotePlayers: (players: MineRemotePlayer[]) => void;
      upsertRemotePlayer: (player: MineRemotePlayer) => void;
      removeRemotePlayer: (uid: string) => void;
      triggerRemoteSwing: (uid: string) => void;
      teleportToSpawn: () => void;
      setTouchMove: (dx: number, dy: number) => void;
      addTouchLook: (dx: number, dy: number) => void;
      setTouchMining: (mining: boolean) => void;
      triggerJump: () => void;
      exitPointerLock: () => void;
      updateRankingBoard: (entries: MineWeeklyRankingEntry[]) => void;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      applyRemoteBlockBroken: (x, y, z, oreType) =>
        engineRef.current?.applyRemoteBlockBroken(x, y, z, oreType),
      restoreBlock: (x, y, z) => engineRef.current?.restoreBlock(x, y, z),
      syncRemotePlayers: (players) => engineRef.current?.syncRemotePlayers(players),
      upsertRemotePlayer: (player) => engineRef.current?.upsertRemotePlayer(player),
      removeRemotePlayer: (uid) => engineRef.current?.removeRemotePlayer(uid),
      triggerRemoteSwing: (uid) => engineRef.current?.triggerRemoteSwing(uid),
      teleportToSpawn: () => engineRef.current?.teleportToSpawn(),
      setTouchMove: (dx, dy) => engineRef.current?.setTouchMove(dx, dy),
      addTouchLook: (dx, dy) => engineRef.current?.addTouchLook(dx, dy),
      setTouchMining: (mining) => engineRef.current?.setTouchMining(mining),
      triggerJump: () => engineRef.current?.triggerJump(),
      exitPointerLock: () => engineRef.current?.exitPointerLock(),
      updateRankingBoard: (entries) => engineRef.current?.updateRankingBoard(entries),
    }));

    const initialMinedRef = useRef(initialMinedCoords);

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const activeDayKey = propsRef.current.dayKey;
      const isSoftwareGl = detectSoftwareGl();
      const width = Math.max(container.clientWidth, 160);
      const height = Math.max(container.clientHeight, 160);

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
      renderer.setSize(width, height, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.tabIndex = 0;
      container.replaceChildren(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#0f1116');
      scene.fog = new THREE.FogExp2('#0f1116', 0.032);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envTarget.texture;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(72, width / height, 0.08, 70);
      camera.rotation.order = 'YXZ';
      scene.add(camera);

      // Warm headlamp so deep shafts stay crisp & atmospheric (never pitch black!)
      const headlamp = new THREE.PointLight('#fff1cf', 15, 16, 1.45);
      headlamp.position.set(0, 0.1, 0.15);
      camera.add(headlamp);

      const hemi = new THREE.HemisphereLight('#c8d6e5', '#2a221c', 0.62);
      scene.add(hemi);

      const maxAnisotropy = Math.min(renderer.capabilities.getMaxAnisotropy() || 1, 8);
      const matSet = createMineMaterialSet(maxAnisotropy);
      const blockGeo = new THREE.BoxGeometry(1, 1, 1);

      // Mined block delta set (shared with server)
      const minedSet = new Set<string>();
      for (const [mx, my, mz] of initialMinedRef.current) {
        minedSet.add(mineCoordKey(mx, my, mz));
      }

      const getBlockAt = (x: number, y: number, z: number): MineBlockType => {
        if (!isMineInBounds(x, y, z)) return 'bedrock';
        if (minedSet.has(mineCoordKey(x, y, z))) return 'air';
        return getBaseBlockAt(activeDayKey, x, y, z);
      };

      const isSolidAt = (x: number, y: number, z: number): boolean => getBlockAt(x, y, z) !== 'air';

      // InstancedMesh pool per block type (culled to only air-adjacent visible blocks!)
      const MAX_PER_TYPE: Record<Exclude<MineBlockType, 'air'>, number> = {
        stone: 10000,
        deepslate: 6500,
        coal: 1800,
        bronze: 1800,
        iron: 1800,
        silver: 1400,
        gold: 1200,
        emerald: 900,
        ruby: 800,
        diamond: 750,
        amethyst: 600,
        safe_stone: 1000,
        bedrock: 4500,
      };

      const instancedByType = new Map<Exclude<MineBlockType, 'air'>, THREE.InstancedMesh>();
      const voxelsGroup = new THREE.Group();
      for (const type of SOLID_TYPES) {
        const mesh = new THREE.InstancedMesh(blockGeo, matSet.materials.get(type)!, MAX_PER_TYPE[type]);
        mesh.count = 0;
        mesh.frustumCulled = false;
        instancedByType.set(type, mesh);
        voxelsGroup.add(mesh);
      }
      scene.add(voxelsGroup);

      const rebuildVisibleVoxels = () => {
        const counts = new Map<Exclude<MineBlockType, 'air'>, number>();
        for (const t of SOLID_TYPES) counts.set(t, 0);

        for (let y = MINE_BOUNDS.minY; y <= MINE_BOUNDS.maxY; y++) {
          for (let z = MINE_BOUNDS.minZ; z <= MINE_BOUNDS.maxZ; z++) {
            for (let x = MINE_BOUNDS.minX; x <= MINE_BOUNDS.maxX; x++) {
              const b = getBlockAt(x, y, z);
              if (b === 'air') continue;

              // Neighbor visibility culling: only render blocks touching at least one air block
              const exposed =
                getBlockAt(x + 1, y, z) === 'air' ||
                getBlockAt(x - 1, y, z) === 'air' ||
                getBlockAt(x, y + 1, z) === 'air' ||
                getBlockAt(x, y - 1, z) === 'air' ||
                getBlockAt(x, y, z + 1) === 'air' ||
                getBlockAt(x, y, z - 1) === 'air';
              if (!exposed) continue;

              const idx = counts.get(b)!;
              const maxCap = MAX_PER_TYPE[b];
              if (idx >= maxCap) continue;
              _tmpMatrix.makeTranslation(x + 0.5, y + 0.5, z + 0.5);
              instancedByType.get(b)!.setMatrixAt(idx, _tmpMatrix);
              counts.set(b, idx + 1);
            }
          }
        }

        for (const t of SOLID_TYPES) {
          const mesh = instancedByType.get(t)!;
          mesh.count = counts.get(t)!;
          mesh.instanceMatrix.needsUpdate = true;
        }
      };
      rebuildVisibleVoxels();

      // Safe-zone props, signs, wooden beams, glowing lanterns & daylight exit portal
      const ownedExtraTextures: THREE.Texture[] = [];
      const timberMat = new THREE.MeshStandardMaterial({ color: '#5d3d23', roughness: 0.88 });
      const ironMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.36, metalness: 0.78 });
      const lanternMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });

      // Timber support archways along the entrance hub
      for (const tz of [-5.2, -2.0, 1.5]) {
        const beamTop = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.34, 0.36), timberMat);
        beamTop.position.set(0.5, 4.78, tz);
        scene.add(beamTop);
        for (const tx of [-4.95, 5.95]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.85, 0.34), timberMat);
          post.position.set(tx, 2.9, tz);
          scene.add(post);
        }
      }

      // Warm flickering mine torches / lanterns illuminating the safe zone & main cavern face
      const flickerLights: { light: THREE.PointLight; base: number; phase: number }[] = [];
      const torchCoords: [number, number, number, number][] = [
        [-4.6, 2.8, -4.6, 18],
        [5.6, 2.8, -4.6, 18],
        [-4.6, 2.8, 1.4, 22],
        [5.6, 2.8, 1.4, 22],
        [0.5, 3.8, 5.8, 28],
        [-4.5, 3.0, 7.5, 22],
        [5.5, 3.0, 7.5, 22],
        [0.5, -1.0, 11.5, 24],
      ];
      for (let i = 0; i < torchCoords.length; i++) {
        const [lx, ly, lz, intensity] = torchCoords[i];
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.22), lanternMat);
        bulb.position.set(lx, ly, lz);
        scene.add(bulb);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.3), ironMat);
        cap.position.set(lx, ly + 0.2, lz);
        scene.add(cap);
        // Only add actual PointLights for the most impactful lamps on software GL
        if (!isSoftwareGl || i < 5) {
          const pLight = new THREE.PointLight('#ffbe6b', intensity, 16, 1.45);
          pLight.position.set(lx, ly - 0.1, lz);
          scene.add(pLight);
          flickerLights.push({ light: pLight, base: intensity, phase: i * 1.9 });
        }
      }

      // Exit Daylight Portal at north wall (0.5, 2.5, -5.9)
      const portalGlow = new THREE.Mesh(
        new THREE.PlaneGeometry(2.6, 3.1),
        new THREE.MeshBasicMaterial({ color: '#bae6fd', side: THREE.DoubleSide }),
      );
      portalGlow.position.set(0.5, 2.55, -5.92);
      scene.add(portalGlow);

      const portalFrameTop = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.28, 0.28), timberMat);
      portalFrameTop.position.set(0.5, 4.12, -5.85);
      scene.add(portalFrameTop);
      for (const px of [-0.95, 1.95]) {
        const pPost = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.2, 0.28), timberMat);
        pPost.position.set(px, 2.6, -5.85);
        scene.add(pPost);
      }
      const exitSignTex = makeMineSignTexture('SALIDA → ALCALÁ', 'PULSA [E] PARA VOLVER', '#0c4a6e', '#38bdf8');
      ownedExtraTextures.push(exitSignTex);
      const exitSign = new THREE.Mesh(
        new THREE.PlaneGeometry(2.9, 0.9),
        new THREE.MeshBasicMaterial({ map: exitSignTex }),
      );
      exitSign.position.set(0.5, 4.45, -5.65);
      scene.add(exitSign);

      // Tienda de Picos ("FORJA DEL MINERO") Stall on the West side (-4.4, 1, -2)
      const shopGroup = new THREE.Group();
      shopGroup.position.set(-4.5, 1, -2.0);
      const counterS = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.95, 2.8), timberMat);
      counterS.position.y = 0.475;
      shopGroup.add(counterS);
      const anvil = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.36, 0.72), ironMat);
      anvil.position.set(0, 1.13, -0.7);
      shopGroup.add(anvil);
      const rackPicks: [string, number][] = [
        ['bronce', 0.1],
        ['oro', 0.55],
        ['diamante', 1.0],
      ];
      for (const [slug, rz] of rackPicks) {
        const dispPick = createPickaxe3D(slug);
        dispPick.scale.setScalar(0.85);
        dispPick.position.set(0, 1.32, rz);
        dispPick.rotation.z = 0.28;
        shopGroup.add(dispPick);
      }
      const shopSignTex = makeMineSignTexture('TIENDA DE PICOS', 'PULSA [T] O [E]', '#431407', '#fbbf24');
      ownedExtraTextures.push(shopSignTex);
      const shopSign = new THREE.Mesh(
        new THREE.PlaneGeometry(2.8, 0.88),
        new THREE.MeshBasicMaterial({ map: shopSignTex, side: THREE.DoubleSide }),
      );
      shopSign.rotation.y = Math.PI / 2;
      shopSign.position.set(0.55, 2.5, 0);
      shopGroup.add(shopSign);
      scene.add(shopGroup);

      // Punto de Venta de Minerales Stall on the East side (5.42, 1, -2)
      const sellGroup = new THREE.Group();
      sellGroup.position.set(5.42, 1, -2.0);
      const counterSell = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.95, 2.8), timberMat);
      counterSell.position.y = 0.475;
      sellGroup.add(counterSell);
      const displayGems: [number, number, string][] = [
        [-0.75, 1.15, '#facc15'],
        [-0.15, 1.18, '#10b981'],
        [0.45, 1.16, '#22d3ee'],
        [0.95, 1.14, '#c084fc'],
      ];
      for (const [gz, gy, col] of displayGems) {
        const nugget = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.22, 0),
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: 0.45,
            roughness: 0.2,
            metalness: 0.5,
          }),
        );
        nugget.position.set(0, gy, gz);
        sellGroup.add(nugget);
      }
      const sellSignTex = makeMineSignTexture('VENTA MINERALES', 'TOPE 10.000 GZC · [V]', '#064e3b', '#34d399');
      ownedExtraTextures.push(sellSignTex);
      const sellSign = new THREE.Mesh(
        new THREE.PlaneGeometry(2.8, 0.88),
        new THREE.MeshBasicMaterial({ map: sellSignTex, side: THREE.DoubleSide }),
      );
      sellSign.rotation.y = -Math.PI / 2;
      sellSign.position.set(-0.55, 2.5, 0);
      sellGroup.add(sellSign);
      scene.add(sellGroup);

      // Weekly Ranking Leaderboard Board on the north-east safe-zone wall (facing +Z)
      const rankingGroup = new THREE.Group();
      rankingGroup.position.set(3.85, 2.55, -5.72);
      const boardBack = new THREE.Mesh(new THREE.BoxGeometry(2.82, 2.22, 0.14), timberMat);
      boardBack.position.set(0, 0, -0.07);
      rankingGroup.add(boardBack);
      const goldTrimMat = new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        roughness: 0.34,
        metalness: 0.72,
      });
      const topTrim = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.12, 0.2), goldTrimMat);
      topTrim.position.set(0, 1.13, -0.02);
      rankingGroup.add(topTrim);
      const bottomTrim = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.12, 0.2), goldTrimMat);
      bottomTrim.position.set(0, -1.13, -0.02);
      rankingGroup.add(bottomTrim);
      const lampBar = new THREE.Mesh(
        new THREE.BoxGeometry(1.75, 0.08, 0.12),
        new THREE.MeshBasicMaterial({ color: '#fde68a' }),
      );
      lampBar.position.set(0, 1.24, 0.12);
      rankingGroup.add(lampBar);
      const rankingStandLeft = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.65, 0.16), timberMat);
      rankingStandLeft.position.set(-1.12, -1.65, -0.06);
      rankingGroup.add(rankingStandLeft);
      const rankingStandRight = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.65, 0.16), timberMat);
      rankingStandRight.position.set(1.12, -1.65, -0.06);
      rankingGroup.add(rankingStandRight);

      let rankingBoardTex: THREE.CanvasTexture = makeMineRankingBoardTexture(
        propsRef.current.weeklyRanking ?? [],
      );
      const rankingBoardMat = new THREE.MeshBasicMaterial({ map: rankingBoardTex });
      const rankingBoardMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.65, 2.05), rankingBoardMat);
      rankingBoardMesh.position.set(0, 0, 0.015);
      rankingGroup.add(rankingBoardMesh);
      scene.add(rankingGroup);

      const updateRankingBoardTex = (entries: MineWeeklyRankingEntry[]) => {
        const nextTex = makeMineRankingBoardTexture(entries);
        rankingBoardMat.map = nextTex;
        rankingBoardMat.needsUpdate = true;
        rankingBoardTex.dispose();
        rankingBoardTex = nextTex;
      };

      // Block selection outline wireframe & crack progress overlay cube
      const highlightEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.015, 1.015, 1.015));
      const highlightMesh = new THREE.LineSegments(
        highlightEdges,
        new THREE.LineBasicMaterial({ color: '#fef08a', transparent: true, opacity: 0.92 }),
      );
      highlightMesh.visible = false;
      scene.add(highlightMesh);

      const crackMat = new THREE.MeshBasicMaterial({
        map: matSet.crackTextures[0],
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const crackMesh = new THREE.Mesh(new THREE.BoxGeometry(1.012, 1.012, 1.012), crackMat);
      crackMesh.visible = false;
      scene.add(crackMesh);

      // First-person 3D Pickaxe viewmodel mounted directly on camera
      const pickaxeAnchor = new THREE.Group();
      pickaxeAnchor.position.set(0.46, -0.44, -0.72);
      pickaxeAnchor.rotation.set(0.28, -0.32, 0.14);
      camera.add(pickaxeAnchor);

      let currentEquippedSlug = propsRef.current.equippedPickaxe;
      let handPickaxe = createPickaxe3D(currentEquippedSlug);
      handPickaxe.scale.setScalar(0.86);
      pickaxeAnchor.add(handPickaxe);

      const swapHandPickaxe = (slug: string) => {
        if (slug === currentEquippedSlug) return;
        currentEquippedSlug = slug;
        pickaxeAnchor.remove(handPickaxe);
        handPickaxe.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            (obj.material as THREE.Material).dispose();
          }
        });
        handPickaxe = createPickaxe3D(slug);
        handPickaxe.scale.setScalar(0.86);
        pickaxeAnchor.add(handPickaxe);
      };

      // Remote players map
      const remoteRigs = new Map<string, RemoteMinerRig>();

      // Break particles pool
      const particleGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
      const particles: BreakParticle[] = [];
      const spawnBreakBurst = (x: number, y: number, z: number, colorHex: string) => {
        const count = isSoftwareGl ? 6 : 12;
        for (let i = 0; i < count; i++) {
          const pMat = new THREE.MeshStandardMaterial({
            color: colorHex,
            roughness: 0.72,
            metalness: 0.25,
          });
          const pMesh = new THREE.Mesh(particleGeo, pMat);
          pMesh.position.set(
            x + 0.5 + (Math.random() - 0.5) * 0.6,
            y + 0.5 + (Math.random() - 0.5) * 0.6,
            z + 0.5 + (Math.random() - 0.5) * 0.6,
          );
          scene.add(pMesh);
          particles.push({
            mesh: pMesh,
            vel: new THREE.Vector3(
              (Math.random() - 0.5) * 3.8,
              1.6 + Math.random() * 2.8,
              (Math.random() - 0.5) * 3.8,
            ),
            life: 0,
            maxLife: 0.38 + Math.random() * 0.24,
          });
        }
      };

      // Player physics state (feet position)
      const playerPos = new THREE.Vector3(MINE_SPAWN_POS.x + 0.5, MINE_SPAWN_POS.y, MINE_SPAWN_POS.z);
      let playerVelY = 0;
      let onGround = true;
      let yaw = MINE_SPAWN_POS.yaw; // Facing +Z toward the cavern
      let pitch = -0.06;

      const PLAYER_HALF_W = 0.23;
      const PLAYER_HEIGHT = 1.62;
      const EYE_HEIGHT = 1.48;
      const MOVE_SPEED = 4.95;
      const GRAVITY = -21.0;
      const JUMP_VEL = 7.85;

      let coyoteTimer = 0;
      let jumpBufferTimer = 0;
      let autoJumpCooldown = 0;
      let prevUiLocked = false;

      const boxCollidesAt = (cx: number, feetY: number, cz: number): boolean => {
        const minBx = Math.floor(cx - PLAYER_HALF_W);
        const maxBx = Math.floor(cx + PLAYER_HALF_W);
        const minBy = Math.floor(feetY + 0.02);
        const maxBy = Math.floor(feetY + PLAYER_HEIGHT - 0.02);
        const minBz = Math.floor(cz - PLAYER_HALF_W);
        const maxBz = Math.floor(cz + PLAYER_HALF_W);
        for (let by = minBy; by <= maxBy; by++) {
          for (let bz = minBz; bz <= maxBz; bz++) {
            for (let bx = minBx; bx <= maxBx; bx++) {
              if (isSolidAt(bx, by, bz)) return true;
            }
          }
        }
        return false;
      };

      const findHighestFloorTop = (cx: number, cz: number, prevFeetY: number, nextFeetY: number): number | null => {
        const minBx = Math.floor(cx - PLAYER_HALF_W);
        const maxBx = Math.floor(cx + PLAYER_HALF_W);
        const minBz = Math.floor(cz - PLAYER_HALF_W);
        const maxBz = Math.floor(cz + PLAYER_HALF_W);
        const minBy = Math.floor(nextFeetY);
        const maxBy = Math.floor(prevFeetY + 0.04);
        let bestTop: number | null = null;
        for (let by = maxBy; by >= minBy; by--) {
          const topY = by + 1;
          if (topY > prevFeetY + 0.06) continue;
          for (let bz = minBz; bz <= maxBz; bz++) {
            for (let bx = minBx; bx <= maxBx; bx++) {
              if (isSolidAt(bx, by, bz)) {
                if (bestTop === null || topY > bestTop) bestTop = topY;
              }
            }
          }
          if (bestTop !== null) return bestTop;
        }
        return null;
      };

      const findLowestCeilingBottom = (cx: number, cz: number, prevFeetY: number, nextFeetY: number): number | null => {
        const minBx = Math.floor(cx - PLAYER_HALF_W);
        const maxBx = Math.floor(cx + PLAYER_HALF_W);
        const minBz = Math.floor(cz - PLAYER_HALF_W);
        const maxBz = Math.floor(cz + PLAYER_HALF_W);
        const minBy = Math.floor(prevFeetY + PLAYER_HEIGHT - 0.02);
        const maxBy = Math.floor(nextFeetY + PLAYER_HEIGHT);
        for (let by = minBy; by <= maxBy; by++) {
          for (let bz = minBz; bz <= maxBz; bz++) {
            for (let bx = minBx; bx <= maxBx; bx++) {
              if (isSolidAt(bx, by, bz)) return by;
            }
          }
        }
        return null;
      };

      // Fast mathematical 3D DDA voxel raycast (Minecraft exact block targeting!)
      const raycastVoxel = (maxDist = 5.4): { x: number; y: number; z: number; block: MineBlockType } | null => {
        _tmpOrigin.copy(camera.position);
        camera.getWorldDirection(_tmpDir).normalize();

        let vx = Math.floor(_tmpOrigin.x);
        let vy = Math.floor(_tmpOrigin.y);
        let vz = Math.floor(_tmpOrigin.z);

        const stepX = _tmpDir.x >= 0 ? 1 : -1;
        const stepY = _tmpDir.y >= 0 ? 1 : -1;
        const stepZ = _tmpDir.z >= 0 ? 1 : -1;

        const tDeltaX = _tmpDir.x === 0 ? Infinity : Math.abs(1 / _tmpDir.x);
        const tDeltaY = _tmpDir.y === 0 ? Infinity : Math.abs(1 / _tmpDir.y);
        const tDeltaZ = _tmpDir.z === 0 ? Infinity : Math.abs(1 / _tmpDir.z);

        let tMaxX =
          _tmpDir.x === 0
            ? Infinity
            : ((stepX > 0 ? vx + 1 : vx) - _tmpOrigin.x) / _tmpDir.x;
        let tMaxY =
          _tmpDir.y === 0
            ? Infinity
            : ((stepY > 0 ? vy + 1 : vy) - _tmpOrigin.y) / _tmpDir.y;
        let tMaxZ =
          _tmpDir.z === 0
            ? Infinity
            : ((stepZ > 0 ? vz + 1 : vz) - _tmpOrigin.z) / _tmpDir.z;

        let t = 0;
        while (t <= maxDist) {
          const b = getBlockAt(vx, vy, vz);
          if (b !== 'air') {
            return { x: vx, y: vy, z: vz, block: b };
          }
          if (tMaxX < tMaxY) {
            if (tMaxX < tMaxZ) {
              vx += stepX;
              t = tMaxX;
              tMaxX += tDeltaX;
            } else {
              vz += stepZ;
              t = tMaxZ;
              tMaxZ += tDeltaZ;
            }
          } else {
            if (tMaxY < tMaxZ) {
              vy += stepY;
              t = tMaxY;
              tMaxY += tDeltaY;
            } else {
              vz += stepZ;
              t = tMaxZ;
              tMaxZ += tDeltaZ;
            }
          }
        }
        return null;
      };

      // Input handling (keyboard + pointer lock + drag-look fallback + mobile touch)
      const keys = new Set<string>();
      let mouseMining = false;
      let touchMining = false;
      let touchMoveX = 0;
      let touchMoveY = 0;
      let pointerLocked = false;
      let isDraggingLook = false;
      let lastDragX = 0;
      let lastDragY = 0;

      const clearAllInputs = () => {
        keys.clear();
        mouseMining = false;
        touchMining = false;
        touchMoveX = 0;
        touchMoveY = 0;
        isDraggingLook = false;
        jumpBufferTimer = 0;
      };

      const onKeyDown = (e: KeyboardEvent) => {
        if (propsRef.current.uiLocked) return;
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
          e.preventDefault();
          e.stopPropagation();
        }
        if (e.code === 'Space') {
          if (document.activeElement instanceof HTMLButtonElement) {
            document.activeElement.blur();
          }
          if (!e.repeat) {
            jumpBufferTimer = 0.14;
          }
        }
        keys.add(e.code);
      };
      const onKeyUp = (e: KeyboardEvent) => {
        keys.delete(e.code);
      };

      const onPointerLockChangeDom = () => {
        pointerLocked = document.pointerLockElement === renderer.domElement;
        propsRef.current.onPointerLockChange(pointerLocked);
      };

      const onMouseMove = (e: MouseEvent) => {
        if (propsRef.current.uiLocked) return;
        if (pointerLocked) {
          yaw -= e.movementX * 0.0024;
          pitch = Math.max(-1.42, Math.min(1.42, pitch - e.movementY * 0.0024));
        } else if (isDraggingLook) {
          const dx = e.clientX - lastDragX;
          const dy = e.clientY - lastDragY;
          lastDragX = e.clientX;
          lastDragY = e.clientY;
          yaw -= dx * 0.0042;
          pitch = Math.max(-1.42, Math.min(1.42, pitch - dy * 0.0042));
        }
      };

      const onMouseDown = (e: MouseEvent) => {
        if (propsRef.current.uiLocked) return;
        if (e.button === 0) {
          if (document.activeElement instanceof HTMLButtonElement) {
            document.activeElement.blur();
          }
          mouseMining = true;
          isDraggingLook = true;
          lastDragX = e.clientX;
          lastDragY = e.clientY;
          // Request pointer lock cleanly for true Minecraft mouse look (silently ignores iframe blocks)
          if (!pointerLocked && document.pointerLockElement !== renderer.domElement) {
            try {
              const res = renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
              if (res && typeof res.catch === 'function') res.catch(() => {});
            } catch {
              // fallback drag-to-look works automatically
            }
          }
        }
      };

      const onMouseUp = (e: MouseEvent) => {
        if (e.button === 0) {
          mouseMining = false;
          isDraggingLook = false;
        }
      };

      const onWindowBlur = () => {
        clearAllInputs();
      };

      const onVisibilityChange = () => {
        if (document.hidden) clearAllInputs();
      };

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onWindowBlur);
      document.addEventListener('visibilitychange', onVisibilityChange);
      document.addEventListener('pointerlockchange', onPointerLockChangeDom);
      window.addEventListener('mousemove', onMouseMove);
      renderer.domElement.addEventListener('mousedown', onMouseDown);
      window.addEventListener('mouseup', onMouseUp);

      // Expose imperative engine methods to parent modal
      engineRef.current = {
        applyRemoteBlockBroken: (x, y, z, oreType) => {
          const k = mineCoordKey(x, y, z);
          if (minedSet.has(k)) return;
          minedSet.add(k);
          rebuildVisibleVoxels();
          const def = oreType ? MINE_ORES_BY_TYPE.get(oreType as MineOreType) : null;
          spawnBreakBurst(x, y, z, def?.veinColor ?? '#8b8e93');
        },
        restoreBlock: (x, y, z) => {
          const k = mineCoordKey(x, y, z);
          if (!minedSet.has(k)) return;
          minedSet.delete(k);
          rebuildVisibleVoxels();
        },
        syncRemotePlayers: (players) => {
          const keep = new Set(players.map((p) => p.uid));
          for (const [uid, rig] of remoteRigs.entries()) {
            if (!keep.has(uid)) {
              scene.remove(rig.group);
              remoteRigs.delete(uid);
            }
          }
          for (const p of players) {
            engineRef.current?.upsertRemotePlayer(p);
          }
        },
        upsertRemotePlayer: (p) => {
          let rig = remoteRigs.get(p.uid);
          if (!rig) {
            rig = createRemoteMinerRig(p.nickname, p.shirtColor, p.pickaxeSlug);
            rig.group.position.set(p.x, p.y, p.z);
            rig.targetPos.set(p.x, p.y, p.z);
            rig.targetYaw = p.yaw;
            scene.add(rig.group);
            remoteRigs.set(p.uid, rig);
          } else {
            rig.targetPos.set(p.x, p.y, p.z);
            rig.targetYaw = p.yaw;
            rig.setPickaxe(p.pickaxeSlug);
          }
        },
        removeRemotePlayer: (uid) => {
          const rig = remoteRigs.get(uid);
          if (rig) {
            scene.remove(rig.group);
            remoteRigs.delete(uid);
          }
        },
        triggerRemoteSwing: (uid) => {
          const rig = remoteRigs.get(uid);
          if (rig) rig.swingTimer = 0.28;
        },
        teleportToSpawn: () => {
          playerPos.set(MINE_SPAWN_POS.x + 0.5, MINE_SPAWN_POS.y, MINE_SPAWN_POS.z);
          playerVelY = 0;
          onGround = true;
          yaw = MINE_SPAWN_POS.yaw;
          pitch = -0.06;
        },
        setTouchMove: (dx, dy) => {
          touchMoveX = dx;
          touchMoveY = dy;
        },
        addTouchLook: (dx, dy) => {
          yaw -= dx * 0.0052;
          pitch = Math.max(-1.42, Math.min(1.42, pitch - dy * 0.0052));
        },
        setTouchMining: (mining) => {
          touchMining = mining;
        },
        triggerJump: () => {
          jumpBufferTimer = 0.14;
        },
        exitPointerLock: () => {
          if (document.pointerLockElement === renderer.domElement) {
            document.exitPointerLock?.();
          }
        },
        updateRankingBoard: (entries) => {
          updateRankingBoardTex(entries);
        },
      };

      // Mining & animation loop state
      let mineTargetKey = '';
      let mineProgress = 0;
      let swingPhase = 0;
      let bobPhase = 0;
      let lastClinkAt = 0;
      let lastMoveSyncAt = 0;
      let lastEmittedTargetSig = '';
      let lastEmittedStation: MineNearStation = null;
      let lastEmittedDepth = 0;
      let lastSwingSyncAt = 0;
      let lastPracticeNotifyAt = 0;

      let disposed = false;
      let rafId = 0;
      let timerId = 0;
      let lastTime = performance.now();

      const ro = new ResizeObserver((entries) => {
        if (disposed) return;
        const rect = entries[0]?.contentRect;
        if (!rect || rect.width < 10 || rect.height < 10) return;
        camera.aspect = rect.width / rect.height;
        camera.updateProjectionMatrix();
        renderer.setSize(rect.width, rect.height, false);
      });
      ro.observe(container);

      const scheduleNext = () => {
        if (disposed) return;
        if (isSoftwareGl) {
          timerId = window.setTimeout(() => {
            rafId = window.requestAnimationFrame(tick);
          }, 36);
        } else {
          rafId = window.requestAnimationFrame(tick);
        }
      };

      const tick = (now: number) => {
        if (disposed) return;
        const dt = Math.min((now - lastTime) / 1000, 0.04);
        lastTime = now;

        // Clear any stuck movement/mining state when opening/closing subpanels
        if (propsRef.current.uiLocked && !prevUiLocked) {
          clearAllInputs();
        }
        prevUiLocked = propsRef.current.uiLocked;

        coyoteTimer = Math.max(0, coyoteTimer - dt);
        jumpBufferTimer = Math.max(0, jumpBufferTimer - dt);
        autoJumpCooldown = Math.max(0, autoJumpCooldown - dt);

        // Swap hand pickaxe if player equipped a new one in the shop
        swapHandPickaxe(propsRef.current.equippedPickaxe);

        // Flickering warm lantern light
        for (const f of flickerLights) {
          f.light.intensity = f.base + Math.sin(now * 0.008 + f.phase) * 1.8 + Math.cos(now * 0.017 + f.phase) * 0.9;
        }

        // Camera orientation
        camera.rotation.y = yaw;
        camera.rotation.x = pitch;

        // Auto-unstick if player is ever overlapping a solid voxel
        if (boxCollidesAt(playerPos.x, playerPos.y, playerPos.z)) {
          if (!boxCollidesAt(playerPos.x, playerPos.y + 0.25, playerPos.z)) {
            playerPos.y += 0.25;
          } else if (!boxCollidesAt(playerPos.x, Math.floor(playerPos.y) + 1.0, playerPos.z)) {
            playerPos.y = Math.floor(playerPos.y) + 1.0;
          } else if (!boxCollidesAt(playerPos.x, Math.floor(playerPos.y) + 2.0, playerPos.z)) {
            playerPos.y = Math.floor(playerPos.y) + 2.0;
          } else {
            playerPos.set(MINE_SPAWN_POS.x + 0.5, MINE_SPAWN_POS.y, MINE_SPAWN_POS.z);
          }
          playerVelY = 0;
        }

        // Movement input
        let moveX = propsRef.current.uiLocked ? 0 : touchMoveX;
        let moveZ = propsRef.current.uiLocked ? 0 : touchMoveY; // touch joystick up = negative dy -> forward
        if (!propsRef.current.uiLocked) {
          if (keys.has('KeyW') || keys.has('ArrowUp')) moveZ -= 1;
          if (keys.has('KeyS') || keys.has('ArrowDown')) moveZ += 1;
          if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
          if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;
        }
        const moveLen = Math.hypot(moveX, moveZ);
        if (moveLen > 1) {
          moveX /= moveLen;
          moveZ /= moveLen;
        }

        // Process jump (coyote time + jump buffer makes jumping feel super crisp!)
        const isMiningNow = (mouseMining || touchMining) && !propsRef.current.uiLocked;
        if (!propsRef.current.uiLocked && jumpBufferTimer > 0 && (onGround || coyoteTimer > 0)) {
          playerVelY = JUMP_VEL;
          onGround = false;
          coyoteTimer = 0;
          jumpBufferTimer = 0;
          sfx.jump();
        } else if (
          !propsRef.current.uiLocked &&
          onGround &&
          keys.has('Space') &&
          !isMiningNow
        ) {
          // Smooth continuous jump if Space is held while landing (no getting stuck!)
          playerVelY = JUMP_VEL;
          onGround = false;
          coyoteTimer = 0;
          sfx.jump();
        }

        const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? MOVE_SPEED * 0.56 : MOVE_SPEED;
        _forward.set(-Math.sin(yaw), 0, -Math.cos(yaw)).normalize();
        _right.set(Math.cos(yaw), 0, -Math.sin(yaw)).normalize();

        const dx = (_right.x * moveX + _forward.x * -moveZ) * speed * dt;
        const dz = (_right.z * moveX + _forward.z * -moveZ) * speed * dt;

        // Axis-separated collision for silky wall sliding
        let blockedX = false;
        let blockedZ = false;
        if (Math.abs(dx) > 0.0001) {
          if (!boxCollidesAt(playerPos.x + dx, playerPos.y, playerPos.z)) {
            playerPos.x += dx;
          } else {
            blockedX = true;
          }
        }
        if (Math.abs(dz) > 0.0001) {
          if (!boxCollidesAt(playerPos.x, playerPos.y, playerPos.z + dz)) {
            playerPos.z += dz;
          } else {
            blockedZ = true;
          }
        }

        // Smooth auto-jump up 1-block walkable steps (both mobile & PC) when not mining
        if (
          (blockedX || blockedZ) &&
          onGround &&
          !isMiningNow &&
          autoJumpCooldown <= 0 &&
          moveLen > 0.48
        ) {
          const dirLen = Math.hypot(dx, dz) || 1;
          const probeX = (dx / dirLen) * 0.34;
          const probeZ = (dz / dirLen) * 0.34;
          if (!boxCollidesAt(playerPos.x + probeX, playerPos.y + 1.04, playerPos.z + probeZ)) {
            playerVelY = JUMP_VEL * 0.94;
            onGround = false;
            coyoteTimer = 0;
            autoJumpCooldown = 0.28;
            sfx.jump();
          }
        }

        // Vertical gravity with exact swept floor/ceiling snap
        const prevY = playerPos.y;
        playerVelY = Math.max(-28, playerVelY + GRAVITY * dt);
        const nextY = prevY + playerVelY * dt;
        if (playerVelY <= 0) {
          const floorTop = findHighestFloorTop(playerPos.x, playerPos.z, prevY, nextY);
          if (floorTop !== null && nextY <= floorTop) {
            playerPos.y = floorTop;
            playerVelY = 0;
            onGround = true;
            coyoteTimer = 0.12;
          } else if (boxCollidesAt(playerPos.x, nextY, playerPos.z)) {
            playerPos.y = Math.floor(prevY + 0.04);
            playerVelY = 0;
            onGround = true;
            coyoteTimer = 0.12;
          } else {
            playerPos.y = nextY;
            onGround = false;
          }
        } else {
          const ceilBottom = findLowestCeilingBottom(playerPos.x, playerPos.z, prevY, nextY);
          if (ceilBottom !== null && nextY + PLAYER_HEIGHT >= ceilBottom) {
            playerPos.y = Math.max(prevY, ceilBottom - PLAYER_HEIGHT - 0.002);
            playerVelY = 0;
          } else if (boxCollidesAt(playerPos.x, nextY, playerPos.z)) {
            playerVelY = 0;
          } else {
            playerPos.y = nextY;
            onGround = false;
          }
        }

        // Fail-safe guard so player can never drop below bedrock
        if (playerPos.y < MINE_BOUNDS.minY + 0.5) {
          playerPos.set(MINE_SPAWN_POS.x + 0.5, MINE_SPAWN_POS.y, MINE_SPAWN_POS.z);
          playerVelY = 0;
          onGround = true;
        }

        // Walking head-bob
        const moving = moveLen > 0.15 && onGround;
        if (moving) bobPhase += dt * 10.5;
        camera.position.set(
          playerPos.x,
          playerPos.y + EYE_HEIGHT + (moving ? Math.sin(bobPhase) * 0.045 : 0),
          playerPos.z,
        );

        // Emit depth & nearby safe-zone stations
        const depth = Math.max(0, Math.round(1 - playerPos.y));
        if (depth !== lastEmittedDepth) {
          lastEmittedDepth = depth;
          propsRef.current.onDepthChange(depth);
        }

        let nearStation: MineNearStation = null;
        if (
          Math.hypot(playerPos.x - (MINE_STALL_POS.exit.x + 0.5), playerPos.z - MINE_STALL_POS.exit.z) <=
            MINE_STALL_POS.exit.radius &&
          playerPos.y >= -1 &&
          playerPos.y <= 3
        ) {
          nearStation = 'exit';
        } else if (
          Math.hypot(playerPos.x - MINE_STALL_POS.shop.x, playerPos.z - MINE_STALL_POS.shop.z) <=
            MINE_STALL_POS.shop.radius &&
          playerPos.y >= -1 &&
          playerPos.y <= 3
        ) {
          nearStation = 'shop';
        } else if (
          Math.hypot(playerPos.x - MINE_STALL_POS.sell.x, playerPos.z - MINE_STALL_POS.sell.z) <=
            MINE_STALL_POS.sell.radius &&
          playerPos.y >= -1 &&
          playerPos.y <= 3
        ) {
          nearStation = 'sell';
        } else if (
          Math.hypot(playerPos.x - MINE_STALL_POS.ranking.x, playerPos.z - MINE_STALL_POS.ranking.z) <=
            MINE_STALL_POS.ranking.radius &&
          playerPos.y >= -1 &&
          playerPos.y <= 3
        ) {
          nearStation = 'ranking';
        }
        if (nearStation !== lastEmittedStation) {
          lastEmittedStation = nearStation;
          propsRef.current.onNearStationChange(nearStation);
        }

        // Raycast targeted voxel block
        const hit = raycastVoxel(5.6);
        const isMining = (mouseMining || touchMining) && !propsRef.current.uiLocked;

        if (hit) {
          highlightMesh.visible = true;
          highlightMesh.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);

          const key = mineCoordKey(hit.x, hit.y, hit.z);
          if (key !== mineTargetKey) {
            mineTargetKey = key;
            mineProgress = 0;
          }

          const mineable =
            isMineableBlock(hit.block) &&
            !isMineBedrock(hit.x, hit.y, hit.z) &&
            !isMineSafeZoneProtectedBlock(hit.x, hit.y, hit.z);

          let canHarvest = false;
          let reqName: string | null = null;
          let breakSec = 999;
          if (mineable) {
            const dur = computeBreakDurationSeconds(
              hit.block as MineOreType,
              propsRef.current.equippedPickaxe as MinePickaxeSlug,
            );
            canHarvest = dur.canHarvest;
            reqName = dur.requiredPickaxeName;
            breakSec = dur.seconds;
          }

          if (isMining && mineable && canHarvest) {
            if (propsRef.current.practiceMode) {
              mineProgress = 0;
              crackMesh.visible = false;
              if (now - lastPracticeNotifyAt > 1400) {
                lastPracticeNotifyAt = now;
                propsRef.current.onPracticeBreak?.(hit.x, hit.y, hit.z, hit.block as MineOreType);
              }
            } else {
              mineProgress = Math.min(1, mineProgress + dt / breakSec);
              crackMesh.visible = true;
              crackMesh.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
              const stageIdx = Math.min(9, Math.floor(mineProgress * 10));
              crackMat.map = matSet.crackTextures[stageIdx];
              crackMat.needsUpdate = true;

              if (now - lastClinkAt > 240) {
                lastClinkAt = now;
                sfx.mineClink();
              }
              if (now - lastSwingSyncAt > 260) {
                lastSwingSyncAt = now;
                propsRef.current.onSwingSync();
              }

              if (mineProgress >= 1) {
                const brokenType = hit.block as MineOreType;
                const def = MINE_ORES_BY_TYPE.get(brokenType)!;
                spawnBreakBurst(hit.x, hit.y, hit.z, def.valueGzc > 0 ? def.veinColor : def.color);
                if (def.valueGzc >= 195) sfx.mineRareOre();
                else sfx.mineBreak();

                // Optimistic local removal + neighbor reveal + server claim!
                minedSet.add(key);
                rebuildVisibleVoxels();
                propsRef.current.onAttemptBreak(hit.x, hit.y, hit.z, brokenType);
                mineProgress = 0;
                crackMesh.visible = false;
              }
            }
          } else {
            mineProgress = Math.max(0, mineProgress - dt * 2.5);
            crackMesh.visible = false;
          }

          const tSig = `${key}|${hit.block}|${Math.round(mineProgress * 20)}|${canHarvest}`;
          if (tSig !== lastEmittedTargetSig) {
            lastEmittedTargetSig = tSig;
            propsRef.current.onTargetChange({
              x: hit.x,
              y: hit.y,
              z: hit.z,
              blockType: hit.block,
              progress: mineProgress,
              canHarvest,
              requiredPickaxeName: reqName,
            });
          }
        } else {
          highlightMesh.visible = false;
          crackMesh.visible = false;
          mineTargetKey = '';
          mineProgress = 0;
          if (lastEmittedTargetSig !== 'none') {
            lastEmittedTargetSig = 'none';
            propsRef.current.onTargetChange(null);
          }
        }

        // First-person pickaxe swing & idle bob animation
        if (isMining) {
          swingPhase += dt * 15;
          const chop = Math.sin(swingPhase);
          pickaxeAnchor.rotation.set(0.28 + chop * 0.72, -0.32 - Math.abs(chop) * 0.14, 0.14 + chop * 0.22);
          pickaxeAnchor.position.set(
            0.46 - Math.max(0, chop) * 0.08,
            -0.44 + chop * 0.05,
            -0.72 - Math.max(0, chop) * 0.18,
          );
        } else {
          swingPhase = 0;
          const idleY = moving ? Math.cos(bobPhase * 2) * 0.025 : Math.sin(now * 0.0025) * 0.012;
          pickaxeAnchor.rotation.set(
            THREE.MathUtils.damp(pickaxeAnchor.rotation.x, 0.28, 12, dt),
            THREE.MathUtils.damp(pickaxeAnchor.rotation.y, -0.32, 12, dt),
            THREE.MathUtils.damp(pickaxeAnchor.rotation.z, 0.14, 12, dt),
          );
          pickaxeAnchor.position.set(
            THREE.MathUtils.damp(pickaxeAnchor.position.x, 0.46, 12, dt),
            THREE.MathUtils.damp(pickaxeAnchor.position.y, -0.44 + idleY, 12, dt),
            THREE.MathUtils.damp(pickaxeAnchor.position.z, -0.72, 12, dt),
          );
        }

        // Update break particles
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.life += dt;
          if (p.life >= p.maxLife) {
            scene.remove(p.mesh);
            (p.mesh.material as THREE.Material).dispose();
            particles.splice(i, 1);
            continue;
          }
          p.vel.y += -14 * dt;
          p.mesh.position.addScaledVector(p.vel, dt);
          p.mesh.rotation.x += dt * 7;
          p.mesh.rotation.y += dt * 5;
          const s = 1 - p.life / p.maxLife;
          p.mesh.scale.setScalar(s);
        }

        // Smooth remote player interpolation
        for (const rig of remoteRigs.values()) {
          rig.group.position.lerp(rig.targetPos, 1 - Math.exp(-10 * dt));
          rig.group.rotation.y = THREE.MathUtils.damp(rig.group.rotation.y, rig.targetYaw, 10, dt);
          if (rig.swingTimer > 0) {
            rig.swingTimer = Math.max(0, rig.swingTimer - dt);
            rig.pickaxePivot.rotation.x = Math.sin(rig.swingTimer * 26) * 0.95;
          } else {
            rig.pickaxePivot.rotation.x = THREE.MathUtils.damp(rig.pickaxePivot.rotation.x, 0, 10, dt);
          }
        }

        // Broadcast local miner position over WebSocket (throttled ~10 Hz)
        if (now - lastMoveSyncAt > 110) {
          lastMoveSyncAt = now;
          propsRef.current.onMoveSync(playerPos.x, playerPos.y, playerPos.z, yaw, pitch);
        }

        renderer.render(scene, camera);
        scheduleNext();
      };

      rafId = window.requestAnimationFrame(tick);

      return () => {
        disposed = true;
        window.cancelAnimationFrame(rafId);
        window.clearTimeout(timerId);
        ro.disconnect();
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onWindowBlur);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        document.removeEventListener('pointerlockchange', onPointerLockChangeDom);
        window.removeEventListener('mousemove', onMouseMove);
        renderer.domElement.removeEventListener('mousedown', onMouseDown);
        window.removeEventListener('mouseup', onMouseUp);
        if (document.pointerLockElement === renderer.domElement) {
          document.exitPointerLock?.();
        }
        for (const p of particles) {
          (p.mesh.material as THREE.Material).dispose();
        }
        particleGeo.dispose();
        blockGeo.dispose();
        highlightEdges.dispose();
        (highlightMesh.material as THREE.Material).dispose();
        (crackMesh.geometry as THREE.BufferGeometry).dispose();
        crackMat.dispose();
        matSet.dispose();
        rankingBoardTex.dispose();
        rankingBoardMat.dispose();
        goldTrimMat.dispose();
        for (const t of ownedExtraTextures) t.dispose();
        envTarget.dispose();
        scene.environment = null;
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
        engineRef.current = null;
      };
    }, [dayKey]);

    return (
      <div
        ref={mountRef}
        className="w-full h-full overflow-hidden touch-none select-none cursor-crosshair"
      />
    );
  },
);

MineCave3D.displayName = 'MineCave3D';
