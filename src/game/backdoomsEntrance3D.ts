import * as THREE from 'three';
import { BACKDOOMS_ENTRANCE_SPOT, BACKDOOMS_NAME } from '../shared/backdooms.ts';
import { createLabelSprite } from './threeShared.ts';
import { getTerrainHeight, to3DX, to3DZ } from './alcalaModels3D.ts';

function makeYellowWallpaperCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c8af5c';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i++) {
    const x = i * 32;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(155,126,48,0.28)' : 'rgba(225,204,116,0.2)';
    ctx.fillRect(x, 0, 32, 256);
    ctx.strokeStyle = 'rgba(116,92,32,0.26)';
    ctx.lineWidth = 2;
    for (let y = 16; y < 256; y += 32) {
      ctx.beginPath();
      ctx.moveTo(x + 8, y + 8);
      ctx.lineTo(x + 16, y - 6);
      ctx.lineTo(x + 24, y + 8);
      ctx.stroke();
    }
  }
  const grad = ctx.createLinearGradient(0, 180, 0, 256);
  grad.addColorStop(0, 'rgba(60,48,20,0)');
  grad.addColorStop(1, 'rgba(48,38,16,0.48)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 180, 256, 76);
  return c;
}

export function buildBackdoomsEntrance3D(maxAnisotropy = 8): {
  group: THREE.Group;
  hitProxies: THREE.Object3D[];
  circleColliders: Array<{ cx: number; cy: number; r: number }>;
  animate: (elapsed: number) => void;
} {
  const group = new THREE.Group();
  const wx = to3DX(BACKDOOMS_ENTRANCE_SPOT.x);
  const wz = to3DZ(BACKDOOMS_ENTRANCE_SPOT.y);
  const groundY = getTerrainHeight(BACKDOOMS_ENTRANCE_SPOT.x, BACKDOOMS_ENTRANCE_SPOT.y);
  group.position.set(wx, groundY, wz);

  const wallTex = new THREE.CanvasTexture(makeYellowWallpaperCanvas());
  wallTex.colorSpace = THREE.SRGBColorSpace;
  wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;
  wallTex.repeat.set(1.2, 1.2);
  wallTex.anisotropy = maxAnisotropy;

  const yellowWallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    roughness: 0.88,
    metalness: 0.04,
  });
  const baseboardMat = new THREE.MeshStandardMaterial({
    color: 0x3a2e1a,
    roughness: 0.72,
    metalness: 0.1,
  });
  const metalTrimMat = new THREE.MeshStandardMaterial({
    color: 0x52524e,
    roughness: 0.45,
    metalness: 0.72,
  });
  const carpetMat = new THREE.MeshStandardMaterial({
    color: 0x8a7536,
    roughness: 0.96,
    metalness: 0.02,
  });
  const interiorGlowMat = new THREE.MeshStandardMaterial({
    color: 0xc2a846,
    emissive: 0xa68928,
    emissiveIntensity: 0.95,
    roughness: 0.9,
  });
  const fluorMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0xfff2a8,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });

  // Damp yellowed carpet threshold spilling onto the meadow grass (sunken slightly to prevent float)
  const carpet = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.45, 6.2), carpetMat);
  carpet.position.set(0, -0.1, 0.4);
  carpet.receiveShadow = true;
  group.add(carpet);

  // Backrooms structural arch pillars left & right
  const pillarGeo = new THREE.BoxGeometry(1.75, 5.9, 2.8);
  const leftPillar = new THREE.Mesh(pillarGeo, yellowWallMat);
  leftPillar.position.set(-2.95, 2.45, 0);
  leftPillar.castShadow = true;
  leftPillar.receiveShadow = true;
  const rightPillar = new THREE.Mesh(pillarGeo, yellowWallMat);
  rightPillar.position.set(2.95, 2.45, 0);
  rightPillar.castShadow = true;
  rightPillar.receiveShadow = true;
  group.add(leftPillar, rightPillar);

  // Baseboards along bottom of pillars (extending into terrain)
  const baseGeo = new THREE.BoxGeometry(1.88, 0.72, 2.92);
  for (const px of [-2.95, 2.95]) {
    const base = new THREE.Mesh(baseGeo, baseboardMat);
    base.position.set(px, 0.06, 0);
    group.add(base);
  }

  // Heavy top drop-ceiling lintel + rusted industrial steel cornice
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(7.9, 1.55, 3.15), yellowWallMat);
  lintel.position.set(0, 5.45, 0);
  lintel.castShadow = true;
  lintel.receiveShadow = true;
  group.add(lintel);

  const steelBand = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.34, 3.35), metalTrimMat);
  steelBand.position.set(0, 6.22, 0);
  group.add(steelBand);

  // Dark hazard yellow/black threshold header bar
  const frameBar = new THREE.Mesh(new THREE.BoxGeometry(4.45, 0.24, 0.35), metalTrimMat);
  frameBar.position.set(0, 4.6, 1.48);
  group.add(frameBar);

  // Inner liminal hallway depth recess (glowing eerie mustard yellow with recessed dark perspective)
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 4.65), interiorGlowMat);
  backWall.position.set(0, 2.38, -1.32);
  group.add(backWall);

  // Two dark inner doorway strips creating hypnotic corridor depth illusion
  const sideShadowMat = new THREE.MeshStandardMaterial({
    color: 0x453918,
    roughness: 0.92,
  });
  for (const sx of [-2.02, 2.02]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.6, 2.7), sideShadowMat);
    side.position.set(sx, 2.35, -0.05);
    group.add(side);
  }
  const innerDoorway = new THREE.Mesh(
    new THREE.PlaneGeometry(1.7, 3.4),
    new THREE.MeshBasicMaterial({ color: 0x1a1508 }),
  );
  innerDoorway.position.set(0, 1.78, -1.26);
  group.add(innerDoorway);

  // Buzzing flickering fluorescent ceiling tube visible inside the doorway overhang
  const tube = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 0.42), fluorMat);
  tube.position.set(0, 4.52, 0.1);
  group.add(tube);

  const glowLight = new THREE.PointLight(0xffdf6a, 12, 16, 1.8);
  glowLight.position.set(0, 3.8, 1.0);
  group.add(glowLight);

  // Subtle floor warning rim leading inside
  const rim = new THREE.Mesh(
    new THREE.RingGeometry(1.9, 2.35, 32),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  rim.rotation.x = -Math.PI / 2;
  rim.position.set(0, 0.15, 2.2);
  group.add(rim);

  // Crisp floating label banner
  const banner = createLabelSprite(BACKDOOMS_NAME, {
    bg: 'rgba(34, 28, 10, 0.92)',
    border: 'rgba(250, 204, 21, 0.85)',
    color: '#FEF08A',
    subText: 'Terror · Mapa diario 10:00',
    subColor: '#FDE68A',
    scale: 0.038,
  });
  banner.position.set(0, 8.2, 0);
  group.add(banner);

  // Generous invisible tap hitbox covering the arch for effortless mobile tapping
  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(9.6, 8.2, 6.4),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.set(0, 3.8, 0.4);
  hitProxy.userData = { kind: 'backdooms' };
  group.add(hitProxy);

  const circleColliders = [
    { cx: BACKDOOMS_ENTRANCE_SPOT.x - 42, cy: BACKDOOMS_ENTRANCE_SPOT.y, r: 16 },
    { cx: BACKDOOMS_ENTRANCE_SPOT.x + 42, cy: BACKDOOMS_ENTRANCE_SPOT.y, r: 16 },
  ];

  const animate = (elapsed: number) => {
    const fl =
      Math.sin(elapsed * 29) * Math.sin(elapsed * 7.3) > 0.72
        ? 0.25
        : 0.9 + Math.sin(elapsed * 2.1) * 0.1;
    fluorMat.emissiveIntensity = 2.2 * fl;
    interiorGlowMat.emissiveIntensity = 0.8 + fl * 0.25;
    glowLight.intensity = 11 * fl;
    const pulse = 1 + Math.sin(elapsed * 2.4) * 0.04;
    rim.scale.set(pulse, pulse, 1);
  };

  return {
    group,
    hitProxies: [hitProxy],
    circleColliders,
    animate,
  };
}
