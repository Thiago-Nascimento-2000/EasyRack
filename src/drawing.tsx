import {
  type State,
  type Rack,
  type Device,
  type XY,
  type Link,
  virtualLink,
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
import { Definitions, Face, Body, Jack, Screw } from './hardware'
export type Selection = { kind: 'device' | 'port' | 'link' | 'rack'; id: string }
export const top = (r: Rack, d: Device) => d.outside?.y ?? 28 + (r.units - d.u - d.h + 1) * U
export const left = (d: Device, back: boolean) => d.outside?.x ?? 55 + (back ? W - d.x - d.w : d.x)
const networkHeight = (d: Device) => 62 + Math.ceil(d.ports.length / 12) * 21
function deskPort(d: Device, index: number) {
  const { w, h } = footprint(d)
  return { x: w / 2 + (index - (d.ports.length - 1) / 2) * 48, y: h - 15 }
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
  const devices = s.devices.filter((d) => d.rack === r.id && (logical || d.kind !== 'vm'))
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
  nodes.forEach((d, i) => {
    const col = i % 3
    const pt = d.node || { x: 60 + col * 340, y: 55 + rows[col] }
    positions.set(d.id, pt)
    rows[col] += networkHeight(d) + 112
    bottom = Math.max(bottom, pt.y + networkHeight(d) + 65)
    right = Math.max(right, pt.x + 315)
  })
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
      const c = s.links.find((l) => l.a === k || l.b === k)
      const far = c && resolve(s, c.a === k ? c.b : c.a)
      const lane = (far?.i || 0) % 8
      const guide = devices.find((g) => g.kind === 'vertical' && g.x > W / 2)
      const x = guide ? left(guide, back) + guide.w / 2 : back ? 65 : 585
      return { x, y: guide ? top(r, guide) + 20 + lane * 18 : top(r, d) + d.h * 25 }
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
    nodes,
    positions,
    pos,
    width: logical ? Math.max(650, right) : maxX - minX,
    height: logical ? Math.max(440, bottom) : maxY - minY,
  }
}
// Cada rack conserva suas coordenadas locais. Só a montagem do ambiente desloca
// o desenho, reservando o espaço ocupado pelas estações externas de cada lado.
export function layout(s: State, active: Rack, logical: boolean, back: boolean, solo: boolean) {
  const room = s.racks.filter((r) => r.place === active.place)
  const racks = logical || solo ? [active] : room
  let edge = 0
  const frames = racks.map((rack, i) => {
    const local = rackLayout(s, rack, logical, back)
    const x = i ? edge + 90 - local.minX : 0
    edge = x + local.minX + local.width
    return { ...local, rack, x }
  })
  const byId = new Map(frames.map((frame) => [frame.rack.id, frame]))
  const minX = frames[0].minX
  const minY = Math.min(racks.length > 1 ? -58 : 0, ...frames.map((f) => f.minY))
  const bottom = Math.max(...frames.map((f) => f.minY + f.height))
  const frameOf = (k: string) => byId.get(resolve(s, k).d.rack)
  function pos(k: string) {
    const frame = frameOf(k)!
    const p = frame.pos(k)
    return { x: frame.x + p.x, y: p.y }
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
    const top = across ? Math.min(a.minY, b.minY) : frame.minY
    const sx = across ? (Math.max(a.x + a.minX + a.width, b.x + b.minX + b.width) - left) / frame.width : 1
    const sy = across ? (Math.max(a.minY + a.height, b.minY + b.height) - top) / frame.height : 1
    const local = (p: XY) => ({
      x: frame.minX + (p.x - left) / sx,
      y: frame.minY + (p.y - top) / sy,
    })
    const view = routeView(s, frame.rack, l, logical, back)
    const points = routePoints(l, view)?.map((p) => ({
      x: left - frame.x + (p.x - frame.minX) * sx,
      y: top + (p.y - frame.minY) * sy,
    }))
    return { frame, remote, across, local, view, points }
  }
  function at(pt: XY) {
    return frames.find(
      (f) => pt.x >= f.x + 24 && pt.x <= f.x + 626 && pt.y >= 4 && pt.y <= rackHeight(f.rack) - 4,
    )
  }
  return {
    room,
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
  }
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
function route(s: State, l: Link, back: boolean, logical: boolean, wire: WireLayout, a: XY, b: XY) {
  const { frame, points, across } = wire
  const { rack: r, devices } = frame
  const dx = b.x - a.x,
    dy = b.y - a.y
  if (points) return curve([a, ...points, b])
  if (logical) {
    const mid = (a.y + b.y) / 2
    if (Math.abs(dy) < 100)
      return 'M' + a.x + ' ' + a.y + ' C' + [a.x, a.y + 125, b.x, b.y + 125, b.x, b.y].join(' ')
    return 'M' + a.x + ' ' + a.y + ' C' + [a.x, mid, b.x, mid, b.x, b.y].join(' ')
  }
  const offset = ((resolve(s, l.a).i % 6) - 2.5) * 3
  const manual = l.via.map((v) => devices.find((d) => d.id === v)).filter((d): d is Device => !!d)
  if (manual.length)
    return curve([
      a,
      ...manual.map((d) => ({ x: left(d, back) + d.w / 2 + offset, y: top(r, d) + d.h * 25 + offset })),
      b,
    ])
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
export type Replug = { from: string; end: XY; target: string; error: string }
export type CanvasProps = {
  geo: ReturnType<typeof layout>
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
  drag?: { start: XY; end: XY }
  svgRef: React.RefObject<SVGSVGElement | null>
  zoom: number
  pan: XY
}
export function Drawing({
  geo,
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
  const { nodes, positions } = frames[0]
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
      viewBox={[geo.minX, geo.minY, geo.width, geo.height].join(' ')}
      xmlns="http://www.w3.org/2000/svg"
      style={{ transform: 'translate(' + pan.x + 'px,' + pan.y + 'px) scale(' + zoom + ')' }}
      fontFamily="Arial, sans-serif"
    >
      <Definitions />
      {!logical &&
        frames.map(({ rack: cabinet, x, devices }) => {
          const active = cabinet.id === r.id
          const height = rackHeight(cabinet)
          const caption = cabinet.name + ' · ' + room.room
          return (
            <g key={cabinet.id} data-rack={cabinet.id} transform={'translate(' + x + ' 0)'}>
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
                    <title>{caption + ' · ' + cabinet.units + 'U'}</title>
                    <rect x="24" y="-48" width="602" height="51" rx="8" fill="transparent" />
                    <text
                      x="41"
                      y="-15"
                      fontSize="26"
                      fontWeight="bold"
                      fill="#f3f6fa"
                      textLength={caption.length > 33 ? 465 : undefined}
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
                  transform={'translate(' + left(d, back) + ' ' + top(cabinet, d) + ')'}
                  className="hardware"
                >
                  <title>{d.name + ' · ' + locationLabel(d)}</title>
                  {d.outside ? (
                    <Desk d={d} lit={lit} found={found} back={back} />
                  ) : (
                    <Face d={d} rear={back} lit={lit} focus={found} />
                  )}
                  <rect
                    className="outline"
                    width={d.outside ? footprint(d).w : d.w}
                    height={d.outside ? footprint(d).h : d.h * 50}
                    rx="2"
                    stroke={sel.id === d.id ? '#4696ff' : 'transparent'}
                    strokeWidth="3"
                    pointerEvents="none"
                    fill="none"
                  />
                </g>
              ))}
            </g>
          )
        })}
      {logical &&
        nodes
          .filter((d) => d.kind === 'vm')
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
      {logical &&
        nodes.map((d) => {
          const pt = positions.get(d.id)!
          return (
            <g
              key={d.id}
              data-device={d.id}
              className="hardware"
              transform={'translate(' + pt.x + ' ' + pt.y + ')'}
            >
              <rect x="1" y="4" width="260" height={networkHeight(d)} rx="10" fill="#33415518" />
              <rect
                className="outline"
                width="260"
                height={networkHeight(d)}
                rx="10"
                fill="#fff"
                stroke={sel.id === d.id ? '#1761f5' : '#bcc9db'}
                strokeWidth="2"
              />
              <text x="13" y="21" fontSize="16" fontWeight="bold" fill="#162438">
                {d.name.slice(0, 23)}
              </text>
              <text x="13" y="39" fontSize="12" fill="#637289">
                {(d.kind === 'vm'
                  ? 'VM / ' + nodes.find((h) => h.id === d.meta.host)?.name.slice(0, 14)
                  : locationLabel(d)) +
                  '   ·   ' +
                  (d.meta.extension
                    ? 'Ramal ' + d.meta.extension
                    : d.meta.ip || d.brand || d.ports.length + (d.ports.length === 1 ? ' porta' : ' portas'))}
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
      {logical && !nodes.length && (
        <text x="325" y="220" fill="#8191a9" fontSize="16" textAnchor="middle">
          Adicione ao rack um equipamento com portas
        </text>
      )}
      {visible &&
        ordered.map((l) => {
          // Só a extremidade visual acompanha o ponteiro. Os alvos continuam nas portas reais.
          const wire = geo.wire(l)
          const { frame, remote, points } = wire
          const previewPos = (k: string) => {
            if (remote === k) return frame.pos(k)
            const p = replug?.from === k ? replug.end : pos(k)
            return { x: p.x - frame.x, y: p.y }
          }
          const focus = wires.has(l.id),
            a = previewPos(l.a),
            b = previewPos(l.b),
            color = lit[l.a],
            w = (logical ? 3 : l.width) + (focus ? 1 : 0)
          const path = route(s, l, back, logical, wire, a, b)
          const rackName = remote ? rackTitle(s.racks.find((a) => a.id === resolve(s, remote).d.rack)!) : ''
          const center = points?.length
            ? points[Math.floor(points.length / 2)]
            : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + (wire.across && !points ? 26 : 0) }
          const labelWidth = Math.max(54, Math.min(160, l.tag.length * 7 + 14))
          return (
            <g
              key={l.id}
              data-link={l.id}
              transform={'translate(' + frame.x + ' 0)'}
              opacity={wires.size && !focus ? 0.14 : 1}
              className="wire"
              strokeDasharray={virtualLink(s, l) ? '7 5' : undefined}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <title>{l.tag + ' · ' + (l.demo ? 'Ilustrativo' : 'Documentado')}</title>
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
              {points?.length ? (
                segments([a, ...points, b]).map(({ start, cubic }, i) => (
                  <path
                    key={i}
                    data-span={i}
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
                  <circle cx={p.x} cy={p.y} r={5.4} fill={color} stroke="#c8e2f8" strokeWidth="1.2" />
                  <circle cx={p.x - 1} cy={p.y - 1.5} r="2" fill="#ffffff77" />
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
                    fill="#fff"
                    stroke="#9aa2ae"
                  />
                  <text y="4" fontWeight="bold" fontSize="11" textAnchor="middle" fill="#101927">
                    {l.tag.slice(0, 21)}
                  </text>
                </g>
              )}
            </g>
          )
        })}
      {devices.flatMap((d) =>
        d.ports.map((p, i) => {
          if (!logical && !d.outside && p.rear !== back) return null
          const k = endpoint(d, i),
            pt = pos(k)
          const movingEnd = editable && visible && lit[k]
          const hovered = replug?.target === k
          const feedback = replug?.error ? '#f43f5e' : '#10d88b'
          const tagWidth = Math.min(210, Math.max(54, p.label.length * 6.2 + 12))
          const tag =
            p.label !== String(i + 1).padStart(2, '0') && p.label !== String((i % 24) + 1).padStart(2, '0')
          return (
            <g key={k}>
              {((labels && tag) || (replug ? hovered : sel.id === k)) && (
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
              {hovered && (
                <rect
                  pointerEvents="none"
                  x={pt.x - 10}
                  y={pt.y - 9}
                  width="20"
                  height="18"
                  rx="3"
                  fill={feedback}
                  fillOpacity=".26"
                  stroke={feedback}
                  strokeWidth="2.5"
                />
              )}
              <rect
                data-port={k}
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
                    p.kind +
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
            transform={'translate(' + (p.x + activeWire.frame.x) + ' ' + p.y + ')'}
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
          y={top(geo.byId.get(ghost.rack)!.rack, ghost)}
          width={ghost.outside ? footprint(ghost).w : ghost.w}
          height={ghost.outside ? footprint(ghost).h : ghost.h * U}
          fill={valid ? '#168aff55' : '#ff282866'}
          stroke={valid ? '#68d8ff' : '#ff7878'}
          strokeWidth="3"
          pointerEvents="none"
        />
      )}
      {drag && (
        <path
          d={curve([drag.start, { x: drag.start.x, y: drag.start.y + 32 }, drag.end])}
          fill="none"
          stroke="#359bff"
          strokeWidth="5"
          pointerEvents="none"
        />
      )}
    </svg>
  )
}
