import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {test} from 'node:test';
import {build} from 'esbuild';
import {convertV4MiniflareOptions,Miniflare} from 'miniflare';
import {swapVideoOutputMax,wiroResult} from '../src/providers.js';
import {translateError} from '../public/locale.js';

const movie = await readFile(new URL('./fixtures/swap-target.mp4',import.meta.url));
const MiB = 1024 * 1024;

// Pad a playable clip with a legal MP4 free box. The CDN never needs to buffer the file.
function cdnVideo(total) {
  const freeBox = Buffer.alloc(8);
  freeBox.writeUInt32BE(total-movie.length);
  freeBox.write('free',4);
  let offset = 0;
  return new Response(new ReadableStream({
    pull(controller) {
      if (offset === total) return controller.close();
      const chunk = Buffer.alloc(Math.min(256*1024,total-offset),Math.floor(offset/MiB) % 256);
      if (offset === 0) {
        movie.copy(chunk);
        freeBox.copy(chunk,movie.length);
      }
      offset += chunk.length;
      controller.enqueue(chunk);
    },
  }),{headers:{'Content-Type':'video/mp4'}});
}

test('a transient R2 part write error aborts the multipart upload',async t => {
  const url = 'https://cdn1.wiro.ai/finished.mp4';
  t.mock.method(globalThis,'fetch',async destination => {
    if (String(destination) === url) return cdnVideo(11*MiB);
    return Response.json({tasklist:[{status:'task_postprocess_end',pexit:'0',outputs:[{url}]}]});
  });
  const upload = {
    async uploadPart(number) {
      if (number === 2) throw new Error('temporary R2 outage');
      return {partNumber:number,etag:'fixture'};
    },
    abort:t.mock.fn(async () => {}),complete:t.mock.fn(),
  };
  const bucket = {createMultipartUpload:async () => upload};
  const result = await wiroResult({WIRO_API_KEY:'fixture'},'original-id',{videoSwap:true});
  await assert.rejects(result.storeTo(bucket,'result/test'),/temporary R2 outage/);
  assert.equal(upload.abort.mock.callCount(),1);
  assert.equal(upload.complete.mock.callCount(),0);
});

