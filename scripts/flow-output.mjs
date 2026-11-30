import {readdir} from 'node:fs/promises';
import {join} from 'node:path';

export async function flowOutput(directory, kind) {
  // gflow corrects the requested extension to match the downloaded bytes.
  const pattern = kind === 'video' ? /^result\.mp4$/i : /^result\.(png|jpe?g|webp)$/i;
  const candidates = (await readdir(directory,{withFileTypes:true}))
    .filter(entry => entry.isFile() && pattern.test(entry.name));
  if (candidates.length !== 1) throw new Error('Expected one generated media file.');
  return join(directory,candidates[0].name);
}
