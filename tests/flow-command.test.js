import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flowCommand } from '../scripts/flow-command.mjs';

test('Flow CLI uses the chosen photo model and preserves legacy photo and video defaults', () => {
  function args(kind, model) {
    return flowCommand({kind, model, prompt:'Winter portrait'}, 'portrait.jpg', 'result');
  }
  for (const model of ['nano-pro', 'nano21', 'nano2-lite', null, undefined]) {
    assert.deepEqual(args('photo', model), [
      'image', 'i2i', '--model', model ?? 'nano2-lite', '--ref', 'portrait.jpg',
      '--out-file', 'result', '--', 'Winter portrait',
    ]);
  }
  assert.deepEqual(args('video', null), [
    'video', 'i2v', '--model', 'veo-lite', '--initial-frame', 'portrait.jpg',
    '--out-file', 'result', '--', 'Winter portrait',
  ]);
});
