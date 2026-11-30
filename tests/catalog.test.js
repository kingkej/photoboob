import { test } from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { ordinaryPrompt } from '../src/common.js';

test('every built-in template has a unique route, a supported workflow and a usable direction',async () => {
  const templates = JSON.parse(await readFile('catalog.json','utf8'));
  const ids = new Set();
  assert.ok(templates.length > 0);
  for (const item of templates) {
    assert.equal(typeof item.id,'string');
    assert.ok(item.id && !ids.has(item.id),item.id);
    ids.add(item.id);
    assert.ok(item.title && item.category,item.id);
    assert.equal(item.custom,false,item.id);
    assert.ok(['photo','video'].includes(item.kind),item.id);
    assert.doesNotThrow(()=>ordinaryPrompt(item.prompt),item.id);
    if (item.image?.startsWith('/')) await access(resolve('public','.'+item.image));
    if (item.motionUrl) {
      assert.equal(item.kind,'video',item.id);
      assert.ok(Number.isFinite(item.durationSeconds) && item.durationSeconds>0,item.id);
      assert.equal(new URL(item.motionUrl).origin,'https://static.albomika.pro',item.id);
    }
  }
});
