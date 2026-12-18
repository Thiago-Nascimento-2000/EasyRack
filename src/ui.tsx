import React, { useEffect, useRef, useState } from 'react'
import icons from './icons.json'
import { validate, type State } from './model.ts'
export type User = { name: string; role: 'leitor' | 'editor' | 'admin' }
type Project = {
  actorId: string
  state: State
  revision: number
  user: User
  history: { actor: string; at: number; action: string; rev: number }[]
}
export async function api(path: string, body?: unknown, method = body ? 'POST' : 'GET') {
  const r = await fetch('/api/' + path, {
    method,
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  })
  const data = await r.json()
  if (!r.ok) throw Error(data.error)
  return data
}
export function Icon({ name, size = 17 }: { name: string; size?: number }) {
  const nodes = icons[name as keyof typeof icons] as [string, Record<string, string>][]
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {nodes?.map(([tag, props], key) => React.createElement(tag, { key, ...props }))}
    </svg>
  )
}
export function Button({
  icon,
  text,
  label,
  active,
  children,
  primary = false,
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: string
  text?: string
  label?: string
  active?: boolean
  primary?: boolean
}) {
  return (
    <button
      type="button"
      className={
        className +
        (active ? ' active' : '') +
        (primary ? ' primary' : '') +
        (!text && !children ? ' icon' : '')
      }
      aria-label={label || text}
      title={label || text}
      {...props}
    >
      {icon && <Icon name={icon} />}
      {text}
      {children}
    </button>
  )
}
export const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e))
export function Modal({
  name,
  children,
  close,
  wide = false,
}: {
  name: string
  children: React.ReactNode
  close: () => void
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      className={wide ? 'wide' : ''}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="sheet">
        <header>
          <h2>{name}</h2>
          <Button icon="X" label="Fechar" onClick={close} />
        </header>
        <div className="inner">{children}</div>
      </div>
    </dialog>
  )
}
export function Field({
  label,
  value,
  onSave,
  options,
  type = 'text',
  min,
  max,
  disabled = false,
}: {
  label: string
  value?: string | number
  onSave: (v: string) => void
  options?: (string | [string, string])[]
  type?: string
  min?: number
  max?: number
  disabled?: boolean
}) {
  const [v, set] = useState(String(value ?? ''))
  useEffect(() => set(String(value ?? '')), [value])
  const commit = () => {
    if (v !== String(value ?? '')) {
      onSave(v)
      set(String(value ?? ''))
    }
  }
  return (
    <label>
      {label}
      {options ? (
        <select disabled={disabled} value={String(value ?? '')} onChange={(e) => onSave(e.target.value)}>
          {options.map((o) => {
            const [id, name] = typeof o === 'string' ? [o, o] : o
            return (
              <option key={id} value={id}>
                {name}
              </option>
            )
          })}
        </select>
      ) : type === 'textarea' ? (
        <textarea disabled={disabled} value={v} onChange={(e) => set(e.target.value)} onBlur={commit} />
      ) : (
        <input
          value={v}
          disabled={disabled}
          type={type}
          min={min}
          max={max}
          maxLength={500}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
          onChange={(e) => {
            set(e.target.value)
            if (type === 'color') onSave(e.target.value)
          }}
        />
      )}
    </label>
  )
}
export function Brand() {
  return (
    <strong className="brand">
      <img src="/mark.svg" width="30" height="30" alt="" />
      EasyRack
    </strong>
  )
}
export function Start({ children }: { children: (p: Project) => React.ReactNode }) {
  const admin = location.pathname.startsWith('/admin')
  const [visible, toggle] = useState(false),
    [busy, lock] = useState(false)
  const [p, set] = useState<Project>(),
    [error, msg] = useState(''),
    [ready, show] = useState(false)
  async function open() {
    try {
      set(await api('project'))
    } catch (e) {
      if (errMsg(e) !== 'Entre para continuar') msg(errMsg(e))
      show(true)
    }
  }
  useEffect(() => {
    open()
  }, [])
  useEffect(() => {
    if (!sessionStorage.accountNotice) return
    const timer = setTimeout(() => {
      delete sessionStorage.accountNotice
      toggle((v) => !v)
    }, 3000)
    return () => clearTimeout(timer)
  }, [])
  if (p)
    return (
      <>
        {children(p)}
        {sessionStorage.accountNotice && (
          <div className="toast" role="status">
            Credenciais atualizadas
          </div>
        )}
      </>
    )
  return (
    <div className="login">
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          try {
            lock(true)
            msg('')
            await api('login', Object.fromEntries(new FormData(e.currentTarget)))
            await open()
          } catch (err) {
            msg(errMsg(err))
          } finally {
            lock(false)
          }
        }}
      >
        <Brand />
        {ready && (
          <>
            <div>
              <h1>{admin ? 'Painel administrativo' : 'Entrar no EasyRack'}</h1>
              <p>{admin ? 'Use uma conta de administrador.' : 'Acesse seus racks e diagramas de rede.'}</p>
            </div>
            <label>
              Usuário
              <input
                required
                name="name"
                autoComplete="username"
                autoCapitalize="none"
                placeholder="Seu usuário"
                autoFocus
              />
            </label>
            <div className="pass">
              <label htmlFor="loginPass">Senha</label>
              <input
                id="loginPass"
                required
                type={visible ? 'text' : 'password'}
                name="password"
                autoComplete="current-password"
                placeholder="Sua senha"
              />
              <Button
                icon={visible ? 'EyeOff' : 'Eye'}
                label={visible ? 'Ocultar senha' : 'Mostrar senha'}
                onClick={() => toggle(!visible)}
              />
            </div>
            {error && (
              <small role="alert" className="danger">
                {error}
              </small>
            )}
            <Button
              primary
              type="submit"
              text={busy ? 'Entrando…' : 'Entrar'}
              icon="ArrowRight"
              disabled={busy}
            />
            <a href={admin ? '/' : '/admin'}>
              <Icon name={admin ? 'ArrowLeft' : 'ShieldCheck'} size={16} />
              {admin ? 'Voltar ao editor' : 'Painel administrativo'}
            </a>
          </>
        )}
      </form>
    </div>
  )
}
export type Change = (action: string, mutate: (s: State) => void) => boolean
export function useProject(p: Project, notify: (m: string) => void) {
  const [s, set] = useState(p.state),
    [history, events] = useState(p.history),
    [status, indicate] = useState('Salvo')
  const [unsaved, warn] = useState(''),
    [tick, bump] = useState(0)
  const ref = useRef({
    s: p.state,
    past: [] as State[],
    future: [] as State[],
    rev: p.revision,
    queue: [] as { state: State; action: string }[],
    running: false,
  })
  const t = ref.current
  const writable = p.user.role !== 'leitor'
  async function flush() {
    if (t.running) return
    t.running = true
    warn('')
    while (t.queue.length) {
      indicate('Salvando…')
      try {
        const result = await api('project', { ...t.queue[0], revision: t.rev, actorId: p.actorId }, 'PUT')
        t.rev = result.revision
        events(result.history)
        t.queue.shift()
      } catch (e) {
        warn(errMsg(e))
        indicate('Não salvo')
        break
      }
    }
    t.running = false
    if (!t.queue.length) indicate('Salvo')
  }
  useEffect(() => {
    const block = (e: BeforeUnloadEvent) => {
      if (t.queue.length) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('beforeunload', block)
    return () => window.removeEventListener('beforeunload', block)
  }, [])
  function apply(state: State, action: string) {
    t.s = state
    set(state)
    t.queue.push({ state, action: action.slice(0, 500) })
    bump((n) => n + 1)
    flush()
  }
  const change: Change = (action, mutate) => {
    if (!writable) {
      notify('Seu acesso é somente leitura')
      return false
    }
    try {
      const next = structuredClone(t.s)
      mutate(next)
      validate(next)
      t.past.push(t.s)
      if (t.past.length > 60) t.past.shift()
      t.future = []
      apply(next, action)
      return true
    } catch (e) {
      notify(errMsg(e).startsWith('[') ? 'Valor inválido. Confira os campos.' : errMsg(e))
      return false
    }
  }
  function undo(redo = false) {
    const item = (redo ? t.future : t.past).pop()
    if (!item || !writable) return
    ;(redo ? t.past : t.future).push(t.s)
    apply(item, redo ? 'Refazer' : 'Desfazer')
  }
  return {
    s,
    change,
    status,
    history,
    undo,
    unsaved,
    flush,
    writable,
    tick,
    canUndo: !!t.past.length,
    canRedo: !!t.future.length,
  }
}
export type ProjectData = Project

export type Ask = (title: string, description: string, action: string) => Promise<boolean>
type Confirmation = {
  title: string
  description: string
  action: string
  resolve: (accepted: boolean) => void
}
export function useConfirmation() {
  const [request, setRequest] = useState<Confirmation>()
  const dialog = useRef<HTMLDialogElement>(null)
  const ask: Ask = (title, description, action) =>
    new Promise((resolve) => setRequest({ title, description, action, resolve }))
  useEffect(() => {
    if (request) dialog.current?.showModal()
  }, [request])
  function finish(accepted: boolean) {
    dialog.current?.close()
    setRequest(undefined)
    request?.resolve(accepted)
  }
  const confirmation = request && (
    <dialog
      className="confirmation"
      ref={dialog}
      role="alertdialog"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-body"
      onCancel={(e) => {
        e.preventDefault()
        finish(false)
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) finish(false)
      }}
    >
      <div>
        <h2 id="confirm-title">{request.title}</h2>
        <p id="confirm-body">{request.description}</p>
        <footer>
          <Button text="Cancelar" onClick={() => finish(false)} />
          <Button className="confirmAction" text={request.action} onClick={() => finish(true)} />
        </footer>
      </div>
    </dialog>
  )
  return { ask, confirmation }
}
