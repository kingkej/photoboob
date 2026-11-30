import { requireThat } from './common.js';

// Wiro Tool/Detail list prices for these exact output settings, checked 2026-11-30.
// The first entry per workflow is the default for the composer and older API clients.
export const wiroModels = [
  {id:'google/nano-banana-2-lite', label:'Nano Banana 2 Lite', workflow:'photo', price:'Est. $0.034 / 1K image'},
  {id:'google/nano-banana-2', label:'Nano Banana 2', workflow:'photo', price:'Est. $0.067 / 1K image'},
  {id:'google/nano-banana-pro', label:'Nano Banana Pro', workflow:'photo', price:'Est. $0.14 / 1K image'},
  {id:'pixverse/image-to-video-v6', label:'PixVerse V6', workflow:'video', price:'Est. $0.35 / 5-second clip (540p, silent)'},
  {id:'pixverse/image-to-video-v5', label:'PixVerse V5', workflow:'video', price:'Est. $0.45 / 5-second clip (540p)'},
  {id:'wan-ai/wan2-2-animate-animation', label:'Wan 2.2 Animate', workflow:'motion', usdPerSecond:0.075, price:'Est. $0.075 / second (480p, reference clip length)'},
];

export function selectWiroModel(template, requested) {
  const workflow = template.kind === 'video' ? (template.motionUrl ? 'motion' : 'video') : 'photo';
  const model = wiroModels.find(entry => entry.workflow === workflow && (requested == null || entry.id === requested));
  requireThat(model,400,'Choose a Wiro model compatible with this look.');
  return model.id;
}
