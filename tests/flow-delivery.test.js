// Connector integration: an HTTP Worker fixture and a stand-in gflow executable.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp, readFile, writeFile, rm, readdir} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';

test('a restarted connector delivers a finished file without generating again',{timeout:20000},async t => {
  const directory = await mkdtemp(join(tmpdir(),'photoboob-delivery-'));
  t.after(()=>rm(directory,{recursive:true,force:true}));
  const log = join(directory,'calls');
  const executable = join(directory,'gflow');
  await writeFile(executable, `#!/usr/bin/env node
const fs = require('node:fs');
fs.appendFileSync(process.env.STUDIO_TEST_CALLS, 'generate\\n');
fs.writeFileSync(process.argv[process.argv.indexOf('--out-file')+1], 'finished output');
`,{mode:0o700});
  const id = randomUUID();
  let issued = false, online = false, delivered, interrupted;
  const uploaded = new Promise(resolve=>{ delivered=resolve; });
  const firstAttempt = new Promise(resolve=>{ interrupted=resolve; });
  const server = createServer(async (req,res)=>{
    if (req.url.endsWith('/claim')) {
      const job = issued ? null : {id,kind:'photo',model:'nano-pro',inputType:'image/png',prompt:'A portrait'};
      issued = true;
      return res.end(JSON.stringify({job}));
    }
    if (req.url.endsWith('/input')) return res.end('source image');
    if (req.url.endsWith('/result')) {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      if (online) { res.end('{}'); delivered(Buffer.concat(chunks).toString()); }
      else { res.writeHead(503).end(); interrupted(); }
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{ server.closeAllConnections(); server.close(); });
  const origin = 'http://127.0.0.1:'+server.address().port;
  const outbox = join(directory,'outbox');
  let connector;
  const start = ()=>{
    connector = spawn(process.execPath,[resolve('scripts/flow-runner.mjs')],{stdio:'ignore',env:{
      ...process.env,STUDIO_URL:origin,FLOW_RUNNER_TOKEN:'t'.repeat(32),FLOW_OUTBOX_DIR:outbox,
      PATH:directory+':'+process.env.PATH, STUDIO_TEST_CALLS:log
    }});
  };
  const stop = async ()=>{
    if (!connector || connector.exitCode!==null || connector.signalCode!==null) return;
    const exited = once(connector,'exit'); connector.kill(); await exited;
  };
  t.after(stop);
  start();
  await firstAttempt;
  await stop();
  const [namespace] = await readdir(outbox);
  assert.deepEqual(await readdir(join(outbox,namespace)),[id]);
  online = true;
  start();
  assert.equal(await uploaded,'finished output');
  assert.equal(await readFile(log,'utf8'),'generate\n');
});
