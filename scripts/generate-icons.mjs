import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const __dirname = dirname(fileURLToPath(import.meta.url));
const publicDir = join(__dirname, '..', 'public');
mkdirSync(publicDir, { recursive: true });

// CRC32 table for PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function renderArithmaIconPng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const bg = [13, 15, 18, 255];       // #0d0f12
  const surface = [24, 29, 36, 255];  // #181d24
  const accent = [245, 158, 11, 255]; // #f59e0b
  const light = [243, 244, 246, 255]; // #f3f4f6

  const setPixel = (x, y, rgba) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const idx = y * (size * 4 + 1) + 1 + x * 4;
    raw[idx] = rgba[0];
    raw[idx + 1] = rgba[1];
    raw[idx + 2] = rgba[2];
    raw[idx + 3] = rgba[3];
  };

  const radius = Math.round(size * 0.18);
  const pad = Math.round(size * 0.08);

  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      // Rounded square background
      const inner = x >= pad && x < size - pad && y >= pad && y < size - pad;
      setPixel(x, y, inner ? surface : bg);
    }
  }

  // Crisp 2x2 operator quadrants inside the icon (+, -, x, =)
  const mid = size / 2;
  const stroke = Math.max(2, Math.round(size * 0.055));
  const arm = Math.round(size * 0.12);
  const qOff = Math.round(size * 0.18);

  const fillRect = (cx, cy, w, h, color) => {
    const x0 = Math.round(cx - w / 2);
    const y0 = Math.round(cy - h / 2);
    for (let yy = y0; yy < y0 + h; yy++) {
      for (let xx = x0; xx < x0 + w; xx++) {
        setPixel(xx, yy, color);
      }
    }
  };

  // Top-left: + (accent)
  fillRect(mid - qOff, mid - qOff, arm * 2, stroke, accent);
  fillRect(mid - qOff, mid - qOff, stroke, arm * 2, accent);

  // Top-right: - (light)
  fillRect(mid + qOff, mid - qOff, arm * 2, stroke, light);

  // Bottom-left: geometric pebble/dot (accent)
  const dotR = Math.round(size * 0.075);
  for (let dy = -dotR; dy <= dotR; dy++) {
    for (let dx = -dotR; dx <= dotR; dx++) {
      if (dx * dx + dy * dy <= dotR * dotR) {
        setPixel(Math.round(mid - qOff + dx), Math.round(mid + qOff + dy), accent);
      }
    }
  }

  // Bottom-right: = (light)
  fillRect(mid + qOff, mid + qOff - Math.round(stroke * 1.1), arm * 2, stroke, light);
  fillRect(mid + qOff, mid + qOff + Math.round(stroke * 1.1), arm * 2, stroke, light);

  // Subtle corner notch accent to echo precision instrument
  for (let y = 0; y < radius; y++) {
    for (let x = 0; x < radius; x++) {
      const dx = radius - x;
      const dy = radius - y;
      if (dx * dx + dy * dy > radius * radius) {
        setPixel(x, y, bg);
        setPixel(size - 1 - x, y, bg);
        setPixel(x, size - 1 - y, bg);
        setPixel(size - 1 - x, size - 1 - y, bg);
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = deflateSync(raw, { level: 9 });
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

writeFileSync(join(publicDir, 'pwa-192x192.png'), renderArithmaIconPng(192));
writeFileSync(join(publicDir, 'pwa-512x512.png'), renderArithmaIconPng(512));
writeFileSync(join(publicDir, 'apple-touch-icon.png'), renderArithmaIconPng(180));

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <rect width="64" height="64" rx="14" fill="#0d0f12"/>
  <rect x="6" y="6" width="52" height="52" rx="10" fill="#181d24" stroke="#2d343f" stroke-width="1.5"/>
  <path d="M21 15v12M15 21h12" stroke="#f59e0b" stroke-width="3.5" stroke-linecap="square"/>
  <path d="M37 21h12" stroke="#f3f4f6" stroke-width="3.5" stroke-linecap="square"/>
  <circle cx="21" cy="43" r="5" fill="#f59e0b"/>
  <path d="M37 39h12M37 47h12" stroke="#f3f4f6" stroke-width="3.5" stroke-linecap="square"/>
</svg>
`;
writeFileSync(join(publicDir, 'favicon.svg'), svg);
console.log('Generated Arithma PWA icons and favicon.svg in public/');
