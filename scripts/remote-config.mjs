import {readFile,writeFile} from 'node:fs/promises';
const config = JSON.parse(await readFile('wrangler.json','utf8'));
const runnerToken = process.env.FLOW_RUNNER_TOKEN;
if (runnerToken && (runnerToken.length < 32 || /\s/.test(runnerToken))) throw new Error('FLOW_RUNNER_TOKEN must have at least 32 characters without whitespace.');
const id = process.env.CLOUDFLARE_D1_ID;
if (!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id || '') || /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(id)) throw new Error('Set CLOUDFLARE_D1_ID to the production database UUID.');
config.d1_databases[0].database_id = id;
await writeFile('wrangler.remote.json',JSON.stringify(config,null,2));
