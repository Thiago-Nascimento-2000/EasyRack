import { z } from 'zod'
export const W = 540,
  U = 50,
  id = () => crypto.randomUUID()
export type XY = { x: number; y: number }
const str = z.string().max(2000),
  key = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),
  color = z.string().regex(/^#[0-9a-f]{6}$/i)
const coord = z.number().min(-10000).max(10000),
  point = z.object({ x: coord, y: coord })
const props = z.record(z.string().regex(/^[a-zA-Z0-9_]+$/), str)
const port = z.object({
  kind: str,
  label: str,
  x: coord,
  y: coord,
  rear: z.boolean(),
  meta: props,
  showLabel: z.boolean().optional(),
  aerial: z.enum(['socket', 'upright', 'left', 'right']).optional(),
})
const marking = z.object({
  kind: z.enum(['brand', 'text', 'led', 'vent']),
  label: str,
  x: coord,
  y: coord,
  rear: z.boolean(),
  color,
  size: z.number().min(2).max(160),
  off: z.boolean().optional(),
  bold: z.boolean().optional(),
})
export type Marking = z.infer<typeof marking>
const template = z.object({
  name: str.min(1),
  kind: str,
  brand: str,
  model: str,
  h: z.int().min(1).max(100),
  w: z.number().min(18).max(W),
  color,
  ports: z.array(port).max(200),
  panel: z.array(marking).max(200).optional(),
})
const device = template.extend({
  id: key,
  rack: key,
  u: z.int().min(1),
  x: coord,
  logicalOnly: z.boolean().optional(),
  node: point.optional(),
  outside: point.optional(),
  compact: z.boolean().optional(),
  meta: props,
})
const rackCoord = z.int().min(-1000000).max(1000000)
const rackPosition = z.object({ x: rackCoord, y: rackCoord }).optional()
const rack = z.object({
  id: key,
  name: str.min(1),
  label: z.string().trim().max(60).optional(),
  units: z.int().min(1).max(100),
  place: key,
  topology: rackPosition,
  physical: rackPosition,
})
const place = z.object({ id: key, company: str, unit: str, sector: str, room: str })
// Cada ponta de uma ligação entre racks tem seu próprio desenho, inclusive na topologia.
const routeViews = z.enum(['front', 'rear', 'logic', 'otherFront', 'otherRear', 'otherLogic'])
export type RouteView = z.infer<typeof routeViews>
const link = z.object({
  id: key,
  a: str,
  b: str,
  tag: str,
  category: key,
  legacyPower: z.boolean().optional(),
  width: z.number().min(1).max(14),
  length: str,
  group: str,
  tint: color.optional(),
  via: z.array(key),
  points: z.array(point).max(100),
  routes: z.partialRecord(routeViews, z.array(point).max(100)).optional(),
  demo: z.boolean(),
  notes: str,
})
const category = z.object({ id: key, name: str.min(1), color, power: z.boolean().optional() })
const annotation = z.object({
  id: key,
  rack: key,
  device: key.optional(),
  title: z.string().trim().min(1).max(80),
  text: str,
  color,
  position: point.optional(),
})
export type Annotation = z.infer<typeof annotation>
export const schema = z.object({
  notes: z.array(annotation).optional(),
  racks: z.array(rack).min(1),
  places: z.array(place).min(1),
  devices: z.array(device),
  links: z.array(link),
  custom: z.array(template),
  categories: z.array(category).min(1),
  maintenance: z.array(z.object({ device: key, date: str, notes: str, name: str })),
})
export type State = z.infer<typeof schema>
export type Template = z.infer<typeof template>
export type Device = z.infer<typeof device>
export type Port = z.infer<typeof port>
export type Rack = z.infer<typeof rack>
export type Link = z.infer<typeof link>
export type Place = z.infer<typeof place>
export type Category = z.infer<typeof category>
export const types = [
  'RJ45',
  'SFP',
  'SFP+',
  'SC',
  'LC',
  'BNC',
  'USB',
  'HDMI',
  'Energia',
  'Entrada AC',
  'Saída DC',
  'RJ11',
  'Telefone',
  'USB-C',
  'DC',
  'SMA',
  'RP-SMA',
  'Coaxial F',
]
// Projetos anteriores usam Energia para uma tomada e DC para o conector da fonte.
export const powerKind = (p?: Port) =>
  p?.kind === 'Energia' || p?.kind === 'Entrada AC'
    ? 'AC'
    : p?.kind === 'DC' || p?.kind === 'Saída DC'
      ? 'DC'
      : undefined
export const powerInput = (p: Port) => p.kind === 'Entrada AC' || p.kind === 'DC'
export const connectorName = (kind: string) =>
  kind === 'Energia' ? 'Saída AC' : kind === 'DC' ? 'Entrada DC' : kind
export const powerCable = (s: State, l: Link) => powerKind(resolve(s, l.a).p)
const powerClass = () => ({ id: id(), name: 'Alimentação', color: '#202633', power: true })
export const guides = ['guide', 'vertical']
export function makePort(n: number, x: number, y: number, kind = 'RJ45', rear = false): Port {
  return { kind, label: String(n + 1).padStart(2, '0'), x, y, rear, meta: {} }
}
export function make(
  name: string,
  kind: string,
  count = 0,
  brand = '',
  model = '',
  h = 1,
  w = W,
  color = '#343941',
  type = 'RJ45',
  rear = false,
): Template {
  const patch = kind === 'patch',
    sw = kind === 'switch'
  const rows = sw && count >= 16 ? 2 : Math.max(1, Math.ceil(count / (w / 18)))
  const cols = Math.ceil(count / rows),
    pitch = Math.min(patch ? 20.5 : 20, (w * (sw ? 0.78 : 0.86)) / cols)
  const left = sw ? w * 0.9 - pitch * (cols - 0.5) : w / 2 - ((cols - 1) * pitch) / 2
  const ports = Array.from({ length: count }, (_, i) =>
    makePort(i, left + Math.floor(i / rows) * pitch, h * 25 + ((i % rows) - (rows - 1) / 2) * 18, type, rear),
  )
  if (patch) ports.push(...ports.map((p) => ({ ...structuredClone(p), rear: true })))
  return { name, kind, brand, model, h, w, color, ports }
}
function desktop(monitor: boolean): Template {
  const pc = monitor
    ? make('Computador', 'pc', 0, '', 'Desktop PC com monitor', 3, 236, '#30343b')
    : make('Mini PC', 'pc', 0, '', 'Mini PC', 1, 190, '#333842')
  pc.ports = ['RJ45', 'HDMI', 'USB'].map((kind, i) => ({
    ...makePort(i, monitor ? 25 : 135 - i * 40, monitor ? 56 + i * 29 : 25, kind, true),
    label: i ? kind : 'LAN',
  }))
  return pc
}
function phone(ip: boolean): Template {
  const t = make(
    ip ? 'Telefone IP' : 'Telefone fixo',
    ip ? 'voip' : 'phone',
    0,
    '',
    ip ? 'VoIP' : 'Analógico',
    2,
    128,
    ip ? '#303741' : '#c4c9cd',
  )
  t.ports = ip
    ? [
        { ...makePort(0, 83, 66, 'RJ45', true), label: 'LAN' },
        { ...makePort(1, 45, 66, 'RJ45', true), label: 'PC' },
      ]
    : [{ ...makePort(0, 64, 66, 'RJ11', true), label: 'Linha' }]
  return t
}
function towerPorts() {
  return Array.from({ length: 5 }, (_, i) => ({
    ...makePort(i, 23, 25 + i * 24, i === 4 ? 'RJ11' : 'RJ45', true),
    label: i === 4 ? 'TEL' : String(i + 1).padStart(2, '0'),
  }))
}
function batteryBackup(name: string, brand: string, model: string, w: number, count: number): Template {
  const t = make(name, 'ups', 0, brand, model, 2, w, '#242930')
  const columns = count / 2
  t.ports = Array.from({ length: count }, (_, i) =>
    makePort(
      i,
      w / 2 + ((columns - 1) / 2 - (i % columns)) * 21,
      32 + Math.floor(i / columns) * 24,
      'Energia',
      true,
    ),
  )
  return t
}
const compactUps = batteryBackup('Nobreak', '', 'UPS', 98, 8)
// Só reduza os modelos antigos de fábrica. A base, os índices das portas e os cabos são mantidos.
export function upgradeProject(s: State) {
  for (const d of s.devices) {
    if (
      d.kind === 'ups' &&
      !d.panel &&
      d.w === W &&
      d.h === 2 &&
      d.ports.length === 8 &&
      d.ports.every((p) => p.kind === 'Energia' && p.rear)
    ) {
      d.w = compactUps.w
      d.ports.forEach((p, i) => {
        p.x = compactUps.ports[i].x
        p.y = compactUps.ports[i].y
      })
    }
    if (d.kind !== 'tower' || d.panel || d.h !== 5 || d.w !== 78 || ![4, 5].includes(d.ports.length)) continue
    const ports = towerPorts()
    d.w = 46
    d.h = 3
    d.ports.forEach((p, i) => {
      p.x = ports[i].x
      p.y = ports[i].y
    })
  }
  for (const d of s.devices) {
    if (d.logicalOnly || d.panel || d.ports.some(powerInput)) continue
    // Acrescente entradas apenas aos modelos de fábrica, sem renumerar os conectores.
    const t = library.find(
      (t) =>
        t.kind === d.kind &&
        t.h === d.h &&
        t.w === d.w &&
        t.ports.length === d.ports.length + 1 &&
        t.ports.every((p, i) => (i === d.ports.length ? powerInput(p) : p.kind === d.ports[i].kind)),
    )
    if (t) d.ports.push(structuredClone(t.ports.at(-1)!))
  }
  if (!s.categories.some((c) => c.power)) {
    const power =
      s.categories.find(
        (c) => c.name === 'Alimentação' && !s.links.some((l) => l.category === c.id && !powerCable(s, l)),
      ) ?? powerClass()
    if (!s.categories.includes(power)) s.categories.push(power)
    if (s.categories.length === 1) s.categories.unshift({ id: id(), name: 'Rede', color: '#1677ee' })
    power.power = true
    for (const l of s.links) {
      const a = resolve(s, l.a).p,
        b = resolve(s, l.b).p
      if (!a || !b || !powerKind(a) || powerKind(a) !== powerKind(b)) continue
      if (a.kind === b.kind && ['Energia', 'DC'].includes(a.kind)) l.legacyPower = true
      l.category = power.id
    }
  }
  return s
}
export const groups: Record<string, Template[]> = {
  Switches: [8, 16, 24, 48]
    .map((n) => make('Switch ' + n + ' portas', 'switch', n, 'TP-Link', 'Gigabit'))
    .concat(
      make('Switch PoE 24P', 'switch', 24, 'Intelbras', 'PoE+', 1, W, '#dce1e2'),
      make('Switch gerenciável', 'switch', 24, 'UniFi', 'Managed', 1, W, '#cbd0d8'),
    ),
  'Computadores e telefonia': [desktop(true), phone(false), phone(true), desktop(false)],
  'Patch panels': ['CAT5e', 'CAT6', 'CAT6A'].map((t) =>
    make('Patch panel ' + t, 'patch', 24, 'Intelbras', t),
  ),
  Organização: [
    make('Organizador 1U', 'guide'),
    make('Organizador 2U', 'guide', 0, '', '', 2),
    make('Guia vertical', 'vertical', 0, '', '', 5, 30),
    make('Bandeja', 'tray'),
    make('Painel cego', 'blank'),
  ],
  'Rede e internet': [
    make('Cloud Gateway Ultra', 'gateway', 5, 'UniFi', 'UCG Ultra', 1, 160, '#e9edf4', 'RJ45', true),
    make('Access Point', 'ap', 1, 'UniFi', 'WiFi', 4, 180, '#f4f6fa', 'RJ45', true),
    make('Roteador', 'router', 5, '', '', 1, 230),
    make('Modem Vivo', 'modem', 4, 'Vivo', 'Fibra', 1, 242, '#272a32', 'RJ45', true),
    { ...make('Modem Claro', 'tower', 0, 'Claro', 'EMTA', 3, 46, '#20252d'), ports: towerPorts() },
    make('ONT', 'ont', 2, '', 'GPON', 1, 150, '#e6e8ea'),
    make('Conversor de fibra', 'fiber', 2, '', '', 1, 145),
    make('Firewall', 'firewall', 8, '', 'UTM', 1, W, '#ae3634'),
  ],
  'Servidores e vídeo': [
    make('Servidor', 'server', 4, '', '', 2, W, '#626976', 'RJ45', true),
    make('NAS', 'nas', 2, '', '', 3, 190, '#33353e', 'RJ45', true),
    make('DVR', 'dvr', 9, 'Intelbras', 'Multi HD', 1, 360, '#262933', 'BNC', true),
    make('NVR', 'dvr', 9, 'Intelbras', 'NVR', 1, 360, '#262933', 'RJ45', true),
  ],
  Energia: [
    compactUps,
    batteryBackup('Nobreak Intelbras XNB 600', 'Intelbras', 'XNB 600', 72, 4),
    batteryBackup('Nobreak SMS Station II', 'SMS', 'Station II 600', 64, 4),
    make('Régua de energia', 'pdu', 10, '', 'PDU', 1, W, '#242629', 'Energia'),
    make('Tomada elétrica', 'mains', 1, '', 'AC', 1, 48, '#364150', 'Energia', true),
    {
      ...make('Fonte AC/DC', 'adapter', 0, '', 'AC/DC', 1, 96),
      ports: [
        { ...makePort(0, 72, 25, 'Entrada AC', true), label: 'AC IN', showLabel: true },
        { ...makePort(1, 24, 25, 'Saída DC', true), label: 'DC OUT', showLabel: true },
      ],
    },
  ],
  'Pontos de rede': [
    make('Tomada de rede', 'outlet', 1, '', '', 1, 55, '#e5e8ed'),
    make('Tomada telefônica', 'outlet', 1, '', 'Analógica', 1, 55, '#e5e8ed', 'RJ11'),
  ],
  'Virtualização e KVM': [
    make('Host KVM', 'server', 4, '', 'KVM', 2, W, '#484f59', 'RJ45', true),
    make('Switch KVM', 'kvm', 9, '', 'KVM 4 canais', 1, W, '#24272f', 'RJ45', true),
    make('Máquina virtual', 'vm', 1, '', 'VM', 1, 160, '#2463ed'),
    make('Host VMware', 'server', 4, 'VMware', 'ESXi', 2, W, '#424957', 'RJ45', true),
    make('Host Proxmox', 'proxmox', 4, '', 'Proxmox VE', 2, W, '#424957', 'RJ45', true),
  ],
}
groups['Rede e internet'][5].ports[0].kind = 'SC'
groups['Rede e internet'][6].ports[0].kind = 'SC'
groups['Rede e internet'][0].ports[4].label = 'WAN'
groups['Servidores e vídeo'][2].ports[8].kind = 'RJ45'
groups['Pontos de rede'][0].ports.push(makePort(0, 27, 25, 'RJ45', true))
groups['Pontos de rede'][1].ports.push(makePort(0, 27, 25, 'RJ11', true))
const kvm = groups['Virtualização e KVM'][1]
kvm.ports.forEach((p, i) => {
  p.kind = i === 0 ? 'RJ45' : i % 2 ? 'HDMI' : 'USB'
  p.label = i ? p.kind + ' ' + Math.ceil(i / 2) : 'LAN'
  p.x = 45 + i * 55
})
groups['Virtualização e KVM'][0].ports.push(
  makePort(4, 60, 50, 'HDMI', true),
  makePort(5, 90, 50, 'USB', true),
)
export const hostKinds = ['server', 'pc', 'nas', 'proxmox']
export const isGuest = (d: Template) => d.kind === 'vm' || d.kind === 'lxc'
export const topologyOnly = (d: Device) => d.logicalOnly || isGuest(d)
export const nestedHost = (d: Device) =>
  d.kind === 'proxmox' ||
  (d.kind === 'server' &&
    /\b(vmware|esxi|vsphere)\b/i.test([d.brand, d.model, d.name, d.meta.logo].join(' ')))
export const canHost = (h: Device, kind: string) =>
  kind === 'lxc' ? h.kind === 'proxmox' : hostKinds.includes(h.kind)
export const nodeTypes = [
  ['isp', 'ISP', 'Globe', 1],
  ['router', 'Roteador', 'Router', 5],
  ['switch', 'Switch', 'Network', 8],
  ['firewall', 'Firewall', 'ShieldCheck', 2],
  ['ap', 'Access point', 'Wifi', 2],
  ['server', 'Servidor', 'Server', 2],
  ['proxmox', 'Proxmox', 'Layers', 4],
  ['vm', 'VM', 'Monitor', 1],
  ['lxc', 'LXC', 'Boxes', 1],
  ['nas', 'NAS', 'HardDrive', 2],
  ['iot', 'IoT', 'CircleDot', 1],
  ['generic', 'Genérico', 'Box', 1],
  ['zigbee', 'Zigbee', 'GitFork', 2],
  ['zwave', 'Z-Wave', 'Route', 2],
  ['electric', 'Elétrico', 'Zap', 2],
] as const
export type NodeKind = (typeof nodeTypes)[number][0]
export const nodeType = (kind: string) => nodeTypes.find(([k]) => k === kind)
export function nativeNode(
  kind: NodeKind,
  name: string,
  rack: string,
  count: number,
  host?: Device,
  radio = 'Wi-Fi',
) {
  if (kind === 'vm' || kind === 'lxc') {
    if (!host || host.rack !== rack || !canHost(host, kind)) throw Error('Selecione um host compatível.')
    return { ...guest(host, name, count), kind, model: kind.toUpperCase() }
  }
  const d = instantiate(make(name, kind, count), rack, 1)
  d.logicalOnly = true
  const protocol = kind === 'ap' ? 'Wi-Fi' : kind === 'zigbee' ? 'Zigbee' : kind === 'zwave' ? 'Z-Wave' : ''
  d.ports.forEach((p, i) => {
    if (kind === 'electric') p.kind = 'Energia'
    if (kind === 'iot') p.kind = radio === 'Energia' ? 'Entrada AC' : radio
    if (protocol && i > 0) p.kind = protocol
    if (kind === 'router' || kind === 'firewall') p.label = i ? 'LAN ' + i : 'WAN'
    else if (p.kind !== 'RJ45') p.label = p.kind + ' ' + (protocol ? i : i + 1)
  })
  return d
}
export function guest(host: Device, name: string, nics: number) {
  const d = instantiate(groups['Virtualização e KVM'][2], host.rack, 1)
  d.name = name
  d.meta.host = host.id
  d.ports = Array.from({ length: nics }, (_, i) => ({
    ...makePort(i, 15 + i * 18, 25),
    label: 'vNIC ' + (i + 1),
  }))
  return d
}
export const library = Object.values(groups).flat()
for (const t of library) {
  const dc = ['router', 'gateway', 'modem', 'tower', 'ont', 'fiber'].includes(t.kind) || t.model === 'Mini PC'
  const ac = ['switch', 'server', 'proxmox', 'pc', 'nas', 'dvr', 'firewall', 'kvm', 'pdu', 'ups'].includes(
    t.kind,
  )
  if (!ac && !dc) continue
  const { w, h } = t
  const x = t.kind === 'ups' || t.kind === 'tower' ? w / 2 : w >= 270 ? 34 : 20
  const y = t.kind === 'tower' ? 140 : t.kind === 'ups' ? 78 : t.kind === 'pc' && h > 1 ? 126 : (h * U) / 2
  t.ports.push({
    ...makePort(t.ports.length, x, y, dc ? 'DC' : 'Entrada AC', true),
    label: dc ? 'DC IN' : 'AC IN',
    showLabel: !['tower', 'ups'].includes(t.kind),
  })
}
export function instantiate(t: Template, rack: string, u: number, x = 0): Device {
  const device: Device = { ...structuredClone(t), id: id(), rack, u, x, meta: {} }
  if (t.kind === 'voip') device.meta.uplink = '0'
  if (t.kind === 'pc' && t.model === 'Mini PC') device.compact = true
  return device
}
export const endpoint = (d: Device, i: number) => d.id + ':' + i
export function resolve(s: State, k: string) {
  const [device, i] = k.split(':'),
    d = s.devices.find((v) => v.id === device)!
  return { d, i: Number(i), p: d?.ports[Number(i)] }
}
export const cableAt = (s: State, k: string) => s.links.find((c) => c.a === k || c.b === k)
export const other = (l: Link, k: string) => (l.a === k ? l.b : l.a)
export function describe(s: State, k: string) {
  const { d, p } = resolve(s, k)
  return d.name + ' · ' + p.label + (p.rear ? ' (trás)' : '')
}
export const rackTitle = (rack: Rack) => [rack.name, rack.label].filter(Boolean).join(' · ')
export function locationOf(s: State, k: string) {
  const { d } = resolve(s, k)
  return rackTitle(s.racks.find((r) => r.id === d.rack)!) + ' / ' + describe(s, k)
}
export const virtualLink = (s: State, l: Link) => [l.a, l.b].some((k) => topologyOnly(resolve(s, k).d))
export const portable = (d: Template) => ['pc', 'phone', 'voip'].includes(d.kind)
export const locationLabel = (d: Device) =>
  d.outside ? 'Fora do rack' : topologyOnly(d) ? nodeType(d.kind)?.[1] || 'Lógico' : 'U' + d.u
export const rackHeight = (r: Rack) => r.units * U + 56
// A estação externa exibe também o monitor dos desktops cadastrados antes desta versão.
export function footprint(d: Device) {
  const full = d.kind === 'pc' && !d.compact
  return { w: full ? 236 : d.w, h: (full ? 150 : d.h * U) + 64 }
}
export function nextOutside(s: State, d: Device) {
  const { w, h } = footprint(d)
  const occupied = s.devices.filter((a) => a.id !== d.id && a.rack === d.rack && a.outside)
  const limit = Math.max(550, rackHeight(s.racks.find((r) => r.id === d.rack)!))
  for (let column = 700; column <= 9800; column += 300) {
    const x = column + (236 - w) / 2
    const taken = occupied
      .filter((a) => a.outside!.x + footprint(a).w + 20 > x && a.outside!.x < x + w + 20)
      .sort((a, b) => a.outside!.y - b.outside!.y)
    let y = 36
    for (const a of taken) {
      if (y + h + 52 <= a.outside!.y) break
      y = Math.max(y, a.outside!.y + footprint(a).h + 56)
    }
    if (y + h <= limit + 120) return { x, y }
  }
  throw Error('Sem espaço externo livre')
}
export function canPlace(s: State, d: Device) {
  if (topologyOnly(d)) {
    if (d.outside || !d.ports.length || !s.racks.some((r) => r.id === d.rack)) return false
    if (isGuest(d))
      return s.devices.some((h) => h.id === d.meta.host && h.rack === d.rack && canHost(h, d.kind))
    return !!nodeType(d.kind)
  }
  if (d.outside) {
    const r = s.racks.find((r) => r.id === d.rack)
    if (!r || !portable(d)) return false
    const { x, y } = d.outside,
      { w, h } = footprint(d)
    if (x < 650 && x + w > 0 && y < rackHeight(r) && y + h > 0) return false
    return !s.devices.some((a) => {
      if (!a.outside || a.id === d.id || a.rack !== d.rack) return false
      const size = footprint(a)
      return (
        a.outside.x < x + w && a.outside.x + size.w > x && a.outside.y < y + h && a.outside.y + size.h > y
      )
    })
  }

  const r = s.racks.find((r) => r.id === d.rack)
  return (
    !!r &&
    d.u >= 1 &&
    d.u + d.h - 1 <= r.units &&
    d.x >= 0 &&
    d.x + d.w <= W &&
    !s.devices.some(
      (a) =>
        !a.outside &&
        !topologyOnly(a) &&
        a.rack === d.rack &&
        a.id !== d.id &&
        a.u < d.u + d.h &&
        a.u + a.h > d.u &&
        a.x < d.x + d.w &&
        a.x + a.w > d.x,
    )
  )
}
export function vacancy(s: State, d: Device) {
  for (let u = s.racks.find((r) => r.id === d.rack)!.units - d.h + 1; u >= 1; u--) {
    for (const x of [
      0,
      ...s.devices.filter((a) => a.rack === d.rack && !topologyOnly(a)).map((a) => a.x + a.w),
    ])
      if (canPlace(s, { ...d, u, x })) return { ...d, u, x }
  }
}
export function connectionError(s: State, a: string, b: string, ignore = '') {
  const A = resolve(s, a),
    B = resolve(s, b)
  if (!A.p || !B.p || endpoint(A.d, A.i) !== a || endpoint(B.d, B.i) !== b) return 'Porta inexistente'
  if (A.d === B.d) return 'Escolha outro equipamento'
  const supply = powerKind(A.p)
  if (supply || powerKind(B.p)) {
    if (supply !== powerKind(B.p))
      return 'Portas incompatíveis · ' + connectorName(A.p.kind) + ' e ' + connectorName(B.p.kind)
    if (powerInput(A.p) === powerInput(B.p)) return 'Ligue uma saída de energia a uma entrada ' + supply
    // Impede ciclos entre equipamentos que também distribuem energia.
    const src = powerInput(A.p) ? B.d : A.d,
      dest = src === A.d ? B.d : A.d
    const seen = new Set([dest.id]),
      queue = [dest.id]
    while (queue.length) {
      const id = queue.pop()!
      if (id === src.id) return 'A ligação criaria um ciclo de alimentação'
      for (const l of s.links) {
        if (l.id === ignore || l.legacyPower || !powerCable(s, l)) continue
        const first = resolve(s, l.a),
          second = resolve(s, l.b)
        if (!first.p || !second.p) continue
        const [out, input] = powerInput(first.p) ? [second, first] : [first, second]
        if (out.d.id === id && !seen.has(input.d.id)) {
          queue.push(input.d.id)
          seen.add(input.d.id)
        }
      }
    }
  }
  // O tipo Telefone dos projetos antigos representa a linha analógica.
  const connector = (p: Port) => (p.kind === 'Telefone' ? 'RJ11' : p.kind)
  if (!supply && connector(A.p) !== connector(B.p))
    return 'Portas incompatíveis · ' + A.p.kind + ' e ' + B.p.kind
  if (s.links.some((l) => l.id !== ignore && [l.a, l.b].some((k) => k === a || k === b)))
    return 'Porta já conectada'
  return ''
}
// Mantém o próprio cabo e a ordem das pontas, inclusive nos trajetos entre racks.
export function moveCableEnd(s: State, id: string, from: string, to: string) {
  const link = s.links.find((l) => l.id === id)
  if (!link || (link.a !== from && link.b !== from))
    throw Error('A conexão mudou. Selecione o cabo novamente.')
  const error = connectionError(s, other(link, from), to, id)
  if (error) throw Error(error)
  delete link.legacyPower
  if (link.a === from) link.a = to
  else link.b = to
}
export function validate(input: unknown) {
  const s = upgradeProject(schema.parse(input)),
    seen = new Set<string>()
  for (const a of [...s.devices, ...s.links, ...s.categories, ...s.racks, ...s.places, ...(s.notes ?? [])]) {
    if (seen.has(a.id)) throw Error('Identificador duplicado')
    seen.add(a.id)
  }
  for (const r of s.racks) if (!s.places.some((p) => p.id === r.place)) throw Error('Ambiente inválido')
  for (const n of s.notes ?? []) {
    if (
      !s.racks.some((r) => r.id === n.rack) ||
      (n.device && !s.devices.some((d) => d.id === n.device && d.rack === n.rack))
    )
      throw Error('Destino da anotação inválido')
  }
  for (const d of [...s.devices, ...s.custom]) {
    if (d.panel?.some((m) => m.x < 0 || m.x > d.w || m.y < 0 || m.y > d.h * U))
      throw Error('Componente fora do painel')
    if (d.ports.some((p) => p.x < 0 || p.x > d.w || p.y < 0 || p.y > d.h * U))
      throw Error('Posição de porta inválida')
    if (d.kind === 'switch' && !d.ports.length) throw Error('Switch sem portas')
    if (['patch', 'outlet'].includes(d.kind) && d.ports.length % 2) throw Error('Pares de portas incompletos')
    if ('id' in d && !canPlace(s, d as Device)) throw Error('Equipamento fora do rack ou sobreposto')
  }
  if (!s.categories.some((c) => !c.power)) throw Error('Mantenha uma classe para os demais cabos.')
  for (const l of s.links) {
    if (!l.tag.trim()) throw Error('Informe uma etiqueta para o cabo')
    const err = connectionError(s, l.a, l.b, l.id)
    // Uma ligação antiga entre tomadas continua visível para correção. Proíba novas ligações assim.
    const legacy =
      l.legacyPower &&
      err.startsWith('Ligue uma saída') &&
      !s.links.some((v) => v !== l && [v.a, v.b].some((k) => k === l.a || k === l.b))
    if (err && !legacy) throw Error(err)
    if (!!powerCable(s, l) !== !!s.categories.find((c) => c.id === l.category)?.power)
      throw Error('Classificação incompatível com o cabo')
    if (
      !s.categories.some((c) => c.id === l.category) ||
      l.via.some((k) => !s.devices.some((d) => d.id === k && guides.includes(d.kind)))
    )
      throw Error('Rota ou classificação inválida')
  }
  return s
}
export function newLink(s: State, a: string, b: string, category?: string): Link {
  const power = powerKind(resolve(s, a).p)
  const prefix = power ? 'PWR-' : 'CB-'
  const matching = s.categories.find((c) => !!c.power === !!power)
  if (!matching) throw Error('Crie uma classificação para este tipo de cabo')
  let n = power ? 1 : s.links.length + 1
  while (s.links.some((l) => l.tag === prefix + String(n).padStart(3, '0'))) n++
  return {
    id: id(),
    a,
    b,
    category: power ? matching.id : (category ?? matching.id),
    tag: prefix + String(n).padStart(3, '0'),
    width: power ? 7 : 5,
    length: '',
    group: '',
    via: [],
    points: [],
    demo: false,
    notes: '',
  }
}
// Só atravessa pares passivos ou uplinks explicitamente documentados.
export function trace(s: State, k: string) {
  const found = new Set<string>(),
    wires = new Set<string>()
  function visit(v: string) {
    if (found.has(v)) return
    found.add(v)
    const { d, i } = resolve(s, v)
    if (!d) return
    const l = cableAt(s, v)
    if (l) {
      wires.add(l.id)
      visit(other(l, v))
    }
    if (['patch', 'outlet'].includes(d.kind)) visit(endpoint(d, (i + d.ports.length / 2) % d.ports.length))
    if (powerKind(d.ports[i])) {
      if (!powerInput(d.ports[i]))
        d.ports.forEach((p, index) => {
          if (powerInput(p)) visit(endpoint(d, index))
        })
      return
    }
    if (d.meta.uplink && !powerKind(d.ports[Number(d.meta.uplink)]) && Number(d.meta.uplink) !== i)
      visit(endpoint(d, Number(d.meta.uplink)))
  }
  visit(k)
  return { found, wires }
}
export function routeView(s: State, r: Rack, l: Link, logical: boolean, back: boolean): RouteView {
  const other = resolve(s, l.a).d.rack !== r.id
  if (logical) return other ? 'otherLogic' : 'logic'
  if (back) return other ? 'otherRear' : 'rear'
  return other ? 'otherFront' : 'front'
}

// Ausência significa automático. Uma lista vazia representa um cabo livre ainda sem curvas.
export function routePoints(l: Link, view: RouteView) {
  return (
    l.routes?.[view] ?? (l.points.length && view !== 'logic' && view !== 'otherLogic' ? l.points : undefined)
  )
}
export function freeRoute(l: Link, view: RouteView) {
  const points = routePoints(l, view)
  l.routes ??= {}
  return (l.routes[view] ??= points ? [...points] : [])
}
export function resetRoute(l: Link, view: RouteView) {
  if (l.points.length && view !== 'logic' && view !== 'otherLogic') {
    // Antes da separação por vista havia uma rota única. Preserve-a nas outras faces.
    for (const v of ['front', 'rear', 'otherFront', 'otherRear'] as const) if (v !== view) freeRoute(l, v)
    l.points = []
  }
  if (l.routes) delete l.routes[view]
}
export function removeDevice(s: State, k: string) {
  if (s.devices.some((d) => isGuest(d) && d.meta.host === k))
    throw Error('Mova ou exclua as VMs e os containers deste host primeiro')
  for (const note of s.notes ?? []) if (note.device === k) delete note.device
  s.devices = s.devices.filter((d) => d.id !== k)
  s.links = s.links.filter((l) => ![l.a, l.b].some((e) => e.startsWith(k + ':')))
  s.links.forEach((l) => (l.via = l.via.filter((v) => v !== k)))
}
export function sample(): State {
  const s: State = {
    racks: [{ id: 'principal', name: 'Rack principal', units: 16, place: 'sede' }],
    places: [{ id: 'sede', company: 'Empresa exemplo', unit: 'Matriz', sector: 'TI', room: 'Sala de TI' }],
    custom: [],
    devices: [],
    links: [],
    maintenance: [],
    categories: [
      'Rede corporativa',
      'Internet e WAN',
      'Câmeras e CFTV',
      'Access points',
      'Telefonia VoIP',
      'Servidores',
      'Fibra óptica',
      'Alimentação',
    ].map((name, i) => ({
      name,
      id: 'cat' + i,
      ...(name === 'Alimentação' ? { power: true } : {}),
      color: ['#1677ee', '#f5b71e', '#ef4545', '#18b979', '#9059eb', '#f4f6f9', '#f97e28', '#202633'][i],
    })),
  }
  function add(t: Template, u: number, name: string, x = 0) {
    const d = instantiate(t, 'principal', u, x)
    d.name = name
    s.devices.push(d)
    return d
  }
  const A = add(groups.Switches[1], 16, 'Switch 02')
  add(groups.Organização[1], 14, 'Organizador superior')
  const P = add(groups['Patch panels'][0], 13, 'Patch panel 01')
  add(groups.Organização[1], 11, 'Organizador central')
  const B = add({ ...groups.Switches[1], brand: 'Intelbras', color: '#e3e6e6' }, 9, 'Switch 01')
  add(groups.Organização[0], 8, 'Organizador inferior')
  const net = groups['Rede e internet'],
    V = add(net[3], 7, 'Modem Vivo', 19)
  add(net[3], 7, 'Modem reserva', 273)
  add(groups.Organização[3], 6, 'Bandeja')
  const C = add(net[4], 1, 'Modem Claro', 5)
  const G = add(net[0], 2, 'UCG Ultra', 105),
    AP = add(net[1], 2, 'AP UniFi', 280)
  const D = add(groups['Servidores e vídeo'][2], 1, 'DVR Intelbras', 99)
  add(groups.Organização[2], 1, 'Guia lateral', 502)
  function connect(d: Device, i: number, e: Device, j: number, cat = 0) {
    const l = newLink(s, endpoint(d, i), endpoint(e, j), s.categories[cat].id)
    l.demo = true
    s.links.push(l)
  }
  ;[0, 3, 4, 5, 6, 7, 9, 10, 11, 13, 14, 15].forEach((i, j) =>
    connect(A, i, P, [0, 2, 3, 4, 6, 7, 8, 9, 10, 12, 13, 14][j]),
  )
  ;[1, 3, 5, 7, 9, 11, 13].forEach((i, j) => connect(B, i, P, [11, 15, 16, 18, 19, 20, 23][j]))
  connect(A, 1, B, 0)
  connect(B, 2, G, 0)
  B.meta.uplink = '2'
  A.meta.uplink = '1'
  connect(B, 4, AP, 0, 3)
  connect(B, 6, D, 8, 2)
  connect(G, 4, V, 0, 1)
  connect(G, 3, C, 0, 1)
  return s
}
