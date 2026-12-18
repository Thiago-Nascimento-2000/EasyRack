import { Administration } from './admin'
import React, { useState, useRef, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { Drawing, layout, top, left as deviceLeft, type Selection, type Replug } from './drawing'
import { Icon, Button as B, Brand, Start, api, useProject, type ProjectData } from './ui'
import { Inspector, rackSel } from './inspector'
import { Dialogs } from './dialogs'
import { Thumbnail } from './hardware'
import {
  type State,
  type Link,
  other,
  describe,
  moveCableEnd,
  type Template,
  type XY,
  type Device,
  groups,
  canPlace,
  vacancy,
  portable,
  footprint,
  nextOutside,
  rackHeight,
  locationLabel,
  resolve,
  connectionError,
  newLink,
  instantiate,
  cableAt,
  removeDevice,
  freeRoute,
  type RouteView,
  W,
} from './model.ts'
import './style.css'
let draggedTemplate: Template | undefined
const zero = { x: 0, y: 0 }
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
function Library({
  s,
  add,
  open,
  write,
}: {
  s: State
  add: (t: Template, pt?: XY) => void
  open: (v: string) => void
  write: boolean
}) {
  const [q, set] = useState(''),
    [closed, fold] = useState(['Rede e internet', 'Servidores e vídeo', 'Energia', 'Pontos de rede'])
  const normalize = (v: string) =>
    v
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
  const query = normalize(q).trim()
  const list = Object.entries({ ...(s.custom.length ? { Personalizados: s.custom } : {}), ...groups })
    .map(
      ([k, items]) =>
        [
          k,
          items.filter((a) =>
            normalize([a.name, a.brand, a.model, ...a.ports.map((p) => p.kind)].join(' ')).includes(query),
          ),
        ] as const,
    )
    .filter(([, v]) => v.length)
  return (
    <>
      <header className="sideHead">
        <h2>Biblioteca</h2>
        {write && <B icon="Plus" label="Novo equipamento" onClick={() => open('custom')} />}
      </header>
      <div className="search">
        <Icon name="Search" size={16} />
        <input placeholder="Buscar equipamento" value={q} onChange={(e) => set(e.target.value)} />
      </div>
      <div className="scroll library">
        {list.map(([k, items]) => {
          const show = !!q || !closed.includes(k)
          return (
            <div key={k} className="group">
              <button
                className="groupHead"
                aria-expanded={show}
                onClick={() => {
                  set('')
                  fold(show ? [...closed, k] : closed.filter((c) => c !== k))
                }}
              >
                <Icon size={15} name={show ? 'ChevronDown' : 'ChevronRight'} />
                {k}
                <span>{items.length}</span>
              </button>
              {show &&
                items.map((a, i) => (
                  <button
                    className="part"
                    draggable={write && a.kind !== 'vm'}
                    key={i}
                    title={
                      a.name +
                      (portable(a)
                        ? ' · Clique para deixar fora do rack ou arraste até a posição desejada'
                        : ' · Arraste para o rack ou clique para inserir')
                    }
                    disabled={!write}
                    onDragEnd={() => {
                      draggedTemplate = undefined
                      window.dispatchEvent(new Event('rack-drag-end'))
                    }}
                    onDragStart={(e) => {
                      draggedTemplate = a
                      e.dataTransfer.setData('application/rackline', JSON.stringify(a))
                      e.dataTransfer.effectAllowed = 'copy'
                    }}
                    onClick={() => add(a)}
                  >
                    {a.kind === 'vm' ? (
                      <span className="vmThumb">
                        <Icon name="Boxes" />
                      </span>
                    ) : (
                      <Thumbnail t={a} />
                    )}
                    <span>{a.name}</span>
                    <small>{a.kind === 'vm' ? 'Virtual' : portable(a) ? 'Externo' : a.h + 'U'}</small>
                  </button>
                ))}
            </div>
          )
        })}
        {!list.length && <p>Nenhum equipamento encontrado.</p>}
      </div>
      <div className="sideFoot">
        <B text="Inventário" icon="Boxes" onClick={() => open('inventory')} />
        <B icon="Wrench" label="Manutenções" onClick={() => open('service')} />
      </div>
    </>
  )
}
type Drag = {
  pointer: number
  cable?: Link
  view?: RouteView
  span?: number
  moveAll?: boolean
  start: XY
  pt: XY
  mode: string
  device?: Device
  key?: string
  offset?: XY
  bend?: number
  moved?: boolean
}
function Editor({ initial }: { initial: ProjectData }) {
  const [toast, message] = useState(''),
    timeout = useRef(0)
  function notify(m: string) {
    message(m)
    clearTimeout(timeout.current)
    timeout.current = window.setTimeout(() => message(''), 4100)
  }
  const {
    s,
    change,
    undo,
    status,
    history,
    unsaved,
    flush,
    writable: write,
    canUndo,
    canRedo,
  } = useProject(initial, notify)
  const [rid, setRack] = useState(localStorage.rack || ''),
    [sel, choose] = useState<Selection>(rackSel),
    [modal, open] = useState('')
  const [dark, theme] = useState(localStorage.theme === 'dark'),
    [tool, mode] = useState('select')
  const [logical, flow] = useState(false),
    [solo, isolate] = useState(false),
    [back, flip] = useState(false),
    [visible, show] = useState(true),
    [labels, tags] = useState(false)
  const [zoom, scale] = useState(1),
    [pan, move] = useState(zero),
    [mobile, panel] = useState('')
  const [left, toggleLeft] = useState(true),
    [right, toggleRight] = useState(true),
    [expanded, expand] = useState(false)
  const [removing, markRemoval] = useState<boolean | null>(null)
  const removeZone = useRef<HTMLDivElement>(null)
  const lastBend = useRef<{ key: string; index: number; time: number } | null>(null)
  const [ghost, preview] = useState<Device>(),
    [drag, line] = useState<{ start: XY; end: XY }>(),
    [transient, motion] = useState<State>()
  const [replug, previewPlug] = useState<Replug>()
  const [source, pending] = useState('')
  const svg = useRef<SVGSVGElement>(null),
    surface = useRef<HTMLDivElement>(null),
    dragging = useRef<Drag | null>(null)
  const r = s.racks.find((a) => a.id === rid) || s.racks[0],
    place = s.places.find((a) => a.id === r.place)!
  const geo = layout(transient || s, r, logical, back, solo)
  const together = geo.frames.length > 1
  const demo = s.links.some((l) => l.demo && [l.a, l.b].some((k) => geo.frameOf(k)))
  const reset = () => {
    scale(1)
    move(zero)
  }
  const plan = (v: boolean) => {
    flow(v)
    reset()
    pending('')
    panel('')
  }
  const activate = (rid: string) => {
    setRack(rid)
    localStorage.rack = rid
  }
  const jump = (rid: string) => {
    activate(rid)
    choose(rackSel)
    reset()
    pending('')
    panel('')
    mode('select')
  }
  const select = (v: Selection, inspect = true) => {
    let device: Device | undefined
    if (v.kind === 'port') {
      const a = resolve(s, v.id)
      device = a.d
      if (!logical && a.p && !a.d.outside) flip(a.p.rear)
    }
    if (v.kind === 'device') device = s.devices.find((a) => a.id === v.id)
    if (v.kind === 'link') {
      if (
        s.links
          .filter((l) => l.id === v.id)
          .some((l) => [l.a, l.b].some((k) => resolve(s, k).d.kind === 'vm'))
      )
        flow(true)

      const l = s.links.find((a) => a.id === v.id)
      if (l) {
        const a = resolve(s, l.a),
          b = resolve(s, l.b)
        device = a.d.rack === r.id ? a.d : b.d.rack === r.id ? b.d : a.d
        if (!logical) {
          if (a.d.outside && !b.d.outside) flip(b.p.rear)
          else if (!a.d.outside && (b.d.outside || a.p.rear === b.p.rear)) flip(a.p.rear)
        }
        show(true)
      }
    }
    if (device?.kind === 'vm') flow(true)
    if (device && device.rack !== r.id) {
      if (geo.byId.has(device.rack)) activate(device.rack)
      else jump(device.rack)
    }
    if (v.kind !== 'rack' && inspect) {
      toggleRight(true)
      panel('right')
    }
    choose(v)
  }
  useEffect(() => {
    function follow() {
      const key = new URLSearchParams(location.hash.slice(1)).get('item')
      if (!key) return
      if (s.racks.some((a) => a.id === key)) jump(key)
      else if (s.links.some((l) => l.id === key)) select({ kind: 'link', id: key })
      else if (resolve(s, key).p) select({ kind: 'port', id: key })
      else if (s.devices.some((a) => a.id === key)) select({ kind: 'device', id: key })
      else notify('Item não encontrado')
    }
    follow()
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [])
  useEffect(() => {
    if (
      (sel.kind === 'device' && !s.devices.some((d) => d.id === sel.id)) ||
      (sel.kind === 'link' && !s.links.some((l) => l.id === sel.id)) ||
      (sel.kind === 'port' && !resolve(s, sel.id).p)
    )
      choose(rackSel)
    if (sel.kind === 'device' || sel.kind === 'port') {
      const d = sel.kind === 'device' ? s.devices.find((a) => a.id === sel.id) : resolve(s, sel.id).d
      if (d && d.rack !== r.id) activate(d.rack)
    }
    if (source && !resolve(s, source).p) pending('')
  }, [s])
  function fit(t: Device, point: XY, offset = { x: t.w / 2, y: t.h * 25 }): Device {
    const target = geo.at(point)
    const frame = target || geo.byId.get(t.rack)!
    const r = frame.rack
    const pt = { x: point.x - frame.x, y: point.y }
    if (portable(t) && !target) {
      const { w, h } = footprint(t)
      let x = Math.round(pt.x - offset.x),
        y = Math.round(pt.y - offset.y)
      if (pt.x < 24) x = Math.min(x, -w - 22)
      else if (pt.x > 626) x = Math.max(x, 672)
      else if (pt.y < 4) y = Math.min(y, -h - 22)
      else y = Math.max(y, rackHeight(r) + 22)
      return { ...t, outside: { x, y } }
    }
    const x = clamp(Math.round((pt.x - 55 - offset.x) / 3) * 3, 0, W - t.w)
    const u = clamp(r.units - t.h + 1 - Math.round((pt.y - 28 - offset.y) / 50), 1, r.units - t.h + 1)
    return { ...t, rack: r.id, outside: undefined, u, x: back ? W - t.w - x : x }
  }
  useEffect(() => {
    const end = () => preview(undefined)
    window.addEventListener('rack-drag-end', end)
    return () => window.removeEventListener('rack-drag-end', end)
  }, [])
  function add(t: Template, pt?: XY) {
    if (t.kind === 'vm') {
      open('vm')
      return
    }
    if (pt && !logical && !portable(t) && !geo.at(pt)) {
      notify('Solte o equipamento dentro de um rack')
      return
    }
    const item = instantiate(t, r.id, 1)
    const d =
      pt && !logical
        ? fit(item, pt)
        : portable(item)
          ? { ...item, outside: nextOutside(s, item) }
          : vacancy(s, item)
    if (!d || !canPlace(s, d)) {
      notify('Sem espaço livre para essa posição e tamanho')
      return
    }
    if (change('Instalar ' + t.name + ' · ' + locationLabel(d), (x) => x.devices.push(d))) {
      activate(d.rack)
      choose({ kind: 'device', id: d.id })
      panel('')
      if (!d.ports.length) flow(false)
      if (d.outside && !logical) reset()
    }
  }
  function point(e: { clientX: number; clientY: number }) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse())
    return { x: p.x, y: p.y }
  }
  function connect(a: string, b: string) {
    const error = connectionError(s, a, b)
    if (error) return notify(error)
    const l = newLink(s, a, b)
    if (change('Conectar ' + l.tag, (x) => x.links.push(l))) {
      select({ kind: 'link', id: l.id })
      show(true)
      pending('')
    }
  }
  const data = (el: Element | null, k: string) =>
    el?.closest('[data-' + k + ']')?.getAttribute('data-' + k) || ''
  function down(e: React.PointerEvent<HTMLDivElement>) {
    if (dragging.current || (e.button !== 0 && e.button !== 1)) return
    const el = e.target as Element
    if (el.closest('button,.floater')) return
    const pt = point(e),
      key = data(el, 'port'),
      wire = data(el, 'link'),
      device = s.devices.find((d) => d.id === data(el, 'device'))
    const g: Drag = {
      pointer: e.pointerId,
      pt,
      start: { x: e.clientX, y: e.clientY },
      mode: 'pan',
      offset: pan,
    }
    if (tool !== 'pan' && e.button === 0) {
      if (key) {
        g.mode = 'port'
        g.key = key
        const origin = resolve(s, key)
        if (geo.byId.has(origin.d.rack)) activate(origin.d.rack)
        if (visible && geo.byId.has(origin.d.rack) && (logical || origin.d.outside || origin.p.rear === back))
          g.cable = cableAt(s, key)
        choose({ kind: 'port', id: key })
      } else if (wire) {
        const bend = data(el, 'bend')
        g.mode = 'wire'
        g.key = wire
        g.bend = bend ? +bend : undefined
        g.span = Number(data(el, 'span'))
        const cable = s.links.find((l) => l.id === wire)!
        const { frame, view } = geo.wire(cable)
        activate(frame.rack.id)
        g.view = view
        if (g.bend === undefined && !e.shiftKey) g.cable = cable
        g.moveAll = e.shiftKey
        pending('')
        choose({ kind: 'link', id: wire })
      } else if (device) {
        pending('')
        g.mode = 'device'
        g.device = device
        const frame = geo.byId.get(device.rack)!
        activate(device.rack)
        const pos = logical
          ? frame.positions.get(device.id)!
          : { x: frame.x + deviceLeft(device, back), y: top(frame.rack, device) }
        g.offset = { x: pt.x - pos.x, y: pt.y - pos.y }
        choose({ kind: 'device', id: device.id })
      } else {
        const rack = data(el, 'rack')
        if (rack) activate(rack)
        choose(rackSel)
        pending('')
      }
    }
    dragging.current = g
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function reshape(x: State, g: Drag, pt: XY) {
    if (g.mode === 'wire') {
      const l = x.links.find((l) => l.id === g.key)!
      const points = freeRoute(l, g.view!)
      const { frame, local } = geo.wire(l)
      const p = local(pt)
      const bounded = {
        x: clamp(p.x, frame.minX + 8, frame.minX + frame.width - 8),
        y: clamp(p.y, frame.minY + 8, frame.minY + frame.height - 8),
      }
      if (g.moveAll && points.length) {
        // A translação é limitada como conjunto para preservar a forma do cabo.
        const xs = points.map((p) => p.x),
          ys = points.map((p) => p.y)
        const start = local(g.pt)
        const dx = clamp(
          p.x - start.x,
          frame.minX + 8 - Math.min(...xs),
          frame.minX + frame.width - 8 - Math.max(...xs),
        )
        const dy = clamp(
          p.y - start.y,
          frame.minY + 8 - Math.min(...ys),
          frame.minY + frame.height - 8 - Math.max(...ys),
        )
        points.forEach((p, i) => {
          points[i] = { x: p.x + dx, y: p.y + dy }
        })
      } else if (g.bend !== undefined) points[g.bend] = bounded
      else points.splice(g.span!, 0, bounded)
    } else if (g.device) {
      const d = x.devices.find((a) => a.id === g.device!.id)!
      if (logical) d.node = { x: clamp(pt.x - g.offset!.x, 0, 9000), y: clamp(pt.y - g.offset!.y, 0, 9000) }
      else {
        Object.assign(d, fit(d, pt, g.offset))
        // As VMs acompanham o equipamento sem perder portas ou conexões.
        if (d.rack !== g.device.rack)
          for (const vm of x.devices) if (vm.kind === 'vm' && vm.meta.host === d.id) vm.rack = d.rack
      }
    }
  }
  function shouldRemove(d: Device, pt: XY, e: React.PointerEvent) {
    const zone = removeZone.current?.getBoundingClientRect()
    return (
      (!portable(d) && !together && !geo.at(pt)) ||
      !!(
        zone &&
        e.clientX >= zone.left &&
        e.clientX <= zone.right &&
        e.clientY >= zone.top &&
        e.clientY <= zone.bottom
      )
    )
  }
  function dropOutside(device: Device) {
    const count = s.links.filter((l) => [l.a, l.b].some((k) => resolve(s, k).d.id === device.id)).length
    if (
      count &&
      !confirm('Remover ' + device.name + ' e desconectar ' + count + (count === 1 ? ' cabo?' : ' cabos?'))
    )
      return
    if (change('Remover ' + device.name + ' do rack', (x) => removeDevice(x, device.id))) {
      choose(rackSel)
      notify(device.name + ' removido. Use Desfazer para restaurar.')
    }
  }
  function portUnder(e: React.PointerEvent) {
    // A captura aponta para a prancheta. Procure a porta física sob as curvas e alças.
    return (
      document
        .elementsFromPoint(e.clientX, e.clientY)
        .find((el) => svg.current?.contains(el) && el.matches('.target[data-port]'))
        ?.getAttribute('data-port') || ''
    )
  }
  function plugPreview(g: Drag, target: string, pt: XY): Replug | undefined {
    const cable = g.cable
    if (!cable) return
    let from = g.key!
    if (g.mode === 'wire') {
      if (!target) return
      // Ao puxar o corpo, prefira a ponta do equipamento de destino.
      // Em um terceiro equipamento, use a ponta visível mais próxima do início do gesto.
      const ends = [cable.a, cable.b].filter((k) => {
        const { d, p } = resolve(s, k)
        return geo.byId.has(d.rack) && (logical || d.outside || p.rear === back)
      })
      const distance = (k: string) => Math.hypot(geo.pos(k).x - g.pt.x, geo.pos(k).y - g.pt.y)
      from =
        ends.find((k) => resolve(s, k).d === resolve(s, target).d) ||
        ends.sort((a, b) => distance(a) - distance(b))[0]
      if (!from) return
    }
    const error = target && target !== from ? connectionError(s, other(cable, from), target, cable.id) : ''
    return { from, target, error, end: target ? geo.pos(target) : pt }
  }
  function moving(e: React.PointerEvent<HTMLDivElement>) {
    const g = dragging.current
    if (!g || g.pointer !== e.pointerId) return
    const dx = e.clientX - g.start.x,
      dy = e.clientY - g.start.y,
      pt = point(e)
    if (!g.moved && Math.hypot(dx, dy) < 4) return
    g.moved = true
    if (g.mode === 'pan') return move({ x: g.offset!.x + dx, y: g.offset!.y + dy })
    if (!write) return
    if (g.cable) {
      const plug = plugPreview(g, portUnder(e), pt)
      previewPlug(plug)
      if (plug) {
        motion(undefined)
        if (source) pending('')
        return
      }
    }
    if (g.mode === 'port') {
      if (!cableAt(s, g.key!)) line({ start: geo.pos(g.key!), end: pt })
      return
    }
    if (g.mode === 'device' && !logical) {
      const outside = shouldRemove(g.device!, pt, e)
      markRemoval(outside)
      preview(outside || (!portable(g.device!) && !geo.at(pt)) ? undefined : fit(g.device!, pt, g.offset))
    } else {
      // Durante o movimento, copie apenas a peça ou o cabo em edição.
      const copy = g.device
        ? { ...s, devices: s.devices.map((d) => (d.id === g.device!.id ? { ...d } : d)) }
        : { ...s, links: s.links.map((l) => (l.id === g.key ? structuredClone(l) : l)) }
      reshape(copy, g, pt)
      motion(copy)
    }
  }
  function cancel() {
    dragging.current = null
    markRemoval(null)
    previewPlug(undefined)
    preview(undefined)
    line(undefined)
    motion(undefined)
  }
  function up(e: React.PointerEvent<HTMLDivElement>) {
    const g = dragging.current
    if (!g || g.pointer !== e.pointerId) return
    cancel()
    const pt = point(e)
    if (g.mode === 'pan') return
    if (g.moved && !write) return
    const target = g.moved && (g.cable || g.mode === 'port') ? portUnder(e) : ''
    if (g.moved && g.cable) {
      const drop = plugPreview(g, target, pt)
      if (drop) {
        if (!target || drop.from === target) return
        if (drop.error) return notify(drop.error + ' · Conexão original mantida')
        const cable = g.cable
        const action = 'Mover ' + cable.tag + ' de ' + describe(s, drop.from) + ' para ' + describe(s, target)
        if (change(action, (x) => moveCableEnd(x, cable.id, drop.from, target))) {
          activate(resolve(s, target).d.rack)
          choose({ kind: 'link', id: cable.id })
          pending('')
          notify(cable.tag + ' conectado a ' + describe(s, target))
        }
        return
      }
    }
    if (g.mode === 'port') {
      const a = g.key!,
        b = target
      if (g.moved && cableAt(s, a)) return
      if (g.moved && b && a !== b) return connect(a, b)
      if (tool === 'cable' && write) {
        if (source && source !== a) {
          connect(source, a)
          pending('')
          return
        }
        pending(cableAt(s, a) ? '' : a)
      }
      select({ kind: 'port', id: a }, !source && tool !== 'cable')
      return
    }
    if (!g.moved) {
      if (g.bend !== undefined && write) {
        // A captura de ponteiro redireciona o dblclick para a prancheta no navegador.
        const prev = lastBend.current
        if (prev?.key === g.key && prev?.index === g.bend && e.timeStamp - prev.time < 420) {
          lastBend.current = null
          change('Remover ponto do cabo', (x) =>
            freeRoute(x.links.find((l) => l.id === g.key)!, g.view!).splice(g.bend!, 1),
          )
        } else lastBend.current = { key: g.key!, index: g.bend, time: e.timeStamp }
        return
      }
      select(g.device ? { kind: 'device', id: g.device.id } : { kind: 'link', id: g.key! })
      return
    }
    lastBend.current = null
    if (!write) return
    if (g.device && !logical && shouldRemove(g.device, pt, e)) return dropOutside(g.device)
    if (g.device && !logical && !portable(g.device) && !geo.at(pt))
      return notify('Solte dentro de um rack ou use a lixeira para remover')
    change(g.device ? 'Mover ' + g.device.name : 'Roteamento manual', (x) => reshape(x, g, pt))
  }
  function zoomBy(n: number) {
    scale((v) => clamp(Math.round((v + n) * 100) / 100, 0.2, 5))
  }
  const full = async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen()
      expand(false)
    } else if (expanded) expand(false)
    else {
      expand(true)
      try {
        await document.documentElement.requestFullscreen()
      } catch {}
    }
  }
  useEffect(() => {
    const change = () => expand(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', change)
    return () => document.removeEventListener('fullscreenchange', change)
  }, [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (modal || /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement)?.tagName)) return
      const k = e.key.toLowerCase(),
        ctrl = e.ctrlKey || e.metaKey
      if (dragging.current && k !== 'escape') {
        if (ctrl && ['k', 'z', 'y'].includes(k)) e.preventDefault()
        return
      }
      if (ctrl && ['k', 'z', 'y'].includes(k)) {
        e.preventDefault()
        if (k === 'k') open('search')
        else undo(k === 'y' || e.shiftKey)
        return
      }
      if (ctrl) return
      if (k === 'escape') {
        choose(rackSel)
        pending('')
        cancel()
        panel('')
        mode('select')
      }
      if (k === '0') reset()
      if (k === 'v' || k === 'h' || k === 'c') {
        mode(k === 'v' ? 'select' : k === 'h' ? 'pan' : 'cable')
        pending('')
      }
      if (k === '?' || k === '/') open('shortcuts')
      if (k === '+' || k === '=') zoomBy(0.1)
      if (k === '-') zoomBy(-0.1)
      if (write && ['delete', 'backspace'].includes(k) && ['device', 'link'].includes(sel.kind)) {
        e.preventDefault()
        if (confirm('Excluir o item selecionado e suas conexões?')) {
          change('Excluir seleção', (x) => {
            if (sel.kind === 'device') removeDevice(x, sel.id)
            else x.links = x.links.filter((l) => l.id !== sel.id)
          })
          choose(rackSel)
        }
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  useEffect(() => {
    const el = surface.current!,
      wheel = (e: WheelEvent) => {
        e.preventDefault()
        if (!dragging.current) zoomBy(e.deltaY > 0 ? -0.1 : 0.1)
      }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])
  const props = { s, r, sel, select, change, write, open, logical, back, together }
  const toggle = (side: string) => {
    if (innerWidth < 1001) panel(mobile === side ? '' : side)
    else if (side === 'left') toggleLeft(!left)
    else toggleRight(!right)
  }
  return (
    <div
      className={
        'app ' +
        (dark ? 'dark ' : '') +
        (expanded ? 'expanded ' : '') +
        (left ? '' : 'noLeft ') +
        (right ? '' : 'noRight ')
      }
    >
      <header className="mainHead">
        <Brand />
        <div className="divider" />
        <button
          className="breadcrumb"
          aria-label="Racks e ambientes"
          title="Racks e ambientes"
          onClick={() => open('racks')}
        >
          <Icon name="FolderOpen" />
          <span>{place.unit}</span>
          <Icon name="ChevronRight" size={14} />
          <b>
            {r.name}
            {r.label && <small>{r.label}</small>}
          </b>
          <Icon name="ChevronDown" size={15} />
        </button>
        {write && (
          <B className="addRack" icon="Plus" label="Novo rack" onClick={() => open('new')}>
            <span>Novo rack</span>
          </B>
        )}
        <div className={'saved ' + (unsaved ? 'danger' : '')}>
          <Icon name={unsaved ? 'CloudOff' : 'CloudCheck'} />
          {write ? status : 'Leitura'}
        </div>
        <div className="grow" />
        {initial.user.role === 'admin' && (
          <B
            className="adminLink"
            icon="ShieldCheck"
            label="Administração"
            onClick={() => location.assign('/admin')}
          >
            <span>Administração</span>
          </B>
        )}
        <B icon="Search" label="Pesquisa global (⌘ K)" onClick={() => open('search')} />
        <B icon="History" label="Histórico" onClick={() => open('history')} />
        <B
          className="theme"
          icon={dark ? 'Sun' : 'Moon'}
          label="Alternar tema"
          onClick={() => {
            localStorage.theme = dark ? 'light' : 'dark'
            theme(!dark)
          }}
        />
        <div className="divider" />
        <B primary icon="Download" className="export" label="Exportar" onClick={() => open('export')}>
          <span>Exportar</span>
        </B>
        <button className="avatar" aria-label="Minha conta" onClick={() => open('account')}>
          {initial.user.name.slice(0, 2).toUpperCase()}
        </button>
      </header>
      <main>
        {mobile && <div className="veil" onClick={() => panel('')} />}
        <aside className={'left ' + (mobile === 'left' ? 'opened' : '')}>
          <Library {...{ s, add, open, write }} />
        </aside>
        <div className="center">
          <header className="bar">
            <B
              className="sideToggle"
              icon="PanelLeft"
              label="Alternar biblioteca"
              onClick={() => toggle('left')}
            />
            <div className="switch">
              <B active={!logical} icon="Server" label="Visão física" onClick={() => plan(false)}>
                <span>Físico</span>
              </B>
              <B active={logical} icon="Network" label="Topologia" onClick={() => plan(true)}>
                <span>Topologia</span>
              </B>
            </div>
            <div className="grow" />
            {!logical && geo.room.length > 1 && (
              <B
                className="roomToggle"
                icon={solo ? 'LayoutGrid' : 'Server'}
                label={solo ? 'Mostrar todos os racks do ambiente' : 'Mostrar só o rack selecionado'}
                onClick={() => {
                  isolate(!solo)
                  pending('')
                  reset()
                }}
              >
                <span>{solo ? 'Ver ambiente (' + geo.room.length + ')' : 'Isolar rack'}</span>
              </B>
            )}
            {demo && (
              <span className="demo">
                <Icon name="Info" size={14} />
                Conexões ilustrativas
              </span>
            )}
            {!logical && (
              <div className="switch faces">
                {['Frente', 'Traseira'].map((v, i) => (
                  <B
                    key={v}
                    active={back === !!i}
                    text={v}
                    onClick={() => {
                      flip(!!i)
                      pending('')
                    }}
                  />
                ))}
              </div>
            )}
            <B
              icon="PanelRight"
              className="sideToggle"
              label="Alternar propriedades"
              onClick={() => toggle('right')}
            />
          </header>
          <div
            className={'board ' + tool + (removing === null ? '' : removing ? ' removing' : ' placing')}
            ref={surface}
            onPointerDown={down}
            onPointerUp={up}
            onPointerCancel={cancel}
            onPointerMove={moving}
            onLostPointerCapture={(e) => {
              if (dragging.current?.pointer === e.pointerId) cancel()
            }}
            onDragOver={(e) => {
              e.preventDefault()
              e.dataTransfer.dropEffect = 'copy'
              if (draggedTemplate && !logical) {
                const pt = point(e)
                preview(
                  geo.at(pt) || portable(draggedTemplate)
                    ? fit(instantiate(draggedTemplate, r.id, 1), pt)
                    : undefined,
                )
              }
            }}
            onDrop={(e) => {
              e.preventDefault()
              preview(undefined)
              if (draggedTemplate) add(draggedTemplate, point(e))
            }}
          >
            <Drawing
              {...{
                s: transient || s,
                geo,
                r,
                logical,
                back,
                sel,
                visible,
                labels,
                ghost,
                valid: ghost && canPlace(s, ghost),
                replug,
                editable: write,
                drag,
                svgRef: svg,
                zoom,
                pan,
              }}
            />
            {removing !== null && (
              <div className="removeZone" ref={removeZone} role="status">
                <Icon name="Trash2" size={18} />
                {removing
                  ? 'Solte para remover'
                  : together || (dragging.current?.device && portable(dragging.current.device))
                    ? 'Solte aqui para excluir'
                    : 'Arraste para fora do rack ou solte aqui'}
              </div>
            )}
            <div className="floater tools">
              {['select', 'pan', 'cable'].map((v, i) => (
                <B
                  key={v}
                  active={tool === v}
                  icon={['MousePointer2', 'Hand', 'Cable'][i]}
                  label={['Selecionar (V)', 'Mover tela (H)', 'Conectar portas (C)'][i]}
                  onClick={() => {
                    mode(v)
                    pending('')
                    if (v === 'cable') show(true)
                  }}
                />
              ))}
              <div className="divider" />
              <B
                icon={visible ? 'Eye' : 'EyeOff'}
                active={!visible}
                label={visible ? 'Ocultar cabos' : 'Mostrar cabos'}
                onClick={() => show(!visible)}
              />
              <B
                icon="Tag"
                active={labels}
                label="Etiquetas de cabos"
                onClick={() => {
                  tags(!labels)
                  show(true)
                }}
              />
              <div className="divider" />
              <B icon="Undo2" label="Desfazer" disabled={!canUndo} onClick={() => undo()} />
              <B icon="Redo2" label="Refazer" disabled={!canRedo} onClick={() => undo(true)} />
            </div>
            <div className="floater zoom">
              <B icon="Minus" label="Reduzir" onClick={() => zoomBy(-0.1)} />
              <B label="Ajustar à tela" text={Math.round(zoom * 100) + '%'} onClick={reset} />
              <B icon="Plus" label="Ampliar" onClick={() => zoomBy(0.1)} />
            </div>
            <B
              icon={expanded ? 'Minimize' : 'Maximize'}
              className="floater fullscreen"
              label="Tela cheia"
              onClick={full}
            />
            {replug && (
              <div
                role="status"
                className={
                  'hint wireHint plugHint ' +
                  (replug.error ? 'invalid' : replug.target && replug.target !== replug.from ? 'ready' : '')
                }
              >
                {replug.error ||
                  (replug.target && replug.target !== replug.from
                    ? 'Solte para mover de ' +
                      describe(s, replug.from) +
                      ' para ' +
                      describe(s, replug.target)
                    : 'Arraste a ponta até uma porta livre · Esc cancela')}
              </div>
            )}
            {!replug && removing === null && write && visible && sel.kind === 'link' && tool === 'select' && (
              <div className="hint wireHint">
                Arraste a ponta para trocar de porta ou o meio para ajustar a curva
              </div>
            )}
            {!replug && removing === null && (source || tool === 'cable') && (
              <div className="hint">
                {source ? 'Clique na porta de destino' : 'Arraste entre portas ou clique nas duas pontas'}
              </div>
            )}
          </div>
        </div>
        <aside className={'right ' + (mobile === 'right' ? 'opened' : '')}>
          <Inspector {...props} />
        </aside>
      </main>
      {unsaved && (
        <div className="errorbar">
          {unsaved}
          <B text="Tentar de novo" onClick={flush} />
          <B text="Exportar" onClick={() => open('export')} />
        </div>
      )}
      {modal && (
        <Dialogs
          key={modal}
          {...props}
          history={history}
          user={initial.user}
          onGuest={(key) => {
            plan(true)
            choose({ kind: 'device', id: key })
            toggleRight(true)
          }}
          jump={(id) => {
            if (modal.split(':')[0] === 'new') {
              isolate(false)
              flow(false)
              flip(false)
              show(true)
            }
            jump(id)
          }}
          svg={svg.current}
          notify={notify}
          view={modal}
          close={() => open('')}
          logout={async () => {
            if (status === 'Salvo' || confirm('Sair sem concluir o salvamento?')) {
              await api('logout', {})
              location.reload()
            }
          }}
        />
      )}
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(
  <Start>
    {(initial) =>
      location.pathname.startsWith('/admin') ? (
        <Administration user={initial.user} />
      ) : (
        <Editor initial={initial} />
      )
    }
  </Start>,
)
