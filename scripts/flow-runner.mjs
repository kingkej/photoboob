// Outbound-only connector on the machine signed in to Google Flow.
import { flowOutput } from './flow-output.mjs';
import { flowCommand } from './flow-command.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, writeFile, rm, stat, mkdir, readdir, rename } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
const exec = promisify(execFile);
const origin = new URL(process.env.STUDIO_URL);
if (origin.protocol !== 'https:' && !['127.0.0.1','localhost'].includes(origin.hostname)) throw new Error('Use HTTPS for the studio URL.');
const token = process.env.FLOW_RUNNER_TOKEN;
if (!token || token.length < 32) throw new Error('Set a shared FLOW_RUNNER_TOKEN of at least 32 characters.');
async function api(path,method,body,headers={}) {
  const r = await fetch(new URL('/api/runner/' + path,origin),{method,body,headers:{Authorization:'Bearer ' + token,'X-Flow-Model-Picker':'1',...headers},signal:AbortSignal.timeout(90000),redirect:'error'});
  if (!r.ok) throw Object.assign(new Error('Runner endpoint returned HTTP ' + r.status),{status:r.status});
  return r;
}
// Persist finished files before uploading, including across connector restarts.
const originKey = createHash('sha256').update(origin.origin).digest('hex').slice(0,24);
const outbox = join(process.env.FLOW_OUTBOX_DIR || join(homedir(),'.local','share','photoboob','flow-outbox'),originKey);
await mkdir(outbox,{recursive:true,mode:0o700});
async function deliver(id) {
  const file = join(outbox,id);
  try {
    await api(id+'/result','POST',await readFile(file));
  } catch (error) {
    if (error.code === 'ENOENT') return;
    if (![404,409,410,413,422].includes(error.status)) throw error;
    console.error('Flow upload closed:',id,error.message);
  }
  await rm(file,{force:true});
}
async function retryUploads() {
  const ids = (await readdir(outbox)).filter(id=>/^[a-f0-9-]{36}$/.test(id));
  for (const id of ids) {
    try { await deliver(id); }
    catch (error) { console.error('Flow delivery deferred:',id,error.message); }
  }
}
async function run(job) {
  const dir = await mkdtemp(join(tmpdir(),'studio-flow-'));
  let stage = 'input';
  try {
    const input = join(dir, job.inputType === 'image/png' ? 'source.png' : 'source.jpg');
    const video = job.kind === 'video';
    const requestedOutput = join(dir,video ? 'result.mp4' : 'result.png');
    await writeFile(input,new Uint8Array(await (await api(job.id+'/input','GET')).arrayBuffer()),{mode:0o600});
    const childEnv = {...process.env,GFLOW_CLI_UPDATE_CHECK:'0'};
    delete childEnv.FLOW_RUNNER_TOKEN;
    stage = 'generation';
    await exec('gflow',flowCommand(job,input,requestedOutput),{cwd:dir,timeout:20*60*1000,env:childEnv});
    stage = 'output';
    const output = await flowOutput(dir,job.kind);
    if ((await stat(output)).size > 10*1024*1024) {
      stage = 'output_size';
      throw new Error('Generated media exceeds 10 MiB.');
    }
    const bytes = await readFile(output);
    const pending = join(outbox,job.id + '.tmp');
    await writeFile(pending,bytes,{mode:0o600});
    await rename(pending,join(outbox,job.id));
    stage = 'upload';
    await deliver(job.id);
  } catch {
    if (stage !== 'upload') await api(job.id+'/failure','POST',undefined,{'X-Flow-Failure-Stage':stage}).catch(() => {});
    console.error('Flow job did not complete:',job.id,stage);
  } finally { await rm(dir,{recursive:true,force:true}); }
}
// Keep availability current during generation and when draining slow uploads.
setInterval(() => { api('heartbeat','POST').catch(() => {}); },30000).unref();
for (;;) {
  try {
    await retryUploads();
    const {job} = await (await api('claim','POST')).json();
    if (job) await run(job);
    else await delay(5000);
  } catch (e) { console.error(e.message); await delay(10000); }
}
