import {
  make,
  makePort,
  endpoint,
  W,
  U,
  canPlace,
  type State,
  type Template,
  type Marking,
  type Port,
  type Device,
} from './model.ts'

export const radioPorts = ['SMA', 'RP-SMA', 'Coaxial F']
export const editablePanel = (t: Template) =>
  ['custom', 'switch', 'router', 'gateway', 'modem', 'ont', 'firewall', 'dvr'].includes(t.kind)
export type Panel = Template & { panel: Marking[] }
export type Draft = { t: Panel; origins: (number | null)[] }

export function mark(kind: Marking['kind'], x: number, y: number, label = '', color = '#edf5ff'): Marking {
  return {
    kind,
    x,
    y,
    label,
    color,
    rear: false,
    size: { led: 6, text: 9, brand: 14, vent: 55 }[kind],
    bold: kind === 'brand',
  }
}
export function preset(code: string): Panel {
  const base = {
    ...make('Equipamento personalizado', 'switch', 0, '', '', 1, W, '#263345'),
    panel: [] as Marking[],
  }
  if (code === 'blank') return { ...base, kind: 'custom' }
  if (code === 'router') {
    const ports = Array.from({ length: 5 }, (_, i) => ({
      ...makePort(i, 158 + i * 24, 61),
      label: i ? 'LAN ' + i : 'WAN',
      showLabel: true,
    }))
    return {
      ...base,
      kind: 'router',
      name: 'Roteador Wi-Fi',
      w: 330,
      h: 2,
      ports: [
        ...ports,
        { ...makePort(5, 28, 77, 'RP-SMA'), label: 'ANT 1', aerial: 'right' },
        { ...makePort(6, 302, 77, 'RP-SMA'), label: 'ANT 2', aerial: 'left' },
        { ...makePort(7, 40, 50, 'DC', true), label: '12 V', showLabel: true },
        { ...makePort(8, 74, 50, 'USB', true), label: 'USB', showLabel: true },
      ],
      panel: [
        mark('brand', 104, 28),
        mark('led', 72, 62, 'PWR', '#5ff3a1'),
        mark('led', 101, 62, 'Wi-Fi', '#39beff'),
        mark('vent', 226, 26),
        { ...mark('vent', 225, 50), rear: true, size: 124 },
      ],
    }
  }
  const n = Number(code) || 8
  const rows = n > 16 ? 2 : 1
  const pitch = n === 48 ? 19 : n === 24 ? 22 : n === 16 ? 21 : 25
  base.ports = Array.from({ length: n }, (_, i) => ({
    ...makePort(i, 510 - (n / rows - 1 - Math.floor(i / rows)) * pitch, rows === 1 ? 22 : 15 + (i % 2) * 19),
    showLabel: rows === 1,
  }))
  base.ports.push({ ...makePort(n, 34, 23, 'Entrada AC', true), label: 'AC IN', showLabel: true })
  base.panel =
    n === 48
      ? [{ ...mark('brand', 32, 24), size: 6 }]
      : [
          mark('brand', 78, 23),
          mark('led', 160, 21, 'PWR', '#53f39c'),
          ...(n === 16 ? [] : [mark('led', 188, 21, 'SYS', '#3bc4ff')]),
          ...(n === 8 ? [mark('vent', 251, 25)] : []),
        ]
  return base
}

// Uma cópia de biblioteca nunca recebe a identidade ou os dados privados do equipamento.
export function draftOf(source: Template): Draft {
  const { name, brand, model, w, h, kind, color } = source
  const panel =
    source.panel ?? (w >= 140 ? [{ ...mark('brand', w / 2, h * U - 9, '', contrast(color)), size: 8 }] : [])
  return {
    t: {
      name,
      brand,
      model,
      w,
      h,
      kind,
      color,
      ports: structuredClone(source.ports),
      panel: structuredClone(panel),
    },
    origins: source.ports.map((_, i) => i),
  }
}
export function contrast(color: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))
  return 0.299 * r + 0.587 * g + 0.114 * b > 148 ? '#172437' : '#edf5ff'
}
export function libraryCopy(t: Panel): Panel {
  return { ...t, ports: t.ports.map((p) => ({ ...p, meta: {} })) }
}
export function updatePanel(s: State, id: string, { t, origins }: Draft) {
  const d = s.devices.find((v) => v.id === id)!
  const moved = new Map<string, string>()
  const used = new Set(s.links.flatMap((l) => [l.a, l.b]))
  d.ports.forEach((old, i) => {
    const key = endpoint(d, i),
      j = origins.indexOf(i)
    if (used.has(key) && (j === -1 || t.ports[j].kind !== old.kind))
      throw Error('Desconecte a porta ' + old.label + ' antes de removê-la ou trocar o conector.')
    if (j !== -1) moved.set(key, endpoint(d, j))
  })
  const next: Device = { ...d, ...t, meta: { ...d.meta } }
  if (d.meta.uplink) {
    const j = origins.indexOf(Number(d.meta.uplink))
    if (j < 0) delete next.meta.uplink
    else next.meta.uplink = String(j)
  }
  if (!canPlace(s, next)) throw Error('As novas dimensões não cabem na posição atual do rack.')
  for (const l of s.links) {
    l.a = moved.get(l.a) ?? l.a
    l.b = moved.get(l.b) ?? l.b
  }
  Object.assign(d, next)
}

