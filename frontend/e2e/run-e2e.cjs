/**
 * Testes de ponta a ponta do WiseTech Point (navegador real via Playwright).
 * Pré-requisitos: API e front-end em execução com o seed de demonstração aplicado.
 *   E2E_BASE_URL (padrão http://localhost:5173)
 * O roteiro faz vários logins em sequência: inicie a API com THROTTLE_LOGIN_PER_MINUTE=100
 * (o padrão de 10/min por IP bloquearia o teste — comportamento esperado de segurança).
 * Uso: npm run test:e2e
 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require(require.resolve('playwright', { paths: [process.cwd(), '/usr/lib/node_modules', '/usr/local/lib/node_modules'] }));
}

const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:5173';
const ADMIN = { email: 'admin@wisetech.demo', password: process.env.E2E_PASSWORD ?? 'WiseTech@2026' };
const RH = { email: 'rh@wisetech.demo', password: process.env.E2E_PASSWORD ?? 'WiseTech@2026' };
const SHOTS = path.join(__dirname, 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
async function test(name, fn) {
  const t0 = Date.now();
  try {
    await fn();
    results.push({ name, ok: true, ms: Date.now() - t0 });
    console.log(`  ✓ ${name}`);
  } catch (e) {
    results.push({ name, ok: false, error: e });
    console.log(`  ✗ ${name}\n    ${String(e.message).split('\n')[0]}`);
  }
}

async function login(page, { email, password }) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

(async () => {
  const browser = await playwright.chromium.launch();
  const newCtx = (opts = {}) => browser.newContext({ locale: 'pt-BR', viewport: { width: 1366, height: 860 }, ...opts });
  const consoleErrors = [];
  const watch = (page) =>
    page.on('pageerror', (e) => consoleErrors.push(`${page.url()} → ${e.message}`));

  console.log(`\nWiseTech Point — E2E em ${BASE}\n`);
  const run = Date.now().toString(36);
  const newUser = { name: `Usuário E2E ${run}`, email: `e2e.${run}@wisetech.demo`, temp: 'Temporaria#2026', final: 'Definitiva#2026' };

  const ctx = await newCtx();
  const page = await ctx.newPage();
  watch(page);

  await test('login inválido exibe mensagem do servidor', async () => {
    await login(page, { email: ADMIN.email, password: 'SenhaErrada#1' });
    await page.getByText('E-mail ou senha inválidos.').waitFor();
    assert.match(page.url(), /\/login$/);
  });

  await test('login do administrador abre o dashboard com relógio e usuário no cabeçalho', async () => {
    await login(page, ADMIN);
    await page.waitForURL('**/dashboard');
    await page.getByRole('heading', { level: 1 }).waitFor();
    assert.match(await page.getByTestId('header-clock').innerText(), /^\d{2}:\d{2}:\d{2}$/);
    await page.getByText('Administrador (DEMO)').first().waitFor();
    await page.screenshot({ path: path.join(SHOTS, 'dashboard.png') });
  });

  await test('as 13 páginas da sidebar abrem sem erro e ficam destacadas', async () => {
    const nav = page.getByRole('navigation', { name: 'Navegação principal' });
    const labels = ['Dashboard', 'Colaboradores', 'Controle de ponto', 'Frequência', 'Faltas e atrasos', 'Banco de horas', 'Jornadas de trabalho', 'Relatórios', 'Equipamentos', 'Importações', 'Usuários', 'Auditoria', 'Configurações'];
    for (const label of labels) {
      const link = nav.getByRole('link', { name: label, exact: true });
      await link.click();
      await page.getByRole('heading', { level: 1, name: label === 'Dashboard' ? /Bom dia|Boa tarde|Boa noite/ : label }).waitFor();
      assert.equal(await link.getAttribute('aria-current'), 'page', `${label} deveria estar destacado`);
    }
  });

  await test('sessão persiste após recarregar a página (cookie httpOnly)', async () => {
    await page.goto(`${BASE}/usuarios`);
    await page.reload();
    await page.getByRole('heading', { level: 1, name: 'Usuários' }).waitFor();
    const cookies = await ctx.cookies();
    const rt = cookies.find((c) => c.name === 'wtp_rt');
    assert.ok(rt, 'cookie de sessão ausente');
    assert.equal(rt.httpOnly, true);
    assert.equal(await page.evaluate(() => document.cookie.includes('wtp_rt')), false, 'cookie não pode ser lido por JavaScript');
  });

  await test('administrador cria usuário pelo modal', async () => {
    await page.getByRole('button', { name: 'Novo usuário' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Nome completo').fill(newUser.name);
    await dialog.getByLabel('E-mail').fill(newUser.email);
    await dialog.getByLabel('Senha temporária').fill(newUser.temp);
    await dialog.getByRole('button', { name: 'Criar usuário' }).click();
    await page.getByText('Usuário criado.').waitFor();
    await page.getByPlaceholder('Pesquisar por nome ou e-mail').fill(run);
    const row = page.getByRole('row', { name: new RegExp(newUser.email) });
    await row.waitFor();
    await row.getByText('Troca de senha pendente').waitFor();
  });

  await test('a criação aparece na auditoria', async () => {
    await page.goto(`${BASE}/auditoria`);
    await page.getByRole('cell', { name: 'Cadastro' }).first().waitFor();
  });

  await test('tema claro é aplicado e persiste após recarregar', async () => {
    await page.getByRole('button', { name: 'Ativar tema claro' }).click();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light');
    await page.reload();
    await page.getByRole('heading', { level: 1, name: 'Auditoria' }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light');
    await page.screenshot({ path: path.join(SHOTS, 'auditoria-claro.png') });
    await page.getByRole('button', { name: 'Ativar tema escuro' }).click();
  });

  await test('sidebar recolhe e expande', async () => {
    await page.getByRole('button', { name: 'Recolher menu' }).click();
    await page.getByRole('button', { name: 'Expandir menu' }).click();
    await page.getByRole('button', { name: 'Recolher menu' }).waitFor();
  });

  await test('logout pelo menu do perfil encerra a sessão', async () => {
    await page.getByRole('button', { name: 'Menu do perfil' }).click();
    await page.getByRole('menuitem', { name: 'Sair' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Sair' }).click();
    await page.waitForURL('**/login');
    await page.goto(`${BASE}/dashboard`);
    await page.waitForURL('**/login');
  });

  await test('novo usuário é obrigado a trocar a senha temporária no primeiro acesso', async () => {
    await login(page, { email: newUser.email, password: newUser.temp });
    await page.waitForURL('**/alterar-senha');
    await page.getByLabel('Senha atual').fill(newUser.temp);
    await page.getByLabel('Nova senha', { exact: true }).fill(newUser.final);
    await page.getByLabel('Confirmar nova senha').fill(newUser.final);
    await page.getByRole('button', { name: 'Salvar e continuar' }).click();
    await page.waitForURL('**/dashboard');
  });

  await test('RH não vê nem acessa áreas restritas', async () => {
    const rhCtx = await newCtx();
    const rh = await rhCtx.newPage();
    watch(rh);
    await login(rh, RH);
    await rh.waitForURL('**/dashboard');
    const nav = rh.getByRole('navigation', { name: 'Navegação principal' });
    assert.equal(await nav.getByRole('link', { name: 'Usuários' }).count(), 0);
    assert.equal(await nav.getByRole('link', { name: 'Auditoria' }).count(), 0);
    await rh.goto(`${BASE}/usuarios`);
    await rh.getByText('Acesso restrito').waitFor();
    // O back-end também recusa com token válido do RH (não é apenas ocultação no front-end).
    const auth = await rhCtx.request.post(`${BASE}/api/v1/auth/login`, { data: RH });
    const { accessToken } = await auth.json();
    const res = await rhCtx.request.get(`${BASE}/api/v1/users`, { headers: { Authorization: `Bearer ${accessToken}` } });
    assert.equal(res.status(), 403);
    const audit = await rhCtx.request.get(`${BASE}/api/v1/audit-logs`, { headers: { Authorization: `Bearer ${accessToken}` } });
    assert.equal(audit.status(), 403);
    await rhCtx.close();
  });

  await test('recuperação de senha exibe confirmação genérica', async () => {
    const c = await newCtx();
    const p = await c.newPage();
    await p.goto(`${BASE}/recuperar-senha`);
    await p.getByLabel('E-mail').fill('qualquer@exemplo.com');
    await p.getByRole('button', { name: 'Enviar link de redefinição' }).click();
    await p.getByText('Verifique seu e-mail').waitFor();
    await c.close();
  });

  await test('layout responsivo: menu em gaveta no celular', async () => {
    const c = await newCtx({ viewport: { width: 390, height: 844 } });
    const p = await c.newPage();
    watch(p);
    await login(p, ADMIN);
    await p.waitForURL('**/dashboard');
    await p.getByRole('button', { name: 'Abrir menu' }).click();
    await p.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'Configurações' }).click();
    await p.getByRole('heading', { level: 1, name: 'Configurações' }).waitFor();
    await p.screenshot({ path: path.join(SHOTS, 'mobile-configuracoes.png') });
    await c.close();
  });

  // ---------------- Fases 2–6 (RH) ----------------
  const rhCtx2 = await newCtx({ acceptDownloads: true });
  const rh2 = await rhCtx2.newPage();
  watch(rh2);
  await login(rh2, RH);
  await rh2.waitForURL('**/dashboard');

  await test('dashboard mostra indicadores e gráficos calculados', async () => {
    await rh2.getByText('Presentes hoje').waitFor();
    await rh2.getByText('Comparativo por departamento').waitFor();
    assert.ok((await rh2.locator('.recharts-surface').count()) >= 4, 'gráficos não renderizados');
  });

  await test('cadastra colaborador com CPF validado', async () => {
    await rh2.goto(`${BASE}/colaboradores`);
    await rh2.getByRole('button', { name: 'Novo colaborador' }).click();
    const dlg = rh2.getByRole('dialog');
    await dlg.getByLabel('Nome completo').fill(`Colaborador E2E ${run}`);
    await dlg.getByLabel('CPF').fill('123.456.789-00');
    await dlg.getByLabel('Matrícula').fill(`E2E-${run}`);
    await dlg.getByLabel('Cargo').selectOption({ index: 1 });
    await dlg.getByLabel('Departamento').selectOption({ index: 1 });
    await dlg.getByLabel('Data de admissão').fill('2026-12-01');
    await dlg.getByRole('button', { name: 'Cadastrar' }).click();
    await dlg.getByText('CPF inválido.').waitFor();
    // CPF sintético válido derivado da execução
    const base = String(800000000 + (parseInt(run, 36) % 99999999)).slice(0, 9).split('').map(Number);
    const dv = (arr, f) => { const r = (arr.reduce((s, d, i) => s + d * (f - i), 0) * 10) % 11; return r === 10 ? 0 : r; };
    const d1 = dv(base, 10); const d2 = dv([...base, d1], 11);
    await dlg.getByLabel('CPF').fill([...base, d1, d2].join(''));
    await dlg.getByRole('button', { name: 'Cadastrar' }).click();
    await rh2.getByText('Colaborador cadastrado.').waitFor();
  });

  await test('controle de ponto: correção administrativa preserva a marcação original', async () => {
    await rh2.goto(`${BASE}/ponto`);
    await rh2.locator('tbody tr').first().click();
    const drawer = rh2.getByRole('dialog');
    await drawer.getByText('Marcações registradas').waitFor();
    await drawer.getByRole('button', { name: 'Abonar minutos' }).click();
    await drawer.getByLabel('Minutos abonados').fill('5');
    await drawer.getByLabel('Justificativa').fill('Abono de teste E2E autorizado');
    await drawer.getByRole('button', { name: 'Registrar correção' }).click();
    await rh2.getByText('Correção registrada.').waitFor();
    await drawer.getByText('Abono · 00:05').first().waitFor();
    await rh2.keyboard.press('Escape');
  });

  await test('ocorrências: falta exige classificação; aprovação com parecer', async () => {
    await rh2.goto(`${BASE}/ocorrencias`);
    await rh2.locator('tbody tr').first().click();
    const drawer = rh2.getByRole('dialog');
    await drawer.getByLabel('Justificativa').fill('Justificativa apresentada pelo colaborador (E2E)');
    await drawer.getByRole('button', { name: 'Enviar justificativa' }).click();
    await rh2.getByText('Justificativa registrada.').waitFor();
    await drawer.getByLabel('Classificação final').selectOption('JUSTIFIED_ABSENCE');
    await drawer.getByLabel('Parecer').fill('Aprovado no teste E2E');
    await drawer.getByRole('button', { name: 'Registrar análise' }).click();
    await rh2.getByText('Análise registrada.').waitFor();
    await rh2.keyboard.press('Escape');
  });

  await test('jornadas: escala 6x1 é recusada pela regra 5x2', async () => {
    await rh2.goto(`${BASE}/jornadas`);
    await rh2.getByText('Regra 5×2').first().waitFor().catch(() => rh2.getByText('Regra 5x2').first().waitFor());
    await rh2.getByRole('button', { name: 'Nova jornada' }).click();
    const dlg = rh2.getByRole('dialog');
    await dlg.getByLabel('Nome').fill(`6x1 E2E ${run}`);
    await dlg.getByLabel('Dia de trabalho').nth(6).check();
    await dlg.locator('input[aria-label="start"]').nth(6).fill('08:00');
    await dlg.locator('input[aria-label="end"]').nth(6).fill('12:00');
    await dlg.getByRole('button', { name: 'Criar jornada' }).click();
    await dlg.getByText(/descanso/).first().waitFor();
    await rh2.keyboard.press('Escape');
  });

  await test('relatórios: pré-visualização e download do PDF', async () => {
    await rh2.goto(`${BASE}/relatorios`);
    await rh2.getByRole('button', { name: 'Pré-visualizar' }).click();
    await rh2.getByText(/Gerado em .* por Analista de RH/).waitFor();
    const [dl] = await Promise.all([rh2.waitForEvent('download'), rh2.getByRole('button', { name: 'PDF' }).click()]);
    assert.match(dl.suggestedFilename(), /\.pdf$/);
    const file = await dl.path();
    assert.equal(fs.readFileSync(file).subarray(0, 4).toString(), '%PDF');
  });

  await test('importação: valida e importa somente linhas válidas', async () => {
    await rh2.goto(`${BASE}/importacoes`);
    const d = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10).split('-').reverse().join('/');
    const m = Math.floor(Date.now() / 60000) % 200;
    const hh = (x) => `0${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`;
    const csv = ['matricula;data;hora', `E2E-${run};${d};${hh(m)}`, `NAOEXISTE;${d};${hh(m)}`].join('\n');
    await rh2.locator('input[type=file]').setInputFiles({ name: `e2e-${run}.csv`, mimeType: 'text/csv', buffer: Buffer.from(csv) });
    await rh2.getByText('Amostra').waitFor();
    await rh2.getByLabel('Essa coluna contém').selectOption('REGISTRATION');
    await rh2.getByRole('button', { name: 'Validar' }).click();
    await rh2.getByText('Colaborador não encontrado', { exact: false }).waitFor();
    await rh2.getByRole('button', { name: /Importar 1 linha/ }).click();
    await rh2.getByText('Importação concluída', { exact: true }).waitFor();
  });

  await test('equipamentos: RH consulta, mas não cadastra', async () => {
    await rh2.goto(`${BASE}/equipamentos`);
    await rh2.getByText('Terminal de ponto — Recepção').waitFor();
    assert.equal(await rh2.getByRole('button', { name: 'Cadastrar equipamento' }).count(), 0);
  });
  await rhCtx2.close();

  await test('equipamentos: administrador cadastra adaptador de demonstração e sincroniza', async () => {
    const adminCtx = await newCtx();
    const page = await adminCtx.newPage();
    watch(page);
    await login(page, ADMIN);
    await page.waitForURL('**/dashboard');
    await page.goto(`${BASE}/equipamentos`);
    await page.getByRole('button', { name: 'Cadastrar equipamento' }).click();
    const dlg = page.getByRole('dialog');
    await dlg.getByLabel('Nome').fill(`Demo E2E ${run}`);
    await dlg.getByLabel('Forma de integração').selectOption('DEMO');
    await dlg.getByRole('button', { name: 'Salvar' }).click();
    await page.getByText('Equipamento salvo.').waitFor();
    await page.locator('div.rounded-2xl', { hasText: `Demo E2E ${run}` }).first().getByRole('button', { name: 'Detalhes e eventos' }).click();
    const drawer = page.getByRole('dialog');
    await drawer.getByRole('button', { name: 'Sincronizar' }).click();
    await drawer.getByText(/recebido\(s\)/).waitFor();
    await adminCtx.close();
  });

  await test('nenhum erro de JavaScript não tratado durante a navegação', async () => {
    assert.deepEqual(consoleErrors, []);
  });

  await browser.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length} passaram, ${failed.length} falharam\n`);
  if (failed.length) {
    for (const f of failed) console.error(`✗ ${f.name}\n${f.error.stack}\n`);
    process.exit(1);
  }
})();
