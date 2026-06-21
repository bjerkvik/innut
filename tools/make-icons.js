// tools/make-icons.js — generate PNG icons with no dependencies (built-in zlib)
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1));
  }
  return (~c) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function png(size) {
  // Colors: left half deep indigo, right half warm amber, thin divider.
  const left = [49, 46, 129];   // #312E81
  const right = [217, 119, 6];  // #D97706
  const divider = [248, 250, 252];
  const raw = Buffer.alloc(size * (size * 3 + 1));
  let p = 0;
  const mid = Math.floor(size / 2);
  const dw = Math.max(2, Math.floor(size / 64));
  for (let y = 0; y < size; y++) {
    raw[p++] = 0; // filter byte
    for (let x = 0; x < size; x++) {
      let c;
      if (Math.abs(x - mid) < dw) c = divider;
      else c = x < mid ? left : right;
      raw[p++] = c[0]; raw[p++] = c[1]; raw[p++] = c[2];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

writeFileSync(new URL('../icon-192.png', import.meta.url), png(192));
writeFileSync(new URL('../icon-512.png', import.meta.url), png(512));
console.log('icons written');
