/* ═════ mock/artwork.js — the pixels a seeded creative needs to look like a real one. ═════

   A seeded creative with no bytes shows an empty preview and an empty Checks card, which reads as
   broken rather than as seeded. Rather than commit binaries, we draw them: a flat PNG per record,
   with a see-through window punched out for the L-band. Same input → same file, every time.       */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

let CRC_TABLE = null;
function crc32(buf) {
  if (!CRC_TABLE) {
    CRC_TABLE = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      CRC_TABLE[n] = c;
    }
  }
  let c = -1;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xFF] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

export function png(width, height, rgba, hole) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 4 + 1);
    for (let x = 0; x < width; x++) {
      const i = row + 1 + x * 4;
      const clear = hole && x < hole.w && y < hole.h;      // the L-band's see-through window
      raw[i] = rgba[0]; raw[i + 1] = rgba[1]; raw[i + 2] = rgba[2]; raw[i + 3] = clear ? 0 : rgba[3];
    }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/* Give every creative in the world bytes on disk, its checks, and the status those checks imply.
   Status follows the checks, always — a spec change must not leave a refused file marked ready. */
export function ensureArtwork(creatives, uploadsDir, check) {
  fs.mkdirSync(uploadsDir, { recursive: true });
  for (const c of creatives) {
    if (c.file?.text) { c.checks = check(c.format, c.file); c.status = c.checks.every(x => x.ok) ? 'ready' : 'refused'; continue; }
    if (!c.url && c.file) {
      const spec = c.format === 'lband'
        ? { w: 1920, h: 1080, rgba: [15, 118, 110, 255], hole: { w: 1440, h: 810 } }
        : { w: c.file.width || 1920, h: c.file.height || 320, rgba: [166, 80, 33, 255] };
      const bytes = png(spec.w, spec.h, spec.rgba, spec.hole);
      fs.writeFileSync(path.join(uploadsDir, `${c.id}.png`), bytes);
      c.url = `/uploads/${c.id}.png`;
      c.file = { ...c.file, bytes: bytes.length, width: spec.w, height: spec.h };
    }
    if (!c.checks?.length && c.file) c.checks = check(c.format, c.file);
    if (c.checks?.length) c.status = c.checks.every(x => x.ok) ? 'ready' : 'refused';
  }
}
