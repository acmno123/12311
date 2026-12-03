import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCapsule } from '@babylonjs/core/Meshes/Builders/capsuleBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsEngine } from '@babylonjs/core/Physics/v2/physicsEngine';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { PhysicsRaycastResult } from '@babylonjs/core/Physics/physicsRaycastResult';
import { Scene } from '@babylonjs/core/scene';

export interface VehicleControlInput {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
  nitro: boolean;
}

export interface HavokVehicleTelemetry {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speedKmh: number;
  nitro: number;
  inVehicle: boolean;
  groundedWheels: number;
}

interface WheelVisual {
  steerPivot: TransformNode;
  spinPivot: TransformNode;
  localAnchor: Vector3;
  isFront: boolean;
}

export class HavokSportsCarController {
  readonly chassisMesh: ReturnType<typeof CreateBox>;
  readonly aggregate: PhysicsAggregate;
  readonly playerMesh: TransformNode;
  private readonly wheels: WheelVisual[] = [];
  private readonly tailMat: StandardMaterial;
  private readonly headMat: StandardMaterial;
  private readonly rayResult = new PhysicsRaycastResult();
  private readonly scene: Scene;

  inVehicle = true;
  nitro = 100;
  private steerAngle = 0;
  private wheelSpin = 0;
  private tireGrip = 1.0;

  // On-foot state when stepping out to enter Fish Market
  private footPos = new Vector3(-92, 0.9, 12);
  private footYaw = 0;

