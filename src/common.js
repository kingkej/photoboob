export class Problem extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export function requireThat(condition, status, message) {
  if (!condition) throw new Problem(status, message);
}
export function field(value, name, max, min = 1) {
  requireThat(typeof value === 'string' && value.trim().length >= min && value.length <= max, 400, 'Enter a valid ' + name + '.');
  return value.trim();
}
export const now = () => Math.floor(Date.now() / 1000);
export function json(body, status = 200, headers = {}) {
  return Response.json(body, {status, headers: {'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff', ...headers}});
}
export async function boundedBytes(body, limit) {
  requireThat(body, 400, 'A request body is required.');
  const reader = body.getReader(), chunks = [];
  let total = 0;
  while (true) {
    const {done, value} = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      throw new Problem(413, 'The file or request is too large.');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let pos = 0;
  for (const chunk of chunks) { bytes.set(chunk, pos); pos += chunk.length; }
  return bytes;
}
export async function readJson(req) {
  requireThat(req.headers.get('Content-Type')?.toLowerCase().includes('application/json'), 415, 'Send JSON.');
  const bytes = await boundedBytes(req.body, 16384);
  try {
    const object = JSON.parse(new TextDecoder().decode(bytes));
    if (object && typeof object === 'object' && !Array.isArray(object)) return object;
  } catch {}
  throw new Problem(400, 'Invalid JSON object.');
}
export async function limit(env, key, maximum, seconds) {
  const bucket = Math.floor(now() / seconds);
  const row = await env.DB.prepare(
    'INSERT INTO limits(key,amount,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET amount=amount+1 WHERE amount < ? RETURNING amount'
  ).bind(key + ':' + bucket, (bucket + 1) * seconds, maximum).first();
  requireThat(row, 429, 'Usage limit reached. Try again later.');
}
export const screensContent = env => env?.STUDIO_CONTENT_SCREENING !== 'off';

export function ordinaryPrompt(value, env) {
  const prompt = field(value, 'prompt', 2400);
  if (!screensContent(env)) return prompt;
  requireThat(!/\b(nsfw|nude|nudes|naked|nudity|porn\w*|sexually explicit|gore)\b/i.test(prompt), 422, 'Please choose a family-friendly concept.');
  return prompt;
}

export const withinDailyAllowance = `(SELECT count(*) FROM usage_events WHERE day=? AND action=? AND userId=?) < ?
  AND (SELECT count(*) FROM usage_events WHERE day=? AND action=?) < ?`;
export const allowanceReached = 'Daily studio allowance reached. Try again tomorrow.';

export async function memberAllowance(env, user, action, personalMax, dailyMax) {
  if (user.role === 'admin') return;
  const day = Math.floor(now() / 86400);
  const row = await env.DB.prepare(
    `INSERT INTO usage_events(day,action,userId) SELECT ?,?,? WHERE ${withinDailyAllowance} RETURNING rowid`
  ).bind(day,action,user.id,day,action,user.id,personalMax,day,action,dailyMax).first();
  requireThat(row,429,allowanceReached);
}
