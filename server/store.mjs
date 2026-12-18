import { DatabaseSync } from 'node:sqlite'
import postgres from 'postgres'
import { sample, validate, upgradeProject } from '../src/model.ts'
import { mkdirSync } from 'node:fs'
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto'
import { promisify } from 'node:util'
const derive = promisify(scrypt)
export const secret = () => randomBytes(32).toString('hex')
export const digest = (t) => createHash('sha256').update(t).digest('hex')
async function hash(password) {
  const salt = secret()
  return salt + ':' + (await derive(password, salt, 64)).toString('hex')
}
export async function compare(password, encoded) {
  const [salt, expected] = encoded.split(':')
  return timingSafeEqual(Buffer.from(expected, 'hex'), await derive(password, salt, 64))
}
export async function openStore(dir, password) {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const pg = process.env.DATABASE_URL
    ? postgres(process.env.DATABASE_URL, { max: 4, onnotice: () => {} })
    : null
  const db = pg ? null : new DatabaseSync(dir + '/rackline.sqlite')
  // Um único formato de parâmetros e de retorno para SQLite e PostgreSQL.
  const query = async (sql, ...values) => {
    let n = 0
    if (pg)
      return await pg.unsafe(
        sql.replace(/\?/g, () => '$' + ++n),
        values,
      )
    return db.prepare(sql).all(...values)
  }
  await query(
    'CREATE TABLE IF NOT EXISTS accounts (name TEXT PRIMARY KEY, role TEXT NOT NULL, password TEXT NOT NULL)',
  )
  await query(
    'CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, username TEXT REFERENCES accounts(name) ON DELETE CASCADE, expires BIGINT NOT NULL)',
  )
  await query(
    'CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY, revision INTEGER NOT NULL, body TEXT NOT NULL, history TEXT NOT NULL)',
  )
  // A coluna name permanece como chave interna para preservar sessões e referências antigas.
  const columns = await query(
    pg
      ? "SELECT column_name AS name FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='accounts'"
      : 'PRAGMA table_info(accounts)',
  )
  for (const [field, type] of [
    ['login', 'TEXT'],
    ['blocked', 'INTEGER NOT NULL DEFAULT 0'],
    ['last_login', 'BIGINT'],
    ['session_version', 'INTEGER NOT NULL DEFAULT 0'],
  ]) {
    if (!columns.some((c) => c.name === field))
      await query('ALTER TABLE accounts ADD COLUMN ' + field + ' ' + type)
  }
  const sessionColumns = await query(
    pg
      ? "SELECT column_name AS name FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='sessions'"
      : 'PRAGMA table_info(sessions)',
  )
  if (!sessionColumns.some((c) => c.name === 'version'))
    await query('ALTER TABLE sessions ADD COLUMN version INTEGER NOT NULL DEFAULT 0')
  await query('UPDATE accounts SET login=name WHERE login IS NULL')
  await query('CREATE UNIQUE INDEX IF NOT EXISTS account_login ON accounts(login)')
  if (!(await query('SELECT 1 FROM accounts LIMIT 1')).length) {
    if (!password || password.length < 12 || password.length > 160)
      throw Error('Defina ADMIN_PASSWORD com 12 a 160 caracteres')
    await query(
      'INSERT INTO accounts (name,login,role,password) VALUES (?,?,?,?) ON CONFLICT DO NOTHING',
      'admin',
      'admin',
      'admin',
      await hash(password),
    )
  }
  if (!(await query('SELECT id FROM workspace')).length)
    await query(
      'INSERT INTO workspace VALUES (1,0,?,?) ON CONFLICT DO NOTHING',
      JSON.stringify(validate(sample())),
      '[]',
    )
  return {
    query,
    hash,
    async read() {
      const row = (await query('SELECT * FROM workspace WHERE id=1'))[0]
      return {
        revision: row.revision,
        state: upgradeProject(JSON.parse(row.body)),
        history: JSON.parse(row.history),
      }
    },
    async commit(state, rev, actor, action) {
      const row = (await query('SELECT history FROM workspace WHERE id=1 AND revision=?', rev))[0]
      if (!row) return null
      const history = [{ actor, action, at: Date.now(), rev: rev + 1 }, ...JSON.parse(row.history)].slice(
        0,
        1000,
      )
      // A revisão impede que uma aba sobrescreva silenciosamente outra.
      const saved = await query(
        'UPDATE workspace SET revision=revision+1,body=?,history=? WHERE id=1 AND revision=? RETURNING revision',
        JSON.stringify(state),
        JSON.stringify(history),
        rev,
      )
      return saved.length ? { history, revision: rev + 1 } : null
    },
  }
}
