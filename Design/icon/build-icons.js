// Rebuilds the Jetsum icon set: writes the SVG sources here, then renders the PNGs the app uses.
// Run from the repo root:  node Design/icon/build-icons.js
// Needs Microsoft Edge (Windows) for rendering and my-app's node_modules (jimp-compact) for the Play icon.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const HERE = __dirname;
const ROOT = path.resolve(HERE, '..', '..');
const IMAGES = path.join(ROOT, 'my-app', 'assets', 'images');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const BLUE = '#1434A4';

const PLANE = 'M0 -120 L16 -98 L16 -24 L118 28 L118 58 L16 30 L16 80 L48 106 L48 122 L0 110 L-48 122 L-48 106 L-16 80 L-16 30 L-118 58 L-118 28 L-16 -24 L-16 -98 Z';
const TICKET = 'M262 312 H762 A50 50 0 0 1 812 362 V462 A50 50 0 0 0 812 562 V662 A50 50 0 0 1 762 712 H262 A50 50 0 0 1 212 662 V562 A50 50 0 0 0 212 462 V362 A50 50 0 0 1 262 312 Z';

// The ticket is white; everything cut out of it is a mask, so cut-outs are truly transparent
// (Android's one-colour themed icon needs that; over the blue background they look the same).
const MASK = `
  <mask id="cut" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024">
    <rect width="1024" height="1024" fill="black"/>
    <g transform="rotate(-8 512 512)">
      <path d="${TICKET}" fill="white"/>
      <line x1="452" y1="350" x2="452" y2="674" stroke="black" stroke-width="12" stroke-dasharray="26 22" stroke-linecap="round"/>
      <g transform="translate(352 512) rotate(45) scale(0.52)">
        <path d="${PLANE}" fill="black" stroke="black" stroke-width="14" stroke-linejoin="round"/>
      </g>
      <line x1="512" y1="420" x2="730" y2="420" stroke="black" stroke-width="26" stroke-linecap="round" opacity=".45"/>
      <line x1="512" y1="490" x2="680" y2="490" stroke="black" stroke-width="26" stroke-linecap="round" opacity=".45"/>
      <line x1="512" y1="604" x2="730" y2="604" stroke="black" stroke-width="44" stroke-linecap="round"/>
    </g>
  </mask>`;

// scale 0.82 keeps the ticket's corners inside Android's 66dp safe circle on adaptive-icon layers.
const svg = ({ background = '', scale = 1 }) => `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 1024 1024">
  <defs>${MASK}</defs>
  ${background}
  <g transform="translate(512 512) scale(${scale}) translate(-512 -512)">
    <rect width="1024" height="1024" fill="#FFFFFF" mask="url(#cut)"/>
  </g>
</svg>
`;

const SOURCES = {
  // App icon (iOS and default) and the Play Store icon: full-bleed square; platforms add the rounded shape.
  'jetsum-icon.svg': svg({ background: `<rect width="1024" height="1024" fill="${BLUE}"/>` }),
  // Android adaptive icon foreground; its background colour (#1434A4) is set in app.json.
  'jetsum-foreground.svg': svg({ scale: 0.82 }),
  // Splash: the icon as a rounded tile, so it shows on both the light and the dark splash background.
  'jetsum-splash.svg': svg({ background: `<rect width="1024" height="1024" rx="226" fill="${BLUE}"/>` }),
};

const OUTPUTS = [
  ['jetsum-icon.svg', path.join(IMAGES, 'icon.png'), 1024],
  ['jetsum-foreground.svg', path.join(IMAGES, 'android-icon-foreground.png'), 1024],
  // Themed (monochrome) icon: Android only reads the alpha, so the foreground art works as is.
  ['jetsum-foreground.svg', path.join(IMAGES, 'android-icon-monochrome.png'), 1024],
  ['jetsum-splash.svg', path.join(IMAGES, 'splash-icon.png'), 1024],
  ['jetsum-icon.svg', path.join(IMAGES, 'favicon.png'), 48],
  ['jetsum-icon.svg', path.join(HERE, 'jetsum-play-512.png'), 512],
];

for (const [name, body] of Object.entries(SOURCES)) fs.writeFileSync(path.join(HERE, name), body);

for (const [source, out, size] of OUTPUTS) {
  execFileSync(EDGE, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    '--default-background-color=00000000', `--window-size=${size},${size}`, `--screenshot=${out}`,
    `file:///${path.join(HERE, source).replace(/\\/g, '/').replace(/ /g, '%20')}`,
  ], { stdio: 'ignore' });
  if (!fs.existsSync(out)) throw new Error(`not rendered: ${out}`);
}

// Google Play wants a 32-bit PNG (with alpha) for the 512 px store icon; Edge writes opaque images as 24-bit.
const Jimp = require(path.join(ROOT, 'my-app', 'node_modules', 'jimp-compact'));
Jimp.read(path.join(HERE, 'jetsum-play-512.png'))
  .then((img) => { img.rgba(true); return img.writeAsync(path.join(HERE, 'jetsum-play-512.png')); })
  .then(() => console.log(`Rendered ${OUTPUTS.length} images.`));