test('Wiro video swap delivery in a Worker with private R2 and D1',async t => {
  const bundle = await build({entryPoints:['src/worker.js'],bundle:true,format:'esm',external:['node:buffer'],write:false});
  const tasks = new Map();
  const unexpected = [];
  const mf = new Miniflare(convertV4MiniflareOptions({
    cf:false,modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2026-05-01',
    compatibilityFlags:['nodejs_compat'],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{WIRO_API_KEY:'fixture'},
    outboundService:async req => {
      const url = new URL(req.url);
      if (url.pathname === '/v1/Task/Detail') {
        const {taskid} = await req.json();
        const task = tasks.get(taskid);
        task.polls++;
        return Response.json({tasklist:[{status:'task_postprocess_end',pexit:'0',
          outputs:[{url:'https://cdn1.wiro.ai/'+taskid,...task.metadata}]}]});
      }
      if (url.hostname === 'cdn1.wiro.ai') {
        const task = tasks.get(url.pathname.slice(1));
        task.downloads++;
        return task.serve();
      }
      unexpected.push(url.pathname);
      return new Response(null,{status:500});
    },
  }));
  t.after(() => mf.dispose());
  const db = await mf.getD1Database('DB'), bucket = await mf.getR2Bucket('MEDIA');
  for (const file of (await readdir('migrations')).filter(file => file.endsWith('.sql')).sort()) {
    const migration = await readFile('migrations/'+file,'utf8');
    for (const sql of migration.split(';').filter(sql => sql.trim())) await db.prepare(sql).run();
  }
  const signup = await mf.dispatchFetch('https://studio.test/api/register',{method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'owner@example.test',password:'test password'})});
  assert.equal(signup.status,201);
  const cookie = signup.headers.get('Set-Cookie').split(';')[0];
  const userId = await db.prepare('SELECT id FROM users').first('id');
  async function processingSwap(serve,metadata={}) {
    const id = crypto.randomUUID(), externalId = 'original-'+id;
    const task = {polls:0,downloads:0,serve,metadata};
    tasks.set(externalId,task);
    await db.prepare(`INSERT INTO jobs(id,userId,title,kind,prompt,provider,templateId,externalId,status,coinCharge,createdAt,updated)
      VALUES(?,?,'swap','video','swap','wiro','swap-video',?,'processing',1,?,?)`)
      .bind(id,userId,externalId,new Date().toISOString(),Math.floor(Date.now()/1000)).run();
    const url = 'https://studio.test/api/jobs/'+id;
    const request = (suffix='',options={}) => mf.dispatchFetch(url+suffix,{...options,headers:{Cookie:cookie,...options.headers}});
    return {task,key:'result/'+id,request,
      async status(recover=false) {
        const response = recover ? await request('/recover',{method:'POST'}) : await request();
        assert.equal(response.status,200);
        return (await response.json()).job;
      },
      charge:() => db.prepare('SELECT coinCharge FROM jobs WHERE id=? AND externalId=?').bind(id,externalId).first('coinCharge'),
    };
  }

  await t.test('stores an exact-limit video without Content-Length or task size and serves private byte ranges',async () => {
    assert.equal(swapVideoOutputMax,100*MiB);
    const job = await processingSwap(() => cdnVideo(swapVideoOutputMax));
    assert.equal((await job.status()).status,'completed');
    const object = await bucket.head(job.key);
    assert.equal(object.size,swapVideoOutputMax);
    assert.equal(object.httpMetadata.contentType,'video/mp4');
    for (const [offset,expected] of [[0,movie],[5*MiB-1,Buffer.from([4,5])],[swapVideoOutputMax-1,Buffer.from([99])]]) {
      const response = await job.request('/media',{headers:{Range:`bytes=${offset}-${offset+expected.length-1}`}});
      assert.equal(response.status,206);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()),expected);
    }
    assert.equal((await job.request('/media',{headers:{Cookie:''}})).status,401);
    assert.equal(await job.charge(),1);
  });

  await t.test('aborts an over-limit chunked upload, refunds its coin and closes recovery',async () => {
    const job = await processingSwap(() => cdnVideo(swapVideoOutputMax+1));
    const failed = await job.status();
    assert.match(failed.error,/100 MiB/);
    assert.equal(translateError(failed.error,'ru'),'Готовое видео Wiro превышает лимит хранения в 100 МиБ. На ваш баланс возвращён 1 Boob Coin.');
    assert.equal(failed.status,'failed');
    assert.equal(failed.failureStage,'finalization');
    assert.equal(failed.recoverable,false);
    assert.equal(await job.charge(),0);
    assert.equal(await bucket.head(job.key),null);
    assert.equal((await job.request('/recover',{method:'POST'})).status,409);
  });

  await t.test('wrong media type is terminal and refunded',async () => {
    const job = await processingSwap(() => new Response('not a video'));
    const failed = await job.status();
    assert.equal(failed.error,'Provider returned an unsupported file.');
    assert.equal(failed.recoverable,false);
    assert.equal(await bucket.head(job.key),null);
    assert.equal(await job.charge(),0);
  });

  await t.test('a short CDN transfer stays private and recovery delivers the original task including its last partial part',async () => {
    const size = 11*MiB+137;
    const job = await processingSwap(() => cdnVideo(6*MiB),{size:String(size)});
    const failed = await job.status();
    assert.equal(failed.status,'failed');
    assert.equal(failed.recoverable,true);
    assert.equal(failed.failureStage,'finalization');
    assert.equal(await job.charge(),1);
    assert.equal(await bucket.head(job.key),null);
    assert.equal((await job.request('/media')).status,404);
    job.task.serve = () => cdnVideo(size);
    assert.equal((await job.status(true)).status,'completed');
    assert.equal((await bucket.head(job.key)).size,size);
    assert.equal(job.task.polls,2);
    assert.equal(job.task.downloads,2);
    assert.equal(await job.charge(),1);
  });

  await t.test('recovery publishes an already-stored file after D1 completion fails',async () => {
    const job = await processingSwap(() => new Response(movie));
    await db.prepare("CREATE TRIGGER interrupt BEFORE UPDATE OF status ON jobs WHEN NEW.status='completed' BEGIN SELECT RAISE(ABORT,'fixture'); END").run();
    assert.equal((await job.status()).recoverable,true);
    assert.equal((await bucket.head(job.key)).size,movie.length);
    assert.equal((await job.request('/media')).status,404);
    await db.prepare('DROP TRIGGER interrupt').run();
    assert.equal((await job.status(true)).status,'completed');
    assert.equal(job.task.polls,1);
    assert.equal(job.task.downloads,1);
    assert.equal(await job.charge(),1);
  });
  assert.deepEqual(unexpected,[]);
});