export function caption(t: Template, m: Marking) {
  return m.kind === 'brand'
    ? t.brand || (t.kind === 'switch' ? 'SWITCH' : t.kind === 'router' ? 'Wi-Fi' : t.name)
    : m.label
}
export function bounds(t: Template, p: Marking | Port) {
  if ('meta' in p) return { w: 18, h: 16 }
  if (p.kind === 'vent') return { w: p.size, h: 16 }
  if (p.kind === 'led') return { w: p.size + 3, h: p.size + 3 }
  return {
    w: Math.min(
      t.w - 4,
      p.kind === 'brand' ? 124 : Infinity,
      Math.max(10, caption(t, p).length * p.size * (p.bold ? 0.62 : 0.56)),
    ),
    h: p.size * 1.25,
  }
}

export type Part = Port | Marking
export function place(t: Template, p: Part, x: number, y: number) {
  const b = bounds(t, p)
  const marginX = Math.min(t.w / 2, b.w / 2 + 1),
    marginY = Math.min((t.h * U) / 2, b.h / 2 + 2)
  p.x = Math.max(marginX, Math.min(t.w - marginX, Math.round(x)))
  p.y = Math.max(marginY, Math.min(t.h * U - marginY, Math.round(y)))
}
// Encontre um espaço livre na face visível.
export function insertPart(draft: Draft, p: Part, rear: boolean) {
  const { t, origins } = draft
  const list: Part[] = [...t.ports, ...t.panel].filter((a) => a.rear === rear)
  const b = bounds(t, p)
  p.rear = rear
  const startY = 'meta' in p && p.aerial && p.aerial !== 'socket' ? t.h * U - 13 : Math.min(23, (t.h * U) / 2)
  for (const cy of [startY, ...Array.from({ length: Math.ceil((t.h * U) / 10) }, (_, j) => 12 + j * 10)]) {
    for (let cx = t.w >= 100 ? 27 : 12; cx < t.w + 12; cx += 5) {
      place(t, p, rear ? t.w - cx : cx, cy)
      if (
        t.w >= 100 &&
        (p.x - b.w / 2 < 14 || p.x + b.w / 2 > t.w - 14) &&
        Math.abs(p.y - (t.h * U) / 2) < b.h / 2 + 4
      )
        continue
      if (
        list.some((a) => {
          const size = bounds(t, a)
          return Math.abs(p.x - a.x) < (b.w + size.w) / 2 + 3 && Math.abs(p.y - a.y) < (b.h + size.h) / 2 + 3
        })
      )
        continue
      if ('meta' in p) {
        origins.push(null)
        return 'p' + (t.ports.push(p) - 1)
      }
      return 'm' + (t.panel.push(p) - 1)
    }
  }
  return ''
}

export type Bank = {
  count: number
  kind: string
  columns: number
  pitch: number
  prefix: string
  first: number
}
export function arrange(draft: Draft, rear: boolean, options: Bank): Draft {
  const next = structuredClone(draft)
  const { t, origins } = next
  const { count, kind, columns, pitch, prefix, first } = options
  const indices = t.ports.flatMap((p, i) => (p.rear === rear ? [i] : []))
  if (count + t.ports.length - indices.length > 200) throw Error('O equipamento comporta até 200 portas.')
  const cols = Math.min(columns, count),
    rows = count ? Math.ceil(count / cols) : 0
  const left = t.w - 30 - (cols - 1) * pitch
  if (count && (left < 12 || rows * 19 + 3 > t.h * U))
    throw Error('As portas não cabem. Ajuste a altura, a largura ou as colunas.')
  for (let j = 0; j < count; j++) {
    const x = left + (j % cols) * pitch
    const y = (t.h * U) / 2 + (Math.floor(j / cols) - (rows - 1) / 2) * 19 - (rows === 1 ? 3 : 0)
    const p = t.ports[indices[j]] ?? makePort(j, x, y, kind || 'RJ45', rear)
    if (indices[j] === undefined) {
      t.ports.push(p)
      origins.push(null)
    }
    if (kind) {
      p.kind = kind
      if (!radioPorts.includes(kind)) delete p.aerial
    }
    if (prefix || indices[j] === undefined) p.label = prefix + String(first + j).padStart(2, '0')
    p.x = rear ? t.w - x : x
    p.y = y
    p.showLabel = rows === 1
  }
  for (const i of indices.slice(count).reverse()) {
    t.ports.splice(i, 1)
    origins.splice(i, 1)
  }
  return next
}