  constructor(scene: Scene, shadowGen: ShadowGenerator) {
    this.scene = scene;

    // 1. Dynamic Havok RigidBody Chassis at (-96, 0.9, 12) facing West (yaw = Math.PI/2)
    this.chassisMesh = CreateBox('budaiGtPhysicsBox', { width: 1.94, height: 0.72, depth: 4.35 }, scene);
    this.chassisMesh.position.set(-96, 1.05, 12);
    this.chassisMesh.rotationQuaternion = Quaternion.RotationYawPitchRoll(-Math.PI / 2, 0, 0);
    this.chassisMesh.isVisible = false;

    this.aggregate = new PhysicsAggregate(
      this.chassisMesh,
      PhysicsShapeType.BOX,
      { mass: 1420, friction: 0.15, restitution: 0.08 },
      scene
    );
    this.aggregate.body.setLinearDamping(0.18);
    this.aggregate.body.setAngularDamping(3.8);
    this.aggregate.body.disablePreStep = false;

    // Visual Car Body attached to chassisMesh
    const visualRoot = new TransformNode('budaiGtVisual', scene);
    visualRoot.parent = this.chassisMesh;

    const paintMat = new PBRMaterial('gtPaintMat', scene);
    paintMat.albedoColor = Color3.FromHexString('#111827');
    paintMat.metallic = 0.42;
    paintMat.roughness = 0.18;
    paintMat.clearCoat.isEnabled = true;
    paintMat.clearCoat.intensity = 1.0;
    paintMat.clearCoat.roughness = 0.06;

    const trimMat = new PBRMaterial('gtTrimMat', scene);
    trimMat.albedoColor = Color3.FromHexString('#1e293b');
    trimMat.roughness = 0.78;
    trimMat.metallic = 0.18;

    const glassMat = new PBRMaterial('gtGlassMat', scene);
    glassMat.albedoColor = Color3.FromHexString('#0f2942');
    glassMat.roughness = 0.06;
    glassMat.metallic = 0.1;
    glassMat.alpha = 0.48;

    const rimMat = new PBRMaterial('gtRimMat', scene);
    rimMat.albedoColor = Color3.FromHexString('#d4d8e0');
    rimMat.metallic = 0.9;
    rimMat.roughness = 0.18;

    const tireMat = new PBRMaterial('gtTireMat', scene);
    tireMat.albedoColor = Color3.FromHexString('#111317');
    tireMat.roughness = 0.9;

    this.headMat = new StandardMaterial('gtHeadMat', scene);
    this.headMat.emissiveColor = Color3.FromHexString('#fff4cc');
    this.headMat.disableLighting = true;

    this.tailMat = new StandardMaterial('gtTailMat', scene);
    this.tailMat.emissiveColor = Color3.FromHexString('#b91c1c');
    this.tailMat.disableLighting = true;

    const lowerBody = CreateBox('gtLowerBody', { width: 1.94, height: 0.56, depth: 4.32 }, scene);
    lowerBody.parent = visualRoot;
    lowerBody.position.set(0, -0.04, 0);
    lowerBody.material = paintMat;
    shadowGen.addShadowCaster(lowerBody);

    const cabin = CreateBox('gtCabin', { width: 1.56, height: 0.46, depth: 1.92 }, scene);
    cabin.parent = visualRoot;
    cabin.position.set(0, 0.42, -0.18);
    cabin.material = glassMat;
    shadowGen.addShadowCaster(cabin);

    const roofCap = CreateBox('gtRoofCap', { width: 1.48, height: 0.08, depth: 1.38 }, scene);
    roofCap.parent = visualRoot;
    roofCap.position.set(0, 0.66, -0.22);
    roofCap.material = paintMat;

    const splitter = CreateBox('gtSplitter', { width: 1.98, height: 0.1, depth: 0.34 }, scene);
    splitter.parent = visualRoot;
    splitter.position.set(0, -0.28, 2.08);
    splitter.material = trimMat;

    const wing = CreateBox('gtWing', { width: 1.88, height: 0.06, depth: 0.28 }, scene);
    wing.parent = visualRoot;
    wing.position.set(0, 0.48, -2.02);
    wing.material = trimMat;

    // Headlights & Taillights
    [-0.68, 0.68].forEach((lx, idx) => {
      const hl = CreateBox(`gtHL_${idx}`, { width: 0.34, height: 0.12, depth: 0.08 }, scene);
      hl.parent = visualRoot;
      hl.position.set(lx, 0.05, 2.16);
      hl.material = this.headMat;

      const tl = CreateBox(`gtTL_${idx}`, { width: 0.42, height: 0.12, depth: 0.08 }, scene);
      tl.parent = visualRoot;
      tl.position.set(lx, 0.12, -2.16);
      tl.material = this.tailMat;
    });

    // 4 Visual Wheels + Raycast Suspension Anchors
    const wheelPositions: Array<{ x: number; z: number; isFront: boolean }> = [
      { x: -0.92, z: 1.38, isFront: true },
      { x: 0.92, z: 1.38, isFront: true },
      { x: -0.92, z: -1.36, isFront: false },
      { x: 0.92, z: -1.36, isFront: false },
    ];
    wheelPositions.forEach((wp, idx) => {
      const steerPivot = new TransformNode(`wheelSteer_${idx}`, scene);
      steerPivot.parent = visualRoot;
      steerPivot.position.set(wp.x, -0.26, wp.z);

      const spinPivot = new TransformNode(`wheelSpin_${idx}`, scene);
      spinPivot.parent = steerPivot;

      const tire = CreateCylinder(`tire_${idx}`, { diameter: 0.68, height: 0.26, tessellation: 18 }, scene);
      tire.rotation.z = Math.PI / 2;
      tire.parent = spinPivot;
      tire.material = tireMat;
      shadowGen.addShadowCaster(tire);

      const rim = CreateCylinder(`rim_${idx}`, { diameter: 0.44, height: 0.28, tessellation: 12 }, scene);
      rim.rotation.z = Math.PI / 2;
      rim.parent = spinPivot;
      rim.material = rimMat;

      this.wheels.push({
        steerPivot,
        spinPivot,
        localAnchor: new Vector3(wp.x, 0.0, wp.z),
        isFront: wp.isFront,
      });
    });

    // 2. Stylized Original Protagonist Mesh (Ah-Hai) for walking inside Fish Market
    this.playerMesh = new TransformNode('ahHaiOnFoot', scene);
    const bodyMat = new PBRMaterial('ahHaiJacket', scene);
    bodyMat.albedoColor = Color3.FromHexString('#0284c7');
    bodyMat.roughness = 0.65;
    const skinMat = new PBRMaterial('ahHaiSkin', scene);
    skinMat.albedoColor = Color3.FromHexString('#eab896');
    skinMat.roughness = 0.72;

    const torso = CreateCapsule('ahHaiTorso', { height: 1.35, radius: 0.28 }, scene);
    torso.parent = this.playerMesh;
    torso.position.y = 0.72;
    torso.material = bodyMat;
    shadowGen.addShadowCaster(torso);

    const head = CreateSphere('ahHaiHead', { diameter: 0.38, segments: 12 }, scene);
    head.parent = this.playerMesh;
    head.position.y = 1.6;
    head.material = skinMat;
    shadowGen.addShadowCaster(head);

    this.playerMesh.setEnabled(false);
  }

  setTireGrip(grip: number): void {
    this.tireGrip = Math.max(0.5, Math.min(1.0, grip));
  }

