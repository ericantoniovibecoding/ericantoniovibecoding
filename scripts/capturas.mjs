import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const base = 'https://ericantoniovibecoding.github.io/';
const output = 'public/assets/previews';
const endpoint = 'http://127.0.0.1:9515';
const temp = await mkdtemp(join(tmpdir(), 'catalogo-'));
const demo = join(temp, 'StackShot-ejemplo.png');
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

  await open('StackShot/');
  await click('Modo manual');
  await fill('input[placeholder="Nombre"]', 'Ejemplo StackShot');
  await fill('input[placeholder="@usuario"]', 'stackshot-demo');
  await fill('textarea[placeholder="Escribe o pega aquí tu nota…"]', 'Crear, aprender y compartir. Cada proyecto es una oportunidad para seguir explorando nuevas ideas.');
  await click('Aplicar');
  await click('Modo experto');
  const shot = await element('#shot');
  await fonts();
  const image = await cmd('/element/' + shot + '/screenshot');
  await writeFile(demo, Buffer.from(image, 'base64'));
  await capture('stackshot');

  await open('Colorin./');
  await fill('input[aria-label="Examinar archivos"]', demo, false);
  await click('Modo experto');
  await element('.palette-panel table tbody tr');
  await capture('colorin');

  await open('QRetro/');
  await fill('#content', base + 'ericantoniovibecoding/');
  await click('Generar QR');
  await element('#qr');
  await capture('qretro');

  await open('linux-lab-som/');
  await element('#homeTitle');
  await capture('linux-lab-som');
} catch (error) {
  // La anotación permite diagnosticar el fallo sin tener que descargar los logs.
  console.error('::error::' + String(error.message).split('\n')[0].replaceAll('%', '%25'));
  process.exitCode = 1;
} finally {
  if (session) await cmd('', 'DELETE').catch(() => {});
  driver.kill();
  await rm(temp, { recursive: true, force: true });
}
