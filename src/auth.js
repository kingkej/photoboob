import { balanceSql } from './coins.js';
import { now, requireThat, limit, readJson, json } from './common.js';

const encoder = new TextEncoder();
const hex = bytes => Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2,'0')).join('');
const digest = async value => hex(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
export const randomSecret = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export async function passwordHash(password, salt) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:100000,salt:encoder.encode(salt)}, key, 256));
}
const cookieValue = req => /(?:^|;\s*)studio_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.get('Cookie') || '')?.[1];
const cookie = (req, value, age) => 'studio_session=' + value + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + age + (new URL(req.url).protocol === 'https:' ? '; Secure' : '');
export async function currentUser(req, env, includeBalance = false) {
  const token = cookieValue(req);
  if (!token) return null;
  const coins = includeBalance ? ', ' + balanceSql + ' AS coins' : '';
  return env.DB.prepare(`SELECT u.id,u.email,u.role${coins} FROM sessions s JOIN users u ON u.id=s.userId WHERE s.token=? AND s.expires>?`).bind(await digest(token), now()).first();
}
export const publicUser = u => u ? {email:u.email, role:u.role, plan:u.role === 'admin' ? 'admin' : 'free',coins:u.coins} : null;
export async function auth(req, env, action) {
  if (action === 'logout') {
    const token = cookieValue(req);
    if (token) await env.DB.prepare('DELETE FROM sessions WHERE token=?').bind(await digest(token)).run();
    return json({user:null}, 200, {'Set-Cookie':cookie(req,'',0)});
  }
  const {email:rawEmail,password} = await readJson(req);
  const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
  requireThat(email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 400, 'Enter a valid email address.');
  requireThat(typeof password === 'string' && password.length >= 8 && password.length <= 256, 400, 'Use a password between 8 and 256 characters.');
  const register = action === 'register';
  await limit(env, action + ':' + await digest(req.headers.get('CF-Connecting-IP') || 'local'), register ? 10 : 40, 900);
  if (!register) await limit(env,'login-email:' + await digest(email),30,900);
  let user;
  if (register) {
    const salt = randomSecret(), id = crypto.randomUUID();
    const row = await env.DB.prepare('INSERT INTO users(id,email,salt,hash) VALUES(?,?,?,?) ON CONFLICT(email) DO NOTHING RETURNING id,email,role,coinGrant AS coins').bind(id,email,salt,await passwordHash(password,salt)).first();
    requireThat(row, 409, 'That email is already registered.');
    user = row;
  } else {
    user = await env.DB.prepare(`SELECT u.*,${balanceSql} AS coins FROM users u WHERE u.email=?`).bind(email).first();
    const candidate = await passwordHash(password, user?.salt || 'unregistered');
    requireThat(user && crypto.subtle.timingSafeEqual(encoder.encode(user.hash),encoder.encode(candidate)), 401, 'Email or password is incorrect.');
  }
  const token = randomSecret(), age = 86400 * 14;
  await env.DB.prepare('INSERT INTO sessions VALUES(?,?,?)').bind(await digest(token), user.id, now()+age).run();
  return json({user:publicUser(user)}, register ? 201 : 200, {'Set-Cookie':cookie(req,token,age)});
}
