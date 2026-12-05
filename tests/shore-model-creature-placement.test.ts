import { describe, expect, it } from 'vitest';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { heronPerchPlacement, skeletonStagePlacement } from '../src/scenes/harbor/model-stage-creature-placement';

describe('shore creature inspection marks', () => {
  it('turns the measured bird contact point onto the actual elevated cap at any post yaw', () => {
    const placement = { position: [2.54, -0.12, 65.42] as const, yaw: -1.18, scale: 1 };
    const mounted = heronPerchPlacement(placement);
    const measured = Vector3.TransformCoordinates(new Vector3(-0.015, 0.007, 0.185), Matrix.RotationY(mounted.yaw))
      .addInPlace(mounted.position);
    expect(measured.x).toBeCloseTo(2.89808, 4);
    expect(measured.y).toBeCloseTo(1.211, 5);
    expect(measured.z).toBeCloseTo(66.28913, 4);
    expect(mounted.cameraTarget.x).toBeCloseTo(measured.x);
    expect(mounted.cameraTarget.z).toBeCloseTo(measured.z);

    const turned = heronPerchPlacement({ position: [1, 2, 3], yaw: Math.PI / 2, scale: 0.5 });
    expect(turned.cameraTarget.x).toBeCloseTo(1);
    expect(turned.cameraTarget.z).toBeCloseTo(2.53);
    expect(turned.position.y).toBeCloseTo(2.6585);
  });

  it('pairs the minion with a leading runner or a facing sparring target', () => {
    const origin = new Vector3(12.9, 0, 43);
    const run = skeletonStagePlacement('run', origin);
    expect(run.partnerPosition.x).toBeGreaterThan(run.position.x);
    expect(run.partnerYaw).toBe(run.yaw);
    const action = skeletonStagePlacement('action', origin);
    expect(action.partnerYaw - action.yaw).toBeCloseTo(Math.PI);
    expect(Vector3.Distance(action.position, action.partnerPosition)).toBeCloseTo(1.29, 2);
    expect(origin.asArray()).toEqual([12.9, 0, 43]);
  });
});
