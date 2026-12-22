// Gera os ícones do PWA a partir de um SVG (sharp). Uso: npm run icons
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const OUT_PUBLIC = path.resolve('public/icons');
const OUT_APP = path.resolve('src/app');
fs.mkdirSync(OUT_PUBLIC, { recursive: true });

function svgIcon({ rounded = true, scale = 1 } = {}) {
  // Desenho em caixa 512x512; `scale` reduz o símbolo para área segura do maskable.
  const s = 512;
  const g = scale;
  const tx = (s - s * g) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
  <rect width="${s}" height="${s}" rx="${rounded ? 112 : 0}" fill="#5B2A4E"/>
  <circle cx="430" cy="86" r="150" fill="#C98B6B" opacity="0.22"/>
  <circle cx="70" cy="450" r="170" fill="#1B1A1F" opacity="0.18"/>
  <g transform="translate(${tx} ${tx}) scale(${g})">
    <g transform="translate(96 96) scale(8)">
      <circle cx="14" cy="26" r="4.2" stroke="#FAF7F2" stroke-width="2" fill="none"/>
      <circle cx="26" cy="26" r="4.2" stroke="#FAF7F2" stroke-width="2" fill="none"/>
      <path d="M16.4 22.6 27 8.5M23.6 22.6 13 8.5" stroke="#C98B6B" stroke-width="2" stroke-linecap="round" fill="none"/>
      <circle cx="20" cy="17.4" r="1.6" fill="#D4A853"/>
    </g>
  </g>
</svg>`;
}

const jobs = [
  { svg: svgIcon(), file: path.join(OUT_PUBLIC, 'icon-192.png'), size: 192 },
  { svg: svgIcon(), file: path.join(OUT_PUBLIC, 'icon-512.png'), size: 512 },
  { svg: svgIcon({ scale: 0.74 }), file: path.join(OUT_PUBLIC, 'icon-maskable-512.png'), size: 512 },
  { svg: svgIcon(), file: path.join(OUT_PUBLIC, 'apple-touch-icon.png'), size: 180 },
  { svg: svgIcon(), file: path.join(OUT_PUBLIC, 'favicon-32.png'), size: 32 },
  { svg: svgIcon(), file: path.join(OUT_APP, 'icon.png'), size: 64 },
];

for (const job of jobs) {
  await sharp(Buffer.from(job.svg)).resize(job.size, job.size).png().toFile(job.file);
  console.log('gerado', path.relative(process.cwd(), job.file));
}
