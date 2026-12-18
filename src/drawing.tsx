import {
  type State,
  type Rack,
  type Device,
  type XY,
  type Link,
  virtualLink,
  powerKind,
  powerCable,
  connectorName,
  cableAt,
  other,
  connectionError,
  topologyOnly,
  isGuest,
  nestedHost,
  nodeType,
  footprint,
  rackHeight,
  locationLabel,
  routeView,
  routePoints,
  rackTitle,
  resolve,
  endpoint,
  trace,
  U,
  W,
} from './model.ts'
import { logoFor } from './logos'
import { Icon } from './ui'
import { Definitions, Face, Body, Jack, Screw, apCircle } from './hardware'
export type Selection = { kind: 'device' | 'port' | 'link' | 'rack'; id: string }
export const top = (r: Rack, d: Device) => d.outside?.y ?? 28 + (r.units - d.u - d.h + 1) * U
export const left = (d: Device, back: boolean) => d.outside?.x ?? 55 + (back ? W - d.x - d.w : d.x)
const networkHeight = (d: Device) => 62 + Math.ceil(d.ports.length / 12) * 21
function deskPort(d: Device, index: number) {
  const { w, h } = footprint(d)
  return { x: w / 2 + (index - (d.ports.length - 1) / 2) * 48, y: h - 15 }
}
function DeviceOutline({ d, selected }: { d: Device; selected: boolean }) {
  const style = {
    className: 'outline',
    stroke: selected ? '#4696ff' : 'transparent',
    strokeWidth: 3,
    pointerEvents: 'none',
    fill: 'none',
  } as const
  if (d.kind === 'ap' && !d.panel && !d.outside) return <circle {...apCircle(d)} {...style} />
  const { w, h } = d.outside ? footprint(d) : { w: d.w, h: d.h * U }
  return <rect width={w} height={h} rx="2" {...style} />
}

