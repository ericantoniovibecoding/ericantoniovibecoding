import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const base = 'https://ericantoniovibecoding.github.io/';
const output = 'assets/previews';
const endpoint = 'http://127.0.0.1:9515';
const temp = await mkdtemp(join(tmpdir(), 'catalogo-'));
const demo = join(temp, 'Paisaje-de-colores.png');
const onlyColorin = process.argv.includes('--colorin');
await mkdir(output, { recursive: true });

const driver = spawn('chromedriver', ['--port=9515', '--allowed-ips=127.0.0.1'], {
  stdio: ['ignore', 'inherit', 'inherit'],
});
let driverError;
driver.on('error', (err) => { driverError = err; });
let session = '';
const elementKey = 'element-6066-11e4-a52e-4f735466cecf';

async function request(path, method = 'GET', body) {
  const response = await fetch(endpoint + path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(90000),
  });
  const result = await response.json();
  if (!response.ok || result.value?.error) {
    throw new Error(result.value?.error + ': ' + (result.value?.message || response.status));
  }
  return result.value;
}

function cmd(path, method = 'GET', body) {
  return request('/session/' + session + path, method, body);
}

async function until(task, label, timeout = 30000) {
  const start = Date.now();
  let last;
  while (Date.now() - start < timeout) {
    if (driverError) throw driverError;
    try {
      const result = await task();
      if (result) return result;
    } catch (error) { last = error; }
    await delay(250);
  }
  throw new Error('No disponible: ' + label + (last ? ' — ' + last.message.split('\n')[0] : ''));
}

async function element(selector, using = 'css selector', visible = true) {
  return until(async () => {
    const data = await cmd('/element', 'POST', { using, value: selector });
    const id = data[elementKey];
    return !visible || await cmd('/element/' + id + '/displayed') ? id : null;
  }, selector, 60000);
}

async function click(label) {
  const id = await element('//button[normalize-space(.)=' + JSON.stringify(label) + ']', 'xpath');
  await cmd('/element/' + id + '/click', 'POST', {});
}

async function fill(selector, value, visible = true) {
  const id = await element(selector, 'css selector', visible);
  await cmd('/element/' + id + '/value', 'POST', { text: value });
}

async function open(path) {
  console.log('Abriendo:', path);
  await cmd('/url', 'POST', { url: base + path });
}

async function exec(script, args = []) {
  return cmd('/execute/sync', 'POST', { script, args });
}

async function cdp(command, params = {}) {
  return cmd('/goog/cdp/execute', 'POST', { cmd: command, params });
}

async function fonts() {
  await until(() => exec("return !document.fonts || document.fonts.status === 'loaded'"), 'fuentes');
}

async function makeColorinDemo() {
  // Ilustración de muestra original: paisaje costero de colores vivos.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640">
    <rect width="640" height="640" fill="#F8CA91"/>
    <path d="M0 0H640V140C429 94 204 202 0 127Z" fill="#EA897B"/>
    <circle cx="451" cy="176" r="79" fill="#FFE5A1"/>
    <path d="M0 380 155 223 288 350 403 252 640 380V640H0Z" fill="#8873A8"/>
    <path d="M0 413 120 321 242 384 388 316 640 415V640H0Z" fill="#536694"/>
    <path d="M0 402Q178 364 328 408T640 397V640H0Z" fill="#268DAB"/>
    <path d="M0 453Q150 412 305 458T640 448V640H0Z" fill="#4DC0BE"/>
    <path d="M0 515Q170 465 310 506T640 485V640H0Z" fill="#ABDACE"/>
    <path d="M0 546Q172 499 326 526T640 522V640H0Z" fill="#F5D38C"/>
    <path d="M0 579Q157 554 324 585T640 566V640H0Z" fill="#DD9660"/>
    <path d="M0 604Q97 558 184 598T333 624L380 640H0Z" fill="#456E68"/>
    <path d="M640 623Q555 568 472 616L434 640H640Z" fill="#315B5E"/>
    <path d="M34 480Q98 466 155 478M348 432Q417 424 469 439M440 503Q516 489 584 500" fill="none" stroke="#E8F4DB" stroke-width="5" stroke-linecap="round"/>
    <path d="M105 99q14-12 28 0 14-12 28 0M190 134q10-8 20 0 10-8 20 0" fill="none" stroke="#6D617D" stroke-width="4" stroke-linecap="round"/>
  </svg>`;
  const html = '<!doctype html><meta charset="utf-8"><body style="margin:0">' + svg + '</body>';
  await cmd('/url', 'POST', { url: 'data:text/html;charset=utf-8,' + encodeURIComponent(html) });
  const image = await element('svg');
  const png = await cmd('/element/' + image + '/screenshot');
  await writeFile(demo, Buffer.from(png, 'base64'));
}

async function capture(name) {
  await fonts();
  const result = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 87, fromSurface: true });
  const bytes = Buffer.from(result.data, 'base64');
  if (bytes.length < 5000) throw new Error('Captura inválida: ' + name);
  await writeFile(join(output, name + '.jpg'), bytes);
  console.log('Captura guardada:', name, bytes.length, 'bytes');
}

try {
  await until(async () => (await request('/status')).ready, 'ChromeDriver', 20000);
  const capabilities = await request('/session', 'POST', { capabilities: {
    alwaysMatch: { browserName: 'chrome', 'goog:chromeOptions': {
      args: ['--headless=new', '--disable-dev-shm-usage', '--window-size=1440,960', '--lang=es-ES'],
    }},
  }});
  session = capabilities.sessionId;
  await cdp('Emulation.setDeviceMetricsOverride', {
    width: 1440, height: 960, deviceScaleFactor: 1, mobile: false,
  });
  await cdp('Emulation.setEmulatedMedia', { features: [
    { name: 'prefers-color-scheme', value: 'light' },
    { name: 'prefers-reduced-motion', value: 'reduce' },
  ]});

  if (!onlyColorin) {
    await open('StackShot/');
    await click('Modo manual');
    await fill('input[placeholder="Nombre"]', 'Ejemplo StackShot');
    await fill('input[placeholder="@usuario"]', 'stackshot-demo');
    await fill('textarea[placeholder="Escribe o pega aquí tu nota…"]', 'Crear, aprender y compartir. Cada proyecto es una oportunidad para seguir explorando nuevas ideas.');
    await click('Aplicar');
    await click('Modo experto');
    await element('#shot');
    await capture('stackshot');
  }

  await makeColorinDemo();
  await cdp('Emulation.setDeviceMetricsOverride', {
    width: 1050, height: 700, deviceScaleFactor: 1, mobile: false,
  });

  await open('Colorin./');
  await fill('input[aria-label="Examinar archivos"]', demo, false);
  await click('Modo experto');
  await element('.palette-panel table tbody tr');
  await capture('colorin');

  if (!onlyColorin) {
    await cdp('Emulation.setDeviceMetricsOverride', {
      width: 1440, height: 960, deviceScaleFactor: 1, mobile: false,
    });
    await open('QRetro/');
    await fill('#content', base + 'ericantoniovibecoding/');
    await click('Generar QR');
    await element('#qr');
    await capture('qretro');
  
    await open('linux-lab-som/');
    await element('#homeTitle');
    await capture('linux-lab-som');
  }
} catch (error) {
  // La anotación permite diagnosticar el fallo sin tener que descargar los logs.
  console.error('::error::' + String(error.message).split('\n')[0].replaceAll('%', '%25'));
  process.exitCode = 1;
} finally {
  if (session) await cmd('', 'DELETE').catch(() => {});
  driver.kill();
  await rm(temp, { recursive: true, force: true });
}