  toggleEnterExit(): boolean {
    if (this.inVehicle) {
      const right = Vector3.TransformNormal(Vector3.Right(), this.chassisMesh.getWorldMatrix()).normalize();
      this.footPos.copyFrom(this.chassisMesh.position).addInPlace(right.scale(-2.1));
      this.footPos.y = Math.max(0, this.footPos.y - 0.55);
      this.footYaw = this.getChassisYaw();
      this.inVehicle = false;
      this.playerMesh.position.copyFrom(this.footPos);
      this.playerMesh.setEnabled(true);
      return true;
    } else {
      const dist = Vector3.Distance(this.footPos, this.chassisMesh.position);
      if (dist <= 5.5) {
        this.inVehicle = true;
        this.playerMesh.setEnabled(false);
        return true;
      }
      return false;
    }
  }

  teleportTo(x: number, y: number, z: number, yaw = -Math.PI / 2): void {
    this.aggregate.body.setLinearVelocity(Vector3.Zero());
    this.aggregate.body.setAngularVelocity(Vector3.Zero());
    this.chassisMesh.position.set(x, y, z);
    this.chassisMesh.rotationQuaternion = Quaternion.RotationYawPitchRoll(yaw, 0, 0);
    if (!this.inVehicle) {
      this.footPos.set(x, Math.max(0, y - 0.8), z);
      this.playerMesh.position.copyFrom(this.footPos);
    }
  }

  getChassisYaw(): number {
    const fwd = Vector3.TransformNormal(Vector3.Forward(), this.chassisMesh.getWorldMatrix());
    return Math.atan2(fwd.x, fwd.z);
  }

