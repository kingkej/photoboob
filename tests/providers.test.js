import {test} from 'node:test';
import assert from 'node:assert/strict';
import { enhance, wiroSubmit } from '../src/providers.js';

test('motion templates submit a driving clip and generic videos submit a direction',async t => {
  const calls = [];
  t.mock.method(globalThis,'fetch',async (url,init) => {
    calls.push({url,form:init.body});
    return Response.json({taskid:42});
  });
  const job = {kind:'video',model:'pixverse/image-to-video-v6',prompt:'Slow camera pan'};
  const photo = new Blob(['fixture'],{type:'image/png'});
  const motionUrl = 'https://static.albomika.pro/dance/references/example.mp4';
  const env = {WIRO_API_KEY:'fixture'};
  await wiroSubmit(env,job,photo,{});
  assert.equal(calls[0].url,'https://api.wiro.ai/v1/Run/pixverse/image-to-video-v6');
  assert.equal(calls[0].form.get('quality'),'540p');
  assert.equal(calls[0].form.get('prompt'),job.prompt);
  assert.equal(calls[0].form.get('audioSwitch'),'false');
  job.model = 'wan-ai/wan2-2-animate-animation';
  await wiroSubmit(env,job,photo,{motionUrl});
  assert.equal(calls[1].url,'https://api.wiro.ai/v1/Run/wan-ai/wan2-2-animate-animation');
  assert.equal(calls[1].form.get('inputVideo'),motionUrl);
  assert.equal(calls[1].form.get('prompt'),null);
  assert.equal(calls[1].form.get('resolution'),'480p');
  await assert.rejects(wiroSubmit(env,job,photo,{motionUrl:'https://untrusted.example/video'}),/Invalid motion/);
  assert.equal(calls.length,2);
  job.model = 'pixverse/image-to-video-v5';
  await wiroSubmit(env,job,photo,{});
  assert.equal(calls[2].url,'https://api.wiro.ai/v1/Run/pixverse/image-to-video-v5');
  assert.equal(calls[2].form.get('duration'),'5');
  assert.equal(calls[2].form.get('audioSwitch'),null);
});

test('provider policy refusal is terminal while a connection problem is retryable',async t => {
  const env = {OPENROUTER_API_KEY:'fixture'};
  const fetch = t.mock.method(globalThis,'fetch',async () => Response.json({choices:[{finish_reason:'content_filter',message:{content:null}}]}));
  await assert.rejects(enhance(env,'Winter landscape'),e=>e.status===422);
  fetch.mock.mockImplementation(async () => Response.json({error:{message:'Moderation policy refusal'}},{status:403}));
  await assert.rejects(enhance(env,'Winter landscape'),e=>e.status===422);
  fetch.mock.mockImplementation(async () => new Response('Bad gateway',{status:502}));
  await assert.rejects(enhance(env,'Winter landscape'),e=>e.status===503);
});

test('enhancement sends one text request and accepts color terminology',async t => {
  const prompt = 'Winter editorial with a nude color palette.';
  const rewrite = 'A nude color palette contrasts with bright alpine snow.';
  const fetch = t.mock.method(globalThis,'fetch',async (url,{body}) => {
    assert.equal(url,'https://openrouter.ai/api/v1/chat/completions');
    assert.deepEqual(JSON.parse(body).messages[1],{role:'user',content:prompt});
    return Response.json({choices:[{message:{content:rewrite}}]});
  });
  assert.equal(await enhance({OPENROUTER_API_KEY:'fixture'},prompt),rewrite);
  assert.equal(fetch.mock.callCount(),1);
});
