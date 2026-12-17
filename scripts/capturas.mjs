import { chromium } from 'playwright';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = 'https://ericantoniovibecoding.github.io/';
const output = 'public/assets/previews';
await mkdir(output, { recursive: true });
const temp = await mkdtemp(join(tmpdir(), 'catalogo-'));
const demo = join(temp, 'StackShot-ejemplo.png');
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 960 },
  deviceScaleFactor: 1,
  locale: 'es-ES',
  colorScheme: 'light',
  reducedMotion: 'reduce',
});

async function open(path) {
  const page = await context.newPage();
  const response = await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 60000 });
  if (!response?.ok()) throw new Error('No se pudo abrir ' + path + ': ' + response?.status());
  return page;
}

async function capture(page, name) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(output, name + '.jpg'), type: 'jpeg', quality: 87, animations: 'disabled' });
  console.log('Captura guardada:', name);
  await page.close();
}

try {
  const stack = await open('StackShot/');
  await stack.getByRole('button', { name: 'Modo manual', exact: true }).click();
  await stack.getByRole('textbox', { name: 'Nombre del autor' }).fill('Ejemplo StackShot');
  await stack.getByRole('textbox', { name: 'Nombre de usuario' }).fill('stackshot-demo');
  await stack.getByRole('textbox', { name: 'Texto de la nota' }).fill('Crear, aprender y compartir. Cada proyecto es una oportunidad para seguir explorando nuevas ideas.');
  await stack.getByRole('button', { name: 'Aplicar', exact: true }).click();
  await stack.getByRole('button', { name: 'Modo experto', exact: true }).click();
  await stack.locator('#shot').waitFor({ state: 'visible' });
  await stack.evaluate(() => document.fonts.ready);
  await stack.locator('#shot').screenshot({ path: demo, animations: 'disabled' });
  await capture(stack, 'stackshot');

  const colorin = await open('Colorin./');
  await colorin.locator('input[aria-label="Examinar archivos"]').setInputFiles(demo);
  await colorin.getByRole('button', { name: 'Modo experto', exact: true }).click();
  await colorin.getByRole('region', { name: 'Colores extraídos' }).getByRole('table').waitFor({ state: 'visible', timeout: 60000 });
  await capture(colorin, 'colorin');

  const qr = await open('QRetro/');
  await qr.getByRole('textbox').fill(base + 'ericantoniovibecoding/');
  await qr.getByRole('button', { name: 'Generar QR', exact: true }).click();
  await qr.getByRole('img', { name: 'Código QR del contenido introducido' }).waitFor({ state: 'visible' });
  await capture(qr, 'qretro');

  const linux = await open('linux-lab-som/');
  await linux.getByRole('heading', { name: 'Elige tu nivel' }).waitFor({ state: 'visible' });
  await capture(linux, 'linux-lab-som');
} finally {
  await browser.close();
  await rm(temp, { recursive: true, force: true });
}
