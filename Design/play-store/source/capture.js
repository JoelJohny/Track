// Drives headless Edge over the DevTools protocol to capture the app's web build at phone size.
// To remake the Play Store images (Windows, Edge, Node 22+), from Design/play-store/source:
//   1. Copy metro.config.web.js to my-app/metro.config.js and pdf-web-stub.js to my-app/.
//   2. In my-app: npx expo start --web --port 8099 --clear
//   3. node seed.js && node capture.js [screen names...]   (writes raw/; no names = all screens)
//   4. node compose.js   (writes ../screenshots/ and ../feature-graphic.png)
//   5. Stop the server and delete the two copied files from my-app.
const { spawn, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9333;
const BASE = 'http://localhost:8099';
const OUT = path.join(__dirname, 'raw');
const VIEW = { width: 412, height: 915, deviceScaleFactor: 3, mobile: true };
const seed = fs.readFileSync(path.join(__dirname, 'seed.json'), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connect() {
  for (let i = 0; i < 100; i++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = targets.find((t) => t.type === 'page');
      if (page) {
        const ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
        let id = 0;
        const pending = new Map();
        ws.onmessage = (e) => {
          const m = JSON.parse(e.data);
          if (m.id && pending.has(m.id)) {
            const { res, rej } = pending.get(m.id);
            pending.delete(m.id);
            m.error ? rej(new Error(m.error.message)) : res(m.result);
          } else if (m.method === "Runtime.exceptionThrown") {
            console.log("PAGE EXCEPTION:", m.params.exceptionDetails.exception?.description?.slice(0, 400));
          } else if (m.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(m.params.type)) {
            console.log("PAGE " + m.params.type + ":", m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 400));
          }
        };
        return (method, params = {}) => new Promise((res, rej) => {
          const n = ++id;
          pending.set(n, { res, rej });
          ws.send(JSON.stringify({ id: n, method, params }));
        });
      }
    } catch {}
    await sleep(200);
  }
  throw new Error('Edge DevTools did not start');
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const only = process.argv.slice(2);
  const profile = path.join(__dirname, 'edge-profile');
  fs.rmSync(profile, { recursive: true, force: true });
  const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
    '--no-first-run', '--lang=en-US', '--accept-lang=en-US', '--hide-scrollbars', '--disable-extensions', 'about:blank'], { stdio: 'ignore' });

  try {
    const send = await connect();
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', VIEW);
    await send('Emulation.setLocaleOverride', { locale: 'en-US' });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: fs.readFileSync(path.join(__dirname, 'us-locale.js'), 'utf8') });

    // Android's system font is Roboto; serve it under the name the web build asks for first.
    const fontCss = (await (await fetch('https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;600;700&display=block', {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36' },
    })).text()).replace(/font-family: 'Roboto'/g, "font-family: 'Segoe UI'");

    const evaluate = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    const waitFor = async (text, timeout = 30000) => {
      const end = Date.now() + timeout;
      while (Date.now() < end) {
        if (await evaluate(`document.body && document.body.innerText.includes(${JSON.stringify(text)})`)) return;
        await sleep(250);
      }
      const { data } = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(OUT, "debug.png"), Buffer.from(data, "base64")); console.log("PAGE TEXT:", await evaluate("document.body ? document.body.innerText.slice(0, 600) : '(no body)'"), "\nLS:", await evaluate("Object.keys(localStorage).join(',')")); throw new Error(`Timed out waiting for "${text}"`);
    };
    const open = async (route, text) => {
      await send('Page.navigate', { url: BASE + route });
      await waitFor(text);
      await evaluate(`(() => { const s = document.createElement('style'); s.textContent = ${JSON.stringify(fontCss)}; document.head.appendChild(s); return document.fonts.ready.then(() => true); })()`);
      await sleep(1200);
    };
    const center = (finder) => evaluate(`(() => { const el = ${finder}; if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    const byText = (text) => `[...document.querySelectorAll('div,span')].filter((e) => e.textContent.trim() === ${JSON.stringify(text)}).pop()`;
    const click = async (finder) => {
      const p = await center(finder);
      if (!p) throw new Error(`Nothing to click: ${finder}`);
      await sleep(300);
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
        await send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 });
      }
      await sleep(500);
    };
    const type = async (placeholder, text) => {
      await click(`document.querySelector('[placeholder=${JSON.stringify(placeholder)}]')`);
      await send('Input.insertText', { text });
      await sleep(300);
    };
    const scrollTo = async (finder, offset = 0) => {
      await evaluate(`(() => { const el = ${finder}; let p = el.parentElement; while (p && !(p.scrollHeight > p.clientHeight + 4 && getComputedStyle(p).overflowY !== 'visible')) p = p.parentElement; if (p) p.scrollTop += el.getBoundingClientRect().top - p.getBoundingClientRect().top - ${offset}; return true; })()`);
      await sleep(600);
    };
    const blur = () => evaluate('document.activeElement && document.activeElement.blur(), true');
    const shot = async (name) => {
      await evaluate("document.querySelectorAll('*').forEach((e) => { if (e.scrollLeft) e.scrollLeft = 0; }), true");
      await sleep(300);
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(data, 'base64'));
      console.log('captured', name);
    };
    const setTheme = async (mode) => {
      await send('Page.navigate', { url: BASE + '/' });
      await sleep(1500);
      await evaluate(`localStorage.clear(); localStorage.setItem('travel-tracker-storage', ${JSON.stringify(seed)}); localStorage.setItem('travel-tracker-theme-mode', '${mode}'); true`);
    };

    await send('Page.navigate', { url: BASE + '/' }); await sleep(1000);
    await send('Emulation.setLocaleOverride', {}).catch(() => {});
    await send('Emulation.setLocaleOverride', { locale: 'en-US' });
    await send('Page.reload'); await sleep(1500);
    console.log('locale:', await evaluate('Intl.DateTimeFormat().resolvedOptions().locale + " " + new Date(2026, 11, 24).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })'));
    const screens = {
      async home() { await open('/', 'Big Sur road trip'); await shot('01-home'); },
      async add() {
        await open('/add-expense?tripId=trip-bigsur', 'Add expense');
        await type('0.00', '48.60');
        await click(byText('Food & Dining'));
        await type('Starbucks, Uber, etc.', 'Fish tacos on the pier');
        await type('Add a description…', 'Lunch for the four of us');
        await blur();
        await scrollTo(byText('Amount'), 8);
        await shot('02-add');
        await click(byText('Group split'));
        await waitFor('Who paid?');
        await blur();
        await scrollTo(byText('Group split'), 8);
        await shot('03-split');
      },
      async balances() { await open('/trip/trip-bigsur/balances', 'Settle up'); await shot('04-balances'); },
      async stats() { await open('/stats', 'Stats'); await click(byText('All trips')); await shot('05-stats'); },
      async settings() {
        await open('/profile', 'Settings');
        // The web build says updates are off; a fresh Play install shows this line instead.
        await evaluate(`(() => { const el = [...document.querySelectorAll('div,span')].filter((e) => /^Version .*Updates are off in development and on the web\\.$/.test(e.textContent.trim())).pop(); el.textContent = el.textContent.replace('Updates are off in development and on the web.', 'Running the version built into this install.'); return true; })()`);
        await shot('06-settings');
      },
      async activity() { await open('/trip/trip-bigsur/activity', 'Big Sur'); await shot('08-activity'); },
    };

    await setTheme('light');
    for (const [name, run] of Object.entries(screens)) {
      if (only.length && !only.includes(name)) continue;
      await run();
    }
    if (!only.length || only.includes('trips')) {
      await setTheme('dark');
      await open('/trips', 'Big Sur road trip');
      await click(byText('Past'));
      await waitFor('Tulum beach week');
      await shot('07-trips-dark');
    }
  } finally {
    try { execSync(`taskkill /pid ${edge.pid} /T /F`, { stdio: 'ignore' }); } catch {}
  }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
