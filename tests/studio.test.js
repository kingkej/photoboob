// Worker integration tests. Only billable external services use fixtures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {Miniflare, convertV4MiniflareOptions} from 'miniflare';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
test('private studio with Wiro and outbound Flow runner',async t => {
  const bundle = await build({entryPoints:['src/worker.js'],bundle:true,format:'esm',external:['node:buffer'],write:false});
  let allow = true, wiroStatus = 'task_start', submissions = 0;
  const token = 'x'.repeat(40);
  const mf = new Miniflare(convertV4MiniflareOptions({
    cf:false,
    modules:true, script:bundle.outputFiles[0].text,compatibilityDate:'2026-05-01',compatibilityFlags:['nodejs_compat'],
    d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{OPENROUTER_API_KEY:'fixture',WIRO_API_KEY:'fixture',FLOW_RUNNER_TOKEN:token},
    outboundService:async req => {
      const url = new URL(req.url);
      if (url.host === 'openrouter.ai') {
        const body = await req.json();
        const rewrite = body.messages[0].content.startsWith('Rewrite');
        return Response.json({choices:[{message:{content:rewrite ? 'Soft light in an old garden.' : allow ? 'ALLOW' : 'BLOCK'}}]});
      }
      if (url.pathname.startsWith('/v1/Run/')) {
        const form = await req.formData();
        assert.equal(form.get('safetySetting'),'BLOCK_LOW_AND_ABOVE');
        assert.equal(form.get('inputImage').size,png.length);
        submissions++;
        return Response.json({taskid:'123'});
      }
      if (url.pathname === '/v1/Task/Detail') return Response.json({tasklist:[{status:wiroStatus,pexit:'0',outputs:[{url:'https://cdn1.wiro.ai/sample.png'}]}]});
      if (url.hostname === 'cdn1.wiro.ai') return new Response(png);
      throw new Error('Unexpected outbound request');
    }
  }));
  t.after(()=>mf.dispose());
  const db = await mf.getD1Database('DB');
  const schema = (await Promise.all(['0001_studio.sql','0002_usage.sql','0003_flow_photo_model.sql'].map(file => readFile('migrations/'+file,'utf8')))).join('\n');
  for(const stmt of schema.split(';').filter(s=>s.trim())) await db.prepare(stmt).run();
  const api = (path,options) => mf.dispatchFetch('https://studio.test/api/'+path,options);
  const post = (path,data,cookie='') => api(path,{method:'POST',headers:{'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify(data)});
  const register = async email => {
    const response = await post('register',{email,password:'a test passphrase'});
    assert.equal(response.status,201);
    return response.headers.get('Set-Cookie').split(';')[0];
  };
  const a = await register('a@example.org'), b = await register('b@example.org');
  const read = (path,cookie=a) => api(path,{headers:{Cookie:cookie}});
  assert.equal((await post('login',{email:'a@example.org',password:'wrongpassword'})).status,401);
  assert.equal((await post('login',{email:'a@example.org',password:'a test passphrase'})).status,200);
  assert.equal((await (await read('me')).json()).user.plan,'free');
  assert.equal((await api('jobs')).status,401);
  assert.equal((await api('logout',{method:'POST',headers:{Cookie:a,Origin:'https://different.example'}})).status,403);
  const template = {title:'Garden',kind:'photo',prompt:'Soft daylight among roses'};
  const {preset} = await (await post('presets',template,a)).json();
  assert.equal((await (await read('templates',b)).json()).templates.some(p=>p.id===preset.id),false);
  assert.equal((await post('presets',{...template,prompt:'make it nsfw'},a)).status,422);
  assert.equal((await (await post('enhance',{prompt:template.prompt},a)).json()).prompt,'Soft light in an old garden.');
  const submit = async (provider='wiro',cookie=a,photo=png,{templateId=preset.id,model}={}) => {
    const body = new FormData();
    body.set('provider',provider); body.set('templateId',templateId);
    if (model !== undefined) body.set('model',model);
    body.set('photo',new Blob([photo],{type:'image/png'}),'studio.png');
    const encoded = new Response(body);
    return api('jobs',{method:'POST',headers:{Cookie:cookie,'Content-Type':encoded.headers.get('Content-Type')},body:await encoded.arrayBuffer()});
  };
  const runner = (path,method='POST',body) => api('runner/'+path,{method,body,headers:{Authorization:'Bearer '+token}});
  assert.equal((await submit('wiro',b)).status,404);
  assert.equal((await submit('wiro',a,Buffer.from('not an image'))).status,415);
  assert.equal((await submit('flow')).status,503);
  allow = false;
  assert.equal((await submit()).status,422);
  assert.equal(submissions,0);
  allow = true;
  const job = (await (await submit()).json()).job;
  assert.equal(job.provider,'wiro');
  assert.equal(job.model,null);
  assert.equal(submissions,1);
  assert.equal((await read('jobs/'+job.id,b)).status,404);
  wiroStatus = 'task_postprocess_end';
  assert.equal((await (await read('jobs/'+job.id)).json()).job.status,'completed');
  assert.deepEqual(Buffer.from(await (await read('jobs/'+job.id+'/media')).arrayBuffer()),png);
  assert.equal((await read('jobs/'+job.id+'/media',b)).status,404);
  const slice = await api('jobs/'+job.id+'/media',{headers:{Cookie:a,Range:'bytes=0-3'}});
  assert.equal(slice.status,206);
  assert.deepEqual(Buffer.from(await slice.arrayBuffer()),png.subarray(0,4));
  assert.equal((await api('runner/claim',{method:'POST'})).status,401);
  assert.equal((await runner('heartbeat')).status,200);
  assert.equal((await (await read('me')).json()).providers.flow,true);
  await runner('claim');
  const queued = (await (await submit('flow')).json()).job;
  assert.equal(queued.status,'queued');
  assert.equal(queued.model,'nano2-lite');
  const liteClaim = (await (await runner('claim')).json()).job;
  assert.equal(liteClaim.id,queued.id);
  assert.equal(liteClaim.model,'nano2-lite');
  assert.equal((await (await runner('claim')).json()).job,null);
  assert.deepEqual(Buffer.from(await (await runner(queued.id+'/input','GET')).arrayBuffer()),png);
  allow = false;
  assert.equal((await runner(queued.id+'/result','POST',png)).status,422);
  assert.equal((await read('jobs/'+queued.id+'/media')).status,404);
  assert.equal((await (await read('jobs/'+queued.id)).json()).job.status,'failed');
  assert.equal((await submit()).status,429);
  assert.equal((await api('presets/'+preset.id,{method:'DELETE',headers:{Cookie:b}})).status,404);
  assert.equal((await api('presets/'+preset.id,{method:'DELETE',headers:{Cookie:a}})).status,200);
  // The database-provisioned admin stays unlimited even after the public account quota is exhausted.
  await db.prepare("UPDATE users SET role='admin' WHERE email=?").bind('a@example.org').run();
  assert.equal((await (await read('me')).json()).user.plan,'unlimited');
  allow = true;
  const approvedPreset = (await (await post('presets',template,a)).json()).preset;
  const templateId = approvedPreset.id;
  assert.equal((await submit('flow',a,png,{templateId,model:'nano-pro'})).status,503);
  const explicitLite = (await (await submit('flow',a,png,{templateId,model:'nano2-lite'})).json()).job;
  assert.equal(explicitLite.model,'nano2-lite');
  // Before the migration, a queued Flow photo had no recorded model.
  await db.prepare('UPDATE jobs SET model=NULL WHERE id=?').bind(explicitLite.id).run();
  const legacy = (await (await runner('claim')).json()).job;
  assert.equal(legacy.id,explicitLite.id);
  assert.equal(legacy.model,null);
  assert.equal((await (await read('jobs/'+legacy.id)).json()).job.model,null);
  assert.equal((await submit('flow',a,png,{templateId,model:'unknown'})).status,400);
  assert.equal((await submit('wiro',a,png,{templateId,model:'nano-pro'})).status,400);
  const videoPreset = (await (await post('presets',{...template,kind:'video'},a)).json()).preset;
  assert.equal((await submit('flow',a,png,{templateId:videoPreset.id,model:'nano-pro'})).status,400);
  const videoJob = (await (await submit('flow',a,png,{templateId:videoPreset.id})).json()).job;
  assert.equal(videoJob.model,null);
  assert.equal((await (await runner('claim')).json()).job.id,videoJob.id);
  const pickerHeaders = {Authorization:'Bearer '+token,'X-Flow-Model-Picker':'1'};
  assert.equal((await api('runner/heartbeat',{method:'POST',headers:pickerHeaders})).status,200);
  for (const model of ['nano21','nano-pro']) {
    const accepted = await submit('flow',a,png,{templateId,model});
    assert.equal(accepted.status,202);
    const submitted = (await accepted.json()).job;
    assert.equal(submitted.model,model);
    assert.equal((await (await runner('claim')).json()).job,null); // Older connector
    const claim = await api('runner/claim',{method:'POST',headers:pickerHeaders});
    const flowJob = (await claim.json()).job;
    assert.equal(flowJob.id,submitted.id);
    assert.equal(flowJob.model,model);
    assert.equal((await runner(flowJob.id+'/result','POST',png)).status,200);
    assert.equal((await runner(flowJob.id+'/result','POST',png)).status,200);
    assert.equal((await read('jobs/'+flowJob.id+'/media')).status,200);
    const saved = (await (await read('jobs')).json()).jobs.find(job=>job.id === flowJob.id);
    assert.equal(saved.model,model);
    assert.equal(saved.provider,'flow');
    assert.equal((await (await read('jobs/'+flowJob.id)).json()).job.model,model);
  }
  assert.equal((await post('logout',{},a)).status,200);
  assert.equal((await read('jobs')).status,401);
});
