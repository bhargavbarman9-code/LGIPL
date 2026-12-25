import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampCropTransform,
  computeCropCanvasGeometry,
  DEFAULT_CROP_TRANSFORM,
  MAX_CROP_ZOOM,
  MIN_CROP_ZOOM,
  rotateCrop90,
} from './imageCrop';
import { ICARD_NAVY_DARK_HEX, ICARD_NAVY_DARK_RGB } from './employeeQr';

test('clampCropTransform enforces zoom, pan offset, and 90-degree rotation bounds', () => {
  const clampedLow = clampCropTransform({
    zoom: 0.2,
    offsetX: -250,
    offsetY: -999,
    rotationDeg: 0,
  });
  assert.equal(clampedLow.zoom, MIN_CROP_ZOOM);
  assert.equal(clampedLow.offsetX, -100);
  assert.equal(clampedLow.offsetY, -100);
  assert.equal(clampedLow.rotationDeg, 0);

  const clampedHigh = clampCropTransform({
    zoom: 9.5,
    offsetX: 180,
    offsetY: 145,
    rotationDeg: 270,
  });
  assert.equal(clampedHigh.zoom, MAX_CROP_ZOOM);
  assert.equal(clampedHigh.offsetX, 100);
  assert.equal(clampedHigh.offsetY, 100);
  assert.equal(clampedHigh.rotationDeg, 270);
});

test('rotateCrop90 cycles cleanly through 0 -> 90 -> 180 -> 270 -> 0', () => {
  const r90 = rotateCrop90(DEFAULT_CROP_TRANSFORM);
  assert.equal(r90.rotationDeg, 90);
  const r180 = rotateCrop90(r90);
  assert.equal(r180.rotationDeg, 180);
  const r270 = rotateCrop90(r180);
  assert.equal(r270.rotationDeg, 270);
  const r0 = rotateCrop90(r270);
  assert.equal(r0.rotationDeg, 0);
});

test('computeCropCanvasGeometry fills viewport without edge gaps and expands pan headroom with zoom', () => {
  // Landscape 800x400 image inside 200x200 viewport at zoom 1 -> baseDrawW=400, baseDrawH=200
  const baseGeom = computeCropCanvasGeometry(800, 400, 200, DEFAULT_CROP_TRANSFORM);
  assert.equal(baseGeom.drawW, 400);
  assert.equal(baseGeom.drawH, 200);
  assert.equal(baseGeom.maxPanX, 100);
  assert.equal(baseGeom.maxPanY, 0);
  assert.equal(baseGeom.translateX, 0);
  assert.equal(baseGeom.translateY, 0);

  // At zoom 2 with full positive pan (+100%, +100%)
  const zoomed = computeCropCanvasGeometry(800, 400, 200, {
    zoom: 2,
    offsetX: 100,
    offsetY: 100,
    rotationDeg: 0,
  });
  assert.equal(zoomed.drawW, 800);
  assert.equal(zoomed.drawH, 400);
  assert.equal(zoomed.maxPanX, 300);
  assert.equal(zoomed.maxPanY, 100);
  assert.equal(zoomed.translateX, 300);
  assert.equal(zoomed.translateY, 100);

  // Rotating 90deg swaps effective width/height so vertical pan opens up instead of horizontal
  const rotated = computeCropCanvasGeometry(800, 400, 200, {
    zoom: 1,
    offsetX: 50,
    offsetY: -50,
    rotationDeg: 90,
  });
  assert.equal(rotated.effectiveSourceW, 400);
  assert.equal(rotated.effectiveSourceH, 800);
  assert.equal(rotated.maxPanX, 0);
  assert.equal(rotated.maxPanY, 100);
  assert.equal(rotated.translateY, -50);
});

test('I-Card Dark Navy Blue palette constants are distinct navy blue (not black)', () => {
  assert.equal(ICARD_NAVY_DARK_HEX, '#0B1F4B');
  assert.deepEqual(ICARD_NAVY_DARK_RGB, [11, 31, 75]);
  // Blue channel is prominently higher than red/green
  assert.ok(ICARD_NAVY_DARK_RGB[2] > ICARD_NAVY_DARK_RGB[0] * 3);
});
