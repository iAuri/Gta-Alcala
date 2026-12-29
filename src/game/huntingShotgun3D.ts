import * as THREE from 'three';
import { sfx } from '../lib/audio.ts';
import type { HuntingMaterialLibrary } from './huntingPBR3D.ts';

interface EjectedShell {
  mesh: THREE.Group;
  vel: THREE.Vector3;
  angVel: THREE.Vector3;
  life: number;
  bounced: boolean;
}

interface SmokePuff {
  mesh: THREE.Sprite;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export interface ShotgunRig {
  root: THREE.Group;
  muzzlePoint: THREE.Object3D;
  muzzleLight: THREE.PointLight;
  setTier: (tier: 1 | 2 | 3 | 4) => void;
  setAimDownSights: (ads: boolean) => void;
  triggerFire: () => void;
  triggerFastReload: (shellCount: number) => void;
  update: (
    dt: number,
    elapsed: number,
    swayX: number,
    swayY: number,
    camera: THREE.Camera,
    worldEffectsParent: THREE.Object3D,
    blindLedgeY: number,
  ) => void;
  dispose: () => void;
}

function buildShellMesh(
  mats: HuntingMaterialLibrary,
  hullGeo: THREE.BufferGeometry,
  brassGeo: THREE.BufferGeometry,
  spent: boolean,
): THREE.Group {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(hullGeo, spent ? mats.shellHullSpentMat : mats.shellHullMat);
  hull.position.z = -0.01;
  hull.rotation.x = Math.PI / 2;
  const brass = new THREE.Mesh(brassGeo, mats.brassMat);
  brass.position.z = 0.025;
  brass.rotation.x = Math.PI / 2;
  g.add(hull, brass);
  return g;
}

/**
 * First-person articulated 3D PBR hunting shotgun rig supporting all 4 tiers,
 * crisp recoil kick, glowing muzzle flash, barrel smoke, physical spinning brass-and-red
 * 12-gauge spent shell ejection, and rapid tactical reload animation!
 */
export function createHuntingShotgunRig(mats: HuntingMaterialLibrary): ShotgunRig {
  const root = new THREE.Group();
  const gunPivot = new THREE.Group();
  root.add(gunPivot);

  const geos: THREE.BufferGeometry[] = [];
  const localMats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T) => {
    geos.push(g);
    return g;
  };

  // Shared 12-gauge cartridge geometry for shell ejection + reload hand animation
  const shellHullGeo = trackGeo(new THREE.CylinderGeometry(0.0135, 0.0135, 0.058, 12));
  const shellBrassGeo = trackGeo(new THREE.CylinderGeometry(0.0145, 0.0145, 0.02, 12));

  // Build richly detailed sculpted shotgun parts (primary silhouette + secondary rails + accent brass/optics)
  // 1. Oiled Walnut Stock (curved cheek comb + buttpad)
  const stockGeo = trackGeo(new THREE.BoxGeometry(0.058, 0.115, 0.36));
  const stock: THREE.Mesh<THREE.BoxGeometry, THREE.Material> = new THREE.Mesh(stockGeo, mats.walnutStockMat);
  stock.position.set(0, -0.055, 0.34);
  stock.rotation.x = -0.14;
  gunPivot.add(stock);

