// Worker integration tests. Only billable external services use fixtures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {Miniflare, convertV4MiniflareOptions} from 'miniflare';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
test('private studio with Wiro and outbound Flow runner',async t => {
  const bundle = await build({entryPoints:['src/worker.js'],bundle:true,format:'esm',external:['node:buffer'],write:false});
  let allow = true, screeningOffline = false, wiroStatus = 'task_start', submissions = 0;
  const token = 'x'.repeat(40);
  let submittedPath;
  const mf = new Miniflare(convertV4MiniflareOptions({
    cf:false,
    modules:true, script:bundle.outputFiles[0].text,compatibilityDate:'2026-05-01',compatibilityFlags:['nodejs_compat'],
    d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{OPENROUTER_API_KEY:'fixture',WIRO_API_KEY:'fixture',FLOW_RUNNER_TOKEN:token},
    outboundService:async req => {
      const url = new URL(req.url);
      if (url.host === 'openrouter.ai') {
        if (screeningOffline) return new Response(null,{status:503});
        const body = await req.json();
        const rewrite = body.messages[0].content.startsWith('Rewrite');
        return Response.json({choices:[{message:{content:rewrite ? 'Soft light in an old garden.' : allow ? 'ALLOW' : 'BLOCK'}}]});
      }
      if (url.pathname.startsWith('/v1/Run/')) {
        submittedPath = url.pathname;
        const form = await req.formData();
        if (submittedPath.startsWith('/v1/Run/google/')) {
          const lite = submittedPath === '/v1/Run/google/nano-banana-2-lite';
          assert.equal(form.get('resolution'),lite ? null : '1K');
          assert.equal(form.get('aspectRatio'),null);
          assert.equal(form.get('safetySetting'),'BLOCK_LOW_AND_ABOVE');
        }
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
  const schema = (await Promise.all(['0001_studio.sql','0002_usage.sql','0003_flow_photo_model.sql','0004_studio_library.sql'].map(file => readFile('migrations/'+file,'utf8')))).join('\n');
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
  const submit = async (provider='wiro',cookie=a,photo=png,{templateId=preset.id,model,keepReference,referenceJobId,prompt}={}) => {
    const body = new FormData();
    body.set('provider',provider); body.set('templateId',templateId);
    if (model !== undefined) body.set('model',model);
    for (const [key,value] of Object.entries({keepReference,referenceJobId,prompt})) if (value !== undefined) body.set(key,String(value));
    if (photo) body.set('photo',new Blob([photo],{type:'image/png'}),'studio.png');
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
  const {wiroModels} = await (await api('me')).json();
  assert.deepEqual(wiroModels.filter(m=>m.workflow==='photo').map(m=>m.id),[
    'google/nano-banana-2-lite','google/nano-banana-2','google/nano-banana-pro',
  ]);
  assert.ok(wiroModels.every(m=>m.price.includes('$')));
  assert.equal(wiroModels.find(m=>m.workflow==='motion').usdPerSecond,0.075);
  const job = (await (await submit()).json()).job;
  assert.equal(job.provider,'wiro');
  assert.equal(job.model,'google/nano-banana-2-lite');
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
  for (const model of ['google/nano-banana-2','google/nano-banana-pro']) {
    const response = await submit('wiro',a,png,{templateId,model});
    assert.equal(response.status,202);
    assert.equal(submittedPath,'/v1/Run/'+model);
    assert.equal((await response.json()).job.model,model);
  }
  assert.equal((await submit('wiro',a,png,{templateId,model:'pixverse/image-to-video-v6'})).status,400);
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
  for (const [look, expected, incompatible] of [
    [videoPreset.id,'pixverse/image-to-video-v6','wan-ai/wan2-2-animate-animation'],
    ['dance-aiduaem','wan-ai/wan2-2-animate-animation','pixverse/image-to-video-v6'],
  ]) {
    assert.equal((await submit('wiro',a,png,{templateId:look,model:incompatible})).status,400);
    const response = await submit('wiro',a,png,{templateId:look});
    assert.equal(response.status,202);
    assert.equal((await response.json()).job.model,expected);
    assert.equal(submittedPath,'/v1/Run/'+expected);
  }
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
  const catalog = (await (await read('templates')).json()).templates;
  const builtin = catalog.find(look=>!look.custom && look.kind==='photo');
  const favorite = (method,cookie,id=builtin.id) => api('favorites/'+id,{method,headers:{Cookie:cookie}});
  assert.equal((await favorite('PUT','')).status,401);
  assert.equal((await favorite('PUT',a,approvedPreset.id)).status,404);
  for (let i=0;i<2;i++) assert.equal((await favorite('PUT',a)).status,200);
  assert.deepEqual((await (await read('templates')).json()).favoriteIds,[builtin.id]);
  assert.deepEqual((await (await read('templates',b)).json()).favoriteIds,[]);
  assert.equal((await favorite('DELETE',b)).status,200);
  assert.deepEqual((await (await read('templates')).json()).favoriteIds,[builtin.id]);
  assert.equal((await favorite('DELETE',a)).status,200);
  assert.deepEqual((await (await read('templates')).json()).favoriteIds,[]);

  const prompt = 'Портрет в саду при мягком свете.';
  const saved = (await (await submit('flow',a,png,{templateId:builtin.id,keepReference:true,prompt})).json()).job;
  assert.equal(saved.hasReference,true);
  assert.equal(saved.templateId,builtin.id);
  assert.equal(saved.direction,prompt);
  assert.equal((await (await runner('claim')).json()).job.id,saved.id);
  screeningOffline = true;
  assert.equal((await runner(saved.id+'/result','POST',png)).status,200);
  const interrupted = (await (await read('jobs/'+saved.id)).json()).job;
  assert.equal(interrupted.recoverable,true);
  assert.equal(interrupted.status,'failed');
  assert.equal((await runner(saved.id+'/result','POST',png)).status,200); // Retry after a lost acknowledgment.
  assert.equal((await read('jobs/'+saved.id+'/media')).status,404);
  assert.equal((await post('jobs/'+saved.id+'/recover',{},b)).status,404);
  const initialSubmissions = submissions;
  screeningOffline = false;
  const recovered = (await (await post('jobs/'+saved.id+'/recover',{},a)).json()).job;
  assert.equal(recovered.status,'completed');
  assert.equal(recovered.hasReference,true);
  assert.equal(recovered.recoverable,false);
  assert.equal((await post('jobs/'+saved.id+'/recover',{},a)).status,200);
  assert.equal(submissions,initialSubmissions);
  assert.equal((await (await runner('claim')).json()).job,null);
  const bucket = await mf.getR2Bucket('MEDIA');
  assert.equal(await bucket.head('pending/'+saved.id),null);
  assert.equal((await submit('flow',b,null,{templateId:builtin.id,referenceJobId:saved.id})).status,404);
  const variation = (await (await submit('flow',a,null,{templateId:builtin.id,referenceJobId:saved.id,prompt})).json()).job;
  assert.equal(variation.hasReference,false);
  // Temporary inputs exist for the runner but their owner still must opt in before reusing them.
  assert.equal((await submit('flow',a,null,{templateId:builtin.id,referenceJobId:variation.id})).status,404);
  assert.equal((await (await runner('claim')).json()).job.id,variation.id);
  assert.deepEqual(Buffer.from(await (await runner(variation.id+'/input','GET')).arrayBuffer()),png);
  allow = false;
  assert.equal((await runner(variation.id+'/result','POST',png)).status,422);
  assert.equal((await post('jobs/'+variation.id+'/recover',{},a)).status,409);
  assert.equal(await bucket.head('input/'+variation.id),null);
  assert.equal(await bucket.head('pending/'+variation.id),null);
  allow = true;
  assert.equal((await submit('flow',a,null,{templateId:builtin.id,referenceJobId:variation.id})).status,404);
  // A finished runner output can arrive after the original polling window.
  const delayed = (await (await submit('flow',a,png,{templateId})).json()).job;
  assert.equal((await (await runner('claim')).json()).job.id,delayed.id);
  await db.prepare("UPDATE jobs SET updated=0 WHERE id=?").bind(delayed.id).run();
  const waiting = (await (await submit('wiro',a,png,{templateId})).json()).job;
  await db.prepare("UPDATE jobs SET updated=0 WHERE id=?").bind(waiting.id).run();
  const beforeRecovery = submissions;
  await db.prepare("UPDATE jobs SET nextPoll=4294967295 WHERE provider='wiro' AND id<>?").bind(waiting.id).run();
  const {maintain} = await import('../src/jobs.js');
  await maintain({DB:db,MEDIA:bucket});
  const timedOut = (await (await read('jobs/'+delayed.id)).json()).job;
  assert.equal(timedOut.status,'failed');
  assert.equal(timedOut.failureStage,'result_timeout');
  assert.equal((await runner(delayed.id+'/result','POST',png)).status,200);
  assert.equal((await (await read('jobs/'+delayed.id)).json()).job.status,'completed');
  const expiredWiro = (await (await read('jobs/'+waiting.id)).json()).job;
  assert.equal(expiredWiro.recoverable,true);
  assert.equal((await (await post('jobs/'+waiting.id+'/recover',{},a)).json()).job.status,'completed');
  assert.equal(submissions,beforeRecovery);
  // Permanent failures while reading staged bytes must leave processing and clean up the object.
  for (const oversized of [false,true]) {
    await db.prepare("UPDATE jobs SET status='failed',recoverable=1 WHERE id=?").bind(delayed.id).run();
    if (oversized) await bucket.put('pending/'+delayed.id,new Uint8Array(10*1024*1024+1));
    const terminal = (await (await post('jobs/'+delayed.id+'/recover',{},a)).json()).job;
    assert.equal(terminal.status,'failed');
    assert.equal(terminal.failureStage,'finalization');
    assert.equal(terminal.recoverable,false);
    assert.equal(await bucket.head('pending/'+delayed.id),null);
  }
  // Deleted presets can be reconstructed from the owner's creation, including its original kind.
  assert.equal((await api('presets/'+templateId,{method:'DELETE',headers:{Cookie:a}})).status,200);
  const restoredLook = 'creation-'+delayed.id;
  assert.equal((await submit('flow',b,png,{templateId:restoredLook})).status,404);
  const restored = (await (await submit('flow',a,png,{templateId:restoredLook})).json()).job;
  assert.equal(restored.title,delayed.title);
  assert.equal(restored.direction,delayed.direction);
  assert.equal(restored.kind,delayed.kind);
  assert.equal((await post('logout',{},a)).status,200);
  assert.equal((await read('jobs')).status,401);
});
