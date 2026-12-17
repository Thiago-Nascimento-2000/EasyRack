import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { openStore, digest, secret, compare } from './store.mjs'
import { validate } from '../src/model.ts'
import { z } from 'zod'
const host = process.env.HOST || '127.0.0.1',
  port = Number(process.env.PORT || 4173)
const store = await openStore(process.env.DATA_DIR || 'data', process.env.ADMIN_PASSWORD)
const { query } = store
const attempts = new Map()
// O proxy pode compartilhar um endereço entre usuários. Limite cada combinação separadamente.
let concurrentChecks = 0
function limited(key) {
  const now = Date.now()
  if (attempts.size > 4096) for (const [id, item] of attempts) if (item.until <= now) attempts.delete(id)
  if (attempts.size > 4096 && !attempts.has(key)) return true
  if (!attempts.has(key) || attempts.get(key).until <= now) attempts.set(key, { until: now + 60000, n: 0 })
  return ++attempts.get(key).n > 15
}
const credentials = z.object({
  name: z.string().regex(/^[\w.@-]{2,50}$/),
  password: z.string().min(12).max(160),
})
const profile = z.enum(['editor', 'leitor', 'admin'])
const username = credentials.shape.name
const invalidLogin = 'Usuário ou senha inválidos'
const substitute = await store.hash(secret())
async function listUsers() {
  const users = await query(
    'SELECT name AS id,login AS name,role,blocked,last_login FROM accounts ORDER BY lower(login)',
  )
  return users.map((u) => ({
    id: digest(u.id),
    name: u.name,
    role: u.role,
    blocked: !!u.blocked,
    lastLogin: u.last_login ? Number(u.last_login) : null,
  }))
}
const types = {
  'app.js': 'text/javascript',
  'app.css': 'text/css',
  'index.html': 'text/html',
  'mark.svg': 'image/svg+xml',
  'inter.woff2': 'font/woff2',
  'lucide-license.txt': 'text/plain',
  'inter-license.txt': 'text/plain',
}
async function controller(req, res) {
  const url = new URL(req.url, 'http://localhost'),
    route = url.pathname,
    method = req.method
  const reply = (code, value) => {
    res.writeHead(code, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(value))
  }
  const fail = (code, error) => reply(code, { error })
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
  )
  res.setHeader('X-Content-Type-Options', 'nosniff')
  if (method === 'GET') {
    const file = ['/', '/admin', '/admin/', '/login'].includes(route) ? 'index.html' : route.slice(1)
    if (Object.hasOwn(types, file)) {
      const bytes = readFileSync(new URL('../public/' + file, import.meta.url))
      res.writeHead(200, { 'Content-Type': types[file] })
      return res.end(bytes)
    }
    if (route === '/health') return reply(200, { ok: !!(await query('SELECT 1')) })
  }
  const readBody = async () => {
    const limit = route === '/api/project' ? 8000000 : 8192
    let size = 0
    const buf = []
    for await (const chunk of req) {
      size += chunk.length
      if (size > limit) return fail(413, 'Tamanho acima do limite permitido')
      buf.push(chunk)
    }
    return JSON.parse(Buffer.concat(buf).toString())
  }
  if (method !== 'GET') {
    if (
      req.headers['content-type'] !== 'application/json' ||
      req.headers['sec-fetch-site'] === 'cross-site' ||
      (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host)
    )
      return fail(403, 'Origem inválida')
  }
  const cookie = (req.headers.cookie || '').match(/(?:^|; *)rackline=([a-f0-9]+)/)?.[1] || ''
  const session = digest(cookie)
  const issue = (token, age) =>
    res.setHeader(
      'Set-Cookie',
      'rackline=' +
        token +
        '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' +
        age +
        (process.env.SECURE_COOKIE === 'true' ? '; Secure' : ''),
    )
  if (method === 'POST' && route === '/api/login') {
    const body = await readBody()
    if (res.writableEnded) return
    const parsed = credentials.safeParse(body)
    if (!parsed.success) return fail(401, invalidLogin)
    const { name, password } = parsed.data
    const time = Date.now(),
      key = req.socket.remoteAddress + ':' + name
    if (limited(key) || concurrentChecks >= 4) return fail(429, 'Aguarde um minuto para tentar novamente')
    let user
    concurrentChecks++
    try {
      user = (await query('SELECT * FROM accounts WHERE login=?', name))[0]
      const matches = await compare(password, user?.password ?? substitute)
      if (!matches || !user || user.blocked) return fail(401, invalidLogin)
    } finally {
      concurrentChecks--
    }
    attempts.delete(key)
    const token = secret()
    await query('DELETE FROM sessions WHERE expires<? OR token=?', time, session)
    const issued = await query(
      'INSERT INTO sessions (token,username,expires,version) SELECT ?,name,?,session_version FROM accounts WHERE name=? AND login=? AND password=? AND blocked=0 RETURNING username',
      digest(token),
      time + 43200000,
      user.name,
      name,
      user.password,
    )
    if (!issued.length) return fail(401, invalidLogin)
    await query('UPDATE accounts SET last_login=? WHERE name=?', time, user.name)
    issue(token, 43200)
    return reply(200, { ok: true })
  }
  const currentSession = async () =>
    (
      await query(
        'SELECT login AS name,role,accounts.name AS uid,session_version FROM accounts JOIN sessions ON accounts.name=sessions.username AND sessions.version=accounts.session_version WHERE token=? AND expires>? AND blocked=0',
        session,
        Date.now(),
      )
    )[0]
  const user = await currentSession()
  if (!user) return fail(401, 'Entre para continuar')
  if (method === 'PUT' && route === '/api/project' && !['admin', 'editor'].includes(user.role))
    return fail(403, 'Acesso de leitura')
  const body = method === 'GET' ? {} : await readBody()
  if (res.writableEnded) return
  // Durante o envio de um documento a conta pode ter sido bloqueada ou rebaixada.
  if (method !== 'GET' && (await currentSession())?.session_version !== user.session_version)
    return fail(401, 'A sessão mudou. Entre novamente.')
  if (method === 'POST' && route === '/api/logout') {
    await query('DELETE FROM sessions WHERE token=?', session)
    issue('', 0)
    return reply(200, { ok: true })
  }
  if (method === 'GET' && route === '/api/project')
    return reply(200, {
      actorId: digest(user.uid),
      user: { name: user.name, role: user.role },
      ...(await store.read()),
    })
  if (method === 'PUT' && route === '/api/project') {
    if (body?.actorId !== digest(user.uid)) return fail(409, 'A conta ativa mudou. Recarregue a página.')
    const { state, revision, action } = z
      .object({ revision: z.int().nonnegative(), action: z.string().max(500), state: z.unknown() })
      .parse(body)
    let clean
    try {
      clean = validate(state)
    } catch (e) {
      return fail(422, e instanceof z.ZodError ? 'Dados incompletos ou fora dos limites' : e.message)
    }
    const result = await store.commit(clean, revision, user.name, action)
    return result
      ? reply(200, result)
      : fail(409, 'Há alterações de outra sessão. Exporte uma cópia antes de recarregar.')
  }
  if (route === '/api/users' && user.role === 'admin') {
    if (method === 'GET') return reply(200, await listUsers())
    if (method === 'POST') {
      const { name, role, password } = credentials.extend({ role: profile }).parse(body)
      const added = await query(
        'INSERT INTO accounts (name,login,role,password) VALUES (?,?,?,?) ON CONFLICT(login) DO NOTHING RETURNING name',
        secret(),
        name,
        role,
        await store.hash(password),
      )
      if (!added.length) return fail(409, 'Esse usuário já existe')
    } else if (method === 'PATCH' || method === 'DELETE') {
      const name = username.parse(body?.name)
      const target = (await query('SELECT name,session_version FROM accounts WHERE login=?', name))[0]
      if (!target || digest(target.name) !== body.id) return fail(409, 'A conta mudou. Atualize a lista.')
      if (target.name === user.uid) return fail(403, 'Use Minha conta para alterar suas credenciais')
      // Apenas ações explícitas podem modificar senhas ou o estado de acesso.
      const selected = [target.name, target.session_version]
      if (method === 'DELETE') {
        const removed = await query(
          'DELETE FROM accounts WHERE name=? AND session_version=? RETURNING name',
          ...selected,
        )
        if (!removed.length) return fail(409, 'A conta mudou. Atualize a lista.')
      } else {
        const update = z
          .discriminatedUnion('action', [
            z.object({ action: z.literal('edit'), role: profile, login: username }),
            z.object({ action: z.literal('block'), blocked: z.boolean() }),
            z.object({ action: z.literal('reset'), password: credentials.shape.password }),
          ])
          .parse(body)
        // A mesma gravação invalida todas as sessões anteriores, mesmo se a limpeza falhar.
        const condition =
          ',session_version=session_version+1 WHERE name=? AND session_version=? RETURNING session_version'
        const changed =
          update.action === 'edit'
            ? await query(
                'UPDATE accounts SET login=?,role=?' + condition,
                update.login,
                update.role,
                ...selected,
              )
            : update.action === 'block'
              ? await query('UPDATE accounts SET blocked=?' + condition, Number(update.blocked), ...selected)
              : await query(
                  'UPDATE accounts SET password=?' + condition,
                  await store.hash(update.password),
                  ...selected,
                )
        if (!changed.length) return fail(409, 'A conta mudou. Atualize a lista.')
      }
    } else return fail(405, 'Método indisponível')
    return reply(200, await listUsers())
  }
  if (route === '/api/password' && method === 'POST') {
    if (limited('password:' + user.uid)) return fail(429, 'Aguarde um minuto para tentar novamente')
    const { current, password, login } = z
      .object({
        current: z.string().max(160),
        login: username,
        password: credentials.shape.password.optional(),
      })
      .parse(body)
    const account = (await query('SELECT password FROM accounts WHERE name=?', user.uid))[0]
    if (!account || !(await compare(current, account.password))) return fail(400, 'Senha atual incorreta')
    if (!password && login === user.name) return fail(400, 'Informe o novo usuário ou uma nova senha')
    const updated = await query(
      'UPDATE accounts SET login=?,password=?,session_version=session_version+1 WHERE name=? AND password=? AND session_version=? RETURNING session_version',
      login,
      password ? await store.hash(password) : account.password,
      user.uid,
      account.password,
      user.session_version,
    )
    if (!updated.length) return fail(409, 'As credenciais mudaram. Entre novamente.')
    await query(
      'UPDATE sessions SET version=? WHERE username=? AND token=? AND version=?',
      updated[0].session_version,
      user.uid,
      session,
      user.session_version,
    )
    return reply(200, { ok: true })
  }
  fail(403, 'Acesso negado')
}
createServer((req, res) =>
  controller(req, res).catch((err) => {
    if (err.code === '23505' || err.errcode === 2067) {
      res.writeHead(409, { 'Content-Type': 'application/json' })
      return res.end(JSON.stringify({ error: 'Esse usuário já existe' }))
    }
    const bad = err instanceof z.ZodError || err instanceof SyntaxError
    if (!bad) console.error('Falha no processamento', err.code || err.name)
    if (!res.headersSent) res.writeHead(bad ? 400 : 500, { 'Content-Type': 'application/json' })
    res.end(
      JSON.stringify({
        error: bad ? 'Verifique os campos e a senha de 12 a 160 caracteres' : 'Falha no servidor',
      }),
    )
  }),
).listen(port, host, () => console.log('EasyRack em http://' + host + ':' + port))
