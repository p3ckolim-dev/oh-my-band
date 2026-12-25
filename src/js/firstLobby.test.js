import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resultRetryRig } from './resultRetry.test-fixture.js';

test('actual silent microphone status path stays short and exposes denial without requesting a device', async () => {
  const { app, environment } = resultRetryRig();
  let state = 'denied', checks = 0;
  environment.AudioDetector = { async checkPermission() { checks++; return state; } };
  await app.setupMicrophone(false);
  assert.equal(app.statusText.textContent, '마이크 권한 거부됨');
  assert.equal(app.statusText.dataset.attention, 'true');
  state = 'prompt';
  await app.setupMicrophone(false);
  assert.equal(app.statusText.textContent, '마이크 미연결');
  assert.equal(app.statusText.dataset.attention, 'false');
  assert.equal(app.audioDetector, null);
  assert.equal(checks, 2);
  app.setInputStatus('마이크 초기화 실패', true);
  assert.equal(app.statusText.dataset.attention, 'true');
  app.showScreenDrumStatus();
  assert.equal(app.statusText.dataset.attention, 'false');
});
