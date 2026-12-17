import { useState, useEffect } from 'react'
import { api, Brand, Button as B, Icon, Modal, errMsg, type User } from './ui'

const roles = { admin: 'Administrador', editor: 'Editor', leitor: 'Leitor' }
type Row = User & { id: string; blocked: boolean; lastLogin: number | null }
type Action = 'new' | 'edit' | 'reset' | 'block' | 'delete' | 'own'
type Selection = { action: Action; account?: Row }
const titles = {
  new: 'Novo usuário',
  edit: 'Editar usuário',
  reset: 'Redefinir senha',
  block: 'Bloquear usuário',
  delete: 'Excluir usuário',
  own: 'Minha conta',
}

export function Password({
  name,
  label,
  optional = false,
}: {
  name: string
  label: string
  optional?: boolean
}) {
  const [visible, set] = useState(false)
  const current = name === 'current'
  return (
    <div className="pass">
      <label htmlFor={'pass-' + name}>{label}</label>
      <input
        id={'pass-' + name}
        type={visible ? 'text' : 'password'}
        required={!optional}
        name={name}
        minLength={current ? 1 : 12}
        maxLength={160}
        autoComplete={current ? 'current-password' : 'new-password'}
        placeholder={
          current
            ? 'Digite sua senha'
            : name === 'repeat'
              ? 'Digite a senha novamente'
              : 'Mínimo de 12 caracteres'
        }
      />
      <B
        icon={visible ? 'EyeOff' : 'Eye'}
        label={(visible ? 'Ocultar ' : 'Mostrar ') + label.toLowerCase()}
        onClick={() => set(!visible)}
      />
    </div>
  )
}
function LoginName({ value = '', name = 'login' }: { value?: string; name?: string }) {
  return (
    <label>
      Usuário
      <input
        name={name}
        autoCapitalize="none"
        autoComplete="username"
        defaultValue={value}
        minLength={2}
        maxLength={50}
        required
        pattern="[A-Za-z0-9_.@\-]{2,50}"
        title="Use letras sem acentos, números, ponto, @, hífen ou sublinhado."
      />
    </label>
  )
}
function NewPassword({ optional = false }: { optional?: boolean }) {
  return (
    <>
      <Password
        label={optional ? 'Nova senha (opcional)' : 'Nova senha'}
        name="password"
        optional={optional}
      />
      <Password label="Confirmar senha" name="repeat" optional={optional} />
    </>
  )
}
function credentials(form: FormData) {
  const password = String(form.get('password') || '')
  if (password !== String(form.get('repeat') || '')) throw Error('As senhas não coincidem')
  return password || undefined
}
export function OwnAccount({ user }: { user: User }) {
  const [error, show] = useState(''),
    [pending, busy] = useState(false)
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget)
        busy(true)
        show('')
        try {
          await api('password', {
            login: f.get('login'),
            password: credentials(f),
            current: f.get('current'),
          })
          sessionStorage.accountNotice = '1'
          location.reload()
        } catch (e) {
          show(errMsg(e))
          busy(false)
        }
      }}
    >
      <LoginName value={user.name} />
      <Password label="Senha atual" name="current" />
      <NewPassword optional />
      <small>Ao salvar, as outras sessões desta conta serão encerradas.</small>
      {error && (
        <p className="danger" role="alert">
          {error}
        </p>
      )}
      <B primary type="submit" text="Salvar credenciais" disabled={pending} />
    </form>
  )
}
function AccessForm({
  selection,
  user,
  close,
  done,
}: {
  selection: Selection
  user: User
  close: () => void
  done: (rows: Row[], msg: string) => void
}) {
  const { action, account: a } = selection
  const title = action === 'block' && a?.blocked ? 'Reativar usuário' : titles[action]
  const [role, set] = useState<User['role']>(a?.role || 'leitor')
  const [error, show] = useState(''),
    [pending, busy] = useState(false)
  return (
    <Modal name={title} close={close}>
      {action === 'own' ? (
        <OwnAccount user={user} />
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            busy(true)
            show('')
            try {
              const name = a?.name || String(f.get('login')),
                login = String(f.get('login') || '')
              const body =
                action === 'new'
                  ? { name, role, password: credentials(f) }
                  : action === 'edit'
                    ? { action, name, login, role }
                    : action === 'reset'
                      ? { action, name, password: credentials(f) }
                      : action === 'block'
                        ? { action, name, blocked: !a?.blocked }
                        : { name }
              const rows = await api(
                'users',
                a ? { ...body, id: a.id } : body,
                action === 'new' ? 'POST' : action === 'delete' ? 'DELETE' : 'PATCH',
              )
              done(
                rows,
                action === 'new'
                  ? 'Usuário criado'
                  : action === 'reset'
                    ? 'Senha redefinida'
                    : action === 'delete'
                      ? 'Usuário excluído'
                      : action === 'block'
                        ? a?.blocked
                          ? 'Usuário reativado'
                          : 'Usuário bloqueado'
                        : 'Usuário atualizado',
              )
            } catch (e) {
              show(errMsg(e))
              busy(false)
            }
          }}
        >
          {action === 'new' || action === 'edit' ? (
            <>
              <LoginName value={a?.name} />
              <label>
                Perfil de acesso
                <select name="role" value={role} onChange={(e) => set(e.target.value as User['role'])}>
                  {Object.entries(roles).map(([v, t]) => (
                    <option key={v} value={v}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <small>
                {
                  {
                    admin: 'Gerencia usuários, permissões e toda a infraestrutura.',
                    editor: 'Consulta, exporta e edita todos os racks.',
                    leitor: 'Pode consultar e exportar a documentação de todos os racks.',
                  }[role]
                }
              </small>
            </>
          ) : (
            <b>{a?.name}</b>
          )}
          {(action === 'new' || action === 'reset') && <NewPassword />}
          {action === 'delete' && (
            <p>
              Esta conta perderá o acesso e será excluída. Os racks e seus registros continuarão disponíveis.
            </p>
          )}
          {action === 'block' && (
            <p>
              {a?.blocked
                ? 'A conta poderá entrar novamente com a senha já cadastrada.'
                : 'A conta perderá o acesso imediatamente. Você poderá reativá-la depois.'}
            </p>
          )}
          {['edit', 'reset'].includes(action) && (
            <small>A alteração encerra todas as sessões deste usuário.</small>
          )}
          {error && (
            <p role="alert" className="danger">
              {error}
            </p>
          )}
          <div className="row adminActions">
            <B text="Cancelar" onClick={close} />
            <B
              type="submit"
              disabled={pending}
              primary
              className={action === 'delete' || (action === 'block' && !a?.blocked) ? 'destructive' : ''}
              text={action === 'new' ? 'Criar usuário' : action === 'edit' ? 'Salvar alterações' : title}
            />
          </div>
        </form>
      )}
    </Modal>
  )
}
export function Administration({ user }: { user: User }) {
  const [accounts, set] = useState<Row[]>([]),
    [filter, search] = useState(''),
    [tab, view] = useState('Todos')
  const [selection, open] = useState<Selection | null>(null),
    [message, show] = useState(''),
    [error, warn] = useState('')
  const [loaded, ready] = useState(false)
  async function refresh() {
    try {
      set(await api('users'))
      ready(true)
      warn('')
    } catch (e) {
      warn(errMsg(e))
      set([])
    }
  }
  useEffect(() => {
    document.title = 'EasyRack · Administração'
    if (user.role === 'admin') refresh()
  }, [])
  useEffect(() => {
    if (message) {
      const handle = setTimeout(() => show(''), 3500)
      return () => clearTimeout(handle)
    }
  }, [message])
  const blocked = accounts.filter((a) => a.blocked).length
  const tabs: Record<string, number> = {
    Todos: accounts.length,
    Ativos: accounts.length - blocked,
    Bloqueados: blocked,
  }
  const list = accounts.filter(
    (a) =>
      a.name.toLowerCase().includes(filter.toLowerCase().trim()) &&
      (tab === 'Todos' || (tab === 'Bloqueados') === a.blocked),
  )
  return (
    <div className={'app admin ' + (localStorage.theme === 'dark' ? 'dark' : '')}>
      <header className="mainHead">
        <Brand />
        <div className="divider" />
        <b>Administração</b>
        <div className="grow" />
        <B icon="ArrowLeft" label="Voltar ao editor" onClick={() => location.assign('/')}>
          <span>Voltar ao editor</span>
        </B>
        <B
          icon="LogOut"
          label="Sair"
          onClick={async () => {
            try {
              await api('logout', {})
            } finally {
              location.replace('/admin')
            }
          }}
        />
        <button className="avatar" aria-label="Minha conta" onClick={() => open({ action: 'own' })}>
          {user.name.slice(0, 2).toUpperCase()}
        </button>
      </header>
      <div className="adminContent">
        {user.role !== 'admin' ? (
          <>
            <h1>Acesso restrito</h1>
            <p>Entre com uma conta de administrador para gerenciar usuários.</p>
          </>
        ) : (
          <>
            <div className="line adminTitle">
              <div>
                <h1>Usuários e permissões</h1>
                <p>Gerencie quem pode acessar e editar a infraestrutura.</p>
              </div>
              <B primary text="Novo usuário" icon="Plus" onClick={() => open({ action: 'new' })} />
            </div>
            <div className="userTable">
              <div className="userFilter">
                <div className="row">
                  {Object.entries(tabs).map(([name, count]) => (
                    <B key={name} active={tab === name} onClick={() => view(name)}>
                      {name} <small>{count}</small>
                    </B>
                  ))}
                </div>
                <div className="search">
                  <Icon name="Search" />
                  <input
                    placeholder="Buscar usuário"
                    aria-label="Buscar usuário"
                    value={filter}
                    onChange={(e) => search(e.target.value)}
                  />
                </div>
                <B icon="RefreshCw" label="Atualizar lista" onClick={refresh} />
              </div>
              <div className="userRow labels">
                <span>Usuário</span>
                <span>Perfil</span>
                <span>Status</span>
                <span>Último acesso</span>
                <span>Ações</span>
              </div>
              {error ? (
                <p className="danger" role="alert">
                  {error}
                </p>
              ) : !loaded ? (
                <p>Carregando usuários…</p>
              ) : !list.length ? (
                <p>Nenhum usuário encontrado.</p>
              ) : (
                list.map((a) => {
                  const own = a.name === user.name
                  return (
                    <div className="userRow" key={a.id}>
                      <div className="row identity">
                        <strong>{a.name.slice(0, 2).toUpperCase()}</strong>
                        <b>{a.name}</b>
                        {own && <small>Você</small>}
                      </div>
                      <div className="row role">
                        <Icon
                          name={a.role === 'admin' ? 'ShieldCheck' : a.role === 'leitor' ? 'Eye' : 'Pencil'}
                          size={16}
                        />
                        {roles[a.role]}
                      </div>
                      <span className={'badge ' + (a.blocked ? 'blocked' : '')}>
                        {a.blocked ? 'Bloqueado' : 'Ativo'}
                      </span>
                      <small>
                        {a.lastLogin
                          ? new Date(a.lastLogin).toLocaleString('pt-BR', {
                              dateStyle: 'short',
                              timeStyle: 'short',
                            })
                          : 'Ainda não entrou'}
                      </small>
                      <div className="row adminActions">
                        {own ? (
                          <B
                            className="outlineBtn"
                            icon="KeyRound"
                            text="Minha conta"
                            onClick={() => open({ action: 'own' })}
                          />
                        ) : (
                          <>
                            <B
                              icon="Pencil"
                              label={'Editar ' + a.name}
                              onClick={() => open({ action: 'edit', account: a })}
                            />
                            <B
                              icon="KeyRound"
                              label={'Redefinir senha de ' + a.name}
                              onClick={() => open({ action: 'reset', account: a })}
                            />
                            <B
                              icon={a.blocked ? 'CircleCheck' : 'Lock'}
                              label={(a.blocked ? 'Reativar ' : 'Bloquear ') + a.name}
                              onClick={() => open({ action: 'block', account: a })}
                            />
                            <B
                              className="danger"
                              icon="Trash2"
                              label={'Excluir ' + a.name}
                              onClick={() => open({ action: 'delete', account: a })}
                            />
                          </>
                        )}
                      </div>
                    </div>
                  )
                })
              )}
            </div>
            <div className="accessNote">
              <Icon name="Info" />
              Cada perfil se aplica a todos os racks e ambientes deste espaço.
            </div>
          </>
        )}
      </div>
      {selection && (
        <AccessForm
          user={user}
          selection={selection}
          close={() => open(null)}
          done={(rows, msg) => {
            set(rows)
            open(null)
            show(msg)
            view('Todos')
            search('')
            warn('')
          }}
        />
      )}
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </div>
  )
}
