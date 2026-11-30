import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {flowOutput} from '../scripts/flow-output.mjs';

test('runner picks the generated JPEG when Flow corrects the requested PNG extension',async t=>{
  const dir = await mkdtemp(join(tmpdir(),'flow-output-test-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  await writeFile(join(dir,'source.jpg'),'reference');
  await assert.rejects(flowOutput(dir,'photo'));
  await writeFile(join(dir,'result.jpg'),'output');
  assert.equal(await flowOutput(dir,'photo'),join(dir,'result.jpg'));
  await writeFile(join(dir,'result.mp4'),'video');
  assert.equal(await flowOutput(dir,'video'),join(dir,'result.mp4'));
});
