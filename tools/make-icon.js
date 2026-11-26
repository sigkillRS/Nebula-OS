// Генератор иконки без внешних зависимостей: рисуем PNG вручную через zlib.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SIZE = 512;
const data = Buffer.alloc(SIZE * SIZE * 4);

const clamp = (v, a = 0, b = 255) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

function roundedRectSDF(x, y, half, radius) {
  const qx = Math.abs(x) - (half - radius);
  const qy = Math.abs(y) - (half - radius);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
}

for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const i = (y * SIZE + x) * 4;
    const nx = (x + 0.5 - SIZE / 2) / (SIZE / 2);
    const ny = (y + 0.5 - SIZE / 2) / (SIZE / 2);
    const d = Math.hypot(nx, ny);
    const angle = Math.atan2(ny, nx);

    // Фон: глубокий космос с фиолетовым свечением сверху.
    const bgT = clamp(1 - d * 0.82, 0, 1);
    let r = mix(6, 26, bgT);
    let g = mix(8, 18, bgT);
    let b = mix(20, 58, bgT);
    const topGlow = Math.exp(-Math.pow((ny + 0.5) / 0.5, 2)) * 0.22;
    r += 70 * topGlow;
    b += 120 * topGlow;

    // Свечение кольца.
    const ringD = Math.abs(d - 0.66);
    const halo = Math.exp(-Math.pow(ringD / 0.11, 2)) * 0.55;
    r += 110 * halo;
    g += 60 * halo;
    b += 235 * halo;

    // Само кольцо с градиентом фиолетовый -> циан.
    const ringMask = 1 - smooth(0.028, 0.05, ringD);
    const hue = (Math.sin(angle) + 1) / 2;
    const rr = mix(120, 34, hue);
    const gg = mix(80, 211, hue);
    const bb = mix(250, 238, hue);
    r = mix(r, rr, ringMask);
    g = mix(g, gg, ringMask);
    b = mix(b, bb, ringMask);

    // Разрыв в кольце — «загрузочный» акцент.
    const gap = angle > 1.15 && angle < 1.65 ? 1 : 0;
    if (gap) {
      const gapT = 1 - smooth(0, 0.05, Math.abs(d - 0.66));
      r = mix(r, 10, gapT);
      g = mix(g, 12, gapT);
      b = mix(b, 28, gapT);
    }

    // Центральный ромб.
    const diamond = Math.abs(nx) + Math.abs(ny);
    const dm = 1 - smooth(0.24, 0.275, diamond);
    const inner = 1 - smooth(0.1, 0.125, diamond);
    const diamondGlow = Math.exp(-Math.pow((diamond - 0.25) / 0.09, 2)) * 0.5;
    r += 90 * diamondGlow;
    g += 120 * diamondGlow;
    b += 200 * diamondGlow;
    r = mix(r, 236, dm * (1 - inner * 0.75));
    g = mix(g, 244, dm * (1 - inner * 0.75));
    b = mix(b, 255, dm * (1 - inner * 0.75));
    r = mix(r, 40, inner);
    g = mix(g, 214, inner);
    b = mix(b, 238, inner);

    // Маска скруглённых углов.
    const sdf = roundedRectSDF(x + 0.5 - SIZE / 2, y + 0.5 - SIZE / 2, SIZE / 2, SIZE * 0.22);
    const alpha = clamp((1 - smooth(-1.5, 1.5, sdf)) * 255, 0, 255);

    data[i] = clamp(Math.round(r), 0, 255);
    data[i + 1] = clamp(Math.round(g), 0, 255);
    data[i + 2] = clamp(Math.round(b), 0, 255);
    data[i + 3] = Math.round(alpha);
  }
}

// --- PNG кодирование ---
const crcTable = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, body) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(body.length, 0);
  const name = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, body])), 0);
  return Buffer.concat([len, name, body, crc]);
}

const raw = Buffer.alloc((SIZE * 4 + 1) * SIZE);
for (let y = 0; y < SIZE; y++) {
  const rowStart = y * (SIZE * 4 + 1);
  raw[rowStart] = 0;
  data.copy(raw, rowStart + 1, y * SIZE * 4, (y + 1) * SIZE * 4);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);

const outDir = path.join(__dirname, '..', 'build');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'icon.png'), png);
console.log('Иконка создана:', path.join(outDir, 'icon.png'), `(${(png.length / 1024).toFixed(0)} КБ)`);