function Desk({
  d,
  lit,
  found,
  back,
}: {
  d: Device
  lit: Record<string, string>
  found: Set<string>
  back: boolean
}) {
  const { w, h } = footprint(d)
  return (
    <g data-external={d.id}>
      <Body t={{ ...d, w, h: (h - 64) / U }} rear={back} />
      <rect x="0" y={h - 61} width={w} height="61" rx="7" fill="#172437" stroke="#536175" />
      <text
        y={h - 44}
        x={w / 2}
        textAnchor="middle"
        fontSize="14"
        fontWeight="bold"
        fill="#f4f8ff"
        textLength={d.name.length * 8 > w - 12 ? w - 12 : undefined}
        lengthAdjust="spacingAndGlyphs"
      >
        {d.name.slice(0, 30)}
      </text>
      {d.ports.map((p, i) => {
        const k = endpoint(d, i),
          pt = deskPort(d, i)
        return (
          <g key={i}>
            <text x={pt.x} y={h - 28} textAnchor="middle" fontSize="10" fontWeight="bold" fill="#c7daf7">
              {p.label.slice(0, 7)}
            </text>
            <Jack k={k} p={{ ...p, ...pt }} on={lit[k]} selected={found.has(k)} />
          </g>
        )
      })}
    </g>
  )
}
function rackLayout(s: State, r: Rack, logical: boolean, back: boolean) {
  const devices = s.devices.filter((d) => d.rack === r.id && (logical || !topologyOnly(d)))
  const nodes = logical ? devices.filter((d) => d.ports.length) : []
  const positions = new Map<string, XY>()
  let bottom = 0,
    right = 0
  const order = [
    'modem',
    'tower',
    'ont',
    'gateway',
    'router',
    'firewall',
    'switch',
    'patch',
    'outlet',
    'dvr',
    'ap',
  ]
  nodes.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
  const rows = [0, 0, 0]
  const heights = new Map<string, number>()
  const hosts = new Set(nodes.filter(nestedHost).map((d) => d.id))
  const nested = nodes.filter((d) => isGuest(d) && hosts.has(d.meta.host))
  const parents = nodes.filter((d) => !(isGuest(d) && hosts.has(d.meta.host)))
  parents.forEach((d, i) => {
    const col = i % 3
    const pt = d.node || { x: 60 + col * 340, y: 55 + rows[col] }
    positions.set(d.id, pt)
    let height = networkHeight(d)
    if (hosts.has(d.id))
      for (const child of nested.filter((v) => v.meta.host === d.id)) {
        positions.set(child.id, { x: pt.x + 12, y: pt.y + height })
        height += networkHeight(child) + 12
      }
    heights.set(d.id, height)
    rows[col] += height + 112
    bottom = Math.max(bottom, pt.y + height + 65)
    right = Math.max(right, pt.x + (hosts.has(d.id) ? 339 : 315))
  })
  const noteX = right || 60
  let noteY = 55
  const cards = (logical ? (s.notes ?? []) : [])
    .filter((n) => n.rack === r.id)
    .map((n) => {
      const target = nodes.find((d) => d.id === n.device)
      const lines = n.text.split('\n').flatMap((line) => line.match(/.{1,31}(?:\s+|$)|.{1,31}/gu) ?? [''])
      const shown = lines.slice(0, 6)
      if (lines.length > 6) shown[5] = shown[5].slice(0, 29) + '…'
      const height = 49 + shown.length * 17 + (target ? 23 : 0)
      const pt = n.position ?? { x: noteX, y: noteY }
      positions.set(n.id, pt)
      if (Math.abs(pt.x - noteX) < 280) noteY = Math.max(noteY, pt.y + height + 24)
      bottom = Math.max(bottom, pt.y + height + 45)
      right = Math.max(right, pt.x + 315)
      return { n, pt, height, shown, target }
    })
  // A guia é a mesma nas duas faces. Só a posição horizontal se espelha.
  function passage(link: Link, farIndex: number) {
    const guide =
      devices.find((g) => g.kind === 'vertical' && link.via.includes(g.id)) ??
      devices.find((g) => g.kind === 'vertical' && g.x > W / 2) ??
      devices.find((g) => g.kind === 'vertical')
    if (!guide) return
    return {
      id: guide.id,
      x: left(guide, back) + guide.w / 2,
      y: top(r, guide) + Math.min(guide.h * U - 10, 20 + (farIndex % 8) * 18),
    }
  }
  function pos(k: string) {
    const { d, i, p } = resolve(s, k)
    if (d.rack !== r.id) {
      const external = s.links.filter(
        (l) =>
          [l.a, l.b].some((v) => resolve(s, v).d.rack === r.id) &&
          [l.a, l.b].some((v) => resolve(s, v).d.rack !== r.id),
      )
      const index = external.findIndex((l) => l.a === k || l.b === k)
      const room = logical ? Math.max(330, bottom - 65) : r.units * U
      return {
        x: logical ? Math.max(630, right - 18) : 628,
        y: 36 + index * Math.min(32, (room - 24) / external.length),
      }
    }
    if (logical) {
      const q = positions.get(d.id)!
      return { x: q.x + 20 + (i % 12) * 20, y: q.y + 60 + Math.floor(i / 12) * 21 }
    }
    if (d.outside) {
      const pt = deskPort(d, i)
      return { x: d.outside.x + pt.x, y: d.outside.y + pt.y }
    }
    // Um cabo que troca de face entra pela guia lateral. A outra ponta é exibida na face oposta.
    if (p.rear !== back) {
      const c = cableAt(s, k)
      const guide = c && passage(c, resolve(s, other(c, k)).i)
      return guide ?? { x: back ? 65 : 585, y: top(r, d) + d.h * 25 }
    }
    return { x: left(d, back) + (back ? d.w - p.x : p.x), y: top(r, d) + p.y }
  }
  let minX = 0,
    minY = 0,
    maxX = 650,
    maxY = rackHeight(r)
  if (!logical)
    for (const d of devices) {
      if (!d.outside) continue
      const { x, y } = d.outside,
        { w, h } = footprint(d)
      minX = Math.min(minX, x - 40)
      minY = Math.min(minY, y - 38)
      maxX = Math.max(maxX, x + w + 40)
      maxY = Math.max(maxY, y + h + 64)
    }
  return {
    minX,
    minY,
    devices,
    nodes: [...parents, ...nested],
    heights,
    hosts,
    cards,
    positions,
    passage,
    pos,
    width: logical ? Math.max(650, right) : maxX - minX,
    height: logical ? Math.max(440, bottom) : maxY - minY,
  }
}
// Cada rack conserva suas coordenadas locais. Só a montagem do ambiente desloca
// o desenho, reservando o espaço ocupado pelas estações externas de cada lado.
export function layout(s: State, active: Rack, logical: boolean, back: boolean, solo: boolean) {
  const room = s.racks.filter((r) => r.place === active.place)
  const racks = solo ? [active] : room
  const grouped = racks.length > 1
  const position = logical ? 'topology' : 'physical'
  const frames = racks.map((rack) => {
    const saved = grouped ? rack[position] : undefined
    return { ...rackLayout(s, rack, logical, back), rack, x: saved?.x ?? 0, y: saved?.y ?? 0 }
  })
  // Novos racks entram à direita na vista física e abaixo na topologia.
  const fixed = grouped ? frames.filter((f) => f.rack[position]) : []
  const columns = logical ? Math.ceil(Math.sqrt(frames.length)) : frames.length
  let column = 0
  let nextX =
    fixed.length && !logical
      ? Math.ceil(Math.max(...fixed.map((f) => f.x + f.minX + f.width))) + 90
      : undefined
  let rowY = fixed.length && logical ? Math.ceil(Math.max(...fixed.map((f) => f.y + f.height))) + 158 : 0
  let nextY = rowY
  for (const f of frames) {
    if (grouped && f.rack[position]) continue
    f.x = nextX === undefined ? 0 : nextX - f.minX
    f.y = rowY
    nextX = Math.ceil(f.x + f.minX + f.width) + 90
    nextY = Math.max(nextY, rowY + Math.ceil(f.height) + 158)
    if (++column === columns) {
      column = 0
      nextX = undefined
      rowY = nextY
    }
  }
  const edge = Math.max(...frames.map((f) => f.x + f.minX + f.width))
  const byId = new Map(frames.map((frame) => [frame.rack.id, frame]))
  const minX = Math.min(...frames.map((f) => f.x + f.minX))
  const header = grouped ? (logical ? 78 : 58) : 0
  const minY = Math.min(...frames.map((f) => f.y + Math.min(-header, f.minY)))
  const bottom = Math.max(...frames.map((f) => f.y + f.minY + f.height))
  const frameOf = (k: string) => byId.get(resolve(s, k).d.rack)
  function pos(k: string) {
    const frame = frameOf(k)!
    const p = frame.pos(k)
    return { x: frame.x + p.x, y: frame.y + p.y }
  }
  function wire(l: Link) {
    const a = frameOf(l.a),
      b = frameOf(l.b)
    const frame = a || b!
    const remote = !a ? l.a : !b ? l.b : undefined
    const across = !!a && !!b && a !== b
    // Uma curva entre racks usa o espaço dos dois gabinetes. Salve os pontos
    // nas coordenadas do primeiro para que também caibam na vista isolada.
    const left = across ? Math.min(a.x + a.minX, b.x + b.minX) : frame.x + frame.minX
    const top = across ? Math.min(a.y + a.minY, b.y + b.minY) : frame.y + frame.minY
    const sx = across ? (Math.max(a.x + a.minX + a.width, b.x + b.minX + b.width) - left) / frame.width : 1
    const sy = across ? (Math.max(a.y + a.minY + a.height, b.y + b.minY + b.height) - top) / frame.height : 1
    const local = (p: XY) => ({
      x: frame.minX + (p.x - left) / sx,
      y: frame.minY + (p.y - top) / sy,
    })
    const view = routeView(s, frame.rack, l, logical, back)
    const points = routePoints(l, view)?.map((p) => ({
      x: left - frame.x + (p.x - frame.minX) * sx,
      y: top - frame.y + (p.y - frame.minY) * sy,
    }))
    // A estação externa é visível nas duas faces. Quando a porta interna
    // aparece, a guia deixa de ser a ponta visual e passa a integrar o trajeto.
    let guide
    if (!logical && !remote && !across) {
      const first = resolve(s, l.a)
      const last = resolve(s, l.b)
      const [desk, inside] = first.d.outside ? [first, last] : [last, first]
      if (desk.d.outside && !inside.d.outside && inside.p.rear === back) guide = frame.passage(l, desk.i)
    }
    return { frame, remote, across, local, view, points, guide }
  }
  function at(pt: XY) {
    if (logical)
      return frames.findLast(
        (f) => pt.x >= f.x && pt.x <= f.x + f.width && pt.y >= f.y - header && pt.y <= f.y + f.height,
      )
    return frames.findLast(
      (f) => pt.x >= f.x + 24 && pt.x <= f.x + 626 && pt.y >= f.y + 4 && pt.y <= f.y + rackHeight(f.rack) - 4,
    )
  }
  return {
    room,
    position,
    frames,
    byId,
    frameOf,
    wire,
    pos,
    at,
    devices: frames.flatMap((f) => f.devices),
    minX,
    minY,
    width: edge - minX,
    height: bottom - minY,
  } as const
}
// A área de interação usa exatamente os mesmos segmentos de Bézier do desenho.
// Assim curvas dobradas e cruzamentos mantêm a ordem dos pontos ao puxar um trecho.
function segments(list: XY[]) {
  return list.slice(1).map((b, i) => {
    const a = list[i],
      p = list[i - 1] || a,
      q = list[i + 2] || b
    const cubic =
      ' C' +
      [
        a.x + (b.x - p.x) / 6,
        a.y + (b.y - p.y) / 6,
        b.x - (q.x - a.x) / 6,
        b.y - (q.y - a.y) / 6,
        b.x,
        b.y,
      ].join(' ')
    return { start: 'M' + a.x + ' ' + a.y, cubic }
  })
}
export function curve(list: XY[]) {
  return (
    'M' +
    list[0].x +
    ' ' +
    list[0].y +
    segments(list)
      .map((v) => v.cubic)
      .join('')
  )
}
type WireLayout = ReturnType<ReturnType<typeof layout>['wire']>
// Insira a passagem no trecho com o menor desvio. Ela não vira uma curva
// editável, por isso os dois segmentos adjacentes compartilham o mesmo índice.
function insertGuide(nodes: XY[], guide: XY) {
  const distance = (p: XY, q: XY) => Math.hypot(p.x - q.x, p.y - q.y)
  let shortest = Infinity,
    index = 1
  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[i - 1],
      b = nodes[i]
    const extra = distance(a, guide) + distance(guide, b) - distance(a, b)
    if (extra < shortest) {
      shortest = extra
      index = i
    }
  }
  nodes.splice(index, 0, guide)
  return index
}

