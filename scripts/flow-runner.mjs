// Outbound-only connector on the machine signed in to Google Flow.
import { flowOutput } from './flow-output.mjs';
import { flowCommand } from './flow-command.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, writeFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
const exec = promisify(execFile);
const origin = new URL(process.env.STUDIO_URL);
if (origin.protocol !== 'https:' && !['127.0.0.1','localhost'].includes(origin.hostname)) throw new Error('Use HTTPS for the studio URL.');
const token = process.env.FLOW_RUNNER_TOKEN;
if (!token || token.length < 32) throw new Error('Set a shared FLOW_RUNNER_TOKEN of at least 32 characters.');
async function api(path,method,body) {
  const r = await fetch(new URL('/api/runner/' + path,origin),{method,body,headers:{Authorization:'Bearer ' + token,'X-Flow-Model-Picker':'1'},signal:AbortSignal.timeout(90000),redirect:'error'});
  if (!r.ok) throw Object.assign(new Error('Runner endpoint returned HTTP ' + r.status),{status:r.status});
  return r;
}
async function run(job) {
  const dir = await mkdtemp(join(tmpdir(),'studio-flow-'));
  const heartbeat = setInterval(() => { api('heartbeat','POST').catch(() => {}); }, 30000);
  try {
    const input = join(dir, job.inputType === 'image/png' ? 'source.png' : 'source.jpg');
    const video = job.kind === 'video';
    const requestedOutput = join(dir,video ? 'result.mp4' : 'result.png');
    await writeFile(input,new Uint8Array(await (await api(job.id+'/input','GET')).arrayBuffer()),{mode:0o600});
    const childEnv = {...process.env,GFLOW_CLI_UPDATE_CHECK:'0'};
    delete childEnv.FLOW_RUNNER_TOKEN;
    await exec('gflow',flowCommand(job,input,requestedOutput),{cwd:dir,timeout:20*60*1000,env:childEnv});
    const output = await flowOutput(dir,job.kind);
    if ((await stat(output)).size > 10*1024*1024) throw new Error('Generated media exceeds 10 MiB.');
    const bytes = await readFile(output);
    for (let attempt=1; ; attempt++) {
      try { await api(job.id+'/result','POST',bytes); break; }
      catch(e) { if (attempt === 3 || (e.status < 500 && e.status !== 429)) throw e; await delay(3000); }
    }
  } catch {
    await api(job.id+'/failure','POST').catch(() => {});
    console.error('Flow job did not complete:',job.id);
  } finally { clearInterval(heartbeat); await rm(dir,{recursive:true,force:true}); }
}
for (;;) {
  try {
    const {job} = await (await api('claim','POST')).json();
    if (job) await run(job);
    else await delay(5000);
  } catch (e) { console.error(e.message); await delay(10000); }
}
