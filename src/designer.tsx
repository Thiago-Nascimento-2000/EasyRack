import { useRef, useState } from 'react'
import { Button as B, Field, Icon, type Change } from './ui'
import { Face } from './hardware'
import {
  makePort,
  cableAt,
  endpoint,
  types,
  connectorName,
  U,
  W,
  type Device,
  type Template,
  type State,
  type XY,
  type Marking,
} from './model.ts'
import {
  arrange,
  type Bank,
  bounds,
  caption,
  contrast,
  draftOf,
  insertPart,
  libraryCopy,
  mark,
  place,
  preset,
  radioPorts,
  updatePanel,
  type Draft,
  type Part,
} from './panel'

const connectorOptions = types.map((k): [string, string] => [k, connectorName(k)])
const names = {
  port: 'Porta',
  led: 'LED',
  antenna: 'Antena',
  brand: 'Marca',
  text: 'Texto',
  vent: 'Ventilação',
}
const tools = [
  ['port', 'EthernetPort'],
  ['led', 'CircleDot'],
  ['antenna', 'Wifi'],
  ['brand', 'Tag'],
  ['text', 'Type'],
  ['vent', 'Rows3'],
] as const
const shades = ['#161d25', '#263345', '#516072', '#c4cbd4', '#edf1f5', '#164f85']
const lights = ['#53f39c', '#3bc4ff', '#ffbc45', '#f24e59', '#ffffff', '#18202c']
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(n, b))
const partAt = (d: Draft, key: string): Part | undefined =>
  key ? (key[0] === 'p' ? d.t.ports : d.t.panel)[+key.slice(1)] : undefined
