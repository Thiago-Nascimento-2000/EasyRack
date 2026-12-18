import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { once } from 'node:events'
test('Sessão, perfis, revisão concorrente, validação e persistência', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'rackline-api-')),
    password = randomUUID(),
    port = String(19000 + Math.floor(Math.random() * 10000))
  let server
  async function start() {
    server = spawn(process.execPath, ['server/app.mjs'], {
      env: {
        ...process.env,
        PORT: port,
        HOST: '127.0.0.1',
        DATA_DIR: dir,
        ADMIN_PASSWORD: password,
        DATABASE_URL: '',
      },
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    await Promise.race([
      once(server.stdout, 'data'),
      once(server, 'exit').then(() => {
        throw Error('Servidor indisponível')
      }),
    ])
  }
  async function stop() {
    if (server?.exitCode === null && server?.signalCode === null) {
      const done = once(server, 'exit')
      server.kill()
      await done
    }
  }
  t.after(async () => {
    await stop()
    rmSync(dir, { recursive: true })
  })
  await start()
  const send = async (route, method = 'GET', body, cookie = '', extra = {}) =>
    fetch('http://127.0.0.1:' + port + '/api/' + route, {
      method,
      headers: { 'content-type': 'application/json', cookie, ...extra },
      body: JSON.stringify(body),
    })
  const login = async (name) =>
    (await send('login', 'POST', { name, password })).headers.get('set-cookie').split(';')[0]
  assert.equal((await send('project')).status, 401)
  assert.equal((await send('login', 'POST', { name: 'admin', password: randomUUID() })).status, 401)
  const admin = await login('admin')
  const read = async (cookie) => (await send('project', 'GET', undefined, cookie)).json()
  const payload = { ...(await read(admin)), action: 'Atualizar sala' }
  payload.state.places[0].room = 'CPD 2'
  payload.state.racks.push({
    id: 'rack2',
    name: 'Rack B',
    place: 'sede',
    units: 24,
    topology: { x: -290, y: 655 },
    physical: { x: 485, y: -195 },
  })
  for (const role of ['leitor', 'editor'])
    assert.equal((await send('users', 'POST', { name: role, role, password }, admin)).status, 200)
  const viewer = await login('leitor'),
    editor = await login('editor')
  assert.equal((await send('project', 'PUT', payload, viewer)).status, 403)
  assert.equal((await send('users', 'GET', undefined, editor)).status, 403)
  assert.equal(
    (await send('project', 'PUT', payload, editor, { origin: 'https://outro.invalid' })).status,
    403,
  )
  assert.equal(
    (
      await send(
        'project',
        'PUT',
        { ...payload, state: { ...payload.state, racks: [] }, actorId: (await read(editor)).actorId },
        editor,
      )
    ).status,
    422,
  )
  const editPayload = { ...payload, actorId: (await read(editor)).actorId }
  assert.equal((await send('project', 'PUT', payload, editor)).status, 409)
  const responses = await Promise.all(
    [editor, admin].map((c) => send('project', 'PUT', c === editor ? editPayload : payload, c)),
  )
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409])
  await stop()
  await start()
  const current = await read(viewer)
  assert.equal(current.state.places[0].room, 'CPD 2')
  assert.deepEqual(current.state.racks[1].topology, { x: -290, y: 655 })
  assert.deepEqual(current.state.racks[1].physical, { x: 485, y: -195 })
  assert.equal(current.history.length, 1)
  const users = await (await send('users', 'GET', undefined, admin)).json()
  const ids = Object.fromEntries(users.map((u) => [u.name, u.id]))
  const patch = (body) => send('users', 'PATCH', { id: ids[body.name], ...body }, admin)
  assert.equal((await patch({ name: 'editor', id: ids.leitor, action: 'block', blocked: true })).status, 409)
  assert.equal((await patch({ name: 'admin', action: 'block', blocked: true })).status, 403)
  assert.equal((await send('users', 'DELETE', { name: 'admin', id: ids.admin }, admin)).status, 403)
  assert.equal((await send('users', 'POST', { name: 'editor', password, role: 'admin' }, admin)).status, 409)
  assert.equal((await patch({ name: 'editor', action: 'block', blocked: true })).status, 200)
  assert.equal((await send('login', 'POST', { name: 'editor', password })).status, 401)
  assert.equal((await patch({ name: 'editor', action: 'block', blocked: false })).status, 200)
  assert.equal((await send('project', 'GET', undefined, editor)).status, 401)
  const logged = await login('editor')
  assert.equal((await patch({ name: 'editor', action: 'reset', password: randomUUID() })).status, 200)
  assert.equal((await send('project', 'GET', undefined, logged)).status, 401)
  assert.equal((await send('login', 'POST', { name: 'editor', password })).status, 401)
  assert.equal((await send('password', 'POST', { login: 'nova', current: randomUUID() }, viewer)).status, 400)
  assert.equal((await send('password', 'POST', { login: 'admin', current: password }, viewer)).status, 409)
  const otherSession = await login('leitor')
  assert.equal(
    (await send('password', 'POST', { login: 'leitor', current: password, password: randomUUID() }, viewer))
      .status,
    200,
  )
  assert.equal((await send('project', 'GET', undefined, otherSession)).status, 401)
  assert.equal((await send('project', 'GET', undefined, viewer)).status, 200)
  const entries = await (await send('users', 'GET', undefined, admin)).json()
  assert.ok(entries.every((u) => Object.keys(u).sort().join(',') === 'blocked,id,lastLogin,name,role'))
  await send('users', 'DELETE', { name: 'leitor', id: ids.leitor }, admin)
  assert.equal((await send('project', 'GET', undefined, viewer)).status, 401)
  // Uma conta nova com o mesmo login não herda ações pendentes da conta excluída.
  assert.equal((await send('users', 'POST', { name: 'leitor', role: 'leitor', password }, admin)).status, 200)
  assert.equal((await patch({ name: 'leitor', action: 'edit', login: 'leitor', role: 'editor' })).status, 409)
  assert.equal((await read(await login('leitor'))).user.role, 'leitor')
  await send('logout', 'POST', {}, admin)
  assert.equal((await send('project', 'GET', undefined, admin)).status, 401)
})
