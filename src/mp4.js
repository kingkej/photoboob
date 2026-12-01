const fourcc = (bytes, offset) => String.fromCharCode(...bytes.subarray(offset, offset + 4));

export function hasMp4Brand(brands) {
  for (let i = 0; i + 4 <= Math.min(brands.length,256); i += 4) {
    // Bytes 4–7 hold the minor version. Other entries are the major/compatible brands.
    if (i !== 4 && /^(?:isom|iso[2-9]|mp4[12]|M4V |avc1|dash)$/.test(fourcc(brands,i))) return true;
  }
  return false;
}

// Walk only the movie/track metadata. Sample bytes can occupy almost the entire upload.
export async function hasMp4Video(file) {
  let boxesLeft = 512, compatible = false, video = false, samples = false;

  async function walk(start, end, parent) {
    let offset = start;
    while (offset < end) {
      if (--boxesLeft < 0 || end - offset < 8) return false;
      const header = new DataView(await file.slice(offset, Math.min(offset + 16, end)).arrayBuffer());
      const type = fourcc(new Uint8Array(header.buffer), 4);
      let size = header.getUint32(0), headerSize = 8;
      if (size === 0) size = end - offset;
      else if (size === 1) {
        if (header.byteLength < 16) return false;
        size = Number(header.getBigUint64(8));
        headerSize = 16;
      }
      if (size < headerSize || size > end - offset) return false;
      const body = offset + headerSize, next = offset + size;
      if (parent === 'file' && type === 'ftyp' && next - body >= 8) {
        const brands = new Uint8Array(await file.slice(body, Math.min(next, body + 256)).arrayBuffer());
        compatible ||= hasMp4Brand(brands);
      } else if (parent === 'file' && type === 'mdat' && next > body) samples = true;
      else if (parent === 'mdia' && type === 'hdlr' && next - body >= 12) {
        const handler = await file.slice(body + 8, body + 12).text();
        if (handler === 'vide') video = true;
      } else if ((parent === 'file' && type === 'moov') || (parent === 'moov' && type === 'trak') || (parent === 'trak' && type === 'mdia')) {
        if (!await walk(body, next, type)) return false;
      }
      offset = next;
    }
    return true;
  }
  return await walk(0, file.size, 'file') && compatible && video && samples;
}
