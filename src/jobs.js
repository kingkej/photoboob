import { Problem, boundedBytes, now, requireThat, ordinaryPrompt, json, screensContent, memberAllowance } from './common.js';
import { inputMax, outputMax, mediaType, screen, wiroSubmit, wiroResult } from './providers.js';

const defaultFlowPhotoModel = 'nano2-lite';
const flowPhotoModels = [defaultFlowPhotoModel, 'nano21', 'nano-pro'];

export const jobView = j => ({id:j.id,title:j.title,kind:j.kind,provider:j.provider,model:j.model ?? null,status:j.status,error:j.error,createdAt:j.createdAt,
  resultUrl:j.status === 'completed' ? '/api/jobs/' + j.id + '/media' : null});
export async function available(env) {
  const flow = env.FLOW_RUNNER_TOKEN && await env.DB.prepare("SELECT 1 FROM limits WHERE key='flow-online' AND expires>?").bind(now()).first();
  const ready = !screensContent(env) || Boolean(env.OPENROUTER_API_KEY);
  return {wiro:Boolean(env.WIRO_API_KEY && ready), flow:Boolean(flow && ready)};
}
async function fail(env,id,error) {
  await env.DB.prepare("UPDATE jobs SET status='failed',error=?,updated=? WHERE id=? AND status NOT IN ('completed','failed')").bind(error,now(),id).run();
  await env.MEDIA.delete('input/' + id);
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
  if (requestedModel !== null) {
    requireThat(isFlowPhoto && flowPhotoModels.includes(requestedModel),400,'Choose a supported Flow photo model.');
  }
  const model = isFlowPhoto ? requestedModel ?? defaultFlowPhotoModel : null;
  requireThat((await available(env))[provider],503,'This generation provider is offline.');
  if (isFlowPhoto && model !== defaultFlowPhotoModel) {
    const capable = await env.DB.prepare("SELECT 1 FROM limits WHERE key='flow-model-picker' AND expires>?").bind(now()).first();
    requireThat(capable,503,'Restart the updated Flow runner to use this photo model.');
  }
  const file = data.get('photo');
  requireThat(file instanceof Blob && file.size > 0 && file.size <= inputMax,400,'Choose a JPEG or PNG up to 5 MiB.');
  const photo = new Uint8Array(await file.arrayBuffer()), type = mediaType(photo);
  requireThat(['image/png','image/jpeg'].includes(type),415,'Choose a JPEG or PNG photo.');
  const direction = data.get('prompt');
  const prompt = ordinaryPrompt(typeof direction === 'string' && direction.trim() ? direction : template.prompt, env);
  await memberAllowance(env,user,'generation',3,50);
  await screen(env,prompt,photo,type);
  const id = crypto.randomUUID(), createdAt = new Date().toISOString();
  const job = {id,title:template.title,kind:template.kind,provider,model,status:'submitting',createdAt,error:null,
    prompt:(screensContent(env) ? 'Family-friendly portrait studio. ' : '') + 'Preserve the subjects’ identities. ' + prompt};
  await env.DB.prepare('INSERT INTO jobs(id,userId,title,kind,prompt,provider,model,status,createdAt,updated,inputType) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
    .bind(id,user.id,job.title,job.kind,job.prompt,provider,model,job.status,createdAt,now(),type).run();
  try {
    let externalId = null;
    if (provider === 'flow') await env.MEDIA.put('input/' + id, photo);
    else externalId = await wiroSubmit(env,job,new Blob([photo],{type}),template);
    job.status = provider === 'flow' ? 'queued' : 'processing';
    await env.DB.prepare('UPDATE jobs SET externalId=?,status=?,updated=? WHERE id=?').bind(externalId,job.status,now(),id).run();
  } catch (error) {
    await fail(env,id,'Generation could not be submitted.');
    throw error;
  }
  return json({job:jobView(job)},202);
}
async function complete(env,job,bytes) {
  const type = mediaType(bytes);
  requireThat(type && (job.kind === 'video' ? type === 'video/mp4' : type.startsWith('image/')),422,'Provider returned an unsupported file.');
  await screen(env,'Review this completed studio output.',bytes,type);
  await env.MEDIA.put('result/' + job.id, bytes,{httpMetadata:{contentType:type}});
  const saved = await env.DB.prepare("UPDATE jobs SET status='completed',updated=?,resultType=? WHERE id=? AND status='processing'").bind(now(),type,job.id).run();
  if (!saved.meta.changes) {
    const current = await env.DB.prepare('SELECT status FROM jobs WHERE id=?').bind(job.id).first();
    if (current?.status !== 'completed') {
      await env.MEDIA.delete('result/'+job.id);
      throw new Problem(409,'The generation has expired.');
    }
  }
  await env.MEDIA.delete('input/' + job.id);
}
export async function pollWiro(env,job) {
  if (job.provider !== 'wiro' || job.status !== 'processing' || job.nextPoll > now()) return job;
  const claimed = await env.DB.prepare("UPDATE jobs SET nextPoll=? WHERE id=? AND nextPoll<=? AND status='processing' RETURNING id")
    .bind(now()+120,job.id,now()).first();
  if (!claimed) return job;
  let delay = 5;
  try {
    const bytes = await wiroResult(env,job.externalId);
    if (bytes) await complete(env,job,bytes);
  } catch (e) {
    if ([422,413].includes(e.status)) await fail(env,job.id,e.message);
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
  const stale = await env.DB.prepare("SELECT id FROM jobs WHERE status IN ('submitting','processing','queued') AND updated<? LIMIT 50").bind(now()-3600).all();
  for (const job of stale.results) await fail(env,job.id,'The generation timed out. Start a new session to try again.');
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
  const job = await env.DB.prepare("SELECT * FROM jobs WHERE id=? AND provider='flow'").bind(id).first();
  requireThat(job,404,'Job not found.');
  if (job.status === 'completed' && action === 'result' && req.method === 'POST') return json({ok:true});
  requireThat(job.status === 'processing',409,'Job is no longer processing.');
  if (action === 'input' && req.method === 'GET') {
    const input = await env.MEDIA.get('input/' + id);
    requireThat(input,404,'Reference has expired.');
    return new Response(input.body,{headers:{'Content-Type':job.inputType,'Cache-Control':'no-store'}});
  }
  requireThat(req.method === 'POST' && action !== 'input',405,'Unsupported method.');
  if (action === 'failure') await fail(env,id,'Flow could not complete this generation.');
  else {
    try { await complete(env,job,await boundedBytes(req.body,outputMax)); }
    catch (e) {
      if ([422,413].includes(e.status)) await fail(env,id,e.message);
      throw e;
    }
  }
  return json({ok:true});
}
