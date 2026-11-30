// Provision an operator-controlled identity directly in D1, outside the signup API.
import { mkdir, readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID, pbkdf2Sync } from 'node:crypto';

const remote = process.argv.includes('--remote');
const configArgs = remote ? ['--config','wrangler.remote.json','--remote'] : ['--local'];
const command = ['node_modules/wrangler/bin/wrangler.js','d1','execute','DB',...configArgs];
const validate = ({email,password}) => {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || '') || email.length > 254 || typeof password !== 'string' || !password.trim() || password.length < 12 || password.length > 256) {
    throw new Error('Provide STUDIO_ADMIN_EMAIL and STUDIO_ADMIN_PASSWORD (12–256 characters).');
  }
};
let credentials = {email:process.env.STUDIO_ADMIN_EMAIL?.trim().toLowerCase(),password:process.env.STUDIO_ADMIN_PASSWORD};
if (process.argv.includes('--validate-only')) {
  validate(credentials);
  process.exit(0);
}
if (!remote) {
  await mkdir('.local',{recursive:true,mode:0o700});
  const file = '.local/admin.json';
  try { credentials = JSON.parse(await readFile(file,'utf8')); }
  catch(e) {
    if (e.code !== 'ENOENT') throw e;
    credentials.email ??= 'admin@studio.local';
    credentials.password ??= randomBytes(24).toString('base64url');
    validate(credentials);
    await writeFile(file,JSON.stringify(credentials,null,2),{flag:'wx',mode:0o600});
  }
}
validate(credentials);
const {email,password} = credentials;
const existing = JSON.parse(execFileSync('node',[...command,'--json','--command',"SELECT id,email,hash,salt FROM users WHERE role='admin'"],{encoding:'utf8'}))[0].results[0];
const hashWith = salt => pbkdf2Sync(password,salt,100000,32,'sha256').toString('hex');
if (!existing || existing.email !== email || hashWith(existing.salt) !== existing.hash) {
  const salt = randomBytes(32).toString('hex'), hash = hashWith(salt);
  const quotedEmail = "'" + email.replaceAll("'","''") + "'";
  // A collision with a registered member aborts; only update an existing admin identity.
  const sql = existing
    ? "UPDATE users SET email=" + quotedEmail + ",salt='" + salt + "',hash='" + hash + "' WHERE role='admin'; DELETE FROM sessions WHERE userId=(SELECT id FROM users WHERE role='admin');"
    : "INSERT INTO users(id,email,salt,hash,role,coinGrant) VALUES('" + randomUUID() + "'," + quotedEmail + ",'" + salt + "','" + hash + "','admin',999);";
  const dir = await mkdtemp(join(tmpdir(),'portrait-admin-'));
  try {
    const file = join(dir,'seed.sql');
    await writeFile(file,sql,{mode:0o600});
    execFileSync('node',[...command,'--file',file,'--yes'],{stdio:'inherit'});
  } finally { await rm(dir,{recursive:true,force:true}); }
}
console.log(remote ? 'Production admin provisioned.' : 'Local admin provisioned. Credentials: .local/admin.json');