// Arredonde apenas as quinas, sem ultrapassar os trechos curtos da guia.
function roundedPath(nodes: XY[]) {
  let path = `M${nodes[0].x} ${nodes[0].y}`
  for (let i = 1; i < nodes.length - 1; i++) {
    const p = nodes[i]
    const toward = (q: XY) => {
      const dx = q.x - p.x,
        dy = q.y - p.y
      const t = Math.min(0.5, 15 / Math.hypot(dx, dy))
      return [p.x + dx * t, p.y + dy * t]
    }
    path += ` L${toward(nodes[i - 1])} Q${p.x},${p.y} ${toward(nodes[i + 1])}`
  }
  const end = nodes[nodes.length - 1]
  return path + ` L${end.x},${end.y}`
}

function guidedStation(r: Rack, port: XY, guide: XY, desk: XY, offset: number, reverse: boolean) {
  const right = desk.x > 325
  const lane = (right ? 642 : 8) + offset
  const sameSide = right === guide.x > 325
  // Se a guia estiver do outro lado, contorne pela travessa mais próxima.
  const bottom = guide.y >= rackHeight(r) / 2
  const exit = sameSide ? guide.y + (bottom ? 22 : -22) : bottom ? rackHeight(r) - 15 + offset : 15 + offset
  const turn = bottom
    ? Math.min(port.y + 29 + offset, guide.y - 20)
    : Math.max(port.y + 29 + offset, guide.y + 20)
  const nodes = [
    port,
    { x: port.x, y: turn },
    { x: guide.x, y: turn },
    guide,
    { x: guide.x, y: exit },
    { x: lane, y: exit },
    { x: lane, y: desk.y + 36 },
    { x: desk.x, y: desk.y + 36 },
    desk,
  ]
  return roundedPath(reverse ? nodes.reverse() : nodes)
}

