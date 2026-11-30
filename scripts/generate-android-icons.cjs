// Régénère les icônes et écrans de démarrage Android (android/app/src/main/res) à partir du
// motif de l'icône (le même que public/favicon.svg). Chaque image garde sa taille actuelle.
// Utilisation (dans une session Claude Code, où Playwright est déjà installé) :
//   node scripts/generate-android-icons.cjs
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const RES = 'android/app/src/main/res';
const BG = '#0b3d5c';
const ART = `
  <path d="M40 420 L190 190 L260 290 L330 200 L472 420 Z" fill="#7cc4f0"/>
  <path d="M190 190 L232 254 L210 244 L190 268 L170 246 L150 252 Z" fill="#ffffff"/>
  <path d="M330 200 L380 278 L356 268 L334 290 L314 268 L292 276 Z" fill="#ffffff"/>
  <g stroke="#ffffff" stroke-width="14" stroke-linecap="round" transform="translate(392 118)">
    <line x1="0" y1="-52" x2="0" y2="52"/><line x1="-45" y1="-26" x2="45" y2="26"/><line x1="-45" y1="26" x2="45" y2="-26"/>
  </g>`;
// shape : 'square' (coins arrondis), 'circle', 'none' (transparent), 'full' (fond plein)
function svg(w, h, shape, artRatio) {
  const art = Math.min(w, h) * artRatio, x = (w - art) / 2, y = (h - art) / 2;
  const bg = shape === 'square' ? `<rect width="${w}" height="${h}" rx="${w * 0.18}" fill="${BG}"/>`
    : shape === 'circle' ? `<circle cx="${w / 2}" cy="${h / 2}" r="${w / 2}" fill="${BG}"/>`
    : shape === 'full' ? `<rect width="${w}" height="${h}" fill="${BG}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${bg}<svg x="${x}" y="${y}" width="${art}" height="${art}" viewBox="0 0 512 512">${ART}</svg></svg>`;
}
const sizeOf = (file) => { const b = fs.readFileSync(file); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage(); let count = 0;
  for (const dir of fs.readdirSync(RES)) {
    for (const [name, shape, ratio] of [['ic_launcher.png', 'square', 0.86], ['ic_launcher_round.png', 'circle', 0.8],
      ['ic_launcher_foreground.png', 'none', 0.56], ['splash.png', 'full', 0.3]]) {
      const file = path.join(RES, dir, name); if (!fs.existsSync(file)) continue;
      const [w, h] = sizeOf(file);
      await page.setViewportSize({ width: w, height: h });
      await page.setContent(`<body style="margin:0">${svg(w, h, shape, ratio)}</body>`);
      await page.locator('svg').first().screenshot({ path: file, omitBackground: true }); count++;
    }
  }
  await browser.close(); console.log(count + ' images régénérées');
})();
