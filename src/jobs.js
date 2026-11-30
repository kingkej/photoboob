import { Problem, boundedBytes, now, requireThat, ordinaryPrompt, json, limit, screensContent, memberAllowance } from './common.js';
import { inputMax, outputMax, mediaType, screen, wiroSubmit, wiroResult } from './providers.js';
import { selectWiroModel } from './wiro-models.js';

const defaultFlowPhotoModel = 'nano2-lite';
const flowPhotoModels = [defaultFlowPhotoModel, 'nano21', 'nano-pro'];

const identityPrefix = 'Preserve the subjects’ identities. ';
export const jobView = j => ({id:j.id,title:j.title,kind:j.kind,provider:j.provider,model:j.model ?? null,status:j.status,error:j.error,createdAt:j.createdAt,
  templateId:j.templateId ?? null, direction:j.direction ?? (j.prompt || '').replace(/^(?:Family-friendly portrait studio\. )?Preserve the subjects’ identities\. /,''),
  failureStage:j.failureStage ?? null, hasReference:Boolean(j.keepReference), recoverable:j.status === 'failed' && Boolean(j.recoverable),
  resultUrl:j.status === 'completed' ? '/api/jobs/' + j.id + '/media' : null});
export async function available(env) {
  const flow = env.FLOW_RUNNER_TOKEN && await env.DB.prepare("SELECT 1 FROM limits WHERE key='flow-online' AND expires>?").bind(now()).first();
  const ready = !screensContent(env) || Boolean(env.OPENROUTER_API_KEY);
  return {wiro:Boolean(env.WIRO_API_KEY && ready), flow:Boolean(flow && ready)};
}
async function fail(env,id,error,recoverable=false,stage=null,staleBefore=null) {
  const row = await env.DB.prepare("UPDATE jobs SET status='failed',error=?,recoverable=?,failureStage=?,updated=? WHERE id=? AND status NOT IN ('completed','failed') AND (? IS NULL OR (updated<? AND nextPoll<=?)) RETURNING keepReference")
    .bind(error,Number(recoverable),stage,now(),id,staleBefore,staleBefore,now()).first();
  if (row && !row.keepReference) await env.MEDIA.delete('input/' + id);
  if (row && !recoverable && stage !== 'result_timeout') await env.MEDIA.delete('pending/' + id);
}
async function referenceBytes(data,env,user) {
  const file = data.get('photo');
  if (file === null && data.has('referenceJobId')) {
    const id = data.get('referenceJobId');
    const saved = typeof id === 'string' && await env.DB.prepare('SELECT id FROM jobs WHERE userId=? AND id=? AND keepReference=1').bind(user.id,id).first();
    const object = saved && await env.MEDIA.get('input/' + id);
    requireThat(object,404,'Saved reference is unavailable. Upload the photo again.');
    return boundedBytes(object.body,inputMax);
  }
  requireThat(file instanceof Blob && file.size > 0 && file.size <= inputMax,400,'Choose a JPEG or PNG up to 5 MiB.');
  return new Uint8Array(await file.arrayBuffer());
}
export async function createJob(req,env,user,findTemplate) {
  requireThat(req.headers.get('Content-Type')?.toLowerCase().startsWith('multipart/form-data;'),415,'Upload a reference photo.');
  const bytes = await boundedBytes(req.body,inputMax + 16384);
  let data;
  try { data = await new Response(bytes,{headers:{'Content-Type':req.headers.get('Content-Type')}}).formData(); }
  catch { throw new Problem(400,'Invalid photo upload.'); }
  const template = await findTemplate(data.get('templateId'));
  requireThat(template,404,'Template not found.');
  const provider = data.get('provider');
  requireThat(provider === 'flow' || provider === 'wiro',400,'Choose a generation provider.');
  const requestedModel = data.get('model');
  const isFlowPhoto = provider === 'flow' && template.kind === 'photo';
  if (provider === 'flow' && requestedModel !== null) {
    requireThat(isFlowPhoto && flowPhotoModels.includes(requestedModel),400,'Choose a supported Flow photo model.');
  }
  const model = provider === 'wiro'
    ? selectWiroModel(template,requestedModel)
    : (isFlowPhoto ? requestedModel ?? defaultFlowPhotoModel : null);
  requireThat((await available(env))[provider],503,'This generation provider is offline.');
  if (isFlowPhoto && model !== defaultFlowPhotoModel) {
    const capable = await env.DB.prepare("SELECT 1 FROM limits WHERE key='flow-model-picker' AND expires>?").bind(now()).first();
    requireThat(capable,503,'Restart the updated Flow runner to use this photo model.');
  }
  const photo = await referenceBytes(data,env,user), type = mediaType(photo);
  const keepReference = Number(data.get('keepReference') === 'true');
  requireThat(['image/png','image/jpeg'].includes(type),415,'Choose a JPEG or PNG photo.');
  const direction = data.get('prompt');
  const prompt = ordinaryPrompt(typeof direction === 'string' && direction.trim() ? direction : template.prompt, env);
  await memberAllowance(env,user,'generation',3,50);
  await screen(env,prompt,photo,type);
  const id = crypto.randomUUID(), createdAt = new Date().toISOString();
  const job = {id,title:template.title,kind:template.kind,provider,model,status:'submitting',createdAt,error:null,templateId:template.id,direction:prompt,keepReference:0,
    prompt:(screensContent(env) ? 'Family-friendly portrait studio. ' : '') + identityPrefix + prompt};
  await env.DB.prepare('INSERT INTO jobs(id,userId,title,kind,prompt,provider,model,status,createdAt,updated,inputType,templateId,direction) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind(id,user.id,job.title,job.kind,job.prompt,provider,model,job.status,createdAt,now(),type,template.id,prompt).run();
  try {
    let externalId = null;
    if (keepReference || provider === 'flow') await env.MEDIA.put('input/' + id, photo);
    if (provider === 'wiro') externalId = await wiroSubmit(env,job,new Blob([photo],{type}),template);
    job.status = provider === 'flow' ? 'queued' : 'processing';
    await env.DB.prepare('UPDATE jobs SET externalId=?,status=?,updated=?,keepReference=? WHERE id=?').bind(externalId,job.status,now(),keepReference,id).run();
    job.keepReference = keepReference;
  } catch (error) {
    await fail(env,id,'Submission failed before the studio received a task ID.',false,'submission');
    throw error;
  }
  return json({job:jobView(job)},202);
}
async function complete(env,job,bytes) {
  const type = mediaType(bytes);
  requireThat(type && (job.kind === 'video' ? type === 'video/mp4' : type.startsWith('image/')),422,'Provider returned an unsupported file.');
  await screen(env,'Review this completed studio output.',bytes,type);
  await env.MEDIA.put('result/' + job.id, bytes,{httpMetadata:{contentType:type}});
  const saved = await env.DB.prepare("UPDATE jobs SET status='completed',error=NULL,failureStage=NULL,recoverable=0,updated=?,resultType=? WHERE id=? AND status='processing'").bind(now(),type,job.id).run();
  if (!saved.meta.changes) {
    const current = await env.DB.prepare('SELECT status FROM jobs WHERE id=?').bind(job.id).first();
    if (current?.status !== 'completed') {
      await env.MEDIA.delete('result/'+job.id);
      throw new Problem(409,'The generation has expired.');
    }
  }
  if (!job.keepReference) await env.MEDIA.delete('input/' + job.id);
  if (job.provider === 'flow') await env.MEDIA.delete('pending/' + job.id);
}
async function finishStaged(env,job,bytes) {
  try {
    await complete(env,job,bytes);
  } catch (error) {
    if (error.status === 409) throw error;
    const permanent = [413,422].includes(error.status);
    await fail(env,job.id,permanent ? error.message : 'The output was received but could not be finalized. Recover it to try again.',!permanent,'finalization');
    if (permanent) throw error;
  }
}
export async function recoverJob(env,job) {
  if (job.status === 'completed') return job;
  requireThat(job.status === 'failed' && job.recoverable,409,'There is no saved output to recover.');
  await limit(env,'recover:'+job.userId,10,60);
  const resumed = await env.DB.prepare("UPDATE jobs SET status='processing',recoverable=0,error=NULL,failureStage=NULL,nextPoll=?,updated=? WHERE id=? AND status='failed' AND recoverable=1 RETURNING *")
    .bind(job.provider === 'flow' ? now()+180 : 0,now(),job.id).first();
  requireThat(resumed,409,'Recovery is already in progress.');
  if (resumed.provider === 'wiro') return pollWiro(env,resumed);
  try {
    const output = await env.MEDIA.get('pending/' + job.id);
    requireThat(output,410,'The saved output is no longer available.');
    await finishStaged(env,resumed,await boundedBytes(output.body,outputMax));
  } catch (error) {
    if (error.status === 409) throw error;
    if ([410,413,422].includes(error.status)) await fail(env,job.id,error.message,false,'finalization');
    else await fail(env,job.id,'The saved output is temporarily unavailable. Try recovery again.',true,'finalization');
  }
  return env.DB.prepare('SELECT * FROM jobs WHERE id=?').bind(job.id).first();
}
export async function pollWiro(env,job) {
  if (job.provider !== 'wiro' || job.status !== 'processing' || job.nextPoll > now()) return job;
  const claimed = await env.DB.prepare("UPDATE jobs SET nextPoll=? WHERE id=? AND nextPoll<=? AND status='processing' RETURNING id")
    .bind(now()+120,job.id,now()).first();
  if (!claimed) return job;
  let delay = 5, stage = 'generation';
  try {
    const bytes = await wiroResult(env,job.externalId);
    if (bytes) {
      stage = 'finalization';
      await complete(env,job,bytes);
    }
  } catch (e) {
    if ([422,413].includes(e.status)) await fail(env,job.id,e.message,false,stage);
    else delay = 60;
    // Transient network or moderation outages leave the job available for the next poll.
  } finally {
    await env.DB.prepare('UPDATE jobs SET nextPoll=? WHERE id=?').bind(now()+delay,job.id).run();
  }
  return env.DB.prepare('SELECT * FROM jobs WHERE id=?').bind(job.id).first();
}
export async function maintain(env) {
  await env.DB.batch(['sessions','limits'].map(t => env.DB.prepare('DELETE FROM ' + t + ' WHERE expires < ?').bind(now())));
  await env.DB.prepare('DELETE FROM usage_events WHERE day<?').bind(Math.floor(now()/86400)).run();
  const staleBefore = now()-3600;
  const stale = await env.DB.prepare("SELECT id,provider,externalId,status FROM jobs WHERE status IN ('submitting','processing','queued') AND updated<? AND nextPoll<=? LIMIT 50").bind(staleBefore,now()).all();
  for (const job of stale.results) {
    const recoverable = job.provider === 'wiro' ? Boolean(job.externalId) : Boolean(await env.MEDIA.head('pending/' + job.id));
    const stage = {processing:'result_timeout',queued:'queue_timeout',submitting:'submission'}[job.status];
    const message = job.status === 'submitting' ? 'Submission timed out before the studio received a task ID.' : recoverable ? 'Timed out while waiting for the result. Check the existing generation again.'
      : job.status === 'queued' ? 'The Flow runner did not pick up the job before it expired.' : 'Generation timed out before a result arrived.';
    await fail(env,job.id,message,recoverable,stage,staleBefore);
  }
  const pending = await env.DB.prepare("SELECT * FROM jobs WHERE status='processing' AND provider='wiro' AND nextPoll<=? ORDER BY nextPoll LIMIT 8").bind(now()).all();
  // Serial media checks bound peak memory. Leave unvisited jobs first in the next cron batch.
  const deadline = now() + 120;
  for (const job of pending.results) {
    if (now() >= deadline) break;
    await pollWiro(env,job);
  }
}
export async function runner(req,env,path) {
  const expected = new TextEncoder().encode('Bearer ' + env.FLOW_RUNNER_TOKEN);
  const given = new TextEncoder().encode(req.headers.get('Authorization') || '');
  requireThat(env.FLOW_RUNNER_TOKEN?.length >= 32 && expected.length === given.length && crypto.subtle.timingSafeEqual(expected,given),401,'Runner authentication required.');
  if (['/api/runner/claim','/api/runner/heartbeat'].includes(path) && req.method === 'POST') {
    const supportsPicker = req.headers.get('X-Flow-Model-Picker') === '1';
    const signals = supportsPicker ? ['flow-online','flow-model-picker'] : ['flow-online'];
    const heartbeat = env.DB.prepare('INSERT INTO limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET expires=excluded.expires');
    const expires = now()+90;
    await env.DB.batch(signals.map(key=>heartbeat.bind(key,expires)));
    if (path.endsWith('/heartbeat')) return json({ok:true});
    // Older connectors always use Lite. Leave explicitly selected models for a compatible runner.
    const job = await env.DB.prepare(`UPDATE jobs SET status='processing',updated=?
      WHERE id=(SELECT id FROM jobs WHERE provider='flow' AND status='queued'
        AND (? OR model IS NULL OR model=?) ORDER BY createdAt LIMIT 1)
      RETURNING id,kind,prompt,inputType,model`).bind(now(),Number(supportsPicker),defaultFlowPhotoModel).first();
    return json({job});
  }
  const match = /^\/api\/runner\/([a-f0-9-]{36})\/(input|result|failure)$/.exec(path);
  requireThat(match,404,'Unknown runner route.');
  const [,id,action] = match;
  let job = await env.DB.prepare("SELECT * FROM jobs WHERE id=? AND provider='flow'").bind(id).first();
  requireThat(job,404,'Job not found.');
  if (job.status === 'completed' && action === 'result' && req.method === 'POST') return json({ok:true});
  if (job.status === 'failed' && job.recoverable && job.failureStage === 'finalization' && action === 'result' && req.method === 'POST' &&
      await env.MEDIA.head('pending/' + id)) return json({ok:true});
  // A disconnected runner can deliver a finished file after the polling window expires.
  if (action === 'result' && req.method === 'POST' && job.status === 'failed' && job.failureStage === 'result_timeout') {
    job = await env.DB.prepare("UPDATE jobs SET status='processing',updated=?,failureStage=NULL,recoverable=0,error=NULL WHERE id=? AND status='failed' AND failureStage='result_timeout' RETURNING *")
      .bind(now(),id).first() || await env.DB.prepare('SELECT * FROM jobs WHERE id=?').bind(id).first();
  }
  requireThat(job.status === 'processing',409,'Job is no longer processing.');
  if (action === 'input' && req.method === 'GET') {
    const input = await env.MEDIA.get('input/' + id);
    requireThat(input,404,'Reference has expired.');
    return new Response(input.body,{headers:{'Content-Type':job.inputType,'Cache-Control':'no-store'}});
  }
  requireThat(req.method === 'POST' && action !== 'input',405,'Unsupported method.');
  if (action === 'failure') {
    const messages = {
      input:'Flow could not download the reference photo.',
      generation:'Flow failed during generation.',
      output:'Flow finished but the runner could not read the output file.',
      output_size:'The generated output exceeds the 10 MiB limit.',
      upload:'The runner could not deliver the generated output.'
    };
    const stage = req.headers.get('X-Flow-Failure-Stage');
    const staged = Boolean(await env.MEDIA.head('pending/' + id));
    await fail(env,id,staged ? 'The output was received but could not be finalized. Recover it to try again.'
      : Object.hasOwn(messages,stage) ? messages[stage] : 'Flow could not complete this generation.',staged,staged ? 'finalization' : Object.hasOwn(messages,stage) ? stage : 'generation');
  }
  else {
    const lease = await env.DB.prepare("UPDATE jobs SET nextPoll=?,updated=? WHERE id=? AND status='processing' AND nextPoll<=? RETURNING nextPoll")
      .bind(now()+180,now(),id,now()).first();
    // A runner can retry an upload when an earlier response was lost mid-flight.
    requireThat(lease,503,'Another delivery is still processing.');
    try {
      const bytes = await boundedBytes(req.body,outputMax);
      await env.MEDIA.put('pending/' + id,bytes);
      await finishStaged(env,job,bytes);
    }
    catch (e) {
      if ([422,413].includes(e.status)) await fail(env,id,e.message,false,'finalization');
      throw e;
    } finally {
      await env.DB.prepare("UPDATE jobs SET nextPoll=0 WHERE id=? AND provider='flow' AND status='processing' AND nextPoll=?")
        .bind(id,lease.nextPoll).run();
    }
  }
  return json({ok:true});
}