function route(s: State, l: Link, back: boolean, logical: boolean, wire: WireLayout, a: XY, b: XY) {
  const { frame, points, across, guide } = wire
  const { rack: r, devices } = frame
  const dx = b.x - a.x,
    dy = b.y - a.y
  if (points && !guide) return curve([a, b])
  if (logical) {
    if (across && Math.abs(dx) > Math.abs(dy)) {
      const mid = (a.x + b.x) / 2
      const sag = Math.abs(dy) < 100 ? 70 : 0
      return 'M' + [a.x, a.y] + ' C' + [mid, a.y + sag, mid, b.y + sag, b.x, b.y]
    }
    const mid = (a.y + b.y) / 2
    if (Math.abs(dy) < 100)
      return 'M' + a.x + ' ' + a.y + ' C' + [a.x, a.y + 125, b.x, b.y + 125, b.x, b.y].join(' ')
    return 'M' + a.x + ' ' + a.y + ' C' + [a.x, mid, b.x, mid, b.x, b.y].join(' ')
  }
  const offset = ((resolve(s, l.a).i % 6) - 2.5) * 3
  const crossing = [l.a, l.b].some((k) => {
    const { d, p } = resolve(s, k)
    return !d.outside && p.rear !== back
  })
  const manual = l.via
    .map((v) => devices.find((d) => d.id === v))
    .filter((d): d is Device => !!d && !(crossing && d.kind === 'vertical'))
  if (guide && manual.every((d) => d.id === guide.id)) {
    const reverse = !!resolve(s, l.a).d.outside
    return guidedStation(r, reverse ? b : a, guide, reverse ? a : b, offset, reverse)
  }
  if (manual.length) {
    const nodes = [
      a,
      ...manual.map((d) =>
        d.id === guide?.id
          ? guide
          : { x: left(d, back) + d.w / 2 + offset, y: top(r, d) + d.h * 25 + offset },
      ),
      b,
    ]
    if (guide && !nodes.includes(guide)) insertGuide(nodes, guide)
    return curve(nodes)
  }
  if (across) {
    const reach = dx * 0.35
    const sag = Math.min(38, Math.abs(dx) / 10) + offset
    return 'M' + [a.x, a.y] + ' C' + [a.x + reach, a.y + sag, b.x - reach, b.y + sag, b.x, b.y]
  }
  const start = a.y < b.y ? a : b,
    end = start === a ? b : a
  const between = devices
    .filter((d) => d.kind === 'guide' && top(r, d) > start.y && top(r, d) + d.h * 50 < end.y)
    .sort((a, b) => a.u - b.u)
  if (l.group) {
    const group = s.links.filter(
        (c) => c.group === l.group && [c.a, c.b].some((k) => resolve(s, k).d.rack === r.id),
      ),
      lane = group.indexOf(l) * 3
    const anchor = frame.pos(group[0].a)
    const x = (anchor.x < 320 ? 80 : 563) + lane
    return curve([a, { x, y: a.y + 30 + offset }, { x, y: b.y - 25 + offset }, b])
  }
  // A saída das estações fica abaixo do aparelho. Leve o cabo pela lateral,
  // liberando o monitor, o teclado do telefone e as demais portas.
  const localDesk = (k: string) => {
    const d = resolve(s, k).d
    return d.rack === r.id && d.outside ? d : undefined
  }
  const A = localDesk(l.a),
    B = localDesk(l.b)
  if (A || B) {
    const station = (A || B)!,
      point = station.outside!
    const side = point.x > 625 ? 1 : -1
    let lane = (side > 0 ? 650 : 0) + offset
    if (A && B) {
      const edge = (d: Device) => (side > 0 ? d.outside!.x + footprint(d).w : d.outside!.x)
      lane = (side > 0 ? Math.max(edge(A), edge(B)) : Math.min(edge(A), edge(B))) + side * 23
    }
    const y1 = a.y + (A ? 36 : 25) + offset,
      y2 = b.y + (B ? 36 : 25) + offset
    if (Math.abs(y1 - y2) < 40) return 'M' + [a.x, a.y] + ' C' + [a.x, y1 + 12, b.x, y2 + 12, b.x, b.y]
    const r1 = Math.min(18, Math.abs(lane - a.x) / 2) * Math.sign(lane - a.x)
    const r2 = Math.min(18, Math.abs(lane - b.x) / 2) * Math.sign(lane - b.x)
    const bend = Math.sign(y2 - y1) * 18
    return (
      'M' +
      [a.x, a.y] +
      ' Q' +
      [a.x, y1, a.x + r1, y1] +
      ' H' +
      (lane - r1) +
      ' Q' +
      [lane, y1, lane, y1 + bend] +
      ' V' +
      (y2 - bend) +
      ' Q' +
      [lane, y2, lane - r2, y2] +
      ' H' +
      (b.x + r2) +
      ' Q' +
      [b.x, y2, b.x, b.y]
    )
  }
  if (resolve(s, l.a).p.rear !== resolve(s, l.b).p.rear) {
    const front = resolve(s, l.a).p.rear === back ? a : b,
      side = front === a ? b : a
    const x = side.x + (back ? 1 : -1) * (14 + offset)
    const drop = front.y < side.y ? Math.min(63, Math.max(18, (side.y - front.y) * 0.45)) : -50
    return (
      'M' +
      front.x +
      ' ' +
      front.y +
      ' C' +
      [front.x, front.y + drop * 1.4, x, front.y + drop * 0.28, x, front.y + drop].join(' ') +
      ' S' +
      [x, side.y, side.x, side.y].join(' ')
    )
  }
  if (Math.abs(dy) > 215) {
    const x = back ? 99 + offset : 565 + offset
    const z = back ? -1 : 1
    return (
      'M' +
      start.x +
      ' ' +
      start.y +
      ' C' +
      [start.x, start.y + 61, x - z * 18, start.y + 21 + offset, x, start.y + 65 + offset].join(' ') +
      ' S' +
      [x + z * 8, end.y - 72, x - z * 10, end.y - 58 + offset].join(' ') +
      ' C' +
      [x - z * 31, end.y - 22, end.x, end.y - 54, end.x, end.y].join(' ')
    )
  }
  if (between.length) {
    const g = between[0],
      mid = top(r, g) + g.h * 25 + offset
    return (
      'M' +
      start.x +
      ' ' +
      start.y +
      ' C' +
      [
        start.x + offset,
        start.y + 54,
        start.x + offset * 3,
        mid,
        (start.x + end.x) / 2 + offset * 3,
        mid,
      ].join(' ') +
      ' S' +
      [end.x - offset * 2, end.y - 46, end.x, end.y].join(' ')
    )
  }
  const sag = Math.max(35, Math.min(Math.abs(dx) * 0.37 + 36, 90)) + offset
  return 'M' + a.x + ' ' + a.y + ' C' + [a.x, a.y + sag, b.x, b.y + sag, b.x, b.y].join(' ')
}
function PowerJacket({
  path,
  width,
  color,
  focus = false,
}: {
  path: string
  width: number
  color: string
  focus?: boolean
}) {
  return (
    <g data-jacket="power" pointerEvents="none" fill="none" strokeLinecap="round">
      <path d={path} stroke={focus ? '#ffbe39' : '#8c94a1'} strokeWidth={width + (focus ? 4 : 1.6)} />
      <path d={path} stroke={color} strokeWidth={width} />
      <path
        d={path}
        stroke="#edeff5"
        strokeOpacity=".34"
        strokeWidth={width * 0.2}
        transform="translate(-.6 -1)"
      />
      <path d={path} stroke="#ffbf42" strokeWidth={width} strokeDasharray="2 5 2 40" strokeLinecap="butt" />
    </g>
  )
}
function PowerPlug({ pt }: { pt: XY }) {
  return (
    <g transform={'translate(' + pt.x + ' ' + pt.y + ')'} strokeLinejoin="round">
      <rect x="-8" y="-7" width="16" height="14" rx="3.5" fill="#181d25" stroke="#ffbf42" strokeWidth="1.3" />
      <path d="M1 -5 -4 1H-1L-2 5 4 -1H1Z" fill="#ffce62" />
    </g>
  )
}
export type Replug = { from: string; end: XY; target: string; error: string }
export type CanvasProps = {
  geo: ReturnType<typeof layout>
  fixedView?: string
  connecting?: string
  passing?: string
  highlightGuides?: boolean
  replug?: Replug
  editable: boolean
  s: State
  r: Rack
  logical: boolean
  back: boolean
  sel: Selection
  visible: boolean
  labels: boolean
  ghost?: Device
  valid?: boolean
  drag?: { start: XY; end: XY; target: string; error: string }
  svgRef: React.RefObject<SVGSVGElement | null>
  zoom: number
  pan: XY
}
export function Drawing({
  geo,
  fixedView,
  connecting,
  passing,
  highlightGuides,
  replug,
  editable,
  s,
  r,
  logical,
  back,
  sel,
  visible,
  labels,
  ghost,
  valid,
  drag,
  svgRef,
  zoom,
  pan,
}: CanvasProps) {
  const { devices, frames, pos } = geo
  const bounds = [geo.minX, geo.minY, geo.width, geo.height].join(' ')
  const activePower = connecting && powerKind(resolve(s, connecting).p)
  const room = s.places.find((p) => p.id === r.place)!
  const cables = s.links.filter(
    (l) =>
      (logical || !virtualLink(s, l)) &&
      [l.a, l.b].some(
        (k) => geo.frameOf(k) && (logical || resolve(s, k).d.outside || resolve(s, k).p.rear === back),
      ),
  )
  const selected = s.links.find((l) => sel.kind === 'link' && sel.id === l.id)
  const { found, wires } = trace(s, sel.kind === 'port' ? sel.id : selected?.a || '')
  if (selected) for (const v of trace(s, selected.b).wires) wires.add(v)
  const lit: Record<string, string> = {}
  for (const c of s.links)
    if (logical || !virtualLink(s, c))
      lit[c.a] = lit[c.b] = c.tint || s.categories.find((a) => a.id === c.category)!.color
  const priority = (l: Link) => (l === selected ? 2 : Number(wires.has(l.id)))
  const ordered = cables.sort((a, b) => priority(a) - priority(b))
  const activeWire = selected && cables.includes(selected) ? geo.wire(selected) : undefined
  return (
    <svg
      id="diagram"
      ref={svgRef}
      viewBox={fixedView || bounds}
      data-bounds={fixedView ? bounds : undefined}
      xmlns="http://www.w3.org/2000/svg"
      style={{ transform: 'translate(' + pan.x + 'px,' + pan.y + 'px) scale(' + zoom + ')' }}
      fontFamily="Arial, sans-serif"
    >
      <Definitions />
      {!logical &&
        frames.map(({ rack: cabinet, x, y, devices }) => {
          const active = cabinet.id === r.id
          const height = rackHeight(cabinet)
          const caption = cabinet.name + ' · ' + room.room
          return (
            <g
              key={cabinet.id}
              data-rack={cabinet.id}
              data-movable={(editable && frames.length > 1) || undefined}
              transform={'translate(' + x + ' ' + y + ')'}
            >
              {frames.length > 1 && (
                <>
                  <rect
                    x="21"
                    y="-51"
                    width="608"
                    height={height + 50}
                    rx="12"
                    fill="#202936"
                    stroke={active ? '#22c7f5' : '#48566b'}
                    strokeWidth={active ? 5 : 2}
                  />
                  <g className="rackHeading">
                    <title>
                      {caption +
                        ' · ' +
                        cabinet.units +
                        'U' +
                        (editable ? ' · Arraste para mover o rack' : '')}
                    </title>
                    <rect x="24" y="-48" width="602" height="51" rx="8" fill="transparent" />
                    {editable &&
                      [43, 53].flatMap((cx) =>
                        [-34, -24, -14].map((cy) => (
                          <circle key={cx + '-' + cy} cx={cx} cy={cy} r="2.8" fill="#b7d8ff" />
                        )),
                      )}
                    <text
                      x={editable ? 70 : 41}
                      y="-15"
                      fontSize="26"
                      fontWeight="bold"
                      fill="#f3f6fa"
                      textLength={caption.length > 30 ? 450 : undefined}
                      lengthAdjust="spacingAndGlyphs"
                    >
                      {cabinet.name}
                      <tspan fill="#b4c3d8" fontWeight="normal">
                        {' · ' + room.room}
                      </tspan>
                    </text>
                    <text
                      x="605"
                      y="-15"
                      textAnchor="end"
                      fontSize="24"
                      fontWeight="bold"
                      fill={active ? '#62dbff' : '#b4c3d8'}
                    >
                      {cabinet.units}U
                    </text>
                  </g>
                </>
              )}
              <rect
                x="24"
                y="4"
                width="602"
                height={height - 8}
                rx="9"
                fill="#0b0e13"
                stroke="#07090c"
                strokeWidth="2"
              />
              {[28, height - 28].map((y) => (
                <rect key={y} x="26" y={y === 28 ? 5 : y} width="598" rx="4" height="22" fill="url(#frame)" />
              ))}
              {cabinet.label && (
                <g className="rackPlate" pointerEvents="none">
                  <rect x="94" y="6" width="462" height="20" rx="3" fill="#edf2f7" stroke="#acb9ca" />
                  <text
                    x="325"
                    y="21"
                    textAnchor="middle"
                    fontWeight="bold"
                    fontSize="16"
                    fill="#132237"
                    textLength={cabinet.label.length > 42 ? 435 : undefined}
                    lengthAdjust="spacingAndGlyphs"
                  >
                    {cabinet.label}
                  </text>
                </g>
              )}
              {[29, 595].map((x) => (
                <rect key={x} x={x} y="24" width="26" height={height - 48} fill="url(#rail)" />
              ))}
              {[41, 609].flatMap((x) =>
                [15, height - 15].map((y) => <Screw key={x + '-' + y} x={x} y={y} r={4} />),
              )}
              {Array.from({ length: cabinet.units }, (_, i) => {
                const u = cabinet.units - i,
                  y = 28 + i * U,
                  used = devices.some((d) => !d.outside && u >= d.u && u < d.u + d.h)
                return (
                  <g key={i} data-unit={u}>
                    <text
                      x="17"
                      y={y + 29}
                      textAnchor="end"
                      fill={used ? '#788496' : '#2986fa'}
                      fontWeight="bold"
                      fontSize="13"
                    >
                      {u}
                    </text>
                    <rect
                      x="55"
                      y={y}
                      width="540"
                      height="50"
                      fill={used ? '#15171d' : '#1b2028'}
                      stroke="#353943"
                      strokeWidth="1"
                    />
                    {!used && (
                      <>
                        <rect
                          x="62"
                          y={y + 5}
                          width="526"
                          height="40"
                          rx="2"
                          fill="none"
                          stroke="#505962"
                          strokeDasharray="6 5"
                        />
                        <text
                          x="325"
                          textAnchor="middle"
                          y={y + 30}
                          fontSize="12"
                          fill="#929ba8"
                          letterSpacing="1.5"
                        >
                          U{u} · LIVRE
                        </text>
                      </>
                    )}
                    {[42, 608].map((x) => (
                      <g key={x}>
                        <path d={'M' + (x - 10) + ' ' + y + 'h20'} stroke="#727983" />
                        {[8, 25, 42].map((v) =>
                          used && v === 25 ? (
                            <Screw key={v} x={x} y={y + v} r={5.5} />
                          ) : (
                            <rect
                              key={v}
                              x={x - 4}
                              y={y + v - 4}
                              width="8"
                              height="8"
                              rx="1"
                              fill="#0a0c0e"
                              stroke="#515863"
                            />
                          ),
                        )}
                      </g>
                    ))}
                  </g>
                )
              })}
              {devices.map((d) => (
                <g
                  key={d.id}
                  data-device={d.id}
                  data-guide={d.kind === 'vertical' ? d.id : undefined}
                  transform={'translate(' + left(d, back) + ' ' + top(cabinet, d) + ')'}
                  className="hardware"
                >
                  <title>{d.name + ' · ' + locationLabel(d)}</title>
                  {d.outside ? (
                    <Desk d={d} lit={lit} found={found} back={back} />
                  ) : (
                    <Face d={d} rear={back} lit={lit} focus={found} />
                  )}
                  {d.kind === 'vertical' && highlightGuides && (!passing || passing === d.id) && (
                    <g pointerEvents="none">
                      <rect
                        width={d.w}
                        height={d.h * U}
                        fill="#25c9ff"
                        fillOpacity=".28"
                        stroke="#50dcff"
                        strokeDasharray={passing ? undefined : '7 4'}
                        strokeWidth="3"
                        rx="4"
                      />
                      <circle
                        cx={d.w / 2}
                        cy={(d.h * U) / 2}
                        r="10"
                        fill="#065896"
                        stroke="#73e9ff"
                        strokeWidth="2"
                      />
                      <path
                        transform={'translate(' + d.w / 2 + ' ' + (d.h * U) / 2 + ')'}
                        d="M-5 0H5M0 -5L5 0L0 5"
                        stroke="white"
                        fill="none"
                        strokeWidth="2"
                      />
                    </g>
                  )}
                  <DeviceOutline d={d} selected={sel.id === d.id} />
                </g>
              ))}
            </g>
          )
        })}
      {logical &&
        frames.map(({ rack, x, y, width, height, nodes, positions, heights, hosts, cards }) => {
          const active = r.id === rack.id
          const title = rackTitle(rack)
          return (
            <g key={rack.id} data-rack={rack.id} transform={'translate(' + x + ' ' + y + ')'}>
              {frames.length > 1 && (
                <>
                  <rect
                    x="3"
                    y="-73"
                    width={width - 6}
                    height={height + 70}
                    rx="19"
                    fill="#7497c3"
                    fillOpacity=".07"
                    stroke={active ? '#1caeff' : '#8299b5'}
                    strokeWidth={active ? 4 : 2}
                  />
                  <g className="topologyHeading" data-movable={editable || undefined}>
                    <title>
                      {title + ' · ' + room.room + (editable ? ' · Arraste para mover o rack' : '')}
                    </title>
                    <rect
                      x="5"
                      y="-71"
                      width={width - 10}
                      height="68"
                      rx="16"
                      fill={active ? '#164893' : '#24354a'}
                    />
                    {editable &&
                      [25, 36].flatMap((cx) =>
                        [-48, -37, -26].map((cy) => (
                          <circle key={cx + '-' + cy} cx={cx} cy={cy} r="3.1" fill="#b7d8ff" />
                        )),
                      )}
                    <text
                      x={editable ? 57 : 25}
                      y="-28"
                      fontSize="26"
                      fontWeight="bold"
                      fill="#f8fbff"
                      textLength={title.length * 15 > width - 245 ? width - 245 : undefined}
                      lengthAdjust="spacingAndGlyphs"
                    >
                      {title}
                    </text>
                    <text x={width - 26} y="-29" textAnchor="end" fontSize="22" fill="#cce2ff">
                      {rack.units + 'U · ' + nodes.length + (nodes.length === 1 ? ' nó' : ' nós')}
                    </text>
                  </g>
                </>
              )}
              {nodes
                .filter((d) => isGuest(d) && !hosts.has(d.meta.host))
                .map((d) => {
                  const h = positions.get(d.meta.host)!,
                    p = positions.get(d.id)!
                  return (
                    <path
                      key={d.id}
                      d={'M' + (h.x + 130) + ' ' + (h.y + 22) + ' L' + (p.x + 130) + ' ' + (p.y + 22)}
                      stroke="#627db3"
                      strokeDasharray="6 5"
                      strokeWidth="2.5"
                    />
                  )
                })}
              {cards.map(({ n, pt, target }) => {
                const end = target && positions.get(target.id)
                return (
                  end && (
                    <line
                      key={n.id}
                      pointerEvents="none"
                      x1={pt.x + 130}
                      y1={pt.y + 25}
                      x2={end.x + 130}
                      y2={end.y + 20}
                      stroke={n.color}
                      strokeWidth="2"
                      strokeDasharray="5 5"
                    />
                  )
                )
              })}
              {nodes.map((d) => {
                const pt = positions.get(d.id)!
                const host = hosts.has(d.id)
                const nodeWidth = host ? 284 : 260
                const nodeHeight = heights.get(d.id) ?? networkHeight(d)
                const logo = logoFor(d)
                const type = (topologyOnly(d) || host) && nodeType(d.kind)
                const accent = host ? '#bd5b12' : isGuest(d) ? '#7451ba' : '#2463ed'
                return (
                  <g
                    key={d.id}
                    data-device={d.id}
                    className="hardware"
                    transform={'translate(' + pt.x + ' ' + pt.y + ')'}
                  >
                    <rect x="1" y="4" width={nodeWidth} height={nodeHeight} rx="10" fill="#33415518" />
                    <rect
                      className="outline"
                      width={nodeWidth}
                      height={nodeHeight}
                      rx="10"
                      fill={host ? (d.kind === 'proxmox' ? '#fff5e9' : '#e7f6fc') : '#fff'}
                      stroke={
                        sel.id === d.id
                          ? '#1761f5'
                          : host
                            ? d.kind === 'proxmox'
                              ? '#eeaf71'
                              : '#6ab6ce'
                            : '#bcc9db'
                      }
                      strokeWidth="2"
                    />
                    {logo ? (
                      <image data-logo={logo[0]} x="12" y="10" width="26" height="26" href={logo[1]}>
                        <title>{logo[0]}</title>
                      </image>
                    ) : (
                      type && (
                        <g transform="translate(12 8)" color={accent}>
                          <Icon name={type[2]} size={17} />
                        </g>
                      )
                    )}
                    <text
                      x={logo ? 47 : type ? 34 : 13}
                      y="21"
                      fontSize="16"
                      fontWeight="bold"
                      fill="#162438"
                    >
                      {d.name.slice(0, logo ? 20 : type ? 21 : 23)}
                    </text>
                    <text x={logo ? 47 : 13} y="39" fontSize="12" fill="#637289">
                      {(isGuest(d) && !hosts.has(d.meta.host)
                        ? locationLabel(d) +
                          ' / ' +
                          nodes.find((h) => h.id === d.meta.host)?.name.slice(0, 14)
                        : locationLabel(d)) +
                        '   ·   ' +
                        (d.meta.extension
                          ? 'Ramal ' + d.meta.extension
                          : d.meta.ip ||
                            d.brand ||
                            d.ports.length + (d.ports.length === 1 ? ' porta' : ' portas'))}
                    </text>
                    {d.ports.map((p, i) => (
                      <Jack
                        key={i}
                        k={endpoint(d, i)}
                        p={{ ...p, x: 20 + (i % 12) * 20, y: 60 + Math.floor(i / 12) * 21 }}
                        on={lit[endpoint(d, i)]}
                        selected={found.has(endpoint(d, i))}
                      />
                    ))}
                  </g>
                )
              })}
              {!nodes.length && !cards.length && (
                <text x="325" y="220" fill="#8191a9" fontSize="16" textAnchor="middle">
                  Adicione ao rack um equipamento com portas
                </text>
              )}
            </g>
          )
        })}
      {visible &&
        ordered.map((l) => {
          // Só a extremidade visual acompanha o ponteiro. Os alvos continuam nas portas reais.
          const wire = geo.wire(l)
          const { frame, remote, points } = wire
          const previewPos = (k: string) => {
            if (remote === k) return frame.pos(k)
            const p = replug?.from === k ? replug.end : pos(k)
            return { x: p.x - frame.x, y: p.y - frame.y }
          }
          const focus = wires.has(l.id),
            a = previewPos(l.a),
            b = previewPos(l.b),
            color = lit[l.a],
            power = powerCable(s, l),
            w = (logical ? (power ? 5 : 3) : l.width) + (focus ? 1 : 0)
          const bends = points?.length ? [a, ...points, b] : undefined
          const guideIndex = bends && wire.guide ? insertGuide(bends, wire.guide) : -1
          const path = bends ? curve(bends) : route(s, l, back, logical, wire, a, b)
          const rackName = remote ? rackTitle(s.racks.find((a) => a.id === resolve(s, remote).d.rack)!) : ''
          const center = points?.length
            ? points[Math.floor(points.length / 2)]
            : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + (wire.across && !points ? 26 : 0) }
          const labelWidth = Math.max(54, Math.min(160, l.tag.length * 7 + 14))
          return (
            <g
              key={l.id}
              data-link={l.id}
              data-power={power}
              transform={'translate(' + frame.x + ' ' + frame.y + ')'}
              opacity={wires.size && !focus ? 0.14 : 1}
              className="wire"
              strokeDasharray={!power && virtualLink(s, l) ? '7 5' : undefined}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <title>
                {(power ? 'Energia ' + power + ' · ' : '') +
                  l.tag +
                  ' · ' +
                  (l.demo ? 'Ilustrativo' : 'Documentado')}
              </title>
              {power ? (
                <PowerJacket path={path} width={w} color={color} focus={focus} />
              ) : (
                <>
                  <path
                    d={path}
                    stroke={focus ? '#56dcff' : '#050913'}
                    strokeOpacity={focus ? 0.9 : 0.45}
                    strokeWidth={w + (focus ? 5 : 2.5)}
                    transform="translate(0 1.5)"
                  />
                  <path d={path} stroke={color} strokeWidth={w} />
                  <path
                    d={path}
                    stroke="#fff"
                    strokeOpacity=".37"
                    strokeWidth={w * 0.24}
                    transform="translate(-.6 -.9)"
                  />
                </>
              )}
              {bends ? (
                segments(bends).map(({ start, cubic }, i) => (
                  <path
                    key={i}
                    data-span={guideIndex >= 0 && i >= guideIndex ? i - 1 : i}
                    className="hit"
                    d={start + cubic}
                    stroke="transparent"
                    strokeWidth={Math.max(14, w + 5)}
                    strokeDasharray="none"
                  />
                ))
              ) : (
                <path
                  className="hit"
                  d={path}
                  stroke="transparent"
                  strokeWidth={Math.max(14, w + 5)}
                  strokeDasharray="none"
                />
              )}
              {[a, b].map((p, i) => (
                <g key={i} data-port={i ? l.b : l.a}>
                  {power ? (
                    <PowerPlug pt={p} />
                  ) : (
                    <>
                      <circle cx={p.x} cy={p.y} r={5.4} fill={color} stroke="#c8e2f8" strokeWidth="1.2" />
                      <circle cx={p.x - 1} cy={p.y - 1.5} r="2" fill="#ffffff77" />
                    </>
                  )}
                </g>
              ))}
              {remote && (
                <g
                  transform={'translate(' + frame.pos(remote).x + ' ' + frame.pos(remote).y + ')'}
                  data-port={remote}
                >
                  <rect x="-12" y="-10" width="21" height="20" rx="5" stroke={color} fill="#0f2742" />
                  <path d="M-8 0H4m-4-4 4 4-4 4" strokeWidth="1.8" stroke="#fff" />
                  {(focus || labels) && (
                    <g>
                      <rect x="-136" y="-30" rx="4" width="145" height="18" fill="#132440" />
                      <text x="2" y="-17" textAnchor="end" fontSize="11" fill="#fff">
                        {rackName?.slice(0, 23)}
                      </text>
                    </g>
                  )}
                </g>
              )}
              {(labels || sel.id === l.id) && (
                <g pointerEvents="none" transform={'translate(' + center.x + ' ' + (center.y - 14) + ')'}>
                  <rect
                    x={-labelWidth / 2}
                    y="-10"
                    width={labelWidth}
                    height="20"
                    rx="4"
                    fill={power ? '#ffcc63' : '#fff'}
                    stroke={power ? '#7f510e' : '#9aa2ae'}
                  />
                  <text y="4" fontWeight="bold" fontSize="11" textAnchor="middle" fill="#101927">
                    {l.tag.slice(0, 21)}
                  </text>
                </g>
              )}
            </g>
          )
        })}
      {logical &&
        frames.flatMap(({ x, y, cards }) =>
          cards.map(({ n, pt, height, shown, target }) => (
            <g key={n.id} data-note={n.id} transform={'translate(' + (x + pt.x) + ' ' + (y + pt.y) + ')'}>
              <title>{n.title + ' · ' + n.text}</title>
              <rect y="4" width="260" height={height} rx="10" fill="#33415518" />
              <rect width="260" height={height} rx="10" fill="white" stroke={n.color} />
              <rect width="260" height={height} rx="10" fill={n.color} fillOpacity=".09" />
              <rect x="14" y="15" width="5" height="16" fill={n.color} rx="2" />
              <text x="27" y="28" fontSize="15" fontWeight="bold" fill="#192337">
                {n.title.length > 23 ? n.title.slice(0, 22) + '…' : n.title}
              </text>
              {shown.map((line, i) => (
                <text key={i} x="15" y={50 + i * 17} fontSize="13" fill="#36455c">
                  {line}
                </text>
              ))}
              {target && (
                <text x="15" y={height - 14} fontSize="12" fontWeight="bold" fill="#53647c">
                  {'↳ ' + target.name.slice(0, 30)}
                </text>
              )}
            </g>
          )),
        )}
      {devices.flatMap((d) =>
        d.ports.map((p, i) => {
          if (!logical && !d.outside && p.rear !== back) return null
          const k = endpoint(d, i),
            pt = pos(k)
          const movingEnd = editable && visible && lit[k]
          const hovered = (replug || drag)?.target === k && replug?.from !== k
          const feedback = (replug || drag)?.error ? '#ff5266' : '#19ef9c'
          const tagWidth = Math.min(210, Math.max(54, p.label.length * 6.2 + 12))
          const tag =
            p.label !== String(i + 1).padStart(2, '0') && p.label !== String((i % 24) + 1).padStart(2, '0')
          return (
            <g key={k}>
              {!hovered && ((labels && tag) || (!replug && sel.id === k)) && (
                <g pointerEvents="none" transform={'translate(' + pt.x + ' ' + (pt.y - 19) + ')'}>
                  <rect
                    x={-tagWidth / 2}
                    y="-9"
                    width={tagWidth}
                    height="17"
                    rx="4"
                    fill="#172945"
                    stroke="#6ba8ff"
                  />
                  <text y="3" textAnchor="middle" fill="white" fontSize="10.5">
                    {p.label.slice(0, 32)}
                  </text>
                </g>
              )}
              {activePower && powerKind(p) && !connectionError(s, connecting!, k) && (
                <rect
                  pointerEvents="none"
                  x={pt.x - 11}
                  y={pt.y - 10}
                  width="22"
                  height="20"
                  fill="#ffbd3526"
                  stroke="#ffc145"
                  strokeWidth="2"
                  rx="3"
                />
              )}
              {hovered && (
                <g data-drop={(replug || drag)?.error ? 'invalid' : 'ready'} pointerEvents="none">
                  <rect
                    x={pt.x - 13}
                    y={pt.y - 12}
                    width="26"
                    height="24"
                    rx="5"
                    stroke="#0b1627"
                    strokeWidth="4"
                    fill="none"
                  />
                  <rect
                    pointerEvents="none"
                    x={pt.x - 12}
                    y={pt.y - 11}
                    width="24"
                    height="22"
                    rx="4"
                    fill={feedback}
                    fillOpacity=".26"
                    stroke={feedback}
                    strokeWidth="3"
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              )}
              <rect
                data-port={k}
                data-power={powerKind(p)}
                x={pt.x - 8}
                y={pt.y - 7}
                width="16"
                height="14"
                rx="2"
                fill="transparent"
                className={movingEnd ? 'target plug' : 'target'}
              >
                <title>
                  {d.name +
                    ' · ' +
                    p.label +
                    ' · ' +
                    connectorName(p.kind) +
                    (p.rear ? ' · Traseira' : '') +
                    (movingEnd ? ' · Arraste a ponta para outra porta livre' : '')}
                </title>
              </rect>
            </g>
          )
        }),
      )}
      {visible &&
        !replug &&
        activeWire?.points?.map((p, i) => (
          <g
            key={i}
            data-link={selected!.id}
            data-bend={i}
            transform={'translate(' + (p.x + activeWire.frame.x) + ' ' + (p.y + activeWire.frame.y) + ')'}
          >
            <title>Arraste para mover · Duplo clique para remover</title>
            <circle r="11" fill="transparent" />
            <circle r="6.5" fill="#fff" stroke="#1861dd" strokeWidth="2.5" />
            <circle r="2" fill="#1861dd" />
          </g>
        ))}
      {ghost && (
        <rect
          x={geo.byId.get(ghost.rack)!.x + left(ghost, back)}
          y={geo.byId.get(ghost.rack)!.y + top(geo.byId.get(ghost.rack)!.rack, ghost)}
          width={ghost.outside ? footprint(ghost).w : ghost.w}
          height={ghost.outside ? footprint(ghost).h : ghost.h * U}
          fill={valid ? '#168aff55' : '#ff282866'}
          stroke={valid ? '#68d8ff' : '#ff7878'}
          strokeWidth="3"
          pointerEvents="none"
        />
      )}
      {drag &&
        (activePower ? (
          <g pointerEvents="none">
            <PowerJacket
              path={curve([drag.start, { x: drag.start.x, y: drag.start.y + 32 }, drag.end])}
              width={7}
              color="#202633"
            />
            <PowerPlug pt={drag.end} />
          </g>
        ) : (
          <path
            d={curve([drag.start, { x: drag.start.x, y: drag.start.y + 32 }, drag.end])}
            fill="none"
            stroke={drag.target ? (drag.error ? '#ef475c' : '#18d78e') : '#359bff'}
            strokeWidth="5"
            pointerEvents="none"
          />
        ))}
    </svg>
  )
}