  step(dt: number, input: VehicleControlInput): HavokVehicleTelemetry {
    const physicsEngine = this.scene.getPhysicsEngine() as PhysicsEngine | null;
    const clampedDt = Math.min(dt, 0.05);

    if (this.inVehicle) {
      const worldMat = this.chassisMesh.getWorldMatrix();
      const forward = Vector3.TransformNormal(new Vector3(0, 0, 1), worldMat).normalize();
      const right = Vector3.TransformNormal(new Vector3(1, 0, 0), worldMat).normalize();
      const up = Vector3.TransformNormal(new Vector3(0, 1, 0), worldMat).normalize();

      const vel = this.aggregate.body.getLinearVelocity();
      const forwardSpeed = Vector3.Dot(vel, forward);
      const lateralSpeed = Vector3.Dot(vel, right);

      // 4-point Havok raycast suspension
      let groundedWheels = 0;
      const restLen = 0.72;
      const springK = 26500;
      const damperC = 4400;

      for (const w of this.wheels) {
        const origin = Vector3.TransformCoordinates(w.localAnchor, worldMat);
        const end = origin.add(up.scale(-restLen - 0.34));
        if (physicsEngine) {
          this.rayResult.reset();
          physicsEngine.raycastToRef(origin, end, this.rayResult);
          if (this.rayResult.hasHit && this.rayResult.body !== this.aggregate.body) {
            groundedWheels++;
            const hitDist = this.rayResult.hitDistance;
            const compression = Math.max(0, restLen - (hitDist - 0.34));
            const pointVel = Vector3.Dot(vel, up);
            const suspForce = Math.max(0, compression * springK - pointVel * damperC);
            this.aggregate.body.applyForce(up.scale(suspForce), origin);
            w.steerPivot.position.y = -Math.max(0.14, Math.min(0.42, hitDist - 0.34));
          } else {
            w.steerPivot.position.y = -0.42;
          }
        }
      }

      // Nitro management
      const usingNitro = input.nitro && input.throttle && this.nitro > 1;
      if (usingNitro) {
        this.nitro = Math.max(0, this.nitro - 28 * clampedDt);
      } else {
        this.nitro = Math.min(100, this.nitro + 12 * clampedDt);
      }

      // Smooth steering
      const targetSteer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      this.steerAngle += (targetSteer * 0.56 - this.steerAngle) * Math.min(1, 9 * clampedDt);

      // Drive forces when at least 1 wheel touches ground
      if (groundedWheels > 0) {
        const engineForce = usingNitro ? 24500 : 16200;
        const maxSpeedMs = usingNitro ? 62 : 46;

        if (input.throttle && forwardSpeed < maxSpeedMs) {
          this.aggregate.body.applyForce(forward.scale(engineForce * this.tireGrip), this.chassisMesh.position);
        }
        if (input.brake) {
          if (forwardSpeed > 1.5) {
            this.aggregate.body.applyForce(forward.scale(-22000 * this.tireGrip), this.chassisMesh.position);
          } else if (forwardSpeed > -18) {
            this.aggregate.body.applyForce(forward.scale(-9800 * this.tireGrip), this.chassisMesh.position);
          }
        }
        if (input.handbrake) {
          this.aggregate.body.applyForce(forward.scale(-Math.sign(forwardSpeed) * 14000), this.chassisMesh.position);
        }

        // Lateral tire grip (reduced on wet roads & handbrake for controllable drift)
        const gripMult = (input.handbrake ? 0.32 : 1.0) * this.tireGrip;
        const latImpulse = -lateralSpeed * 1420 * 7.5 * gripMult * clampedDt;
        this.aggregate.body.applyForce(right.scale(latImpulse / Math.max(clampedDt, 0.008)), this.chassisMesh.position);

        // Steering yaw torque proportional to speed
        const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 4.5);
        const reverseSign = forwardSpeed >= -0.4 ? 1 : -1;
        const yawTorque = this.steerAngle * reverseSign * speedFactor * (input.handbrake ? 11500 : 8800);
        this.aggregate.body.applyTorque(new Vector3(0, yawTorque, 0));
      }

      // Anti-roll & pitch stabilizer so high-speed curb hits feel planted
      const rollError = Vector3.Dot(right, Vector3.Up());
      const pitchError = Vector3.Dot(forward, Vector3.Up());
      this.aggregate.body.applyTorque(
        forward.scale(rollError * 18000).add(right.scale(-pitchError * 11000))
      );

      // Visual wheel steer & spin + brake lights
      this.wheelSpin += (forwardSpeed / 0.34) * clampedDt;
      for (const w of this.wheels) {
        if (w.isFront) {
          w.steerPivot.rotation.y = this.steerAngle * 0.72;
        }
        w.spinPivot.rotation.x = this.wheelSpin;
      }
      this.tailMat.emissiveColor.set(input.brake || input.handbrake ? 1.0 : 0.45, 0.08, 0.08);
      this.headMat.emissiveColor.set(1, 0.96, 0.8);

      return {
        x: this.chassisMesh.position.x,
        y: this.chassisMesh.position.y,
        z: this.chassisMesh.position.z,
        yaw: this.getChassisYaw(),
        speedKmh: Math.round(Math.abs(forwardSpeed) * 3.6),
        nitro: Math.round(this.nitro),
        inVehicle: true,
        groundedWheels,
      };
    } else {
      // On-foot movement (can walk freely into Fish Market interior)
      const moveFwd = (input.throttle ? 1 : 0) - (input.brake ? 1 : 0);
      const turn = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      this.footYaw += turn * 2.5 * clampedDt;
      const moveSpeed = input.nitro ? 8.2 : 5.0;
      const dx = Math.sin(this.footYaw) * moveFwd * moveSpeed * clampedDt;
      const dz = Math.cos(this.footYaw) * moveFwd * moveSpeed * clampedDt;

      // Keep simple door-friendly bounds around Fish Market walls (-82..-54, -19..5)
      const nextX = this.footPos.x + dx;
      const nextZ = this.footPos.z + dz;
      const blockedByFishWall = this.isBlockedByFishMarketWall(nextX, nextZ);
      if (!blockedByFishWall) {
        this.footPos.x = nextX;
        this.footPos.z = nextZ;
      }
      this.playerMesh.position.copyFrom(this.footPos);
      this.playerMesh.rotation.y = this.footYaw;

      return {
        x: this.footPos.x,
        y: this.footPos.y,
        z: this.footPos.z,
        yaw: this.footYaw,
        speedKmh: Math.round(Math.abs(moveFwd) * moveSpeed * 3.6),
        nitro: Math.round(this.nitro),
        inVehicle: false,
        groundedWheels: 0,
      };
    }
  }

  private isBlockedByFishMarketWall(x: number, z: number): boolean {
    const cx = -68;
    const cz = -7;
    const hw = 14;
    const hd = 12;
    const t = 0.6;
    const doorHalf = 2.5;
    // North wall (solid)
    if (x > cx - hw && x < cx + hw && Math.abs(z - (cz - hd)) < t) return true;
    // East wall (solid)
    if (z > cz - hd && z < cz + hd && Math.abs(x - (cx + hw)) < t) return true;
    // South wall (5.4m doorway at x = cx)
    if (Math.abs(z - (cz + hd)) < t && x > cx - hw && x < cx + hw && Math.abs(x - cx) > doorHalf) return true;
    // West wall (5.4m doorway at z = cz)
    if (Math.abs(x - (cx - hw)) < t && z > cz - hd && z < cz + hd && Math.abs(z - cz) > doorHalf) return true;
    return false;
  }
}
