// Lays the captured app screens out as Play Store images (1080x1920 screenshots, 1024x500 feature graphic).
// Usage: node compose.js [output folder, default Design/play-store]
const { spawn, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9334;
const RAW = path.join(__dirname, 'raw');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const ICON = path.resolve(process.env.JETSUM_ICON || path.join(__dirname, '../../icon/jetsum-icon.svg'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fileUrl = (p) => 'file:///' + p.replace(/\\/g, '/');

const SHOTS = [
  ['01-home', '01-budget', 'See what is left of your trip budget', 'light'],
  ['02-add', '02-add-expense', 'Log an expense in seconds', 'light'],
  ['03-split', '03-split', 'Split costs: who paid, who owes', 'light'],
  ['04-balances', '04-settle-up', 'Settle up when the trip is over', 'light'],
  ['05-stats', '05-stats', 'See where the money went', 'light'],
  ['06-settings', '06-your-data', 'No account. Your data stays on your phone.', 'light'],
  ['07-trips-dark', '07-trips-dark', 'Every trip in one place, light or dark', 'dark'],
  ['08-activity', '08-search', 'Find any expense in seconds', 'light'],
];

const FONT = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Roboto:wght@500;700&display=block">';

const screenshotHtml = (raw, caption, theme) => `<!DOCTYPE html><html><head><meta charset="utf-8">${FONT}<style>
  html, body { margin: 0; width: 1080px; height: 1920px; overflow: hidden; }
  body { font-family: Roboto, sans-serif; display: flex; flex-direction: column; align-items: center;
    background: ${theme === 'dark' ? 'linear-gradient(180deg, #1A2250 0%, #0B0F1C 60%)' : 'linear-gradient(180deg, #DCE4FF 0%, #F4F6FD 60%)'}; }
  h1 { margin: 0; height: 272px; box-sizing: border-box; padding: 0 90px; display: flex; align-items: center; justify-content: center;
    text-align: center; font-size: 62px; line-height: 1.15; font-weight: 700; letter-spacing: -0.5px; text-wrap: balance; color: ${theme === 'dark' ? '#FFFFFF' : '#0F1B4D'}; }
  img { width: 720px; border-radius: 44px; display: block;
    box-shadow: 0 24px 60px rgba(${theme === 'dark' ? '0,0,0,0.6' : '20,40,120,0.22'}), 0 0 0 2px rgba(${theme === 'dark' ? '255,255,255,0.10' : '20,52,164,0.08'}); }
</style></head><body><h1>${caption}</h1><img src="${fileUrl(raw)}"></body></html>`;

// The feature graphic shows the top of the real Home screen: header, total spent, per-day and budget left.
const featureHtml = (raw) => `<!DOCTYPE html><html><head><meta charset="utf-8">${FONT}<style>
  html, body { margin: 0; width: 1024px; height: 500px; overflow: hidden; }
  body { font-family: Roboto, sans-serif; color: #fff; background: linear-gradient(110deg, #1434A4 0%, #1434A4 45%, #0C2272 100%);
    display: flex; align-items: center; padding: 0 0 0 84px; box-sizing: border-box; gap: 56px; }
  .brand { flex: 1; }
  .brand img { width: 112px; height: 112px; border-radius: 26px; display: block; box-shadow: 0 10px 30px rgba(0,0,0,0.25); }
  .name { font-size: 76px; font-weight: 700; letter-spacing: -1px; margin: 22px 0 6px; }
  .line { font-size: 28px; font-weight: 500; color: #D5DEFF; max-width: 380px; line-height: 1.25; text-wrap: balance; }
  .crop { width: 440px; height: 380px; margin-right: 64px; border-radius: 28px; overflow: hidden; flex: none;
    box-shadow: 0 20px 50px rgba(0,0,0,0.35), 0 0 0 2px rgba(255,255,255,0.18); background: #1434A4; }
  .crop img { width: 440px; display: block; margin-top: -4px; }
</style></head><body>
  <div class="brand"><img src="${fileUrl(ICON)}"><div class="name">Jetsum</div><div class="line">Trip budgets that stay on your phone</div></div>
  <div class="crop"><img src="${fileUrl(raw)}"></div>
</body></html>`;

async function connect() {
  for (let i = 0; i < 100; i++) {
    try {
      const page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === 'page');
      if (page) {
        const ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
        let id = 0;
        const pending = new Map();
        ws.onmessage = (e) => { const m = JSON.parse(e.data); if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
        return (method, params = {}) => new Promise((res, rej) => {
          const n = ++id;
          pending.set(n, (m) => (m.error ? rej(new Error(m.error.message)) : res(m.result)));
          ws.send(JSON.stringify({ id: n, method, params }));
        });
      }
    } catch {}
    await sleep(200);
  }
  throw new Error('Edge DevTools did not start');
}

async function main() {
  if (!fs.existsSync(ICON)) throw new Error(`Icon not found: ${ICON}`);
  fs.mkdirSync(path.join(OUT, 'screenshots'), { recursive: true });
  const work = path.join(__dirname, 'compose-html');
  fs.mkdirSync(work, { recursive: true });
  const profile = path.join(__dirname, 'edge-profile-compose');
  fs.rmSync(profile, { recursive: true, force: true });
  const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--no-first-run',
    '--hide-scrollbars', '--allow-file-access-from-files', 'about:blank'], { stdio: 'ignore' });
  try {
    const send = await connect();
    await send('Page.enable');
    const render = async (html, name, width, height, outFile) => {
      const file = path.join(work, `${name}.html`);
      fs.writeFileSync(file, html);
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await send('Page.navigate', { url: fileUrl(file) });
      for (let i = 0; i < 60; i++) {
        const r = await send('Runtime.evaluate', { expression: 'document.readyState === "complete" && [...document.images].every((i) => i.complete && i.naturalWidth > 0) ? document.fonts.ready.then(() => true) : false', awaitPromise: true, returnByValue: true });
        if (r.result.value) break;
        await sleep(250);
      }
      await sleep(400);
      const { data } = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width, height, scale: 1 } });
      fs.writeFileSync(outFile, Buffer.from(data, 'base64'));
      console.log('wrote', path.relative(OUT, outFile));
    };

    for (const [raw, name, caption, theme] of SHOTS) {
      await render(screenshotHtml(path.join(RAW, `${raw}.png`), caption, theme), name, 1080, 1920, path.join(OUT, 'screenshots', `${name}.png`));
    }
    await render(featureHtml(path.join(RAW, '01-home.png')), 'feature-graphic', 1024, 500, path.join(OUT, 'feature-graphic.png'));
  } finally {
    try { execSync(`taskkill /pid ${edge.pid} /T /F`, { stdio: 'ignore' }); } catch {}
  }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