  const gripGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.03, 0.17, 10));
  const grip = new THREE.Mesh(gripGeo, mats.walnutStockMat);
  grip.position.set(0, -0.068, 0.16);
  grip.rotation.x = 0.62;
  gunPivot.add(grip);

  // 2. Machined Steel Receiver with Brass Side Inlay & Ejection Port Recess
  const receiver = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.068, 0.088, 0.25)),
    mats.bluedSteelMat,
  );
  receiver.position.set(0, 0.008, 0.01);
  gunPivot.add(receiver);

  const triggerGuard = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.028, 0.006, 6, 12, Math.PI)),
    mats.brassMat,
  );
  triggerGuard.rotation.z = Math.PI;
  triggerGuard.rotation.y = Math.PI / 2;
  triggerGuard.position.set(0, -0.038, 0.08);
  gunPivot.add(triggerGuard);

  const brassInlay = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.072, 0.032, 0.085)),
    mats.brassMat,
  );
  brassInlay.position.set(0, 0.008, 0.065);
  gunPivot.add(brassInlay);

  // Open bolt slide inside ejection port (animates backward during rack/shell eject!)
  const boltSlide = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.056, 0.044, 0.11)),
    mats.brassMat,
  );
  boltSlide.position.set(0.012, 0.018, -0.015);
  gunPivot.add(boltSlide);

  // 3. Main Barrel + Tier-Specific Double Barrel / Rib / Tactical Rail / Reflex Optic
  const mainBarrel = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.017, 0.021, 0.68, 16)),
    mats.bluedSteelMat,
  );
  mainBarrel.rotation.x = Math.PI / 2;
  mainBarrel.position.set(0, 0.036, -0.44);
  gunPivot.add(mainBarrel);

  const secondBarrel = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.016, 0.02, 0.66, 14)),
    mats.bluedSteelMat,
  );
  secondBarrel.rotation.x = Math.PI / 2;
  secondBarrel.position.set(0.032, 0.036, -0.43);
  secondBarrel.visible = false;
  gunPivot.add(secondBarrel);

  const magTube = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.015, 0.016, 0.5, 12)),
    mats.tacticalSteelMat,
  );
  magTube.rotation.x = Math.PI / 2;
  magTube.position.set(0, 0.002, -0.35);
  gunPivot.add(magTube);

  const ventRib = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.018, 0.011, 0.64)),
    mats.tacticalSteelMat,
  );
  ventRib.position.set(0, 0.056, -0.42);
  gunPivot.add(ventRib);

  const frontBead = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.0075, 10, 8)),
    mats.brassMat,
  );
  frontBead.position.set(0, 0.066, -0.74);
  gunPivot.add(frontBead);

  const muzzleBrake = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.024, 0.023, 0.068, 12)),
    mats.tacticalSteelMat,
  );
  muzzleBrake.rotation.x = Math.PI / 2;
  muzzleBrake.position.set(0, 0.036, -0.79);
  muzzleBrake.visible = false;
  gunPivot.add(muzzleBrake);

  // Tier 4 Holographic Reflex Sight (clean unobstructed red-dot frame!)
  const opticGroup = new THREE.Group();
  opticGroup.position.set(0, 0.072, 0.01);
  opticGroup.visible = false;
  const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.032, 0.014, 0.14)), mats.tacticalSteelMat);
  rail.position.y = -0.014;
  const hoodL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.006, 0.044, 0.052)), mats.tacticalSteelMat);
  hoodL.position.set(-0.024, 0.018, 0);
  const hoodR = hoodL.clone();
  hoodR.position.x = 0.024;
  const hoodT = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.054, 0.006, 0.052)), mats.tacticalSteelMat);
  hoodT.position.set(0, 0.038, 0);
  const glass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.042, 0.034)), mats.opticGlassMat);
  glass.position.set(0, 0.018, -0.018);
  const redDot = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.0032, 8)), mats.opticDotMat);
  redDot.position.set(0, 0.018, -0.017);
  opticGroup.add(rail, hoodL, hoodR, hoodT, glass, redDot);
  gunPivot.add(opticGroup);

  // 4. Sliding Checkered Walnut / Polymer Pump Forend + Left Hunter Hand!
  const pumpGroup = new THREE.Group();
  pumpGroup.position.set(0, -0.004, -0.34);
  const forend: THREE.Mesh<THREE.CylinderGeometry, THREE.Material> = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.031, 0.033, 0.21, 14)),
    mats.walnutStockMat,
  );
  forend.rotation.x = Math.PI / 2;
  forend.scale.set(0.95, 1.0, 0.92);
  pumpGroup.add(forend);

  // Articulated gloved left hunter hand cradling the pump forend (moves with pump rack!)
  const leftHandGroup = new THREE.Group();
  leftHandGroup.position.set(-0.018, -0.03, 0.0);
  const lPalm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.072, 0.052, 0.085)), mats.gloveMat);
  const lWrist = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.034, 0.04, 0.2, 10)), mats.gloveMat);
  lWrist.rotation.x = Math.PI / 2;
  lWrist.rotation.z = -0.32;
  lWrist.position.set(-0.045, -0.038, 0.12);
  leftHandGroup.add(lPalm, lWrist);
  pumpGroup.add(leftHandGroup);
  gunPivot.add(pumpGroup);

  // Fresh red-and-brass shell held inside reload hand during rapid reload animation!
  const reloadShell = buildShellMesh(mats, shellHullGeo, shellBrassGeo, false);
  reloadShell.position.set(-0.05, -0.09, 0.02);
  reloadShell.rotation.set(0, 0.2, 0);
  reloadShell.visible = false;
  gunPivot.add(reloadShell);

  // Right gloved trigger hand gripping walnut stock
  const rightHand = new THREE.Group();
  rightHand.position.set(0.02, -0.06, 0.16);
  const rPalm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.064, 0.068, 0.082)), mats.gloveMat);
  const rWrist = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.035, 0.042, 0.2, 10)), mats.gloveMat);
  rWrist.rotation.x = Math.PI / 2;
  rWrist.rotation.z = 0.26;
  rWrist.position.set(0.045, -0.05, 0.12);
  rightHand.add(rPalm, rWrist);
  gunPivot.add(rightHand);

  // 5. Muzzle Flash Starburst + Dynamic Warm Light illuminating the blind & pine trunks!
  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.036, -0.82);
  gunPivot.add(muzzlePoint);

  const flashMat = new THREE.MeshBasicMaterial({
    map: mats.muzzleTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  localMats.push(flashMat);
  const flashPlane1 = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.46, 0.46)), flashMat);
  flashPlane1.position.set(0, 0, -0.08);
  const flashPlane2 = flashPlane1.clone();
  flashPlane2.rotation.y = Math.PI / 2;
  flashPlane2.scale.set(1.25, 0.72, 1);
  muzzlePoint.add(flashPlane1, flashPlane2);

  const muzzleLight = new THREE.PointLight(0xffb852, 0, 16, 1.8);
  muzzlePoint.add(muzzleLight);

  // Active world-space ejected shells & drifting gunsmoke sprites
  const ejectedShells: EjectedShell[] = [];
  const smokePuffs: SmokePuff[] = [];

  // Animation states
  let activeTier: 1 | 2 | 3 | 4 = 1;
  let adsActive = false;
  let adsBlend = 0;

  let recoilPosZ = 0;
  let recoilPitch = 0;
  let flashTimer = 0;

  // Pump cycle & shell ejection timing (0 = idle)
  let pumpTimer = 0;
  let shellEjectQueued = false;

  // Fast reload animation sequence
  let reloadTimer = 0;
  let reloadTotal = 0.85;
  let reloadShellsToLoad = 2;
  let reloadShellsShown = 0;
  let reloadPumpPlayed = false;

  // Reusable math helpers (zero GC in loop)
  const _wPos = new THREE.Vector3();
  const _wQuat = new THREE.Quaternion();
  const _wRight = new THREE.Vector3();
  const _wUp = new THREE.Vector3();
  const _wFwd = new THREE.Vector3();

  let pendingWorldParent: THREE.Object3D | null = null;

  const spawnSpentShell = () => {
    if (!pendingWorldParent) return;
    const shell = buildShellMesh(mats, shellHullGeo, shellBrassGeo, true);
    boltSlide.getWorldPosition(_wPos);
    gunPivot.getWorldQuaternion(_wQuat);
    _wRight.set(1, 0, 0).applyQuaternion(_wQuat).normalize();
    _wUp.set(0, 1, 0).applyQuaternion(_wQuat).normalize();
    _wFwd.set(0, 0, -1).applyQuaternion(_wQuat).normalize();

    shell.position.copy(_wPos).addScaledVector(_wRight, 0.04).addScaledVector(_wUp, 0.02);
    shell.quaternion.copy(_wQuat);
    shell.scale.setScalar(1.35);
    pendingWorldParent.add(shell);

    ejectedShells.push({
      mesh: shell,
      vel: new THREE.Vector3()
        .addScaledVector(_wRight, 1.8 + Math.random() * 0.7)
        .addScaledVector(_wUp, 1.55 + Math.random() * 0.55)
        .addScaledVector(_wFwd, -0.35 + (Math.random() - 0.5) * 0.4),
      angVel: new THREE.Vector3(
        (Math.random() - 0.5) * 26,
        (Math.random() - 0.5) * 18,
        -18 - Math.random() * 14,
      ),
      life: 2.2,
      bounced: false,
    });
  };

  const spawnMuzzleSmoke = () => {
    if (!pendingWorldParent) return;
    muzzlePoint.getWorldPosition(_wPos);
    gunPivot.getWorldQuaternion(_wQuat);
    _wFwd.set(0, 0, -1).applyQuaternion(_wQuat).normalize();
    for (let i = 0; i < 4; i++) {
      const sMat = new THREE.SpriteMaterial({
        map: mats.smokeTex,
        color: 0xe6e2d8,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(sMat);
      sp.position.copy(_wPos).addScaledVector(_wFwd, 0.08 + i * 0.06);
      sp.scale.setScalar(0.18 + i * 0.05);
      pendingWorldParent.add(sp);
      smokePuffs.push({
        mesh: sp,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 0.65,
          0.65 + Math.random() * 0.55,
          (Math.random() - 0.5) * 0.4,
        ).addScaledVector(_wFwd, 1.4 + Math.random() * 1.1),
        life: 0,
        maxLife: 0.65 + Math.random() * 0.45,
      });
    }
  };

  const setTier = (tier: 1 | 2 | 3 | 4) => {
    activeTier = tier;
    secondBarrel.visible = tier === 2;
    mainBarrel.position.x = tier === 2 ? -0.016 : 0;
    muzzleBrake.visible = tier === 4;
    opticGroup.visible = tier === 4;
    stock.material = tier === 4 ? mats.polymerMat : mats.walnutStockMat;
    forend.material = tier === 4 ? mats.polymerMat : mats.walnutStockMat;
    receiver.material = tier >= 3 ? mats.tacticalSteelMat : mats.bluedSteelMat;
    brassInlay.visible = tier === 2 || tier === 1;
    brassInlay.material = tier === 2 ? mats.brassMat : mats.bluedSteelMat;
  };

  setTier(1);

  return {
    root,
    muzzlePoint,
    muzzleLight,
    setTier,
    setAimDownSights: (ads) => {
      adsActive = ads;
    },
    triggerFire: () => {
      recoilPosZ = 0.145;
      recoilPitch = 0.21;
      flashTimer = 0.075;
      pumpTimer = 0.36;
      shellEjectQueued = true;
      reloadTimer = 0;
      reloadShell.visible = false;
      spawnMuzzleSmoke();
      flashPlane1.rotation.z = Math.random() * Math.PI * 2;
      flashPlane2.rotation.z = Math.random() * Math.PI * 2;
    },
    triggerFastReload: (shellCount) => {
      reloadShellsToLoad = Math.max(1, Math.min(5, shellCount));
      reloadTotal = 0.72 + reloadShellsToLoad * 0.16;
      reloadTimer = reloadTotal;
      reloadShellsShown = 0;
      reloadPumpPlayed = false;
      pumpTimer = 0;
      shellEjectQueued = false;
    },
    update: (dt, elapsed, swayX, swayY, _camera, worldEffectsParent, _blindLedgeY) => {
      pendingWorldParent = worldEffectsParent;
      adsBlend = THREE.MathUtils.damp(adsBlend, adsActive && reloadTimer <= 0 ? 1 : 0, 14, dt);

      // Hip vs ADS position locked cleanly to camera space
      const hipX = 0.22;
      const hipY = -0.22;
      const hipZ = -0.44;
      const adsX = 0.0;
      const adsY = activeTier === 4 ? -0.09 : -0.068;
      const adsZ = -0.36;

      let px = THREE.MathUtils.lerp(hipX, adsX, adsBlend);
      let py = THREE.MathUtils.lerp(hipY, adsY, adsBlend);
      let pz = THREE.MathUtils.lerp(hipZ, adsZ, adsBlend);
      let rx = 0;
      let ry = 0;
      let rz = 0;

      // Natural idle breathing + mouse parallax sway
      const breathAmp = THREE.MathUtils.lerp(0.0055, 0.0018, adsBlend);
      py += Math.sin(elapsed * 1.9) * breathAmp;
      px += Math.cos(elapsed * 0.95) * breathAmp * 0.65;
      ry += THREE.MathUtils.clamp(-swayX * 0.08, -0.07, 0.07);
      rx += THREE.MathUtils.clamp(-swayY * 0.05, -0.05, 0.05);

      // Crisp Recoil Spring Recovery
      recoilPosZ = THREE.MathUtils.damp(recoilPosZ, 0, 16, dt);
      recoilPitch = THREE.MathUtils.damp(recoilPitch, 0, 14, dt);
      pz += recoilPosZ;
      rx += recoilPitch;
      py += recoilPitch * 0.06;

      // Muzzle Flash & Dynamic Light Burst
      if (flashTimer > 0) {
        flashTimer = Math.max(0, flashTimer - dt);
        const fRatio = flashTimer / 0.075;
        flashMat.opacity = Math.min(1, fRatio * 1.4);
        muzzleLight.intensity = fRatio * 16.0;
      } else {
        flashMat.opacity = 0;
        muzzleLight.intensity = 0;
      }

      // Fast Pump / Bolt Action Cycle + Brass 12ga Shell Ejection!
      let pumpOffset = 0;
      if (pumpTimer > 0) {
        pumpTimer = Math.max(0, pumpTimer - dt);
        const p = 1.0 - pumpTimer / 0.36; // 0..1
        // Smooth quick snap back (0..0.42), hold eject (0.42..0.6), snap forward (0.6..1.0)
        if (p < 0.42) pumpOffset = (p / 0.42) * 0.13;
        else if (p < 0.58) pumpOffset = 0.13;
        else pumpOffset = (1.0 - (p - 0.58) / 0.42) * 0.13;

        if (shellEjectQueued && p >= 0.34) {
          shellEjectQueued = false;
          spawnSpentShell();
          sfx.shotgunPump();
        }
        rx += Math.sin(p * Math.PI) * 0.065;
        rz += Math.sin(p * Math.PI) * -0.07;
      }

      // Snappy Rapid Reload Animation (tilt -> slam red/brass shells into port -> rack pump forward!)
      if (reloadTimer > 0) {
        reloadTimer = Math.max(0, reloadTimer - dt);
        const prog = 1.0 - reloadTimer / reloadTotal;
        if (prog < 0.78) {
          const loadT = Math.min(1, prog / 0.78);
          const tiltIn = Math.min(1, loadT * 4.0);
          rz += 0.46 * tiltIn;
          ry += 0.18 * tiltIn;
          py -= 0.045 * tiltIn;
          rx += 0.16 * tiltIn;

          const shellIdx = Math.min(reloadShellsToLoad, Math.floor(loadT * reloadShellsToLoad) + 1);
          const shellSubT = (loadT * reloadShellsToLoad) % 1;
          reloadShell.visible = true;
          reloadShell.position.set(
            THREE.MathUtils.lerp(-0.14, 0.008, shellSubT),
            THREE.MathUtils.lerp(-0.14, -0.015, shellSubT),
            THREE.MathUtils.lerp(0.06, -0.01, shellSubT),
          );
          if (shellIdx > reloadShellsShown) {
            reloadShellsShown = shellIdx;
            sfx.shotgunReload();
          }
        } else {
          reloadShell.visible = false;
          const rackT = (prog - 0.78) / 0.22; // crisp final pump rack!
          const returnBlend = 1.0 - rackT;
          rz += 0.46 * returnBlend;
          ry += 0.18 * returnBlend;
          py -= 0.045 * returnBlend;
          rx += 0.16 * returnBlend;
          pumpOffset = Math.sin(rackT * Math.PI) * 0.14;
          if (!reloadPumpPlayed && rackT >= 0.2) {
            reloadPumpPlayed = true;
            sfx.shotgunPump();
          }
        }
      } else {
        reloadShell.visible = false;
      }

      pumpGroup.position.z = -0.34 + pumpOffset;
      boltSlide.position.z = -0.015 + pumpOffset * 0.65;
      gunPivot.position.set(px, py, pz);
      gunPivot.rotation.set(rx, ry, rz);

      // Simulate physics for all active ejected spinning red/brass shells in world space!
      for (let i = ejectedShells.length - 1; i >= 0; i--) {
        const sh = ejectedShells[i];
        sh.life -= dt;
        sh.vel.y -= 9.8 * dt;
        sh.mesh.position.addScaledVector(sh.vel, dt);
        sh.mesh.rotation.x += sh.angVel.x * dt;
        sh.mesh.rotation.y += sh.angVel.y * dt;
        sh.mesh.rotation.z += sh.angVel.z * dt;

        // Bounce cleanly off the wooden hunting blind ledge
        if (!sh.bounced && sh.mesh.position.y <= _blindLedgeY + 0.05 && sh.vel.y < 0) {
          sh.bounced = true;
          sh.mesh.position.y = _blindLedgeY + 0.05;
          sh.vel.y = Math.abs(sh.vel.y) * 0.36;
          sh.vel.x *= 0.52;
          sh.vel.z *= 0.52;
          sh.angVel.multiplyScalar(0.5);
          sfx.shellBounce();
        }

        if (sh.life <= 0) {
          sh.mesh.parent?.remove(sh.mesh);
          ejectedShells.splice(i, 1);
        }
      }

      // Simulate expanding drifting barrel smoke puffs
      for (let i = smokePuffs.length - 1; i >= 0; i--) {
        const pf = smokePuffs[i];
        pf.life += dt;
        const frac = pf.life / pf.maxLife;
        pf.mesh.position.addScaledVector(pf.vel, dt);
        pf.vel.multiplyScalar(Math.max(0, 1 - dt * 1.9));
        pf.mesh.scale.setScalar(0.2 + frac * 0.65);
        (pf.mesh.material as THREE.SpriteMaterial).opacity = (1 - frac) * 0.38;
        if (pf.life >= pf.maxLife) {
          pf.mesh.parent?.remove(pf.mesh);
          (pf.mesh.material as THREE.SpriteMaterial).dispose();
          smokePuffs.splice(i, 1);
        }
      }
    },
    dispose: () => {
      ejectedShells.forEach((s) => s.mesh.parent?.remove(s.mesh));
      smokePuffs.forEach((p) => {
        p.mesh.parent?.remove(p.mesh);
        (p.mesh.material as THREE.SpriteMaterial).dispose();
      });
      geos.forEach((g) => g.dispose());
      localMats.forEach((m) => m.dispose());
    },
  };
}
