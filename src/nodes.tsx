import { LogoField } from './logos'
import proxmox from './logos/proxmox.svg'
import vmware from './logos/vmware.png'
import { useState } from 'react'
import { type InspectorProps } from './inspector'
import { Button as B, Icon } from './ui'
import {
  type NodeKind,
  type Annotation,
  nodeTypes,
  nodeType,
  nativeNode,
  canHost,
  id,
  rackTitle,
} from './model.ts'

type Props = InspectorProps & { close: () => void; param?: string }
export function NewNode({ s, r, change, close, onGuest, param }: Props & { onGuest: (key: string) => void }) {
  const [kind, setKind] = useState<NodeKind>(param ? 'lxc' : 'proxmox')
  const [logo, chooseLogo] = useState('')
  const [, label, , count] = nodeType(kind)!
  const guest = kind === 'vm' || kind === 'lxc'
  const hosts = s.devices.filter((d) => d.rack === r.id && canHost(d, kind))
  const gateway = ['zigbee', 'zwave', 'ap'].includes(kind)
  return (
    <form
      className="nodeForm"
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        const name = String(form.get('name')).trim()
        const d = nativeNode(
          kind,
          name || (logo === 'none' ? '' : logo) || label,
          r.id,
          Number(form.get('ports')),
          hosts.find((h) => h.id === form.get('host')),
          String(form.get('radio')),
        )
        const ip = String(form.get('ip')).trim()
        if (ip) d.meta.ip = ip
        if (logo) d.meta.logo = logo
        if (change('Adicionar ' + label + ' · ' + d.name, (x) => x.devices.push(d))) {
          close()
          onGuest(d.id)
        }
      }}
    >
      <small>Topologia · {rackTitle(r)}</small>
      <div className="nodeKinds">
        {nodeTypes.map(([k, title, icon]) => (
          <button
            type="button"
            key={k}
            aria-pressed={kind === k}
            onClick={() => {
              setKind(k)
              chooseLogo('')
            }}
          >
            {k === 'proxmox' ? (
              <img src={proxmox} width={20} height={20} alt="" />
            ) : k === 'server' && kind === k && logo === 'VMware' ? (
              <img src={vmware} width={20} height={20} alt="" />
            ) : (
              <Icon name={icon} size={20} />
            )}
            {title}
          </button>
        ))}
      </div>
      <div className="fields">
        <label>
          Nome do nó
          <input name="name" maxLength={100} placeholder={label} />
        </label>
        <label>
          Endereço IP (opcional)
          <input name="ip" maxLength={80} placeholder="192.168.1.10" />
        </label>
        {kind !== 'proxmox' && <LogoField value={logo} change={chooseLogo} />}
        {guest && !!hosts.length && (
          <label>
            Host
            <select name="host" key={kind} defaultValue={param || hosts[0].id}>
              {hosts.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {kind === 'iot' && (
          <label>
            Conexão
            <select name="radio">
              {['Wi-Fi', 'Zigbee', 'Z-Wave', 'RJ45', 'Energia'].map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          {guest ? 'Interfaces virtuais' : gateway ? 'Portas (inclui 1 RJ45)' : 'Quantidade de portas'}
          <input
            key={kind}
            type="number"
            name="ports"
            defaultValue={count}
            required
            min={gateway ? 2 : 1}
            max={guest ? 8 : 48}
          />
        </label>
      </div>
      {guest && !hosts.length ? (
        <div className="row">
          <span>
            Crie um host {kind === 'lxc' ? 'Proxmox ' : ''}neste rack para hospedar{' '}
            {kind === 'vm' ? 'a VM' : 'o container'}.
          </span>
          <B
            text="Criar Proxmox"
            onClick={() => {
              chooseLogo('')
              setKind('proxmox')
            }}
          />
        </div>
      ) : (
        <div className="row">
          <small className="grow">
            {gateway
              ? 'A primeira porta é de rede e as demais são ' + (kind === 'ap' ? 'Wi-Fi' : label) + '.'
              : 'Este nó aparece na topologia e não ocupa espaço físico.'}
          </small>
          <B type="submit" primary icon="Plus" text="Adicionar nó" />
        </div>
      )}
    </form>
  )
}

export function Notes({ s, r, open, write }: Props) {
  const [q, search] = useState('')
  const notes = (s.notes ?? []).filter((n) => n.rack === r.id)
  const target = (n: Annotation) => s.devices.find((d) => d.id === n.device)?.name || rackTitle(r)
  const matches = notes.filter((n) =>
    [n.title, n.text, target(n)].join(' ').toLowerCase().includes(q.trim().toLowerCase()),
  )
  return (
    <>
      <div className="row">
        <h4 className="grow">{rackTitle(r)}</h4>
        {write && <B primary icon="Plus" text="Nova anotação" onClick={() => open('note')} />}
      </div>
      {!!notes.length && (
        <input
          type="search"
          placeholder="Buscar por texto ou equipamento"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
      )}
      {!matches.length && (
        <p>{notes.length ? 'Nenhuma anotação encontrada.' : 'Nenhuma anotação neste rack.'}</p>
      )}
      {matches.map((n) => (
        <button
          className="item"
          key={n.id}
          onClick={() => open('note:' + n.id)}
          style={{ borderLeft: '4px solid ' + n.color }}
        >
          <div className="grow">
            {n.title}
            <small>
              {target(n)} · {n.text.slice(0, 80)}
            </small>
          </div>
          <Icon name="ChevronRight" />
        </button>
      ))}
    </>
  )
}

export function EditNote({
  ask,
  s,
  r,
  open,
  change,
  write,
  close,
  param,
  attached,
}: Props & { attached: boolean }) {
  const old = s.notes?.find((n) => n.id === param)
  const [color, paint] = useState(old?.color ?? '#dc9120')
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!write) return
        const f = new FormData(e.currentTarget)
        const note: Annotation = {
          ...old,
          id: old?.id ?? id(),
          rack: r.id,
          title: String(f.get('title')).trim(),
          text: String(f.get('body')).trim(),
          device: String(f.get('device')) || undefined,
          color,
        }
        if (
          change((old ? 'Editar' : 'Adicionar') + ' anotação · ' + note.title, (x) => {
            const notes = (x.notes ??= [])
            if (old) notes[notes.findIndex((n) => n.id === old.id)] = note
            else notes.push(note)
          })
        )
          close()
      }}
    >
      <fieldset disabled={!write}>
        <label>
          Título
          <input
            name="title"
            maxLength={80}
            required
            pattern=".*\S.*"
            defaultValue={old?.title}
            placeholder="Ex. Manutenção do link"
          />
        </label>
        <label>
          Texto
          <textarea
            name="body"
            maxLength={2000}
            rows={5}
            defaultValue={old?.text}
            placeholder="Escreva os detalhes aqui…"
          />
        </label>
        <label>
          Vincular a
          <select name="device" defaultValue={old?.device ?? (attached ? param : '')}>
            <option value="">Rack · {rackTitle(r)}</option>
            {s.devices
              .filter((d) => d.rack === r.id && d.ports.length)
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
          </select>
        </label>
        <div className="row">
          {[
            ['Âmbar', '#dc9120'],
            ['Azul', '#2463ed'],
            ['Verde', '#108269'],
            ['Roxo', '#8455c8'],
            ['Vermelho', '#ce4559'],
          ].map(([name, c]) => (
            <button
              key={c}
              type="button"
              title={name}
              aria-label={name}
              aria-pressed={color === c}
              className="noteColor"
              style={{ background: c }}
              onClick={() => paint(c)}
            >
              {color === c && <Icon name="Check" />}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="row">
        {old && write && (
          <B
            className="danger"
            icon="Trash2"
            label="Excluir anotação"
            onClick={async () => {
              if (
                (await ask(
                  'Excluir anotação?',
                  'A anotação “' + old.title + '” será removida do rack.',
                  'Excluir',
                )) &&
                change('Excluir anotação · ' + old.title, (x) => {
                  x.notes = x.notes?.filter((n) => n.id !== old.id)
                })
              )
                close()
            }}
          />
        )}
        <B text="Anotações" onClick={() => open('notes')} />
        <div className="grow" />
        {write && <B primary type="submit" text="Salvar anotação" />}
      </div>
    </form>
  )
}
