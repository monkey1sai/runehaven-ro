import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ladderReviewFractions,
  ladderReviewFrame,
  millReviewRotation,
  millReviewSeconds,
  millReviewTurnSeconds,
  shoreReviewShots,
} from '../../src/scenes/harbor/shore-review-shots.ts';

test('bridge views face opposite approaches and keep the bridge deck centered', () => {
  const { bridgeSouth, bridgeNorth } = shoreReviewShots;
  assert.equal(bridgeSouth.target[0], 0);
  assert.equal(bridgeNorth.target[0], 0);
  assert.ok(bridgeSouth.eye[2] < 9.13);
  assert.ok(bridgeNorth.eye[2] > 17.86);
  assert.ok(bridgeSouth.target[2] > 9.13);
  assert.ok(bridgeNorth.target[2] < 17.86);
});

test('waterwheel keeps the hinge at screen center with a 0.39 radian step', () => {
  assert.deepEqual(shoreReviewShots.millWheel.target, [6.38, 1.62, 37.35]);
  assert.deepEqual(millReviewSeconds.map(millReviewRotation), [0, 0.39]);
});

test('the full wheel review follows real elapsed time and stops after exactly one revolution', () => {
  assert.equal(millReviewTurnSeconds, 2 * Math.PI / 0.52);
  assert.equal(millReviewRotation(millReviewTurnSeconds / 2), Math.PI);
  assert.equal(millReviewRotation(millReviewTurnSeconds + 1), 2 * Math.PI);
  assert.equal(millReviewRotation(-0.5), 0);
});

test('ladder samples the installed animation range, including a nonzero start', () => {
  assert.deepEqual(ladderReviewFractions.map(fraction => ladderReviewFrame(1, 26, fraction)), [1, 13.5, 26]);
});