function Colors({
  value,
  onChange,
  body = false,
}: {
  value: string
  onChange: (v: string) => void
  body?: boolean
}) {
  return (
    <div className="swatches">
      {(body ? shades : lights).map((v) => (
        <button
          key={v}
          type="button"
          title={v}
          aria-label={'Cor ' + v}
          aria-pressed={value === v}
          style={{ background: v, color: contrast(v) }}
          onClick={() => onChange(v)}
        >
          {value === v && <Icon name="Check" size={15} />}
        </button>
      ))}
      <input
        type="color"
        aria-label={body ? 'Cor do gabinete' : 'Cor personalizada'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}
type Props = {
  s: State
  change: Change
  close: () => void
  notify: (m: string) => void
  device?: Device
  index?: number
  source?: Template
}
export function Designer({ s, change, close, notify, device, index, source }: Props) {
  const [draft, set] = useState(() => draftOf(device || source || preset('8')))
  const [selection, pick] = useState(''),
    [rear, flip] = useState(false),
    [error, fail] = useState('')
  const [zoom, scale] = useState(1),
    [snap, grid] = useState(true)
  const [bank, setBank] = useState<Bank>()
  const [presetId, setPreset] = useState(source || device ? '' : '8')
  const past = useRef<Draft[]>([]),
    future = useRef<Draft[]>([])
  const drag = useRef<{
    key: string
    before: Draft
    start: XY
    pointer: number
    dx: number
    dy: number
  } | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const { t, origins } = draft
  const height = t.h * U
  const current = partAt(draft, selection)
  const i = +selection.slice(1)
  const connected = !!(
    device &&
    selection.startsWith('p') &&
    origins[i] != null &&
    cableAt(s, endpoint(device, origins[i]!))
  )
  const isNew = !device && index === undefined
  const items = [
    ...t.ports.map((part, j) => ({ part, key: 'p' + j, name: part.kind + ' · ' + part.label })),
    ...t.panel.map((part, j) => ({
      part,
      key: 'm' + j,
      name: [names[part.kind], caption(t, part)].filter(Boolean).join(' · '),
    })),
  ].filter((a) => a.part.rear === rear)
  const counts = (back: boolean) => t.ports.filter((a) => a.rear === back).length
  function batch() {
    if (!bank) return
    try {
      const next = arrange(draft, rear, bank)
      if (device) updatePanel(structuredClone(s), device.id, next)
      commit(next)
      setBank(undefined)
      setPreset('')
    } catch (e) {
      fail((e as Error).message)
    }
  }
  function remember(d: Draft) {
    past.current.push(d)
    if (past.current.length > 60) past.current.shift()
    future.current = []
  }
  function commit(next: Draft) {
    remember(draft)
    set(next)
    fail('')
  }
  function modify(fn: (d: Draft) => void) {
    const next = structuredClone(draft)
    fn(next)
    commit(next)
  }
  function undo(redo = false) {
    const prev = (redo ? future : past).current.pop()
    if (!prev) return
    ;(redo ? past : future).current.push(draft)
    set(prev)
    fail('')
    setPreset('')
    setBank(undefined)
    if (partAt(prev, selection)?.rear !== rear) pick('')
  }
  function edit(values: Partial<Part>) {
    modify((d) => {
      const part = partAt(d, selection)!
      Object.assign(part, values)
      place(d.t, part, part.x, part.y)
    })
  }
  function resize(w: number, h: number) {
    w = clamp(Math.round(w), 18, W)
    h = clamp(Math.round(h), 1, 100)
    modify((d) => {
      d.t.w = w
      d.t.h = h
      for (const a of [...d.t.panel, ...d.t.ports]) place(d.t, a, (a.x * w) / t.w, (a.y * h) / t.h)
    })
  }
  function setColor(color: string) {
    modify((d) => {
      d.t.color = color
      for (const a of d.t.panel)
        if (['brand', 'text'].includes(a.kind) && a.color === contrast(t.color)) a.color = contrast(color)
    })
  }
  function usePreset(code: string) {
    if (!code) return
    const next = draftOf(preset(code))
    if (t.name !== 'Equipamento personalizado' && t.name !== 'Roteador Wi-Fi') next.t.name = t.name
    next.t.brand = t.brand
    next.t.model = t.model
    commit(next)
    pick('')
    flip(false)
    scale(1)
    setPreset(code)
  }
  function add(kind: keyof typeof names | 'copy') {
    setBank(undefined)
    if (kind === 'brand') {
      const idx = t.panel.findIndex((m) => m.kind === 'brand' && m.rear === rear)
      if (idx >= 0) {
        pick('m' + idx)
        return
      }
    }
    const next = structuredClone(draft)
    let part: Part
    if (kind === 'copy') {
      if (!current) return
      part = structuredClone(current)
      if ('meta' in part) {
        part.meta = {}
        part.label = String(t.ports.length + 1).padStart(2, '0')
      }
    } else if (kind === 'port' || kind === 'antenna') {
      const antenna = kind === 'antenna'
      part = { ...makePort(t.ports.length, 0, 0, antenna ? 'SMA' : 'RJ45'), showLabel: !antenna }
      if (antenna) {
        part.aerial = 'upright'
        part.label = 'ANT ' + (1 + t.ports.filter((a) => radioPorts.includes(a.kind)).length)
      }
    } else {
      part = mark(
        kind,
        0,
        0,
        kind === 'led' ? 'PWR' : kind === 'text' ? 'Texto' : '',
        kind === 'led' ? lights[0] : contrast(t.color),
      )
    }
    if (('meta' in part ? t.ports : t.panel).length >= 200) return fail('Limite de 200 itens deste grupo.')
    const key = insertPart(next, part, rear)
    if (!key) return fail('Sem espaço livre nesta face. Aumente as dimensões ou mova os componentes.')
    commit(next)
    pick(key)
  }
  function remove() {
    if (!current || connected) return
    modify((d) => {
      if ('meta' in current) {
        d.t.ports.splice(i, 1)
        d.origins.splice(i, 1)
      } else d.t.panel.splice(i, 1)
    })
    pick('')
  }
  function point(e: React.PointerEvent) {
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse())
  }
  function down(e: React.PointerEvent<SVGSVGElement>) {
    if (e.button !== 0 || drag.current) return
    const el = (e.target as Element).closest('[data-piece],[data-mark],[data-socket]') as SVGElement | null
    setBank(undefined)
    if (!el) {
      pick('')
      return
    }
    svg.current?.focus({ preventScroll: true })
    const key =
      el.dataset.piece || (el.dataset.mark !== undefined ? 'm' + el.dataset.mark : 'p' + el.dataset.socket)
    const a = partAt(draft, key)!,
      q = point(e)
    pick(key)
    fail('')
    drag.current = {
      key,
      before: draft,
      pointer: e.pointerId,
      start: { x: e.clientX, y: e.clientY },
      dx: q.x - (rear ? t.w - a.x : a.x),
      dy: q.y - a.y,
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e: React.PointerEvent<SVGSVGElement>) {
    const g = drag.current
    if (!g || e.pointerId !== g.pointer || Math.hypot(e.clientX - g.start.x, e.clientY - g.start.y) < 2)
      return
    const q = point(e),
      next = structuredClone(g.before)
    const step = snap && !e.shiftKey ? 5 : 1
    const x = Math.round((q.x - g.dx) / step) * step,
      y = Math.round((q.y - g.dy) / step) * step
    place(t, partAt(next, g.key)!, rear ? t.w - x : x, y)
    set(next)
  }
  function end(cancel = false) {
    const g = drag.current
    drag.current = null
    if (!g) return
    if (cancel) set(g.before)
    else if (draft !== g.before) {
      remember(g.before)
      set({ ...draft })
    }
  }
  function save(copy = false) {
    if (!t.name.trim()) return fail('Informe o nome do equipamento.')
    if (t.kind === 'switch' && !t.ports.length) return fail('Adicione pelo menos uma porta ao switch.')
    const clean = { ...t, name: t.name.trim(), brand: t.brand.trim(), model: t.model.trim() }
    const creating = copy || isNew
    if (device && !copy) {
      try {
        updatePanel(structuredClone(s), device.id, { t: clean, origins })
      } catch (e) {
        return fail((e as Error).message)
      }
    }
    if (
      change((creating ? 'Criar modelo ' : 'Editar painel de ') + clean.name, (x) => {
        if (creating) x.custom.push(libraryCopy(clean))
        else if (device) updatePanel(x, device.id, { t: clean, origins })
        else x.custom[index!] = clean
      })
    ) {
      close()
      notify(
        creating
          ? 'Modelo adicionado a Personalizados'
          : device
            ? 'Painel atualizado'
            : 'Modelo atualizado na biblioteca',
      )
    }
  }
  const keyboard = (e: React.KeyboardEvent) => {
    if (/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)) return
    if (e.key === 'Escape' && drag.current) {
      e.preventDefault()
      end(true)
      return
    }
    if (drag.current) return
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault()
      undo(e.shiftKey)
      return
    }
    if (!current) return
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      remove()
    }
    const amount = e.shiftKey ? 5 : 1
    if (e.key.startsWith('Arrow')) {
      e.preventDefault()
      edit({
        x:
          current.x +
          (e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0) * (rear ? -1 : 1) * amount,
        y: current.y + (e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0) * amount,
      })
    }
  }
  return (
    <div className="designer" onKeyDown={keyboard}>
      <div className="designMain">
        <div className="designBar">
          <div className="switch">
            {['Frente', 'Traseira'].map((label, j) => (
              <B
                key={label}
                text={label}
                active={rear === !!j}
                onClick={() => {
                  flip(!!j)
                  pick('')
                  setBank(undefined)
                  fail('')
                }}
              />
            ))}
          </div>
          <div className="grow" />
          <B icon="Undo2" label="Desfazer no painel" disabled={!past.current.length} onClick={() => undo()} />
          <B
            icon="Redo2"
            label="Refazer no painel"
            disabled={!future.current.length}
            onClick={() => undo(true)}
          />
          <div className="divider" />
          <B
            icon="Grid2x2"
            label="Encaixar na grade"
            aria-pressed={snap}
            active={snap}
            onClick={() => grid(!snap)}
          />
        </div>
        <div className="designCanvas">
          <div className="panelScroll">
            <div className="panelSpace" style={{ width: zoom * 100 + '%', height: zoom * 100 + '%' }}>
              <svg
                ref={svg}
                tabIndex={0}
                aria-label="Prévia do painel"
                viewBox={[-12, -12, t.w + 24, height + 24].join(' ')}
                onPointerDown={down}
                onPointerMove={move}
                onPointerUp={() => end()}
                onPointerCancel={() => end(true)}
                onLostPointerCapture={() => end(true)}
              >
                <Face d={t} rear={rear} />
                {items.map(({ part: a, key, name }) => {
                  const { w, h } = bounds(t, a),
                    active = selection === key
                  return (
                    <rect
                      key={key}
                      data-piece={key}
                      className={'piece' + (active ? ' selected' : '')}
                      x={(rear ? t.w - a.x : a.x) - w / 2 - 1}
                      y={a.y - h / 2 - 1}
                      width={w + 2}
                      height={h + 2}
                      rx="2"
                      fill="transparent"
                    >
                      <title>{name}</title>
                    </rect>
                  )
                })}
              </svg>
            </div>
          </div>
          <div className="designReadout">
            {t.w} × {height} · {t.h}U
          </div>
          <div className="designZoom">
            <B icon="Minus" label="Reduzir prévia" disabled={zoom <= 1} onClick={() => scale(zoom - 0.5)} />
            <B text={zoom * 100 + '%'} label="Ajustar prévia" onClick={() => scale(1)} />
            <B icon="Plus" label="Ampliar prévia" disabled={zoom >= 6} onClick={() => scale(zoom + 0.5)} />
          </div>
        </div>
        <div className="designTools">
          {tools.map(([kind, icon]) => (
            <B key={kind} label={'Adicionar ' + names[kind]} onClick={() => add(kind)}>
              {icon === 'Type' ? <b aria-hidden="true">T</b> : <Icon name={icon} size={20} />}
              <span>{names[kind]}</span>
            </B>
          ))}
        </div>
        <div className="designSelection">
          <select
            aria-label="Selecionar componente"
            value={selection}
            onChange={(e) => {
              pick(e.target.value)
              setBank(undefined)
            }}
          >
            <option value="">Selecionar componente</option>
            {items.map((a) => (
              <option key={a.key} value={a.key}>
                {a.name}
              </option>
            ))}
          </select>
          <B icon="Copy" label="Duplicar componente" disabled={!current} onClick={() => add('copy')} />
          <B icon="Trash2" label="Remover componente" disabled={!current || connected} onClick={remove} />
        </div>
      </div>
      <div className="designSide">
        <div className="designBar">
          <B
            text="Equipamento"
            active={!current}
            onClick={() => {
              pick('')
              setBank(undefined)
              fail('')
            }}
          />
          <B
            text="Componente"
            active={!!current}
            disabled={!items.length}
            onClick={() => {
              pick(selection || items[0]?.key || '')
              setBank(undefined)
              fail('')
            }}
          />
        </div>
        <div className="designFields">
          {bank ? (
            <>
              <h4>Portas · {rear ? 'Traseira' : 'Frente'}</h4>
              <div className="fields">
                <Field
                  type="number"
                  label="Quantidade de portas"
                  min={0}
                  max={200}
                  value={bank.count}
                  onSave={(v) => setBank({ ...bank, count: clamp(Math.trunc(+v), 0, 200) })}
                />
                <Field
                  label="Tipo padrão"
                  options={[['', 'Manter tipos'], ...connectorOptions]}
                  value={bank.kind}
                  onSave={(v) => setBank({ ...bank, kind: v })}
                />
                <Field
                  type="number"
                  label="Colunas"
                  min={1}
                  max={26}
                  value={bank.columns}
                  onSave={(v) => setBank({ ...bank, columns: clamp(Math.trunc(+v), 1, 26) })}
                />
                <Field
                  type="number"
                  label="Espaçamento"
                  min={19}
                  max={100}
                  value={bank.pitch}
                  onSave={(v) => setBank({ ...bank, pitch: clamp(Math.trunc(+v), 19, 100) })}
                />
                <label>
                  Prefixo
                  <input
                    placeholder="LAN"
                    maxLength={12}
                    value={bank.prefix}
                    onChange={(e) => setBank({ ...bank, prefix: e.target.value })}
                  />
                </label>
                <Field
                  type="number"
                  label="Número inicial"
                  min={0}
                  max={999}
                  value={bank.first}
                  onSave={(v) => setBank({ ...bank, first: clamp(Math.trunc(+v), 0, 999) })}
                />
              </div>
              <small>
                Esta ação redistribui as portas desta face. Deixe o prefixo vazio para manter as
                identificações atuais.
              </small>
              {bank.count < counts(rear) && (
                <small className="danger">
                  As últimas {counts(rear) - bank.count} portas desta face serão removidas.
                </small>
              )}
              <B primary text="Aplicar distribuição" onClick={batch} />
              <B
                text="Voltar"
                onClick={() => {
                  setBank(undefined)
                  fail('')
                }}
              />
            </>
          ) : !current ? (
            <>
              {isNew && (
                <Field
                  label="Painel inicial"
                  value={presetId}
                  options={[
                    ['', 'Personalizado'],
                    ['8', 'Switch · 8 portas'],
                    ['16', 'Switch · 16 portas'],
                    ['24', 'Switch · 24 portas'],
                    ['48', 'Switch · 48 portas'],
                    ['router', 'Roteador Wi-Fi'],
                    ['blank', 'Painel em branco'],
                  ]}
                  onSave={usePreset}
                />
              )}
              <label>
                Nome do equipamento
                <input
                  value={t.name}
                  maxLength={80}
                  onChange={(e) => modify((d) => (d.t.name = e.target.value))}
                />
              </label>
              <div className="fields">
                <label>
                  Fabricante
                  <input
                    placeholder="Sua marca"
                    value={t.brand}
                    maxLength={64}
                    onChange={(e) => modify((d) => (d.t.brand = e.target.value))}
                  />
                </label>
                <label>
                  Modelo
                  <input
                    placeholder="Referência"
                    value={t.model}
                    maxLength={64}
                    onChange={(e) => modify((d) => (d.t.model = e.target.value))}
                  />
                </label>
              </div>
              <div className="fields">
                <Field
                  type="number"
                  label="Altura (U)"
                  min={1}
                  max={100}
                  value={t.h}
                  onSave={(v) => resize(t.w, +v)}
                />
                <Field
                  type="number"
                  label="Largura (19″ = 540)"
                  min={18}
                  max={540}
                  value={t.w}
                  onSave={(v) => resize(+v, t.h)}
                />
              </div>
              <h4>Acabamento</h4>
              <Colors body value={t.color} onChange={setColor} />
              <B
                className="outlineBtn"
                icon="Rows3"
                text="Configurar portas em lote"
                onClick={() =>
                  setBank({
                    count: counts(rear) || 8,
                    kind: '',
                    columns: Math.min(24, Math.max(1, Math.floor((t.w - 42) / 20) + 1)),
                    pitch: 20,
                    prefix: '',
                    first: 1,
                  })
                }
              />
            </>
          ) : (
            <>
              <h4>{'meta' in current ? current.kind : names[current.kind]}</h4>
              {'meta' in current ? (
                <>
                  <label>
                    Identificação
                    <input
                      value={current.label}
                      maxLength={48}
                      onChange={(e) => edit({ label: e.target.value })}
                    />
                  </label>
                  <Field
                    label="Conector"
                    disabled={connected}
                    value={current.kind}
                    options={connectorOptions}
                    onSave={(kind) =>
                      edit({ kind, aerial: radioPorts.includes(kind) ? 'socket' : undefined })
                    }
                  />
                  {connected && (
                    <small>
                      Porta conectada. Desconecte o cabo para trocar o conector ou remover a porta.
                    </small>
                  )}
                  {radioPorts.includes(current.kind) && (
                    <Field
                      label="Antena"
                      value={current.aerial || 'socket'}
                      options={[
                        ['socket', 'Somente saída'],
                        ['upright', 'Vertical'],
                        ['left', 'Inclinada à esquerda'],
                        ['right', 'Inclinada à direita'],
                      ]}
                      onSave={(v) => edit({ aerial: v as typeof current.aerial })}
                    />
                  )}
                  <label className="inline">
                    <input
                      type="checkbox"
                      checked={!!current.showLabel}
                      onChange={(e) => edit({ showLabel: e.target.checked })}
                    />
                    Mostrar identificação
                  </label>
                </>
              ) : (
                <>
                  {current.kind === 'brand' ? (
                    <label>
                      Marca no painel
                      <input
                        value={t.brand}
                        maxLength={64}
                        placeholder={caption(t, current)}
                        onChange={(e) => modify((d) => (d.t.brand = e.target.value))}
                      />
                    </label>
                  ) : (
                    current.kind !== 'vent' && (
                      <label>
                        {current.kind === 'led' ? 'Legenda' : 'Texto no painel'}
                        <input
                          value={current.label}
                          maxLength={64}
                          onChange={(e) => edit({ label: e.target.value })}
                        />
                      </label>
                    )
                  )}
                  {current.kind !== 'vent' && (
                    <Colors value={current.color} onChange={(color) => edit({ color })} />
                  )}
                  <Field
                    label={current.kind === 'vent' ? 'Comprimento' : 'Tamanho'}
                    type="number"
                    min={2}
                    max={current.kind === 'vent' ? 160 : 32}
                    value={current.size}
                    onSave={(v) => edit({ size: clamp(+v, 2, current.kind === 'vent' ? 160 : 32) })}
                  />
                  {current.kind === 'led' ? (
                    <label className="inline">
                      <input
                        type="checkbox"
                        checked={!current.off}
                        onChange={(e) => edit({ off: !e.target.checked })}
                      />
                      LED aceso
                    </label>
                  ) : (
                    current.kind !== 'vent' && (
                      <label className="inline">
                        <input
                          type="checkbox"
                          checked={!!current.bold}
                          onChange={(e) => edit({ bold: e.target.checked })}
                        />
                        Negrito
                      </label>
                    )
                  )}
                </>
              )}
              <div className="fields">
                <Field
                  label="Posição X"
                  type="number"
                  value={+(rear ? t.w - current.x : current.x).toFixed(2)}
                  onSave={(v) => edit({ x: rear ? t.w - Number(v) : Number(v) })}
                />
                <Field
                  label="Posição Y"
                  type="number"
                  value={+current.y.toFixed(2)}
                  onSave={(v) => edit({ y: +v })}
                />
              </div>
              <B
                className="outlineBtn"
                icon="RefreshCw"
                text={rear ? 'Mover para a frente' : 'Mover para a traseira'}
                onClick={() => {
                  edit({ rear: !rear, x: t.w - current.x })
                  flip(!rear)
                }}
              />
            </>
          )}
        </div>
      </div>
      <div className="designFooter">
        {error ? (
          <span className="danger grow" role="alert">
            {error}
          </span>
        ) : (
          <small className="grow">
            {counts(false)} portas na frente · {counts(true)} na traseira
          </small>
        )}
        {!isNew && <B icon="Copy" text="Salvar cópia" disabled={!!bank} onClick={() => save(true)} />}
        <B text="Cancelar" onClick={close} />
        <B
          primary
          icon={isNew ? 'Plus' : 'Save'}
          text={isNew ? 'Adicionar à biblioteca' : 'Salvar alterações'}
          disabled={!!bank}
          onClick={() => save()}
        />
      </div>
    </div>
  )
}
