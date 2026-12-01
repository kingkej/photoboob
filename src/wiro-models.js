import { requireThat } from './common.js';

// These are upload tools, kept separate from the browsable preset catalog.
export const swapTemplates = new Map([
  ['swap-photo', {id:'swap-photo', workflow:'swap-photo', kind:'photo', title:'Photo face swap', prompt:'Replace the face in the target photo.'}],
  ['swap-video', {id:'swap-video', workflow:'swap-video', kind:'video', title:'Video face swap', prompt:'Replace the main person with the person from the portrait. Preserve the original outfit, motion, timing and scene.'}],
]);

// Wiro Tool/Detail list prices for the output settings sent in wiroSubmit.
// The first entry per workflow is the default for the composer and older API clients.
export const wiroModels = [
  {id:'google/nano-banana-2-lite', label:'Nano Banana 2 Lite', workflow:'photo', price:'Est. $0.034 / 1K image'},
  {id:'google/nano-banana-2', label:'Nano Banana 2', workflow:'photo', price:'Est. $0.067 / 1K image'},
  {id:'google/nano-banana-pro', label:'Nano Banana Pro', workflow:'photo', price:'Est. $0.14 / 1K image'},
  {id:'pixverse/image-to-video-v6', label:'PixVerse V6', workflow:'video', price:'Est. $0.35 / 5-second clip (540p, silent)'},
  {id:'kandinskylab/kandinsky-6-0-video-lite', label:'Kandinsky 6.0 Video Lite', workflow:'video', price:'Est. $0.08 / 5-second clip (480p, silent)'},
  {id:'pixverse/image-to-video-v5', label:'PixVerse V5', workflow:'video', price:'Est. $0.45 / 5-second clip (540p)'},
  {id:'wan-ai/wan2-2-animate-animation', label:'Wan 2.2 Animate', workflow:'motion', usdPerSecond:0.075, price:'Est. $0.075 / second (480p, reference clip length)'},
  {id:'wiro/face-swap', label:'Wiro Face Swap', workflow:'swap-photo', price:'Est. $0.044 / photo (runtime-based)'},
  {id:'pruna/p-video-replace', label:'Pruna P-Video Replace', workflow:'swap-video', usdPerSecond:0.03, price:'Est. $0.03 / second (720p)'},
];

export function selectWiroModel(template, requested) {
  const workflow = template.workflow ?? (template.kind === 'video' ? (template.motionUrl ? 'motion' : 'video') : 'photo');
  const model = wiroModels.find(entry => entry.workflow === workflow && (requested == null || entry.id === requested));
  requireThat(model,400,'Choose a Wiro model compatible with this look.');
  return model.id;
}
