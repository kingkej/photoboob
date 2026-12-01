import { wiroModels, swapTemplates } from './wiro-models.js';
import catalog from '../catalog.json' with {type:'json'};
import { auth, currentUser, publicUser } from './auth.js';
import { Problem, json, requireThat, readJson, ordinaryPrompt, field, memberAllowance } from './common.js';
import { enhance } from './providers.js';
import { available, jobView, createJob, recoverJob, reconcileSubmission, maintain, pollWiro, runner } from './jobs.js';

const templates = new Map(catalog.map(t => [t.id,t]));
const presetView = p => ({id:p.id,title:p.title,prompt:p.prompt,kind:p.kind,custom:true,image:null,category:'My presets'});
async function route(req,env) {
  const {pathname:path,origin} = new URL(req.url);
  if (!path.startsWith('/api/')) return env.ASSETS.fetch(req);
  if (path.startsWith('/api/runner/')) return runner(req,env,path);
  if (req.method !== 'GET') {
    requireThat(!req.headers.has('Origin') || req.headers.get('Origin') === origin,403,'Cross-site request blocked.');
    requireThat(req.headers.get('Sec-Fetch-Site') !== 'cross-site',403,'Cross-site request blocked.');
  }
  const method = req.method;
  if (method === 'POST' && ['/api/register','/api/login','/api/logout'].includes(path)) return auth(req,env,path.slice(5));
  const needsBalance = path === '/api/me' || (method === 'POST' && (path === '/api/jobs' || path === '/api/swaps' || path === '/api/enhance'));
  const user = await currentUser(req,env,needsBalance);
  if (method === 'GET' && path === '/api/me') return json({user:publicUser(user),wiroModels,providers:await available(env),textAvailable:Boolean(env.OPENROUTER_API_KEY)});
  if (method === 'GET' && path === '/api/templates') {
    const presets = user ? (await env.DB.prepare('SELECT * FROM presets WHERE userId=? ORDER BY rowid DESC').bind(user.id).all()).results : [];
    const favorites = user ? (await env.DB.prepare('SELECT templateId FROM favorites WHERE userId=?').bind(user.id).all()).results : [];
    return json({templates:[...catalog,...presets.map(presetView)],favoriteIds:favorites.map(f => f.templateId).filter(id=>templates.has(id))});
  }
  requireThat(user,401,'Sign in to continue.');
  if (path.startsWith('/api/favorites/') && ['PUT','DELETE'].includes(method)) {
    const id = path.slice('/api/favorites/'.length);
    if (method === 'PUT') requireThat(templates.has(id),404,'Template not found.');
    const sql = method === 'PUT' ? 'INSERT OR IGNORE INTO favorites(userId,templateId) VALUES(?,?)' : 'DELETE FROM favorites WHERE userId=? AND templateId=?';
    await env.DB.prepare(sql).bind(user.id,id).run();
    return json({ok:true});
  }
  if (path === '/api/presets' && method === 'POST') {
    const body = await readJson(req), id = crypto.randomUUID();
    const title = field(body.title,'preset title',80), prompt = ordinaryPrompt(body.prompt), kind = body.kind;
    requireThat(['photo','video'].includes(kind),400,'Choose photo or video.');
    const inserted = await env.DB.prepare('INSERT INTO presets SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM presets WHERE userId=?) < 200 RETURNING id')
      .bind(id,user.id,title,prompt,kind,user.id).first();
    requireThat(inserted,409,'Your library holds 200 presets. Remove one to save another.');
    return json({preset:presetView({id,title,prompt,kind})},201);
  }
  if (method === 'DELETE' && path.startsWith('/api/presets/')) {
    const result = await env.DB.prepare('DELETE FROM presets WHERE userId=? AND id=?').bind(user.id,path.slice(13)).run();
    requireThat(result.meta.changes,404,'Preset not found.');
    return json({ok:true});
  }
  if (method === 'POST' && path === '/api/enhance') {
    requireThat(user.coins > 0,402,'You need a Boob Coin balance to enhance prompts.');
    const prompt = ordinaryPrompt((await readJson(req)).prompt);
    requireThat(env.OPENROUTER_API_KEY,503,'The studio text service is offline.');
    await memberAllowance(env,user,'enhance',15,200);
    return json({prompt:await enhance(env,prompt)});
  }
  if (path === '/api/jobs' && method === 'GET') {
    const {results} = await env.DB.prepare('SELECT * FROM jobs WHERE userId=? ORDER BY createdAt DESC LIMIT 100').bind(user.id).all();
    return json({jobs:results.map(jobView)});
  }
  if (path === '/api/swaps' && method === 'POST') {
    return createJob(req,env,user,id => swapTemplates.get(id),{swap:true});
  }
  if (path === '/api/jobs' && method === 'POST') {
    return createJob(req,env,user,async id => {
      if (typeof id !== 'string') return null;
      if (/^creation-[a-f0-9-]{36}$/.test(id)) {
        const old = await env.DB.prepare('SELECT * FROM jobs WHERE userId=? AND id=?').bind(user.id,id.slice(9)).first();
        if (!old || swapTemplates.has(old.templateId)) return null;
        // Resolve known built-ins first so motion and aspect-ratio routing survive variations.
        return templates.get(old.templateId) || {id,title:old.title,kind:old.kind,prompt:jobView(old).direction};
      }
      return templates.get(id) || env.DB.prepare('SELECT * FROM presets WHERE userId=? AND id=?').bind(user.id,id).first();
    });
  }
  const match = /^\/api\/jobs\/([a-f0-9-]{36})(\/media|\/recover)?$/.exec(path);
  if (match && (match[2] === '/recover' ? method === 'POST' : method === 'GET')) {
    const job = await env.DB.prepare('SELECT * FROM jobs WHERE userId=? AND id=?').bind(user.id,match[1]).first();
    requireThat(job,404,'Job not found.');
    if (match[2] === '/recover') return json({job:jobView(await recoverJob(env,job))});
    if (!match[2]) return json({job:jobView(await pollWiro(env,await reconcileSubmission(env,job)))});
    requireThat(job.status === 'completed',404,'Result is unavailable.');
    const key = 'result/' + job.id;
    const headers = {'Content-Type':job.resultType,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Accept-Ranges':'bytes'};
    const range = req.headers.get('Range');
    if (range) {
      const meta = await env.MEDIA.head(key);
      requireThat(meta,404,'Result is unavailable.');
      const parts = /^bytes=(\d*)-(\d*)$/.exec(range);
      const start = parts?.[1] ? Number(parts[1]) : Math.max(0,meta.size - Number(parts?.[2]));
      const end = parts?.[1] && parts[2] ? Math.min(Number(parts[2]),meta.size-1) : meta.size-1;
      if (!parts || !(parts[1] || parts[2]) || !Number.isSafeInteger(start) || start > end) {
        return new Response(null,{status:416,headers:{...headers,'Content-Range':'bytes */'+meta.size}});
      }
      const length = end-start+1;
      const slice = await env.MEDIA.get(key,{range:{offset:start,length}});
      requireThat(slice,404,'Result is unavailable.');
      return new Response(slice.body,{status:206,headers:{...headers,'Content-Length':String(length),'Content-Range':'bytes '+start+'-'+end+'/'+meta.size}});
    }
    const result = await env.MEDIA.get(key);
    requireThat(result,404,'Result is unavailable.');
    return new Response(result.body,{headers:{...headers,'Content-Length':String(result.size)}});
  }
  throw new Problem(404,'Unknown API route.');
}
export default {
  async fetch(req,env) {
    try { return await route(req,env); }
    catch (e) {
      if (e instanceof Problem) return json({error:e.message},e.status);
      console.error('Studio request failed',req.method,new URL(req.url).pathname,e?.name);
      return json({error:'The studio could not complete this request.'},500);
    }
  },
  scheduled(event,env,ctx) { ctx.waitUntil(maintain(env)); }
};
