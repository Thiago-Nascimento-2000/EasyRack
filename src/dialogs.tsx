import { NewNode, Notes, EditNote } from './nodes'
import { OwnAccount } from './admin'
import { useState } from 'react'
import { type InspectorProps, rackSel } from './inspector'
import { Icon, Button as B, Field, Modal, type ProjectData, errMsg } from './ui'
import {
  type State,
  type Place,
  type Rack,
  rackTitle,
  type Device,
  guest,
  isGuest,
  powerCable,
  hostKinds,
  locationOf,
  id,
  locationLabel,
  describe,
  endpoint,
  resolve,
  removeDevice,
  validate,
} from './model.ts'
import { Thumbnail } from './hardware'
import { Designer } from './designer'
import { sticker, assetUrl, download, diagram, workbook } from './output'
type Props = InspectorProps & {
  onGuest: (key: string) => void
  view: string
  close: () => void
  notify: (s: string) => void
  svg: SVGSVGElement | null
  history: ProjectData['history']
  user: ProjectData['user']
  jump: (id: string) => void
  logout: () => void
}
const names: Record<string, string> = {
  node: 'Novo nó',
  notes: 'Anotações',
  note: 'Anotação',
  annotate: 'Anotação',
  vm: 'Nova máquina virtual',
  new: 'Novo rack',
  rack: 'Configurar rack',
  racks: 'Racks e ambientes',
  place: 'Novo ambiente',
  sites: 'Locais',
  custom: 'Novo equipamento',
  template: 'Editar modelo',
  panel: 'Editar painel do equipamento',
  maintenance: 'Registro de manutenção',
  label: 'Etiqueta de identificação',
  export: 'Exportar',
  palette: 'Classificações dos cabos',
  links: 'Conexões',
  search: 'Pesquisa global',
  inventory: 'Inventário',
  history: 'Histórico de alterações',
  account: 'Minha conta',
  shortcuts: 'Atalhos e gestos',
  class: 'Conexões',
  service: 'Manutenções',
}
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
export function Dialogs(pr: Props) {
  const { view, close, open, s, r, select, sel, change, write, user, notify, jump } = pr
  const [baseMode, param] = view.split(':')
  const [addingPlace, setAddingPlace] = useState(false)
  const mode = addingPlace ? 'place' : baseMode
  const [q, query] = useState(''),
    [error, err] = useState('')
  const d = s.devices.find((a) => a.id === sel.id),
    cable = s.links.find((c) => c.id === sel.id)
  const item =
    sel.kind === 'port'
      ? { id: sel.id, name: describe(s, sel.id) }
      : cable
        ? { id: cable.id, name: cable.tag }
        : d || r
  const hosts = s.devices.filter((a) => a.rack === r.id && hostKinds.includes(a.kind))
  const [host, setHost] = useState(param || hosts[0]?.id || '')
  const [rack, setRack] = useState<Rack>(
    baseMode === 'new'
      ? { id: id(), name: '', units: 12, place: param || r.place }
      : { ...r, place: param || r.place },
  )
  const [site, setSite] = useState<Place>(
    (baseMode === 'place' && s.places.find((p) => p.id === param)) || {
      id: id(),
      company: '',
      unit: '',
      sector: '',
      room: '',
    },
  )
  const selectedPlace = s.places.find((p) => p.id === rack.place)!
  const [cats, setCats] = useState(s.categories)
  const run = async (fn: () => Promise<void>) => {
    try {
      err('')
      await fn()
    } catch (e) {
      err(errMsg(e))
    }
  }
  const matches = (...v: unknown[]) => norm(JSON.stringify(v)).includes(norm(q))
  const matchingRacks = s.racks.filter((a) =>
    matches(
      a.name,
      a.label,
      s.places.find((p) => p.id === a.place),
    ),
  )
  const devs = s.devices.filter((a) =>
    matches(
      mode === 'search' ? { ...a, ports: undefined } : a,
      rackTitle(s.racks.find((b) => b.id === a.rack)!),
    ),
  )
  const wires = s.links.filter(
    (l) =>
      (mode !== 'class' || l.category === param) &&
      (mode !== 'class' || [l.a, l.b].some((k) => resolve(s, k).d.rack === r.id)) &&
      matches(l, locationOf(s, l.a), locationOf(s, l.b)),
  )
  const cat = s.categories.find((c) => c.id === param)
  const next = (kind: 'link' | 'port' | 'device', id: string) => {
    close()
    select({ kind, id })
  }
  const head =
    mode === 'class'
      ? cat?.name || 'Conexões'
      : baseMode === 'place' && param
        ? 'Editar ambiente'
        : names[mode]
  const exportExcel = () =>
    download(
      'Inventário.xlsx',
      workbook(s),
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    )
  return (
    <Modal
      name={head}
      close={close}
      wide={['node', 'inventory', 'custom', 'links', 'class', 'search'].includes(mode)}
    >
      {error && (
        <p className="danger" role="alert">
          {error}
        </p>
      )}
      {mode === 'node' && write && <NewNode {...pr} param={param} />}
      {mode === 'notes' && <Notes {...pr} />}
      {(mode === 'note' || mode === 'annotate') && (
        <EditNote {...pr} attached={mode === 'annotate'} param={param} />
      )}
      {mode === 'vm' &&
        (hosts.length ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget),
                vm = guest(
                  hosts.find((h) => h.id === host)!,
                  String(f.get('vm')),
                  Number(f.get('nics')),
                )
              vm.meta.ip = String(f.get('ip'))
              vm.meta.vlan = String(f.get('vlan'))
              if (change('Cadastrar VM ' + vm.name, (x) => x.devices.push(vm))) {
                close()
                pr.onGuest(vm.id)
              }
            }}
          >
            <Field
              label="Host físico"
              options={hosts.map((h) => [h.id, h.name + ' · ' + locationLabel(h)])}
              value={host}
              onSave={setHost}
            />
            <label>
              Nome da VM
              <input autoFocus required name="vm" maxLength={70} />
            </label>
            <label>
              Interfaces de rede virtuais
              <input type="number" min="1" max="8" defaultValue="1" required name="nics" />
            </label>
            <div className="fields">
              <label>
                IP
                <input name="ip" />
              </label>
              <label>
                VLAN
                <input name="vlan" />
              </label>
            </div>
            <small>O vínculo com o host aparece tracejado na topologia. A VM ocupa 0U.</small>
            <B type="submit" primary text="Criar máquina virtual" />
          </form>
        ) : (
          <>
            <p>Adicione um host KVM, servidor, NAS ou computador ao rack antes de cadastrar uma VM.</p>
            <B text="Voltar à biblioteca" onClick={close} />
          </>
        ))}
      {write && ['custom', 'template', 'panel'].includes(mode) && (
        <Designer
          {...{ s, change, close, notify }}
          device={mode === 'panel' ? d : undefined}
          index={mode === 'template' ? Number(param) : undefined}
          source={mode === 'template' ? s.custom[Number(param)] : undefined}
        />
      )}
      {(mode === 'racks' || mode === 'sites') && (
        <>
          <div className="line">
            <B active={mode === 'racks'} text="Racks" onClick={() => open('racks')} />
            <B active={mode === 'sites'} text="Ambientes" onClick={() => open('sites')} />
            {write && (
              <B
                icon="Plus"
                primary
                text={mode === 'racks' ? 'Novo rack' : 'Novo ambiente'}
                onClick={() => open(mode === 'racks' ? 'new' : 'place')}
              />
            )}
          </div>
          {mode === 'racks' && (
            <input
              type="search"
              placeholder="Buscar rack, etiqueta ou setor"
              aria-label="Buscar rack"
              value={q}
              onChange={(e) => query(e.target.value)}
            />
          )}
          {mode === 'racks' && !matchingRacks.length && <small>Nenhum rack encontrado.</small>}
          {s.places
            .filter((p) => mode === 'sites' || matchingRacks.some((a) => a.place === p.id))
            .map((p) => (
              <section key={p.id}>
                <div className="line">
                  <b className="grow">{[p.company, p.unit, p.sector, p.room].join(' / ')}</b>
                  {write && (
                    <B
                      icon="Plus"
                      label={'Adicionar rack em ' + p.room}
                      onClick={() => open('new:' + p.id)}
                    />
                  )}
                  {write && <B icon="Pencil" label="Editar ambiente" onClick={() => open('place:' + p.id)} />}
                </div>
                {mode === 'racks' &&
                  matchingRacks
                    .filter((a) => a.place === p.id)
                    .map((a) => (
                      <div className="rackRow" key={a.id}>
                        <button
                          className="item"
                          onClick={() => {
                            jump(a.id)
                            close()
                          }}
                        >
                          <Icon name="Server" />
                          <div className="grow">
                            <b>{a.name}</b>
                            {a.label && <small>{a.label}</small>}
                          </div>
                          <small>{a.units}U</small>
                          {r.id === a.id && <Icon name="Check" />}
                        </button>
                        {write && (
                          <B
                            icon="Pencil"
                            label={'Editar rack ' + a.name}
                            onClick={() => {
                              jump(a.id)
                              open('rack')
                            }}
                          />
                        )}
                      </div>
                    ))}
              </section>
            ))}
        </>
      )}
      {(mode === 'rack' || mode === 'new') && (
        <fieldset disabled={!write}>
          <label>
            Nome do rack
            <input
              value={rack.name}
              maxLength={70}
              onChange={(e) => setRack({ ...rack, name: e.target.value })}
            />
          </label>
          <label>
            Etiqueta do rack
            <input
              placeholder="Ex. Financeiro · 2º andar"
              maxLength={60}
              value={rack.label || ''}
              onChange={(e) => setRack({ ...rack, label: e.target.value })}
            />
          </label>
          <div className="rackSuggestions">
            <small>Usar</small>
            {Array.from(new Set([selectedPlace.sector, selectedPlace.room]))
              .filter(Boolean)
              .map((value) => (
                <B key={value} text={value} onClick={() => setRack({ ...rack, label: value.slice(0, 60) })} />
              ))}
          </div>
          <label>
            Altura em unidades (U)
            <input
              type="number"
              min="1"
              max="100"
              value={rack.units || ''}
              onChange={(e) => setRack({ ...rack, units: Number(e.target.value) })}
            />
          </label>
          <div className="row">
            {[6, 12, 16, 24, 42].map((n) => (
              <B
                key={n}
                text={n + 'U'}
                active={rack.units === n}
                onClick={() => setRack({ ...rack, units: n })}
              />
            ))}
          </div>
          <Field
            label="Ambiente"
            options={s.places.map((a) => [a.id, [a.company, a.unit, a.sector, a.room].join(' / ')])}
            value={rack.place}
            onSave={(place) => setRack({ ...rack, place })}
          />
          {mode === 'new' && s.racks.some((a) => a.place === rack.place) && (
            <small>O novo rack aparecerá ao lado dos demais racks de {selectedPlace.room}.</small>
          )}
          <B text="Novo ambiente" icon="Plus" onClick={() => setAddingPlace(true)} />
          <div className="line">
            {mode === 'rack' && (
              <B
                icon="Trash2"
                disabled={s.racks.length === 1}
                className="danger"
                text="Excluir"
                onClick={async () => {
                  if (
                    (await pr.ask(
                      'Excluir ' + r.name + '?',
                      'Os equipamentos, as conexões e as anotações deste rack também serão removidos.',
                      'Excluir rack',
                    )) &&
                    change('Excluir ' + r.name, (x) => {
                      x.devices
                        .filter((a) => a.rack === r.id)
                        .sort((a, b) => Number(isGuest(b)) - Number(isGuest(a)))
                        .forEach((a) => removeDevice(x, a.id))
                      if (x.notes) x.notes = x.notes.filter((n) => n.rack !== r.id)
                      x.racks = x.racks.filter((a) => a.id !== r.id)
                    })
                  ) {
                    jump(
                      (
                        s.racks.find((a) => a.id !== r.id && a.place === r.place) ||
                        s.racks.find((a) => a.id !== r.id)!
                      ).id,
                    )
                    close()
                  }
                }}
              />
            )}
            <B
              primary
              text={mode === 'rack' ? 'Salvar alterações' : 'Criar rack'}
              disabled={!rack.name.trim() || rack.units < 1 || rack.units > 100}
              onClick={() => {
                if (
                  change((mode === 'new' ? 'Criar ' : 'Atualizar ') + rackTitle(rack), (x) => {
                    const saved = { ...rack, name: rack.name.trim(), label: rack.label?.trim() }
                    if (saved.place !== r.place) {
                      saved.topology = undefined
                      saved.physical = undefined
                    }
                    if (mode === 'new') x.racks.push(saved)
                    else
                      Object.assign(
                        x.racks.find((v) => v.id === r.id)!,
                        saved,
                      )
                  })
                ) {
                  jump(rack.id)
                  close()
                }
              }}
            />
          </div>
        </fieldset>
      )}
      {mode === 'place' && (
        <fieldset disabled={!write}>
          {(['company', 'unit', 'sector', 'room'] as const).map((k, i) => (
            <label key={k}>
              {['Empresa', 'Unidade', 'Setor', 'Ambiente'][i]}
              <input list={k} value={site[k]} onChange={(e) => setSite({ ...site, [k]: e.target.value })} />
              <datalist id={k}>
                {Array.from(new Set(s.places.map((p) => p[k]))).map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </datalist>
            </label>
          ))}
          <div className="line">
            {addingPlace && <B text="Voltar ao rack" onClick={() => setAddingPlace(false)} />}
            {baseMode === 'place' && param && (
              <B
                text="Excluir"
                className="danger"
                disabled={s.racks.some((a) => a.place === site.id)}
                onClick={() => {
                  if (change('Excluir local', (x) => (x.places = x.places.filter((a) => a.id !== site.id))))
                    open('sites')
                }}
              />
            )}
            <B
              primary
              text="Salvar ambiente"
              disabled={Object.values(site).some((v) => !v.trim())}
              onClick={() => {
                if (
                  change(
                    'Salvar ambiente ' + site.room,
                    (x) => (x.places = [...x.places.filter((a) => a.id !== site.id), site]),
                  )
                ) {
                  if (addingPlace) {
                    setRack({ ...rack, place: site.id })
                    setAddingPlace(false)
                    setSite({ id: id(), company: '', unit: '', sector: '', room: '' })
                  } else open('sites')
                }
              }}
            />
          </div>
        </fieldset>
      )}
      {mode === 'palette' && (
        <fieldset disabled={!write}>
          {cats.map((c) => (
            <div key={c.id} className="row">
              <input
                aria-label="Cor da classificação"
                type="color"
                value={c.color}
                onChange={(e) =>
                  setCats(cats.map((v) => (v.id === c.id ? { ...c, color: e.target.value } : v)))
                }
              />
              <input
                aria-label="Classificação"
                value={c.name}
                onChange={(e) =>
                  setCats(cats.map((v) => (v.id === c.id ? { ...c, name: e.target.value } : v)))
                }
              />
              <B
                icon="Trash2"
                label="Excluir classe sem conexões"
                disabled={
                  c.power ||
                  cats.filter((v) => !v.power).length === 1 ||
                  s.links.some((l) => l.category === c.id)
                }
                onClick={() => setCats(cats.filter((v) => v.id !== c.id))}
              />
            </div>
          ))}
          <div className="line">
            <B
              text="Adicionar"
              icon="Plus"
              onClick={() => setCats([...cats, { id: id(), name: 'Nova classe', color: '#138dea' }])}
            />
            <B
              primary
              text="Salvar"
              onClick={() => {
                if (change('Editar classes de cabos', (x) => (x.categories = cats))) close()
              }}
            />
          </div>
        </fieldset>
      )}
      {['links', 'class', 'search', 'inventory'].includes(mode) && (
        <>
          <div className="row">
            <input
              autoFocus
              placeholder="Buscar rack, etiqueta, equipamento, IP, porta, cabo…"
              value={q}
              onChange={(e) => query(e.target.value)}
            />
            {mode === 'inventory' && <B icon="FileSpreadsheet" text="Excel" onClick={exportExcel} />}
          </div>
          {['search', 'inventory'].includes(mode) && (
            <>
              {mode === 'search' && matchingRacks.length > 0 && (
                <>
                  <h4>Racks · {matchingRacks.length}</h4>
                  {matchingRacks.map((a) => (
                    <button
                      key={a.id}
                      className="item"
                      onClick={() => {
                        jump(a.id)
                        close()
                      }}
                    >
                      <Icon name="Server" />
                      {rackTitle(a)}
                      <small>{a.units}U</small>
                    </button>
                  ))}
                </>
              )}
              <h4>Equipamentos · {devs.length}</h4>
              {devs.map((a) => (
                <button className="item" key={a.id} onClick={() => next('device', a.id)}>
                  <Thumbnail t={a} />
                  <div className="grow">
                    <b>{a.name}</b>
                    <small>
                      {[
                        a.brand,
                        a.model,
                        a.meta.asset,
                        a.meta.ip,
                        a.meta.extension && 'Ramal ' + a.meta.extension,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </div>
                  <small>
                    {rackTitle(s.racks.find((v) => v.id === a.rack)!)} ·{' '}
                    {isGuest(a)
                      ? locationLabel(a) + ' em ' + s.devices.find((h) => h.id === a.meta.host)?.name
                      : locationLabel(a)}
                  </small>
                  <Icon name="ChevronRight" />
                </button>
              ))}
            </>
          )}
          {mode === 'search' && q && (
            <>
              <h4>Portas</h4>
              {s.devices.flatMap((a) =>
                a.ports.map(
                  (p, i) =>
                    matches(p, a.name + ' ' + p.label) && (
                      <button className="item" key={a.id + i} onClick={() => next('port', endpoint(a, i))}>
                        <Icon name="EthernetPort" />
                        {describe(s, endpoint(a, i))}
                        <small>
                          {p.meta.ip} {p.meta.mac}
                        </small>
                      </button>
                    ),
                ),
              )}
            </>
          )}
          {mode !== 'inventory' && (
            <>
              <h4>Cabos · {wires.length}</h4>
              {wires.map((l) => (
                <button className="item" key={l.id} onClick={() => next('link', l.id)}>
                  <i
                    className="dot"
                    style={{ background: l.tint || s.categories.find((c) => c.id === l.category)?.color }}
                  />
                  {powerCable(s, l) && <Icon name="Zap" />}
                  <b>{l.tag}</b>
                  <span>
                    {locationOf(s, l.a)} → {locationOf(s, l.b)}
                  </span>
                  {l.demo && <small>Ilustrativo</small>}
                </button>
              ))}
              {!wires.length && <p>Nenhuma conexão encontrada.</p>}
            </>
          )}
        </>
      )}
      {mode === 'history' && (
        <>
          {!pr.history.length && <p>Nenhuma alteração registrada.</p>}
          {pr.history.map((e) => (
            <div className="entry" key={e.rev}>
              <b>{e.action}</b>
              <small>
                {new Date(e.at).toLocaleString('pt-BR')} · {e.actor} · v{e.rev}
              </small>
            </div>
          ))}
        </>
      )}
      {(mode === 'maintenance' || mode === 'service') && (
        <>
          {d && write && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const f = new FormData(e.currentTarget)
                if (
                  change('Manutenção de ' + d.name, (x) =>
                    x.maintenance.unshift({
                      name: d.name,
                      device: d.id,
                      date: String(f.get('date')),
                      notes: String(f.get('notes')),
                    }),
                  )
                )
                  e.currentTarget.reset()
              }}
            >
              <label>
                Data
                <input
                  name="date"
                  type="date"
                  defaultValue={new Date().toLocaleDateString('sv-SE')}
                  required
                />
              </label>
              <label>
                Serviço realizado
                <textarea name="notes" required maxLength={1900} />
              </label>
              <B primary type="submit" text="Registrar manutenção" />
            </form>
          )}
          {s.maintenance
            .filter((m) => mode === 'service' || m.device === d?.id)
            .map((m, i) => (
              <div className="entry" key={i}>
                <b>
                  {m.name} · {m.date}
                </b>
                <p>{m.notes}</p>
              </div>
            ))}
          {!s.maintenance.length && (
            <p>Ainda não há registros. Use o painel de um equipamento para registrar o serviço.</p>
          )}
        </>
      )}
      {mode === 'label' && (
        <>
          <div className="sticker">
            <img src={sticker(item)} alt="QR Code" />
            <div>
              <b>{item.name}</b>
              <p>
                {cable
                  ? locationOf(s, cable.a) + ' → ' + locationOf(s, cable.b)
                  : sel.kind === 'port'
                    ? r.name + ' · ' + resolve(s, sel.id).p.kind
                    : d
                      ? [r.name, locationLabel(d), d.meta.asset, d.meta.serial].filter(Boolean).join(' · ')
                      : [r.label, r.units + 'U', selectedPlace.sector, selectedPlace.room]
                          .filter(Boolean)
                          .filter((v, i, list) => list.indexOf(v) === i)
                          .join(' · ')}
              </p>
              <small>{assetUrl(item.id)}</small>
            </div>
          </div>
          <B primary icon="Printer" text="Imprimir etiqueta" onClick={() => window.print()} />
        </>
      )}
      {mode === 'export' && (
        <>
          <h4>Diagrama atual</h4>
          <div className="row">
            {['PDF', 'SVG', 'PNG'].map((f) => (
              <B
                key={f}
                className="outlineBtn grow"
                icon="Download"
                text={f}
                onClick={() =>
                  run(() =>
                    diagram(
                      pr.svg!,
                      pr.together ? selectedPlace.room : rackTitle(r),
                      f,
                      s.links.some((l) => l.demo),
                    ),
                  )
                }
              />
            ))}
          </div>
          <h4>Documentação</h4>
          <B
            className="item"
            icon="FileSpreadsheet"
            text="Inventário completo (.xlsx)"
            onClick={exportExcel}
          />
          <B className="item" icon="QrCode" text={'Etiqueta · ' + item.name} onClick={() => open('label')} />
          <B
            className="item"
            icon="Database"
            text="Baixar cópia do projeto (.json)"
            onClick={() => download('rackline.json', JSON.stringify(s, null, 2), 'application/json')}
          />
          {write && (
            <label>
              Restaurar projeto de um arquivo JSON
              <input
                type="file"
                accept=".json"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f)
                    run(async () => {
                      const v = validate(JSON.parse(await f.text()))
                      if (
                        (await pr.ask(
                          'Restaurar projeto?',
                          'O arquivo ' + f.name + ' substituirá os racks, as conexões e as anotações atuais.',
                          'Restaurar',
                        )) &&
                        change('Restaurar projeto', (x) => {
                          delete x.notes
                          Object.assign(x, v)
                        })
                      ) {
                        jump(v.racks[0].id)
                        close()
                      }
                    })
                }}
              />
            </label>
          )}
        </>
      )}
      {mode === 'shortcuts' && (
        <dl>
          {[
            ['Buscar', 'Ctrl / ⌘ K'],
            ['Desfazer / refazer', 'Ctrl / ⌘ Z / ⇧ Z'],
            ['Selecionar / mover / cabo', 'V / H / C'],
            ['Ajustar à tela', '0'],
            ['Sair da seleção', 'Esc'],
            ['Apagar seleção', 'Delete'],
            ['Zoom', 'Roda do mouse'],
            ['Mover rack', 'Arraste o título do rack com a ferramenta Selecionar'],
            ['Mover rack sobre uma peça', 'Alt / ⌥ + arrastar a peça'],
            ['Encaixar equipamento', 'Arraste da biblioteca'],
            ['Remover equipamento', 'Arraste para fora do rack'],
            ['Mover curvas juntas', 'Shift + arrastar o cabo'],
            ['Criar conexão', 'Arraste entre portas'],
            ['Trocar de porta', 'Arraste a ponta do cabo até uma porta livre'],
            ['Rota manual', 'Arraste o cabo'],
            ['Limpar curvas', 'Duplo clique no cabo'],
            ['Remover ponto de rota', 'Duplo clique no ponto'],
          ].map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {mode === 'account' && (
        <>
          <b>
            {user.name} · {user.role}
          </b>
          {user.role === 'admin' && (
            <B
              className="item"
              icon="Users"
              text="Usuários e permissões"
              onClick={() => location.assign('/admin')}
            />
          )}
          <B icon="Keyboard" className="item" text="Atalhos e gestos" onClick={() => open('shortcuts')} />
          <OwnAccount user={user} />
          <B className="danger" icon="LogOut" text="Sair da conta" onClick={pr.logout} />
        </>
      )}
    </Modal>
  )
}
