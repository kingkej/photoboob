export function flowCommand(job, input, output) {
  const args = job.kind === 'video'
    ? ['video', 'i2v', '--model', 'veo-lite', '--initial-frame', input]
    : ['image', 'i2i', '--model', job.model ?? 'nano2-lite', '--ref', input];
  return [...args, '--out-file', output, '--', job.prompt];
}
