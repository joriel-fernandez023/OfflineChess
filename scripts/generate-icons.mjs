import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const knightSvg = readFileSync(new URL('../src/assets/pieces/wN.svg', import.meta.url), 'utf8')
const knightGroup = knightSvg.match(/<g[\s\S]*<\/g>/)?.[0]
if (!knightGroup) throw new Error('Could not find the knight artwork group.')

function iconSvg({ rounded = true } = {}) {
  const radius = rounded ? 108 : 0
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#10271f"/>
      <stop offset="0.55" stop-color="#0a1813"/>
      <stop offset="1" stop-color="#06100d"/>
    </linearGradient>
    <radialGradient id="glow" cx="76%" cy="10%" r="92%">
      <stop offset="0" stop-color="#4cc495" stop-opacity="0.42"/>
      <stop offset="0.55" stop-color="#4cc495" stop-opacity="0.08"/>
      <stop offset="1" stop-color="#4cc495" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="floor" cx="50%" cy="100%" r="75%">
      <stop offset="0" stop-color="#4cc495" stop-opacity="0.16"/>
      <stop offset="1" stop-color="#4cc495" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#7ee0b7"/>
      <stop offset="0.5" stop-color="#4cc495"/>
      <stop offset="1" stop-color="#2d8b68"/>
    </linearGradient>
    <clipPath id="clip"><rect width="512" height="512" rx="${radius}" ry="${radius}"/></clipPath>
  </defs>
  <g clip-path="url(#clip)">
    <rect width="512" height="512" fill="url(#bg)"/>
    <rect width="512" height="512" fill="url(#glow)"/>
    <rect width="512" height="512" fill="url(#floor)"/>
    <g opacity="0.055" fill="#ffffff">
      ${[0, 1, 2, 3, 4, 5, 6, 7].map((row) => [0, 1, 2, 3, 4, 5, 6, 7].map((col) => ((row + col) % 2 === 0 ? `<rect x="${300 + col * 34}" y="${300 + row * 34}" width="34" height="34"/>` : '')).join('')).join('')}
    </g>
    <circle cx="256" cy="256" r="186" fill="#4cc495" fill-opacity="0.095" stroke="url(#ring)" stroke-opacity="0.55" stroke-width="3"/>
    <circle cx="256" cy="256" r="172" fill="none" stroke="#ffffff" stroke-opacity="0.06" stroke-width="1.5"/>
    <g transform="translate(133 124) scale(5.5)">
      ${knightGroup}
    </g>
  </g>
</svg>`
}

const roundedSvg = iconSvg({ rounded: true })
const squareSvg = iconSvg({ rounded: false })

writeFileSync(new URL('../public/favicon.svg', import.meta.url), roundedSvg)

const targets = [
  ['pwa-192x192.png', roundedSvg, 192],
  ['pwa-512x512.png', roundedSvg, 512],
  ['pwa-maskable-512x512.png', squareSvg, 512],
  ['apple-touch-icon.png', squareSvg, 180],
]

for (const [name, svg, size] of targets) {
  await sharp(Buffer.from(svg))
    .resize(size, size)
    .png()
    .toFile(fileURLToPath(new URL(`../public/${name}`, import.meta.url)))
  console.log(`generated public/${name} (${size}x${size})`)
}
