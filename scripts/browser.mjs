import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const folder = mkdtempSync(join(tmpdir(), 'studio-ui-'));
let server, browser, page;
let long = false;
const mock = createServer((req, res) => {
  res.setHeader('Content-Type', 'application/json');
  if (req.url === '/api/tags') return res.end(JSON.stringify({ models: [{ name: 'test-local' }] }));
  if (req.url === '/api/chat')
    return setTimeout(
      () =>
        res.end(
          JSON.stringify({
            message: { content: long ? 'Long response '.repeat(800) : 'Browser test reply' },
            prompt_eval_count: 11,
            eval_count: 3,
          }),
        ),
      350,
    );
  res.writeHead(404);
  res.end();
});
const errors = [];
try {
  mock.listen(0, '127.0.0.1');
  await once(mock, 'listening');
  const free = createServer();
  free.listen(0, '127.0.0.1');
  await once(free, 'listening');
  const port = free.address().port;
  await new Promise((r) => free.close(r));
  const origin = 'http://127.0.0.1:' + port;
  const pass = randomBytes(18).toString('hex');
  server = spawn(process.execPath, ['--import', 'tsx', 'server.ts', '--production'], {
    windowsHide: true,
    env: {
      ...process.env,
      OPENAGENT_AUTH_MODE: 'protected',
      OPENAGENT_ADMIN_PASSCODE: pass,
      OPENAGENT_DATA_DIR: folder,
      OPENAGENT_HOST: '127.0.0.1',
      OPENAGENT_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
      PORT: String(port),
    },
  });
  server.stderr.pipe(process.stderr);
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(origin + '/api/health')).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  browser = await chromium.launch({
    headless: true,
    ...(process.env.BROWSER_PATH
      ? { executablePath: process.env.BROWSER_PATH }
      : { channel: process.platform === 'win32' ? 'msedge' : 'chrome' }),
  });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  page = await ctx.newPage();
  page.setDefaultTimeout(6000);
  page.on('request', (req) => {
    if (/^https?:/.test(req.url()) && new URL(req.url()).origin !== origin)
      errors.push('Unexpected external request: ' + new URL(req.url()).origin);
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => {
    if (r.status() >= 400 && r.url().startsWith(origin)) errors.push(r.status() + ' ' + r.url());
  });
  const btn = (name, root = page) => root.getByRole('button', { name, exact: true });
  const visit = async (name) => {
    if (page.viewportSize().width < 1024) await btn('Open navigation menu').click();
    await btn(name, page.getByRole('navigation', { name: 'Primary' })).click();
  };
  const shot = async (name) => {
    if (process.env.STUDIO_SHOTS)
      await page.screenshot({ path: join(process.env.STUDIO_SHOTS, name + '.png') });
  };
  const checkWidth = async (name) => {
    await page.waitForTimeout(150);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (overflow > 1) {
      const out = await page.evaluate(() =>
        Array.from(document.querySelectorAll('body *'))
          .filter(
            (el) => el.getBoundingClientRect().right > innerWidth + 3 && el.getBoundingClientRect().width,
          )
          .slice(0, 4)
          .map((el) => el.tagName + ' ' + String(el.className).slice(0, 60)),
      );
      console.log('overflow', name, overflow, out);
      errors.push('Overflow ' + name);
    }
  };
  await page.goto(origin);
  await btn('Open dashboard').waitFor();
  await page.evaluate(() => document.fonts.ready.then(() => true));

  await checkWidth('home');
  await shot('home');
  await btn('Analysis').click();
  await page.getByText(/You have .* left, or 40.5%/).waitFor();
  await btn('Explore this agent').click();
  await page.getByRole('dialog', { name: 'Budget analyst' }).waitFor();
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 360, height: 800 });
  await btn('Writing').click();
  await checkWidth('mobile home');
  await shot('mobile-home');
  await btn('Research').click();
  await page.setViewportSize({ width: 1440, height: 1000 });

  await btn('Set up your own studio').click();
  const guide = page.getByRole('dialog', { name: 'Host your own studio' });
  await guide.getByText('Start Studio.cmd', { exact: true }).waitFor();
  await btn('Terminal', guide).click();
  await guide.getByText(/npm ci/).waitFor();
  await btn('Docker', guide).click();
  await guide.getByText(/docker compose up/).waitFor();
  await btn('Windows', guide).click();
  await shot('self-host');
  await page.setViewportSize({ width: 360, height: 800 });
  await checkWidth('mobile setup');
  assert.equal(
    await guide.evaluate((el) =>
      Array.from(el.querySelectorAll('section')).every((s) => s.scrollWidth <= s.clientWidth + 1),
    ),
    true,
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.keyboard.press('Escape');
  await guide.waitFor({ state: 'hidden' });
  console.log('PASS Windows, terminal and Docker instructions');
  await btn('Open dashboard').click();
  await page.getByPlaceholder('Admin passcode').fill(pass);
  await btn('Unlock studio').click();
  await page.getByText('Run monitor', { exact: true }).waitFor();
  await page.evaluate(() =>
    Promise.race([
      navigator.serviceWorker.ready,
      new Promise((_, reject) => setTimeout(() => reject(Error('Worker unavailable')), 5000)),
    ]).then(() => true),
  );
  console.log('PASS homepage, protected access, service worker');
  await btn('Install app').first().click();
  await page.getByRole('dialog', { name: 'Install Veylopic Studio' }).waitFor();
  await page.keyboard.press('Escape');
  await visit('Model Providers');
  await page
    .getByRole('button', { name: /Connect.*Ollama/i })
    .first()
    .click();
  await page.fill('#prov-url', 'http://127.0.0.1:' + mock.address().port);
  await page.fill('#prov-model', 'test-local');
  await btn('Save connection').click();
  await btn('Test connection').click();
  await page.getByText('Connected', { exact: true }).first().waitFor();
  await visit('Create Agent');
  const modal = page.getByRole('dialog');
  await btn('From scratch', modal).click();
  await page.fill('#agent-name', 'Studio assistant');
  assert.equal(await page.inputValue('#agent-model'), 'test-local');
  await page.fill('#agent-sys', 'Give a concise response.');
  await btn('Create agent', modal).click();
  await page.locator('#b-sys').waitFor();
  await page.fill('#b-sys', 'Summarize in three bullets.');
  page.once('dialog', async (d) => {
    assert.equal(d.type(), 'confirm');
    await d.dismiss();
  });
  await visit('Dashboard');
  assert.equal(await page.inputValue('#b-sys'), 'Summarize in three bullets.');
  await btn('Save changes').first().click();
  await page.getByText('All saved', { exact: true }).first().waitFor();
  console.log('PASS provider, connection test, agent creation, draft guard, save');
  await visit('Agent Playground');
  await page.getByPlaceholder(/Message Studio assistant/).fill('Give a short summary');
  await btn('Send').click();
  await page.getByText('Browser test reply', { exact: true }).first().waitFor();
  await visit('Dashboard');
  await page.locator('article').first().waitFor();
  await page.locator('article button').first().click();
  await page
    .getByText(/Full timeline/)
    .first()
    .click();
  await modal.getByText('Browser test reply', { exact: true }).first().waitFor();
  await page.keyboard.press('Escape');
  await modal.waitFor({ state: 'hidden' });
  await visit('MCP Connections');
  await page.getByText('No MCP servers registered', { exact: true }).waitFor();
  console.log('PASS prompt, dashboard, timeline, Escape, MCP navigation');
  await visit('Agent Playground');
  long = true;
  await page.getByPlaceholder(/Message Studio assistant/).fill('Interrupt this');
  await btn('Send').click();
  await page
    .getByText(/Long response Long response/)
    .first()
    .waitFor();
  await btn('Stop').click();
  await page
    .getByText(/Run cancelled\./)
    .first()
    .waitFor();
  long = false;
  console.log('PASS actual Stop button during a partial response');
  await visit('Visual Workflows');
  await btn('Run workflow').click();
  await page.getByText(/Workflow finished: completed/).waitFor();
  console.log('PASS starter workflow');
  await visit('Plugin Marketplace');
  const install = btn('Install').first();
  await install.waitFor();
  const before = await btn('Install').count();
  await install.click();
  await page.waitForFunction(
    (n) =>
      [...document.querySelectorAll('main button')].filter((b) => b.innerText.trim() === 'Install').length ===
      n - 1,
    before,
  );
  console.log('PASS plugin installation');
  await visit('Knowledge Base');
  await btn('Add document').click();
  await page.fill('#doc-title', 'Team handbook');
  await page.fill('#doc-body', 'Our studio tracks successful deliveries every Friday.');
  await btn('Index document').click();
  await modal.waitFor({ state: 'hidden' });
  await page.getByPlaceholder(/Test retrieval/).fill('deliveries');
  await btn('Search index').click();
  await page.getByText(/Team handbook · Chunk/).waitFor();
  await btn('Agent memory (0)').click();
  await page.fill('#mem-key', 'format');
  await page.fill('#mem-val', 'Concise');
  await btn('Add fact').click();
  await btn('Agent memory (1)').waitFor();
  await visit('Tools');
  await btn('Test tool').first().click();
  await btn('Execute tool').click();
  await modal.locator('pre').filter({ hasText: '15' }).first().waitFor();
  await page.keyboard.press('Escape');
  console.log('PASS knowledge search, memory, calculator');
  await visit('Testing Center');
  await btn('Run all diagnostics').click();
  await page.getByText('Built-in Tool Execution', { exact: true }).waitFor();
  console.log('PASS diagnostic runner');
  await visit('Dashboard');
  await btn('Switch to dark mode').click();
  await page.locator('html.dark').waitFor();
  await page.getByLabel('Dismiss notification').first().waitFor({ state: 'hidden' });
  await shot('night');
  await btn('Switch to light mode').click();
  await shot('desktop');
  const screens = [
    'Dashboard',
    'My Agents',
    'Agent Builder',
    'Visual Workflows',
    'Agent Playground',
    'Execution History',
    'Testing Center',
    'Model Providers',
    'OpenRouter',
    'Tools',
    'Plugin Marketplace',
    'Knowledge Base',
    'Workspace Settings',
    'Security',
  ];
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const name of screens) {
      await visit(name);
      await checkWidth(width + ' ' + name);
      if (name === 'Dashboard' && width === 390) await shot('mobile');
    }
  }
  console.log('Checked', 2 * screens.length, 'phone layouts');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await visit('Workspace Settings');
  await page.getByText(origin, { exact: true }).first().waitFor();
  await page.getByText('Passcode protected', { exact: true }).waitFor();
  await page.getByLabel('New workspace name').fill('Second workspace');
  await btn('Create').click();
  await page.getByText('Second workspace', { exact: true }).first().waitFor();
  await visit('My Agents');
  assert.equal(await page.getByText('Studio assistant', { exact: true }).count(), 0);
  await page.getByLabel('Select workspace').selectOption('ws_default');
  await page.getByText('Studio assistant', { exact: true }).first().waitFor();
  console.log('PASS workspace switch');
  const pendingDownload = page.waitForEvent('download');
  await btn('Export Studio assistant').click();
  const file = await pendingDownload;
  const pkg = JSON.parse((await import('node:fs')).readFileSync(await file.path(), 'utf8'));
  assert.equal(pkg.secretsIncluded, false);
  await visit('Create Agent');
  await btn('Use template', modal).first().click();
  await page.locator('#b-sys').waitFor();
  console.log('PASS agent export and template creation');
  assert.deepEqual(errors, []);
  console.log('PASS browser suite');
} catch (e) {
  if (page) console.log((await page.locator('body').innerText()).slice(-790), errors);
  throw e;
} finally {
  await browser?.close();
  if (server && server.exitCode === null && server.signalCode === null) {
    const ended = once(server, 'exit');
    server.kill();
    await ended;
  }
  mock.closeAllConnections();
  mock.close();
  if (existsSync(folder)) rmSync(folder, { recursive: true, force: true });
}
