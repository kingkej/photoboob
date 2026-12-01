// Worker integration tests. Only billable external services use fixtures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {Miniflare, convertV4MiniflareOptions} from 'miniflare';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
// Five synthetic solid-color frames with a video track and no audio or personal media.
const mp4 = await readFile(new URL('./fixtures/swap-target.mp4',import.meta.url));
// Cameras can identify their vendor as the major brand and mp41 as a compatible brand.
mp4.write('MSNV',8);
test('private studio with Wiro and outbound Flow runner',async t => {
  const bundle = await build({entryPoints:['src/worker.js'],bundle:true,format:'esm',external:['node:buffer'],write:false});
  let wiroStatus = 'task_start', submissions = 0;
  const token = 'x'.repeat(40);
  let submittedPath, textCalls = 0, rejectSubmission = false;
  const mf = new Miniflare(convertV4MiniflareOptions({
    cf:false,
    modules:true, script:bundle.outputFiles[0].text,compatibilityDate:'2026-05-01',compatibilityFlags:['nodejs_compat'],
    d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{WIRO_API_KEY:'fixture',FLOW_RUNNER_TOKEN:token},
    outboundService:async req => {
      const url = new URL(req.url);
      if (url.host === 'openrouter.ai') {
        textCalls++;
        throw new Error('Generation should never contact the text provider');
      }
      if (url.pathname.startsWith('/v1/Run/')) {
        if (rejectSubmission) return new Response(null,{status:503});
        submittedPath = url.pathname;
        const form = await req.formData();
        if (submittedPath.startsWith('/v1/Run/google/')) {
          const lite = submittedPath === '/v1/Run/google/nano-banana-2-lite';
          assert.equal(form.get('resolution'),lite ? null : '1K');
          assert.equal(form.get('aspectRatio'),null);
          assert.equal(form.has('safetySetting'),false);
          assert.ok(form.get('prompt').startsWith('Preserve the subjects’ identities. '));
        }
        if (submittedPath === '/v1/Run/kandinskylab/kandinsky-6-0-video-lite') {
          assert.deepEqual([...form.keys()].sort(),['inputImage','prompt','resolution','sound']);
          assert.equal(form.get('resolution'),'480p');
          assert.equal(form.get('sound'),'off');
          assert.ok(form.get('prompt').includes('Slow camera pan'));
        }
        if (submittedPath === '/v1/Run/wiro/face-swap') {
          assert.deepEqual([...form.keys()].sort(),['inputImage','inputImage3']);
          assert.equal(form.get('inputImage3').type,'image/jpeg');
        }
        if (submittedPath === '/v1/Run/pruna/p-video-replace') {
          assert.deepEqual(Buffer.from(await form.get('inputVideo').arrayBuffer()),mp4);
          assert.equal(form.get('resolution'),'720p');
          assert.equal(form.get('targetFps'),'original');
          assert.equal(form.get('saveAudio'),'true');
          assert.match(form.get('prompt'),/Replace the main person/);
          return Response.json({taskid:'video-swap'});
        }
        assert.equal(form.get('inputImage').size,png.length);
        submissions++;
        return Response.json({taskid:'123'});
      }
      if (url.pathname === '/v1/Task/Detail') {
        const video = (await req.json()).taskid === 'video-swap';
        return Response.json({tasklist:[{status:wiroStatus,pexit:'0',outputs:[{url:'https://cdn1.wiro.ai/sample.'+(video?'mp4':'png')}]}]});
      }
      if (url.href === 'https://cdn1.wiro.ai/sample.mp4') return new Response(mp4);
      if (url.hostname === 'cdn1.wiro.ai') return new Response(png);
      throw new Error('Unexpected outbound request');
    }
  }));
  t.after(()=>mf.dispose());
  const db = await mf.getD1Database('DB');
  const schema = (await Promise.all(['0001_studio.sql','0002_usage.sql','0003_flow_photo_model.sql','0004_studio_library.sql'].map(file => readFile('migrations/'+file,'utf8')))).join('\n');
  for(const stmt of schema.split(';').filter(s=>s.trim())) await db.prepare(stmt).run();
  // Existing production admins get their grant once and pre-coin jobs are grandfathered.
  await db.prepare("INSERT INTO users(id,email,salt,hash,role) VALUES('old','old@example.org','salt','hash','admin')").run();
  await db.prepare("INSERT INTO jobs(id,userId,title,kind,prompt,provider,status,createdAt,updated) VALUES('past','old','A Photo','photo','garden','flow','completed','2026-01-01',0)").run();
  const coinMigration = await readFile('migrations/0005_boob_coins.sql','utf8');
  for (const statement of coinMigration.split(';').filter(s=>s.trim())) await db.prepare(statement).run();
  assert.equal(await db.prepare("SELECT coinGrant FROM users WHERE id='old'").first('coinGrant'),999);
  assert.equal(await db.prepare("SELECT coinCharge FROM jobs WHERE id='past'").first('coinCharge'),0);
  await db.prepare("UPDATE users SET role='member' WHERE id='old'").run();
  const api = (path,options) => mf.dispatchFetch('https://studio.test/api/'+path,options);
  const post = (path,data,cookie='') => api(path,{method:'POST',headers:{'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify(data)});
  const register = async email => {
    const response = await post('register',{email,password:'a test passphrase',coins:999,coinGrant:999,role:'admin'});
    assert.equal(response.status,201);
    const {user} = await response.json();
    assert.equal(user.coins,0);
    assert.equal(user.role,'member');
    return response.headers.get('Set-Cookie').split(';')[0];
  };
  const a = await register('a@example.org'), b = await register('b@example.org');
  const read = (path,cookie=a) => api(path,{headers:{Cookie:cookie}});
  assert.equal((await post('login',{email:'a@example.org',password:'wrongpassword'})).status,401);
  assert.equal((await post('login',{email:'a@example.org',password:'a test passphrase'})).status,200);
  const balance = async (cookie=a) => (await (await read('me',cookie)).json()).user.coins;
  assert.equal(await balance(),0);
  assert.equal((await (await read('me')).json()).user.plan,'free');
  assert.equal((await api('jobs')).status,401);
  assert.equal((await api('logout',{method:'POST',headers:{Cookie:a,Origin:'https://different.example'}})).status,403);
  const template = {title:'Garden',kind:'photo',prompt:'Soft daylight among roses, with a nude color palette'};
  const {preset} = await (await post('presets',template,a)).json();
  assert.equal((await (await read('templates',b)).json()).templates.some(p=>p.id===preset.id),false);
  assert.equal(preset.prompt,template.prompt);
  assert.equal((await post('enhance',{prompt:template.prompt},a)).status,402);
  const submit = async (provider='wiro',cookie=a,photo=png,{templateId=preset.id,model,keepReference,referenceJobId,prompt,requestKey}={}) => {
    const body = new FormData();
    body.set('provider',provider); body.set('templateId',templateId);
    if (model !== undefined) body.set('model',model);
    for (const [key,value] of Object.entries({keepReference,referenceJobId,prompt})) if (value !== undefined) body.set(key,String(value));
    if (photo) body.set('photo',new Blob([photo],{type:'image/png'}),'studio.png');
    const encoded = new Response(body);
    return api('jobs',{method:'POST',headers:{Cookie:cookie,'Content-Type':encoded.headers.get('Content-Type'),...(requestKey ? {'Idempotency-Key':requestKey} : {})},body:await encoded.arrayBuffer()});
  };
  const runner = (path,method='POST',body) => api('runner/'+path,{method,body,headers:{Authorization:'Bearer '+token}});
  assert.equal((await submit()).status,402);
  assert.equal((await submit('flow')).status,402);
  assert.equal(textCalls,0);
  assert.equal(submissions,0);
  // Server-side fixture grants. The public registration and generation APIs accept no funding inputs.
  await db.prepare("UPDATE users SET coinGrant=10 WHERE email IN ('a@example.org','b@example.org')").run();
  assert.equal((await (await read('me')).json()).textAvailable,false);
  assert.equal((await post('enhance',{prompt:template.prompt},a)).status,503);
  assert.equal(await balance(),10);
  assert.equal((await submit('wiro',b)).status,404);
  assert.equal((await submit('wiro',a,Buffer.from('not an image'))).status,415);
  assert.equal((await submit('flow')).status,503);
  rejectSubmission = true;
  assert.equal((await submit()).status,502);
  assert.equal(submissions,0);
  assert.equal(await balance(),10);
  rejectSubmission = false;
  const {wiroModels} = await (await api('me')).json();
  assert.deepEqual(wiroModels.filter(m=>m.workflow==='photo').map(m=>m.id),[
    'google/nano-banana-2-lite','google/nano-banana-2','google/nano-banana-pro',
  ]);
  assert.ok(wiroModels.every(m=>m.price.includes('$')));
  assert.equal(wiroModels.find(m=>m.workflow==='motion').usdPerSecond,0.075);
  const job = (await (await submit()).json()).job;
  assert.equal(await balance(),9);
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
  assert.equal(await balance(),8);
  assert.equal(queued.status,'queued');
  assert.equal(queued.model,'nano2-lite');
  const liteClaim = (await (await runner('claim')).json()).job;
  assert.equal(liteClaim.id,queued.id);
  assert.equal(liteClaim.model,'nano2-lite');
  assert.equal((await (await runner('claim')).json()).job,null);
  assert.deepEqual(Buffer.from(await (await runner(queued.id+'/input','GET')).arrayBuffer()),png);
  assert.equal(liteClaim.prompt,'Preserve the subjects’ identities. '+template.prompt);
  assert.equal((await runner(queued.id+'/result','POST',Buffer.from('invalid image'))).status,422);
  assert.equal((await read('jobs/'+queued.id+'/media')).status,404);
  assert.equal((await (await read('jobs/'+queued.id)).json()).job.status,'failed');
  assert.equal(await balance(),9);
  const historySize = (await (await read('jobs')).json()).jobs.length;
  assert.equal((await submit()).status,429);
  assert.equal((await (await read('jobs')).json()).jobs.length,historySize);
  assert.equal(await balance(),9);
  assert.equal((await api('presets/'+preset.id,{method:'DELETE',headers:{Cookie:b}})).status,404);
  assert.equal((await api('presets/'+preset.id,{method:'DELETE',headers:{Cookie:a}})).status,200);
  // Admins bypass daily quotas but every new generation still costs a coin.
  await db.prepare("UPDATE users SET role='admin',coinGrant=999 WHERE email=?").bind('a@example.org').run();
  assert.equal((await (await read('me')).json()).user.plan,'admin');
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
  const kandinsky = wiroModels.find(m=>m.label==='Kandinsky 6.0 Video Lite');
  assert.equal(kandinsky.workflow,'video');
  assert.equal(kandinsky.price,'Est. $0.08 / 5-second clip (480p, silent)');
  for (const incompatible of [templateId,'dance-aiduaem']) {
    assert.equal((await submit('wiro',a,png,{templateId:incompatible,model:kandinsky.id})).status,400);
  }
  const budgetClip = await submit('wiro',a,png,{templateId:videoPreset.id,model:kandinsky.id,prompt:'Slow camera pan'});
  assert.equal(budgetClip.status,202);
  assert.equal(submittedPath,'/v1/Run/kandinskylab/kandinsky-6-0-video-lite');
  const budgetJob = (await budgetClip.json()).job;
  assert.equal((await (await read('jobs')).json()).jobs.find(j=>j.id===budgetJob.id).model,kandinsky.id);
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
  const originalBalance = await balance();
  const saved = (await (await submit('flow',a,png,{templateId:builtin.id,keepReference:true,prompt})).json()).job;
  assert.equal(await balance(),originalBalance-1);
  assert.equal(saved.hasReference,true);
  assert.equal(saved.templateId,builtin.id);
  assert.equal(saved.direction,prompt);
  assert.equal((await (await runner('claim')).json()).job.id,saved.id);
  // The result reaches R2 but a temporary failure prevents D1 from recording completion.
  await db.prepare("CREATE TRIGGER interrupt_completion BEFORE UPDATE OF status ON jobs WHEN NEW.status='completed' BEGIN SELECT RAISE(ABORT, 'fixture write failure'); END").run();
  assert.equal((await runner(saved.id+'/result','POST',png)).status,200);
  const interrupted = (await (await read('jobs/'+saved.id)).json()).job;
  assert.equal(interrupted.recoverable,true);
  assert.equal(await balance(),originalBalance-1);
  assert.equal(interrupted.status,'failed');
  assert.equal((await runner(saved.id+'/result','POST',png)).status,200); // Retry after a lost acknowledgment.
  assert.equal((await read('jobs/'+saved.id+'/media')).status,404);
  assert.equal((await post('jobs/'+saved.id+'/recover',{},b)).status,404);
  const initialSubmissions = submissions;
  await db.prepare('DROP TRIGGER interrupt_completion').run();
  const recovered = (await (await post('jobs/'+saved.id+'/recover',{},a)).json()).job;
  assert.equal(recovered.status,'completed');
  assert.equal(recovered.hasReference,true);
  assert.equal(recovered.recoverable,false);
  assert.equal(await balance(),originalBalance-1);
  assert.equal((await post('jobs/'+saved.id+'/recover',{},a)).status,200);
  assert.equal(submissions,initialSubmissions);
  assert.equal((await (await runner('claim')).json()).job,null);
  const bucket = await mf.getR2Bucket('MEDIA');
  assert.equal(await bucket.head('pending/'+saved.id),null);
  assert.equal((await submit('flow',b,null,{templateId:builtin.id,referenceJobId:saved.id})).status,404);
  const variation = (await (await submit('flow',a,null,{templateId:builtin.id,referenceJobId:saved.id,prompt})).json()).job;
  assert.equal(variation.hasReference,false);
  assert.equal(await balance(),originalBalance-2);
  // Temporary inputs exist for the runner but their owner still must opt in before reusing them.
  assert.equal((await submit('flow',a,null,{templateId:builtin.id,referenceJobId:variation.id})).status,404);
  assert.equal((await (await runner('claim')).json()).job.id,variation.id);
  assert.deepEqual(Buffer.from(await (await runner(variation.id+'/input','GET')).arrayBuffer()),png);
  assert.equal((await runner(variation.id+'/result','POST',Buffer.from('invalid image'))).status,422);
  assert.equal((await post('jobs/'+variation.id+'/recover',{},a)).status,409);
  assert.equal(await balance(),originalBalance-1);
  assert.equal(await bucket.head('input/'+variation.id),null);
  assert.equal(await bucket.head('pending/'+variation.id),null);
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
  const beforeLost = await balance();
  for (const lateFailure of [true,false]) {
    const lost = (await (await submit('flow',a,png,{templateId})).json()).job;
    assert.equal((await (await runner('claim')).json()).job.id,lost.id);
    await db.prepare("UPDATE jobs SET updated=0 WHERE id=?").bind(lost.id).run();
    await maintain({DB:db,MEDIA:bucket});
    assert.equal(await balance(),beforeLost-1);
    if (lateFailure) assert.equal((await runner(lost.id+'/failure')).status,200);
    else {
      await db.prepare("UPDATE jobs SET updated=0 WHERE id=?").bind(lost.id).run();
      await maintain({DB:db,MEDIA:bucket});
    }
    assert.equal(await balance(),beforeLost);
    assert.equal((await runner(lost.id+'/result','POST',png)).status,409);
  }
  // Deleted presets can be reconstructed from the owner's creation, including its original kind.
  assert.equal((await api('presets/'+templateId,{method:'DELETE',headers:{Cookie:a}})).status,200);
  const restoredLook = 'creation-'+delayed.id;
  assert.equal((await submit('flow',b,png,{templateId:restoredLook})).status,404);
  const restored = (await (await submit('flow',a,png,{templateId:restoredLook})).json()).job;
  assert.equal(restored.title,delayed.title);
  assert.equal(restored.direction,delayed.direction);
  assert.equal(restored.kind,delayed.kind);
  // Two independent submissions across engines race for the last coin.
  const raceUser = await register('race@example.org');
  const racePreset = (await (await post('presets',template,raceUser)).json()).preset;
  const raceOptions = {templateId:racePreset.id};
  await db.prepare("UPDATE users SET coinGrant=1 WHERE email='race@example.org'").run();
  const race = await Promise.all(['flow','wiro'].map(provider=>submit(provider,raceUser,png,raceOptions)));
  assert.deepEqual(race.map(r=>r.status).sort(),[202,402]);
  assert.equal(await balance(raceUser),0);

  // Retrying the same submission shares its job, even after the entire balance is reserved.
  const retryUser = await register('retry@example.org');
  const retryPreset = (await (await post('presets',template,retryUser)).json()).preset;
  await db.prepare("UPDATE users SET coinGrant=1 WHERE email='retry@example.org'").run();
  const requestKey = crypto.randomUUID(), options = {templateId:retryPreset.id,requestKey};
  const runsBefore = submissions;
  const duplicates = await Promise.all([submit('wiro',retryUser,png,options),submit('wiro',retryUser,png,options)]);
  assert.deepEqual(duplicates.map(r=>r.status).sort(),[200,202]);
  const [first,second] = await Promise.all(duplicates.map(r=>r.json()));
  assert.equal(first.job.id,second.job.id);
  assert.equal(first.coins,0);
  assert.equal((await submit('wiro',retryUser,png,options)).status,200);
  assert.equal((await submit('wiro',retryUser,png,{...options,requestKey:requestKey.toUpperCase()})).status,200);
  assert.equal(await db.prepare("SELECT count(*) AS n FROM usage_events e JOIN users u ON u.id=e.userId WHERE u.email='retry@example.org' AND action='generation'").first('n'),1);
  assert.equal(submissions,runsBefore+1);
  assert.equal(await balance(retryUser),0);
  assert.equal((await (await post('login',{email:'retry@example.org',password:'a test passphrase'})).json()).user.coins,0);

  // Swaps share generation billing, replay protection, polling and media ownership.
  const swap = async (templateId,target,{cookie=a,provider='wiro',key=crypto.randomUUID(),model,route='swaps'}={}) => {
    const form = new FormData();
    form.set('templateId',templateId);
    form.set('provider',provider);
    form.set('photo',new Blob([png],{type:'image/png'}),'portrait.png');
    if (target) form.set('target',new Blob([target]),'target');
    if (model) form.set('model',model);
    const encoded = new Response(form);
    return api(route,{method:'POST',headers:{Cookie:cookie,'Idempotency-Key':key,'Content-Type':encoded.headers.get('Content-Type')},body:await encoded.arrayBuffer()});
  };
  const swapBalance = await balance();
  const jpg = Buffer.from([255,216,255,224]);
  assert.equal((await swap('swap-photo',jpg,{cookie:''})).status,401);
  assert.equal((await swap('swap-photo',jpg,{cookie:retryUser})).status,402);
  assert.equal((await swap('swap-photo',jpg,{provider:'flow'})).status,400);
  assert.equal((await swap('swap-photo',jpg,{route:'jobs'})).status,404);
  assert.equal((await swap('swap-photo',null)).status,400);
  assert.equal((await swap('swap-video',png)).status,415);
  assert.equal((await swap('swap-video',mp4.subarray(0,32))).status,415);
  const audioOnly = Buffer.from(mp4);
  audioOnly.write('soun',audioOnly.indexOf('hdlr')+12);
  assert.equal((await swap('swap-video',audioOnly)).status,415);
  assert.equal((await swap('swap-photo',mp4)).status,415);
  assert.equal((await swap('swap-photo',jpg,{model:'pruna/p-video-replace'})).status,400);
  assert.equal(await balance(),swapBalance);
  const swapKey = crypto.randomUUID();
  wiroStatus = 'task_postprocess_end';
  for (const [id,target,model,result] of [
    ['swap-photo',jpg,'wiro/face-swap',png],
    ['swap-video',mp4,'pruna/p-video-replace',mp4],
  ]) {
    if (id==='swap-photo') await db.prepare(`CREATE TRIGGER fail_receipt BEFORE UPDATE OF externalId ON jobs
      WHEN NEW.templateId='swap-photo' BEGIN SELECT RAISE(ABORT,'temporary write failure'); END`).run();
    const response = await swap(id,target,id==='swap-photo' ? {key:swapKey} : {});
    assert.equal(response.status,202);
    const {job} = await response.json();
    if (id==='swap-photo') {
      assert.equal(job.status,'submitting');
      assert.ok(await bucket.head('accepted/'+job.id));
      await db.prepare('DROP TRIGGER fail_receipt').run();
    }
    assert.equal(job.model,model);
    assert.equal(job.templateId,id);
    assert.equal(job.hasReference,false);
    assert.equal((await (await read('jobs/'+job.id)).json()).job.status,'completed');
    assert.equal(await bucket.head('accepted/'+job.id),null);
    assert.deepEqual(Buffer.from(await (await read('jobs/'+job.id+'/media')).arrayBuffer()),result);
    assert.equal((await read('jobs/'+job.id+'/media',b)).status,404);
    if (id==='swap-photo') assert.equal((await swap(id,target,{key:swapKey})).status,200);
  }
  assert.equal(await balance(),swapBalance-2);
  rejectSubmission = true;
  assert.equal((await swap('swap-video',mp4)).status,502);
  assert.equal(await balance(),swapBalance-2);
  rejectSubmission = false;

  // A rejected upstream submission is refunded. Admin cannot spend past zero either.
  const available = await balance();
  rejectSubmission = true;
  assert.equal((await submit('wiro',a,png,{templateId:restoredLook})).status,502);
  assert.equal(await balance(),available);
  await db.prepare("UPDATE users SET coinGrant=(SELECT count(*) FROM jobs WHERE userId=users.id AND coinCharge=1) WHERE role='admin'").run();
  assert.equal((await submit('flow',a,png,{templateId:restoredLook})).status,402);
  assert.equal((await post('enhance',{prompt:'a landscape'},a)).status,402);
  assert.equal((await read('jobs',a)).status,200);
  assert.equal(textCalls,0);
  assert.equal((await post('logout',{},a)).status,200);
  assert.equal((await read('jobs')).status,401);
});
