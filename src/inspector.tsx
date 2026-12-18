import { ToolLogo, logoFor, LogoField } from './logos'
import { useState } from 'react'
import { Button as B, Field, Icon, type Change } from './ui'
import { type Selection } from './drawing'
import {
  type State,
  type Device,
  type Rack,
  type Link,
  type Port,
  hostKinds,
  isGuest,
  canHost,
  topologyOnly,
  nodeType,
  portable,
  locationLabel,
  nextOutside,
  vacancy,
  locationOf,
  endpoint,
  cableAt,
  resolve,
  other,
  describe,
  trace,
  guides,
  removeDevice,
  freeRoute,
  resetRoute,
  routeView,
  routePoints,
  rackTitle,
  connectionError,
  powerKind,
  powerCable,
  connectorName,
  newLink,
} from './model.ts'
import { editablePanel } from './panel'
import { Thumbnail } from './hardware'
export type InspectorProps = {
  ask: import('./ui').Ask
  together: boolean
  logical: boolean
  back: boolean
  s: State
  r: Rack
  sel: Selection
  change: Change
  select: (v: Selection) => void
  open: (v: string) => void
  write: boolean
}
export const rackSel: Selection = { kind: 'rack', id: '' }
export function Inspector(props: InspectorProps) {
  const { s, r, sel, select, change, open, write } = props
  const dev = s.devices.filter((d) => d.rack === r.id),
    links = s.links.filter((c) => [c.a, c.b].some((k) => resolve(s, k).d.rack === r.id))
  const port = sel.kind === 'port' ? resolve(s, sel.id) : null
  const d = port?.d || dev.find((v) => sel.kind === 'device' && v.id === sel.id)
  const wire = sel.kind === 'link' ? links.find((v) => v.id === sel.id) : port ? cableAt(s, sel.id) : null
  const place = s.places.find((p) => p.id === r.place)!
  const slots = Array.from({ length: r.units }, (_, i) =>
      dev.some((d) => !d.outside && !topologyOnly(d) && d.u <= i + 1 && d.u + d.h > i + 1),
    ),
    used = slots.filter(Boolean).length
  const pct = Math.round((used / r.units) * 100)
  const goPort = (id: string) => select({ kind: 'port', id })
  function deviceEdit(update: (v: Device) => void) {
    if (d) change('Editar ' + d.name, (x) => update(x.devices.find((v) => v.id === d.id)!))
  }
  function meta(
    entries: Record<string, string>,
    target: Device | Port,
    save: (key: string, v: string) => void,
  ) {
    return (
      <div className="fields">
        {Object.entries(entries).map(([k, name]) => (
          <Field
            key={k}
            label={name}
            value={target.meta[k]}
            onSave={(v) => save(k, v)}
            type={k === 'notes' ? 'textarea' : 'text'}
          />
        ))}
      </div>
    )
  }
  return (
    <>
      <header className="sideHead">
        <h2>Propriedades</h2>
        <B
          icon={sel.kind === 'rack' ? 'Settings2' : 'X'}
          label={sel.kind === 'rack' ? 'Configurar rack' : 'Voltar ao rack'}
          onClick={() => (sel.kind === 'rack' ? open('rack') : select(rackSel))}
        />
      </header>
      <div className="scroll inspector" key={sel.kind + sel.id}>
        {!d && !wire ? (
          <>
            <section>
              <div className="objectHead">
                <span className="symbol">
                  <Icon name="Server" size={21} />
                </span>
                <div className="grow">
                  <h3>{r.name}</h3>
                  <small>{r.units}U · 19 polegadas</small>
                </div>
                <B icon="Pencil" label="Editar rack" onClick={() => open('rack')} />
              </div>
              <dl>
                {[
                  ...(r.label ? [['Etiqueta', r.label]] : []),
                  ['Unidade', place.unit],
                  ['Setor', place.sector],
                  ['Ambiente', place.room],
                  ['Equipamentos', String(dev.length)],
                  ...(dev.some((d) => d.outside)
                    ? [['Fora do rack', String(dev.filter((d) => d.outside).length)]]
                    : []),
                  ['Conexões', String(links.length)],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              <div className="row">
                {write && (
                  <B
                    icon="Tag"
                    text={r.label ? 'Editar etiqueta' : 'Etiquetar rack'}
                    onClick={() => open('rack')}
                  />
                )}
                <B icon="QrCode" label="Imprimir etiqueta do rack" onClick={() => open('label')} />
              </div>
            </section>
            <section>
              <div className="line">
                <h4>Ocupação do rack</h4>
                <b className="blue">{pct}%</b>
              </div>
              <div className="capacity">
                {slots.map((u, i) => (
                  <i key={i} className={u ? 'filled' : ''} />
                ))}
              </div>
              <div className="line">
                <small>{used}U em uso</small>
                <small>
                  {r.units - used}U {r.units - used === 1 ? 'livre' : 'livres'}
                </small>
              </div>
            </section>
            <section>
              <div className="line">
                <h4>Tipos de cabo</h4>
                <B icon="SlidersHorizontal" label="Personalizar classes" onClick={() => open('palette')} />
              </div>
              {s.categories.map((c) => (
                <button key={c.id} className="legend" onClick={() => open('class:' + c.id)}>
                  <i style={{ background: c.color }} />
                  {c.power && <Icon name="Zap" size={14} />}
                  {c.name}
                  <span>{links.filter((l) => l.category === c.id).length}</span>
                </button>
              ))}
              <B icon="Cable" className="outlineBtn full" text="Ver conexões" onClick={() => open('links')} />
            </section>
            {links.some((l) => l.demo) && (
              <div className="notice">
                <Icon name="Info" />
                <div>O rack de demonstração tem conexões ilustrativas.</div>
              </div>
            )}
          </>
        ) : (
          <>
            {d && (
              <section>
                <div className="objectHead">
                  {logoFor(d) ? (
                    <ToolLogo item={d} size={33} />
                  ) : topologyOnly(d) ? (
                    <span className="symbol">
                      <Icon name={nodeType(d.kind)?.[2] || 'Boxes'} />
                    </span>
                  ) : (
                    <Thumbnail t={d} />
                  )}
                  <div className="grow">
                    <h3>{d.name}</h3>
                    <small>
                      {topologyOnly(d) ? locationLabel(d) : (d.brand || d.model) + ' · ' + locationLabel(d)}
                    </small>
                  </div>
                </div>
                {port && (
                  <B
                    icon="ChevronLeft"
                    text="Ver equipamento"
                    onClick={() => select({ kind: 'device', id: d.id })}
                  />
                )}
              </section>
            )}
            {d && !port && (
              <>
                <section>
                  <h4>Equipamento</h4>
                  <fieldset disabled={!write}>
                    {write && !topologyOnly(d) && editablePanel(d) && (
                      <B
                        icon="SquarePen"
                        className="outlineBtn"
                        text="Editar painel"
                        onClick={() => open('panel')}
                      />
                    )}
                    {(props.logical || hostKinds.includes(d.kind)) && (
                      <LogoField
                        value={d.meta.logo || ''}
                        change={(v) => deviceEdit((a) => (a.meta.logo = v))}
                      />
                    )}
                    <Field label="Nome" value={d.name} onSave={(v) => deviceEdit((a) => (a.name = v))} />
                    <div className="fields">
                      <Field
                        label="Fabricante"
                        value={d.brand}
                        onSave={(v) => deviceEdit((a) => (a.brand = v))}
                      />
                      <Field
                        label="Modelo"
                        value={d.model}
                        onSave={(v) => deviceEdit((a) => (a.model = v))}
                      />
                      {isGuest(d) ? (
                        <Field
                          label="Host"
                          value={d.meta.host}
                          options={dev.filter((a) => canHost(a, d.kind)).map((a) => [a.id, a.name])}
                          onSave={(v) => deviceEdit((a) => (a.meta.host = v))}
                        />
                      ) : d.outside || topologyOnly(d) ? null : (
                        <>
                          <Field
                            label="Unidade (U)"
                            type="number"
                            min={1}
                            max={r.units}
                            value={d.u}
                            onSave={(v) => deviceEdit((a) => (a.u = +v))}
                          />
                          <Field
                            label="Posição X"
                            type="number"
                            value={d.x}
                            onSave={(v) => deviceEdit((a) => (a.x = +v))}
                          />
                        </>
                      )}
                    </div>
                    {portable(d) && (
                      <B
                        text={d.outside ? 'Instalar no rack' : 'Colocar fora do rack'}
                        onClick={() => {
                          change(
                            'Mover ' + d.name + (d.outside ? ' para o rack' : ' para fora do rack'),
                            (x) => {
                              const item = x.devices.find((a) => a.id === d.id)!
                              if (!item.outside) item.outside = nextOutside(x, item)
                              else {
                                const dest = vacancy(x, { ...item, outside: undefined })
                                if (!dest) throw Error('Sem espaço livre para instalar no rack')
                                Object.assign(item, dest)
                              }
                            },
                          )
                        }}
                      />
                    )}
                    {meta(
                      {
                        ...(['phone', 'voip'].includes(d.kind) ? { extension: 'Ramal' } : {}),
                        serial: 'Nº de série',
                        asset: 'Patrimônio',
                        ip: 'Endereço IP',
                        vlan: 'VLAN',
                        mac: 'MAC',
                        notes: 'Observações',
                      },
                      d,
                      (k, v) => deviceEdit((a) => (a.meta[k] = v)),
                    )}
                    {d.kind === 'switch' && (
                      <Field
                        label="Porta de uplink"
                        value={d.meta.uplink}
                        options={[
                          '',
                          ...d.ports.flatMap((p, i): [string, string][] =>
                            powerKind(p) ? [] : [[String(i), p.label]],
                          ),
                        ]}
                        onSave={(v) => deviceEdit((a) => (a.meta.uplink = v))}
                      />
                    )}
                  </fieldset>
                </section>
                {hostKinds.includes(d.kind) && (
                  <section>
                    <h4>{d.kind === 'proxmox' ? 'VMs e containers' : 'Máquinas virtuais'}</h4>
                    {s.devices
                      .filter((v) => v.meta.host === d.id)
                      .map((v) => (
                        <B
                          key={v.id}
                          icon="Boxes"
                          text={v.name}
                          onClick={() => select({ kind: 'device', id: v.id })}
                        />
                      ))}
                    {write && d.kind === 'proxmox' && (
                      <B icon="Plus" text="Cadastrar LXC" onClick={() => open('node:' + d.id)} />
                    )}
                    {write && <B icon="Plus" text="Cadastrar VM" onClick={() => open('vm:' + d.id)} />}
                  </section>
                )}
                {write && props.logical && (
                  <section>
                    <B icon="FileText" text="Adicionar anotação" onClick={() => open('annotate:' + d.id)} />
                  </section>
                )}
                {!!d.ports.length && (
                  <section>
                    <h4>Portas</h4>
                    <div className="ports">
                      {d.ports.map((p, i) => {
                        const k = endpoint(d, i),
                          c = cableAt(s, k)
                        return (
                          <button
                            key={i}
                            title={connectorName(p.kind) + ' · ' + p.label}
                            style={{
                              borderBottomColor: s.categories.find((a) => a.id === c?.category)?.color,
                            }}
                            onClick={() => goPort(k)}
                          >
                            {powerKind(p) ? <Icon name="Zap" size={12} /> : p.rear && !d.outside ? 'T' : ''}
                            {p.label}
                          </button>
                        )
                      })}
                    </div>
                  </section>
                )}
                <section className="actions">
                  <B icon="QrCode" text="Gerar etiqueta" onClick={() => open('label')} />
                  <B icon="Wrench" text="Manutenção" onClick={() => open('maintenance')} />
                  {write && (
                    <B
                      icon="Trash2"
                      className="danger"
                      text="Excluir equipamento"
                      onClick={async () => {
                        if (
                          (await props.ask(
                            'Excluir ' + d.name + '?',
                            'As conexões deste equipamento também serão removidas.',
                            'Excluir',
                          )) &&
                          change('Excluir ' + d.name, (x) => removeDevice(x, d.id))
                        )
                          select(rackSel)
                      }}
                    />
                  )}
                </section>
              </>
            )}
            {d && port && (
              <section>
                <h4>
                  {powerKind(port.p) ? 'Energia' : 'Porta ' + (port.i + 1)} · {connectorName(port.p.kind)} ·{' '}
                  {port.p.rear ? 'Traseira' : 'Frente'}
                </h4>
                <fieldset disabled={!write}>
                  <Field
                    label={'Etiqueta da porta ' + port.p.kind}
                    value={port.p.label}
                    onSave={(v) =>
                      deviceEdit(
                        (a) => (a.ports[port.i].label = v.trim() || String(port.i + 1).padStart(2, '0')),
                      )
                    }
                  />
                </fieldset>
                <B icon="QrCode" text="Imprimir etiqueta da porta" onClick={() => open('label')} />
                {!wire && <Connector {...props} />}
                <fieldset disabled={!write}>
                  {meta(
                    powerKind(port.p)
                      ? {
                          voltage: 'Tensão (V)',
                          watts: 'Potência (W)',
                          circuit: 'Circuito',
                          notes: 'Observações',
                        }
                      : {
                          ip: 'IP',
                          mac: 'MAC',
                          vlan: 'VLAN',
                          speed: 'Velocidade',
                          poe: 'PoE',
                          sector: 'Setor',
                          location: 'Localização',
                          status: 'Status',
                          notes: 'Observações',
                        },
                    port.p,
                    (k, v) => deviceEdit((a) => (a.ports[port.i].meta[k] = v)),
                  )}
                </fieldset>
              </section>
            )}
            {wire && <LinkFields {...props} wire={wire} />}
            {port && (
              <section>
                <h4>Trajeto documentado</h4>
                {[...trace(s, sel.id).found].map((k) => (
                  <B
                    key={k}
                    icon="CircleDot"
                    className="route"
                    text={locationOf(s, k)}
                    onClick={() => goPort(k)}
                  />
                ))}
              </section>
            )}
          </>
        )}
      </div>
    </>
  )
}
function Connector({ s, r, sel, write, change, select, open }: InspectorProps) {
  const [rack, setRack] = useState(r.id),
    [device, setDevice] = useState(''),
    [dest, set] = useState('')
  const supply = powerKind(resolve(s, sel.id).p)
  const targets = s.devices.filter(
    (d) =>
      d.rack === rack &&
      d.id !== resolve(s, sel.id).d.id &&
      d.ports.length &&
      (!supply || d.ports.some((_, i) => !connectionError(s, sel.id, endpoint(d, i)))),
  )
  const options =
    targets
      .find((d) => d.id === device)
      ?.ports.map((p, i) =>
        endpoint(
          targets.find((d) => d.id === device)!,
          i,
        ),
      )
      .filter((k) => !connectionError(s, sel.id, k)) || []
  return (
    <fieldset disabled={!write}>
      <h4>{supply ? 'Cabo de energia · ' + supply : 'Nova conexão'}</h4>
      <Field
        label="Rack de destino"
        value={rack}
        options={s.racks.map((a) => [
          a.id,
          s.places.find((p) => p.id === a.place)?.unit + ' / ' + rackTitle(a),
        ])}
        onSave={(v) => {
          setRack(v)
          setDevice('')
          set('')
        }}
      />
      {s.racks.length === 1 && <B icon="Plus" text="Criar outro rack" onClick={() => open('new')} />}
      <Field
        label="Equipamento de destino"
        value={device}
        options={[
          ['', 'Escolha um equipamento'],
          ...targets.map((a): [string, string] => [a.id, a.name + ' · ' + locationLabel(a)]),
        ]}
        onSave={(v) => {
          setDevice(v)
          set('')
        }}
      />
      {device && (
        <Field
          label="Porta de destino"
          value={dest}
          options={[
            ['', options.length ? 'Escolha uma porta' : 'Sem portas compatíveis livres'],
            ...options.map((k): [string, string] => {
              const { p } = resolve(s, k)
              return [k, connectorName(p.kind) + ' · ' + p.label + (p.rear ? ' · traseira' : '')]
            }),
          ]}
          onSave={set}
        />
      )}
      <B
        primary
        disabled={!dest}
        icon={supply ? 'Zap' : 'Cable'}
        text={rack === r.id ? 'Conectar' : 'Conectar racks'}
        onClick={() => {
          const c = newLink(s, sel.id, dest)
          if (
            change('Conectar ' + locationOf(s, sel.id) + ' → ' + locationOf(s, dest), (x) => x.links.push(c))
          )
            select({ kind: 'link', id: c.id })
        }}
      />
    </fieldset>
  )
}
function LinkFields({
  ask,
  s,
  r,
  logical,
  back,
  wire: c,
  together,
  change,
  select,
  write,
  open,
  sel,
}: InspectorProps & { wire: Link }) {
  const power = powerCable(s, c)
  const origin = s.racks.find((a) => a.id === resolve(s, c.a).d.rack)!
  const anchor = together && origin.place === r.place ? origin : r
  const view = routeView(s, anchor, c, logical, back)
  const points = routePoints(c, view)
  const edit = (fn: (l: Link) => void) =>
    change('Cabo ' + c.tag, (x) => fn(x.links.find((l) => l.id === c.id)!))
  return (
    <section>
      <h4>
        {power ? 'Cabo de energia ' + power : 'Conexão'} {c.tag}
      </h4>
      {c.legacyPower && (
        <p className="danger">
          Ligação antiga entre conectores do mesmo tipo. Mova uma ponta para uma entrada ou saída compatível.
        </p>
      )}
      {[c.a, c.b].map((k, i) => (
        <B
          key={k}
          className="route"
          icon={power ? 'Zap' : i ? 'ArrowRight' : 'EthernetPort'}
          text={locationOf(s, k)}
          onClick={() => select({ kind: 'port', id: k })}
        />
      ))}
      {sel.kind === 'link' && (
        <B icon="QrCode" text="Imprimir etiqueta do cabo" onClick={() => open('label')} />
      )}
      {c.demo && (
        <div className="notice">
          <Icon name="Info" />
          Conexão ilustrativa
        </div>
      )}
      <fieldset disabled={!write}>
        <div className="fields">
          <Field label="Etiqueta" value={c.tag} onSave={(v) => edit((l) => (l.tag = v))} />
          <Field label="Metros" value={c.length} onSave={(v) => edit((l) => (l.length = v))} />
        </div>
        <Field
          label="Classificação e cor"
          disabled={!!power}
          value={c.category}
          options={s.categories.filter((a) => !!a.power === !!power).map((a) => [a.id, a.name])}
          onSave={(v) =>
            edit((l) => {
              l.category = v
              delete l.tint
            })
          }
        />
        <div className="line">
          <label className="inline">
            Cor
            <input
              type="color"
              value={c.tint || s.categories.find((a) => a.id === c.category)!.color}
              onChange={(e) => edit((l) => (l.tint = e.target.value))}
            />
          </label>
          <B text="Cor da classe" disabled={!c.tint} onClick={() => edit((l) => delete l.tint)} />
        </div>
        <div className="fields">
          <Field
            label="Espessura"
            value={c.width}
            type="number"
            min={1}
            max={14}
            onSave={(v) => edit((l) => (l.width = +v))}
          />
          <Field label="Feixe" value={c.group} onSave={(v) => edit((l) => (l.group = v))} />
        </div>
        <Field
          label="Observações"
          value={c.notes}
          type="textarea"
          onSave={(v) => edit((l) => (l.notes = v))}
        />
        <label className="inline">
          <input type="checkbox" checked={c.demo} onChange={() => edit((l) => (l.demo = !l.demo))} />
          Ilustrativa
        </label>
        <h4>Roteamento · {logical ? 'Topologia' : back ? 'Traseira' : 'Frente'}</h4>
        <small>
          Arraste a ponta para trocar de porta ou o meio para ajustar a curva. Clique duas vezes no cabo para
          limpar as curvas desta vista ou em um ponto para apagar só aquele ponto.
        </small>
        <B
          icon="Route"
          text={points?.length ? 'Limpar curvas (' + points.length + ')' : 'Traçado livre'}
          disabled={!!points && !points.length}
          onClick={() => {
            edit((l) => {
              freeRoute(l, view).length = 0
            })
            select({ kind: 'link', id: c.id })
          }}
        />
        {points && <small>Traçado livre ativo. Shift + arrastar move todos os pontos desta vista.</small>}
        {!logical &&
          s.devices
            .filter((d) => d.rack === anchor.id && guides.includes(d.kind))
            .map((d) => (
              <label className="inline" key={d.id}>
                <input
                  type="checkbox"
                  checked={!points && c.via.includes(d.id)}
                  onChange={() =>
                    edit((l) => {
                      resetRoute(l, view)
                      l.via =
                        !points && l.via.includes(d.id)
                          ? l.via.filter((k) => k !== d.id)
                          : [...(points ? l.via.filter((k) => k !== d.id) : l.via), d.id]
                    })
                  }
                />
                {d.name}
              </label>
            ))}
        <B
          icon="Route"
          text="Rota automática"
          onClick={() =>
            edit((l) => {
              resetRoute(l, view)
              if (!logical) {
                l.via = l.via.filter((k) => !s.devices.some((d) => d.id === k && d.rack === anchor.id))
                l.group = ''
              }
            })
          }
        />
        <B
          icon="Unplug"
          className="danger"
          text="Desconectar"
          onClick={async () => {
            if (
              (await ask(
                'Desconectar ' + c.tag + '?',
                describe(s, c.a) + ' ↔ ' + describe(s, c.b),
                'Desconectar',
              )) &&
              change('Desconectar ' + c.tag, (x) => (x.links = x.links.filter((l) => l.id !== c.id)))
            )
              select(rackSel)
          }}
        />
      </fieldset>
    </section>
  )
}
