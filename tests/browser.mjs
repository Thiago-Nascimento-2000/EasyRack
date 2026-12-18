// Teste de integração com navegador isolado, servidor e banco descartáveis.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { unzipSync } from 'fflate'
const { chromium } = createRequire(import.meta.url)('playwright')
const dir = mkdtempSync(join(tmpdir(), 'rackline-e2e-'))
const password = randomUUID(),
  url = 'http://127.0.0.1:4379'
const server = spawn(process.execPath, ['server/app.mjs'], {
  env: {
    ...process.env,
    DATABASE_URL: '',
    PORT: '4379',
    HOST: '127.0.0.1',
    ADMIN_PASSWORD: password,
    DATA_DIR: dir,
    SECURE_COOKIE: 'false',
  },
  stdio: ['ignore', 'pipe', 'inherit'],
})
let browser
try {
  await new Promise((ok, no) => {
    server.stdout.once('data', ok)
    server.once('exit', no)
  })
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(3500)
  const errors = []
  page.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'warning') console.log(m.text().slice(0, 120))
  })
  const button = (name) => page.getByRole('button', { name, exact: true })
  const click = (name) => button(name).click()
  const waitSave = () => page.getByText('Salvo', { exact: true }).waitFor()
  const screen = async (name) => {
    if (process.env.SCREEN) await page.screenshot({ path: join(process.env.SCREEN, name + '.png') })
  }
  const close = () => click('Fechar')
  await page.goto(url)
  await page.locator('[name=name]').fill('admin')
  await screen('login')
  await page.locator('[name=password]').fill(password)
  await click('Entrar')
  await page.locator('#diagram').waitFor()
  await page.evaluate(() => document.fonts.ready)
  await page.mouse.move(5, 5)
  await screen('rack')
  if (process.env.SCREEN) {
    const ap = page.locator('.hardware').filter({ hasText: 'AP UniFi' }).first()
    const gateway = page.locator('.hardware').filter({ hasText: 'UCG Ultra' }).first()
    const a = await ap.boundingBox(),
      g = await gateway.boundingBox()
    assert.ok(g.width / g.height > 3)
    assert.ok((await ap.locator('circle').count()) >= 4)
    await page.screenshot({
      path: join(process.env.SCREEN, 'frente.png'),
      clip: { x: g.x - 12, y: a.y - 4, width: a.x + a.width - g.x + 24, height: g.y + g.height - a.y + 46 },
    })
  }

  for (const [width, height] of [
    [1024, 768],
    [768, 960],
    [390, 844],
    [320, 640],
  ]) {
    await page.setViewportSize({ width, height })
    await screen('rack' + width)
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await click('Topologia')
  await screen('logic')
  await click('Visão física')
  await click('Traseira')
  await screen('back')
  await click('Frente')
  await click('Alternar tema')
  await screen('dark')
  await click('Alternar tema')
  await click('Exportar')
  for (const type of ['SVG', 'PNG', 'PDF', 'Excel']) {
    const ready = page.waitForEvent('download')
    await click(type === 'Excel' ? 'Inventário completo (.xlsx)' : type)
    const download = await ready
    const bytes = await (await import('node:fs/promises')).readFile(await download.path())
    console.log('Exportação', type, bytes.length)
    assert.ok(bytes.length > 1000)
    if (type === 'Excel') assert.ok(unzipSync(bytes)['xl/worksheets/sheet5.xml'])
    if (type === 'PDF') assert.equal(bytes.subarray(0, 4).toString(), '%PDF')
    if (process.env.SCREEN) writeFileSync(join(process.env.SCREEN, download.suggestedFilename()), bytes)
  }
  await close()
  await click('Novo equipamento')
  await click('Adicionar à biblioteca')
  await waitSave()
  await page.getByText('Equipamento personalizado', { exact: true }).first().click()
  await page.locator('.inspector h3').getByText('Equipamento personalizado').waitFor()
  await click('Desfazer')
  await click('Refazer')
  await waitSave()
  await page.reload()
  await page.getByText('Equipamento personalizado', { exact: true }).first().waitFor()
  await click('Novo rack')
  await page.getByLabel('Nome do rack').fill('Rack secundário')
  await page.getByLabel('Etiqueta do rack', { exact: true }).fill('Recepção')
  await click('Criar rack')
  await waitSave()
  await click('Editar etiqueta')
  await page.getByLabel('Etiqueta do rack', { exact: true }).fill('Recepção · Térreo')
  await click('Salvar alterações')
  await waitSave()
  await page.reload()
  await page.locator('.rackPlate').getByText('Recepção · Térreo').waitFor()
  const cabinets = page.locator('#diagram [data-rack]')
  const isolate = () => click('Mostrar só o rack selecionado')
  assert.equal(await cabinets.count(), 2)
  await screen('ambiente')
  for (const width of [320, 390, 1024, 1161, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    assert.ok(
      await page.locator('.bar').evaluate((el) => el.scrollWidth <= el.clientWidth),
      'Barra em ' + width,
    )
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await click('Imprimir etiqueta do rack')
  await page
    .locator('.sticker')
    .getByText(/Recepção · Térreo/)
    .waitFor()
  await close()
  // Estações externas não ocupam U e mantêm os cabos ao entrar e sair do rack.
  const addPart = (name) =>
    page
      .locator('.part span')
      .filter({ hasText: new RegExp('^' + name + '$') })
      .click()
  const externals = page.locator('#diagram [data-external]')
  // A seleção do rack não deve alterar a posição da cena nem limitar o destino do arraste.
  const primary = cabinets.first(),
    secondary = cabinets.nth(1)
  const heading = (rack) => rack.locator('.rackHeading').click()
  await heading(primary)
  await page.locator('.breadcrumb').filter({ hasText: 'Rack principal' }).waitFor()
  await page
    .locator('.part')
    .filter({ hasText: 'Switch 8 portas' })
    .dragTo(secondary.locator('[data-unit="12"]'))
  await secondary.locator('.hardware').waitFor()
  await page.locator('.breadcrumb').filter({ hasText: 'Rack secundário' }).waitFor()
  const from = page.locator('.target').filter({ hasText: 'Switch 8 portas · 01' }).first()
  const to = page.locator('.target').filter({ hasText: 'Patch panel 01 · 02' }).first()
  const wiresBefore = await page.locator('.wire').count()
  await from.dragTo(to)
  await waitSave()
  assert.equal(await page.locator('.wire').count(), wiresBefore + 1)
  const path = page.locator('.wire').last().locator('.hit')
  const ends = await path.evaluate((p) =>
    [0, p.getTotalLength()].map((n) => {
      const q = p.getPointAtLength(n).matrixTransform(p.getScreenCTM())
      return [q.x, q.y]
    }),
  )
  for (const [i, port] of [from, to].entries()) {
    const box = await port.boundingBox()
    assert.ok(Math.hypot(box.x + box.width / 2 - ends[i][0], box.y + box.height / 2 - ends[i][1]) < 1)
  }
  await click('Alternar tema')
  await page.mouse.move(5, 5)
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)))
  await screen('entre-racks')
  await click('Alternar tema')
  const mid = await path.evaluate((p) => {
    const q = p.getPointAtLength(p.getTotalLength() / 2).matrixTransform(p.getScreenCTM())
    return { x: q.x, y: q.y }
  })
  await page.mouse.move(mid.x, mid.y)
  await page.mouse.down()
  await page.mouse.move(mid.x, mid.y + 45, { steps: 5 })
  await page.mouse.up()
  await waitSave()
  const bend = page.locator('[data-bend]')
  const pointBefore = await bend.boundingBox()
  assert.ok(Math.abs(pointBefore.y + pointBefore.height / 2 - mid.y - 45) < 2)
  await isolate()
  assert.ok(
    await bend.evaluate((p) => {
      const q = p.getCTM()
      const rect = p.ownerSVGElement.getBoundingClientRect()
      return q.e > 0 && q.e < rect.width && q.f > 0 && q.f < rect.height
    }),
  )
  await click('Mostrar todos os racks do ambiente')
  assert.deepEqual(await bend.boundingBox(), pointBefore)
  await click('Desfazer')
  await click('Desfazer')
  await heading(primary)
  await click('Configurar rack')
  await page.getByLabel('Altura em unidades (U)').fill('18')
  await click('Salvar alterações')
  await waitSave()
  await secondary
    .locator('.hardware')
    .dragTo(primary.locator('[data-unit="18"]'), { sourcePosition: { x: 50, y: 12 } })
  await waitSave()
  assert.equal(await secondary.locator('.hardware').count(), 0)
  await page.locator('.breadcrumb').filter({ hasText: 'Rack principal' }).waitFor()
  await click('Desfazer')
  await secondary.locator('.hardware').waitFor()
  await click('Desfazer')
  await click('Desfazer')
  await heading(secondary)
  await isolate()
  assert.equal(await cabinets.count(), 1)
  await addPart('Switch 8 portas')
  await addPart('Computador')
  await externals.waitFor()
  assert.equal(await page.locator('[data-unit]').filter({ hasText: 'LIVRE' }).count(), 11)
  await click('Instalar no rack')
  await waitSave()
  assert.equal(await externals.count(), 0)
  const workstation = page.locator('.hardware').filter({ hasText: 'Computador' }).first()
  const pcRect = await workstation.boundingBox(),
    boardRect = await page.locator('.board').boundingBox()
  await page.mouse.move(pcRect.x + pcRect.width / 3, pcRect.y + pcRect.height / 3)
  await page.mouse.down()
  await page.mouse.move(boardRect.x + boardRect.width - 9, pcRect.y + pcRect.height / 3, { steps: 10 })
  await page.mouse.up()
  await externals.waitFor()
  await addPart('Telefone IP')
  await page.getByLabel('Ramal', { exact: true }).fill('0217')
  await page.getByLabel('Ramal', { exact: true }).press('Tab')
  const socket = (text) => page.locator('.target').filter({ hasText: text }).first()
  await socket('Switch 8 portas · 01').dragTo(socket('Telefone IP · LAN'))
  await page.locator('.wire').waitFor()
  await socket('Telefone IP · PC').dragTo(socket('Computador · LAN'))
  await waitSave()
  assert.equal(await page.locator('.wire').count(), 2)
  await addPart('Telefone fixo')
  await page.locator('.search input').fill('RJ11')
  await addPart('Tomada telefônica')
  await page.locator('.search input').fill('')
  await socket('Telefone fixo · Linha').dragTo(socket('Tomada telefônica · 01'))
  await waitSave()
  assert.equal(await page.locator('.wire').count(), 3)
  await page.reload()
  await externals.first().waitFor()
  await isolate()
  assert.equal(await externals.count(), 3)
  await click('Pesquisa global (⌘ K)')
  await page.locator('dialog input').fill('0217')
  await page.locator('dialog .item').filter({ hasText: 'Telefone IP' }).first().click()
  assert.equal(await page.getByLabel('Ramal', { exact: true }).inputValue(), '0217')
  await screen('telefonia')
  await click('Instalar no rack')
  await waitSave()
  assert.equal(await externals.count(), 2)
  await click('Colocar fora do rack')
  await waitSave()
  assert.equal(await page.locator('.wire').count(), 3)
  await click('Exportar')
  for (const format of ['SVG', 'Inventário completo (.xlsx)']) {
    const ready = page.waitForEvent('download')
    await click(format)
    const bytes = await (await import('node:fs/promises')).readFile(await (await ready).path())
    if (format === 'SVG') assert.match(bytes.toString(), /data-external=/)
    else {
      const xml = new TextDecoder().decode(unzipSync(bytes)['xl/worksheets/sheet1.xml'])
      assert.match(xml, /Fora do rack/)
      assert.match(xml, /0217/)
    }
  }
  await close()
  await page.locator('.breadcrumb').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Novo rack' }).click()
  await page.getByLabel('Nome do rack').fill('Teste físico')
  await page.getByLabel('Etiqueta do rack', { exact: true }).fill('Financeiro · 2º andar')
  await click('6U')
  await click('Criar rack')
  await waitSave()
  await page.locator('.breadcrumb').click()
  assert.equal(await page.locator('.rackRow').count(), 3)
  assert.equal(await cabinets.count(), 3)
  await screen('racks')
  await page.getByLabel('Buscar rack').fill('recepcao')
  assert.equal(await page.locator('.rackRow').count(), 1)
  await page.locator('.rackRow .item').click()
  await click('Pesquisa global (⌘ K)')
  await page.locator('dialog input').fill('2º andar')
  await page.locator('dialog .item').filter({ hasText: 'Financeiro · 2º andar' }).click()
  await page.locator('.rackPlate').getByText('Financeiro · 2º andar').waitFor()
  await isolate()
  const librarySwitch = page.locator('.part').filter({ hasText: 'Switch 8 portas' })
  const targetUnit = page.locator('#diagram [data-unit="6"]')
  await librarySwitch.dragTo(targetUnit)
  await page.locator('.hardware').first().waitFor()
  await page.getByText('Patch panel CAT6', { exact: true }).click()
  await waitSave()
  const devices = page.locator('#diagram .hardware')
  assert.equal(await devices.count(), 2)
  const a = page.locator('.target').nth(0),
    b = page.locator('.target').nth(8)
  await a.dragTo(b)
  await page.locator('#diagram .wire').waitFor()
  await page.getByLabel('Etiqueta', { exact: true }).fill('Financeiro 05')
  await page.getByLabel('Etiqueta', { exact: true }).press('Tab')
  await waitSave()
  await click('Topologia')
  await page.locator('#diagram .wire').waitFor()
  await click('Visão física')
  await click('Ocultar cabos')
  await a.click()
  await page.getByText('Trajeto documentado').waitFor()
  await click('Mostrar cabos')
  await click('Pesquisa global (⌘ K)')
  await page.locator('dialog input').fill('Financeiro 05')
  await page.locator('dialog .item').filter({ hasText: 'Financeiro 05' }).click()
  await page.getByText('Conexão Financeiro 05').waitFor()
  await screen('cable')
  // A curva deve aceitar um ponto manual e retornar ao traçado automático.
  const coord = await page
    .locator('.wire .hit')
    .first()
    .evaluate((path) => {
      const pt = path.getPointAtLength(path.getTotalLength() * 0.4).matrixTransform(path.getScreenCTM())
      return { x: pt.x, y: pt.y }
    })
  await page.mouse.move(coord.x, coord.y)
  await page.mouse.down()
  await page.mouse.move(coord.x + 25, coord.y + 44, { steps: 6 })
  await page.mouse.up()
  await page.locator('[data-bend]').waitFor()
  // Puxar um trecho anterior insere o ponto na posição correta da curva.
  const bends = page.locator('[data-bend]')
  const coords = () =>
    bends.evaluateAll((nodes) =>
      nodes.map((n) => {
        const r = n.getBoundingClientRect()
        return [r.x + r.width / 2, r.y + r.height / 2]
      }),
    )
  const draw = async (from, to) => {
    await page.mouse.move(...from)
    await page.mouse.down()
    await page.mouse.move(...to, { steps: 6 })
    await page.mouse.up()
    await waitSave()
  }
  const span = async (i) =>
    page
      .locator('.wire .hit')
      .nth(i)
      .evaluate((path) => {
        const p = path.getPointAtLength(path.getTotalLength() * 0.52).matrixTransform(path.getScreenCTM())
        return [p.x, p.y]
      })
  // Arrastar uma ponta ou o corpo até a porta troca apenas aquela ligação.
  const portXY = async (n) => {
    const r = await page.locator('.target').nth(n).boundingBox()
    return [r.x + r.width / 2, r.y + r.height / 2]
  }
  const linked = async () =>
    page.locator('.target.plug').evaluateAll((nodes) => nodes.map((el) => el.getAttribute('data-port')))
  const originalEnds = await linked()
  const oldPath = await coords()
  const oldId = await page.locator('.wire').getAttribute('data-link')
  const dest = await page.locator('.target').nth(1).getAttribute('data-port')
  assert.equal(originalEnds.length, 2)
  await page.mouse.move(...(await portXY(0)))
  await page.mouse.down()
  await page.mouse.move(...(await portXY(1)), { steps: 6 })
  await page.locator('.plugHint.ready').waitFor()
  await screen('troca-porta')
  await page.mouse.up()
  await waitSave()
  assert.deepEqual(await linked(), [dest, originalEnds[1]])
  assert.deepEqual(await coords(), oldPath)
  assert.equal(await page.locator('.wire').getAttribute('data-link'), oldId)
  assert.equal(await page.getByLabel('Etiqueta', { exact: true }).inputValue(), 'Financeiro 05')
  await click('Desfazer')
  await waitSave()
  assert.deepEqual(await linked(), originalEnds)
  await draw(await span(1), await portXY(9))
  const newEnds = await linked()
  assert.equal(newEnds[0], originalEnds[0])
  assert.equal(newEnds[1], await page.locator('.target').nth(9).getAttribute('data-port'))
  assert.deepEqual(await coords(), oldPath)
  await page.reload()
  await isolate()
  await page.locator('.target.plug').first().waitFor()
  assert.deepEqual(await linked(), newEnds)
  await draw(await portXY(9), await portXY(8))
  assert.deepEqual(await linked(), originalEnds)
  await draw(await portXY(0), await portXY(9))
  assert.deepEqual(await linked(), originalEnds)
  await page.mouse.move(...(await portXY(0)))
  await page.mouse.down()
  await page.mouse.move(...(await portXY(1)), { steps: 4 })
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.deepEqual(await linked(), originalEnds)
  await page.mouse.click(...(await span(0)))
  await bends.waitFor()
  const first = (await coords())[0]
  await draw(await span(0), [first[0] + 76, first[1] - 42])
  const before = await coords()
  assert.equal(before.length, 2)
  assert.deepEqual(before[1], first)
  await page.keyboard.down('Shift')
  await draw(before[1], [first[0] + 15, first[1] + 17])
  await page.keyboard.up('Shift')
  const after = await coords()
  assert.equal(after.length, 2)
  assert.ok(
    after.every(([x, y], i) => Math.abs(x - before[i][0] - 15) < 1 && Math.abs(y - before[i][1] - 17) < 1),
  )
  await draw(after[0], [first[0] + 125, first[1] + 22])
  assert.equal(await bends.count(), 2)
  await screen('curvas')
  await click('Topologia')
  assert.equal(await bends.count(), 0)
  await draw(await portXY(0), await portXY(1))
  assert.deepEqual(await linked(), [dest, originalEnds[1]])
  await click('Desfazer')
  await waitSave()
  assert.deepEqual(await linked(), originalEnds)
  const logicalMid = await span(0)
  await draw(logicalMid, [logicalMid[0] + 30, logicalMid[1] + 35])
  assert.equal(await bends.count(), 1)
  await click('Visão física')
  assert.equal(await bends.count(), 2)
  await bends.first().dblclick()
  assert.equal(await bends.count(), 1)
  await waitSave()
  await page.reload()
  await isolate()
  await page.locator('.wire .hit').first().waitFor()
  await page.mouse.click(...(await span(0)))
  await bends.waitFor()
  await click('Rota automática')
  assert.equal(await page.locator('[data-bend]').count(), 0)
  await waitSave()
  await click('Exportar')
  await page.getByText(/Etiqueta ·/).click()
  await page.locator('.sticker img').waitFor()
  await close()
  // Arrastar para fora pode ser cancelado, confirmado ou desfeito com as conexões.
  const body = await devices.first().boundingBox()
  const outside = (await page.locator('.board').boundingBox()).x + 6
  const dragOut = async () => {
    await page.mouse.move(body.x + 22, body.y + body.height / 2)
    await page.mouse.down()
    await page.mouse.move(outside, body.y + body.height / 2, { steps: 6 })
    await page.getByText('Solte para remover').waitFor()
  }
  await dragOut()
  await screen('retirada')
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.equal(await devices.count(), 2)
  for (const accept of [false, true]) {
    await dragOut()
    page.once('dialog', async (dialog) => {
      assert.match(dialog.message(), /desconectar 1 cabo/)
      await (accept ? dialog.accept() : dialog.dismiss())
    })
    await page.mouse.up()
    await waitSave()
    assert.equal(await devices.count(), accept ? 1 : 2)
    assert.equal(await page.locator('.wire').count(), accept ? 0 : 1)
  }
  await click('Desfazer')
  await waitSave()
  assert.equal(await devices.count(), 2)
  assert.equal(await page.locator('.wire').count(), 1)
  await page.locator('.search input').fill('Host KVM')
  await page.locator('.part').filter({ hasText: 'Host KVM' }).click()
  await click('Cadastrar VM')
  await page.getByLabel('Nome da VM').fill('Servidor financeiro')
  await click('Criar máquina virtual')
  await page.locator('.inspector h3').getByText('Servidor financeiro').waitFor()
  await waitSave()
  await screen('vm')
  await click('Visão física')
  await click('Frente')
  await page.locator('.target').nth(1).click()
  const label = page.getByLabel('Etiqueta da porta RJ45')
  await label.fill('Financeiro RJ02')
  await label.press('Tab')
  await waitSave()
  await click('Imprimir etiqueta da porta')
  await page
    .locator('.sticker')
    .getByText(/Financeiro RJ02/)
    .waitFor()
  await close()
  const pick = async (title, text) => {
    const input = page.getByRole('combobox', { name: title })
    const value = await input.locator('option').filter({ hasText: text }).first().getAttribute('value')
    await input.selectOption(value)
  }
  await screen('selectrack')
  await pick('Rack de destino', 'Rack principal')
  await pick('Equipamento de destino', 'Patch panel 01')
  await pick('Porta de destino', 'RJ45 · 02')
  await click('Conectar racks')
  await waitSave()
  await screen('interrack')
  await page.locator('.inspector .route').filter({ hasText: 'Rack principal' }).first().click()
  await page.locator('.breadcrumb').filter({ hasText: 'Rack principal' }).waitFor()
  await page.locator('.inspector .route').filter({ hasText: 'Financeiro RJ02' }).first().waitFor()
  await page.reload()
  await click('Pesquisa global (⌘ K)')
  await page.locator('dialog input').fill('Financeiro RJ02')
  await page.locator('dialog .item').filter({ hasText: 'Financeiro RJ02' }).first().click()
  await label.waitFor()
  assert.equal(await label.inputValue(), 'Financeiro RJ02')
  // Um segundo ambiente fica separado, inclusive na exportação e após a recarga.
  await click('Novo rack')
  await page.getByLabel('Nome do rack').fill('Rack A')
  await click('Novo ambiente')
  for (const [field, value] of Object.entries({
    company: 'Lab',
    unit: 'Matriz',
    sector: 'TI',
    room: 'Garagem',
  }))
    await page.locator('dialog input[list=' + field + ']').fill(value)
  await click('Salvar ambiente')
  await click('Criar rack')
  await waitSave()
  assert.equal(await cabinets.count(), 1)
  await page.locator('.breadcrumb').click()
  await click('Ambientes')
  await click('Adicionar rack em Garagem')
  await page.getByLabel('Nome do rack').fill('Rack B')
  await click('Criar rack')
  await waitSave()
  await page.reload()
  await page.locator('.rackHeading').first().waitFor()
  assert.equal(await cabinets.count(), 2)
  assert.equal(await cabinets.filter({ hasText: 'Garagem' }).count(), 2)
  await click('Exportar')
  const svgReady = page.waitForEvent('download')
  await click('SVG')
  const svg = await (await import('node:fs/promises')).readFile(await (await svgReady).path(), 'utf8')
  assert.match(svg, /Rack A/)
  assert.match(svg, /Rack B/)
  assert.doesNotMatch(svg, /Rack principal/)
  await close()
  await click('Administração')
  await page.locator('.identity').first().waitFor()
  for (const [login, role] of [
    ['suporte', 'editor'],
    ['consulta', 'leitor'],
  ]) {
    await click('Novo usuário')
    await page.locator('[name=login]').fill(login)
    await page.locator('[name=role]').selectOption(role)
    await page.locator('[name=password]').fill(password)
    await page.locator('[name=repeat]').fill(password)
    await click('Criar usuário')
    await button('Editar ' + login).waitFor()
  }
  await click('Bloquear consulta')
  await click('Bloquear usuário')
  await button('Reativar consulta').waitFor()
  await page.reload()
  await button('Reativar consulta').waitFor()
  await screen('admin')
  await page.setViewportSize({ width: 390, height: 844 })
  await screen('admin390')
  await page.setViewportSize({ width: 1440, height: 900 })
  await click('Reativar consulta')
  await click('Reativar usuário')
  await button('Bloquear consulta').waitFor()
  await click('Editar suporte')
  await page.locator('[name=login]').fill('tecnico')
  await click('Salvar alterações')
  await click('Redefinir senha de tecnico')
  const nextPassword = randomUUID()
  await page.locator('[name=password]').fill(nextPassword)
  await page.locator('[name=repeat]').fill(nextPassword)
  await click('Redefinir senha')
  await page.locator('dialog').waitFor({ state: 'hidden' })
  await click('Sair')
  await page.locator('[name=name]').fill('tecnico')
  await page.locator('[name=password]').fill(nextPassword)
  await click('Entrar')
  await page.getByText('Acesso restrito').waitFor()
  await click('Voltar ao editor')
  await page.locator('#diagram').waitFor()
  assert.equal(await button('Administração').count(), 0)
  await click('Minha conta')
  await page.locator('[name=current]').fill(nextPassword)
  await page.locator('[name=login]').fill('novo.login')
  await click('Salvar credenciais')
  await page.getByText('Credenciais atualizadas').waitFor()
  assert.deepEqual(errors, [])
  console.log('Fluxo concluído')
} finally {
  await browser?.close()
  server.kill()
  rmSync(dir, { recursive: true })
}
