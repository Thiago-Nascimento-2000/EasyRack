import test from 'node:test'
import assert from 'node:assert/strict'
import {
  guest,
  sample,
  validate,
  make,
  instantiate,
  endpoint,
  canPlace,
  trace,
  newLink,
  connectionError,
  removeDevice,
  moveCableEnd,
  cableAt,
  resolve,
  freeRoute,
  resetRoute,
  routePoints,
  routeView,
  vacancy,
  nextOutside,
  library,
} from '../src/model.ts'
test('Foto de referência com 16U, cabos ilustrativos e persistência sem perdas', () => {
  const s = sample()
  assert.equal(s.racks[0].units, 16)
  assert.equal(s.devices.length, 14)
  assert.equal(s.links.length, 25)
  assert.ok(s.links.every((l) => l.demo))
  assert.deepEqual(validate(JSON.parse(JSON.stringify(s))), s)
})
test('Todos os modelos físicos cabem em um rack vazio e têm portas internas à face', () => {
  const s = sample()
  s.devices = []
  s.links = []
  for (const t of library.filter((t) => t.kind !== 'vm')) {
    const a = instantiate(t, 'principal', 1)
    assert.ok(vacancy(s, a))
    validate({ ...s, devices: [a] })
  }
})
test('Encaixe e bloqueio de sobreposição, incluindo itens de largura parcial', () => {
  const s = sample(),
    item = instantiate(make('Livre', 'blank'), 'principal', 10)
  assert.ok(canPlace(s, item))
  assert.equal(vacancy(s, item).u, 10)
  for (const u of [0, 1, 9, 11, 17]) assert.equal(canPlace(s, { ...item, u }), false)
  assert.ok(canPlace(s, { ...item, w: 35, x: 86, u: 5 }))
  assert.ok(!canPlace(s, { ...item, w: 40, x: 60, u: 5 }))
  assert.throws(() => validate({ ...s, devices: [...s.devices, { ...item, u: 9 }] }), /sobreposto/)
})
test('Recusa ponta inexistente, duplicada e tipo incompatível', () => {
  const s = sample(),
    a = s.links[0]
  assert.match(connectionError(s, a.a, a.b), /conectada/)
  assert.match(connectionError(s, a.a, 'nada:0'), /inexistente/)
  const d = s.devices.find((d) => d.kind === 'dvr')
  assert.match(connectionError(s, a.a, endpoint(d, 0)), /incompatíveis/)
  s.links.push(newLink(s, a.a, a.b))
  assert.throws(() => validate(s), /conectada/)
})
test('Rastreia LAN, uplink, patch panel, tomada e estação sem misturar circuitos', () => {
  const s = sample()
  s.links = []
  s.devices = []
  const add = (d, u) => {
    const item = instantiate(d, 'principal', u)
    s.devices.push(item)
    return item
  }
  const router = add(make('Gateway', 'gateway', 1), 1),
    sw = add(make('SW', 'switch', 24), 2),
    p = add(make('Painel', 'patch', 24), 3)
  const outlet = add(
      library.find((d) => d.kind === 'outlet'),
      4,
    ),
    pc = add(make('Financeiro', 'pc', 1), 5)
  sw.meta.uplink = '23'
  const join = (a, i, b, j) => s.links.push(newLink(s, endpoint(a, i), endpoint(b, j)))
  join(router, 0, sw, 23)
  join(sw, 7, p, 7)
  join(p, 31, outlet, 1)
  join(outlet, 0, pc, 0)
  join(sw, 1, p, 1)
  validate(s)
  const result = trace(s, endpoint(pc, 0))
  assert.equal(result.wires.size, 4)
  assert.ok(result.found.has(endpoint(router, 0)))
  assert.ok(!result.found.has(endpoint(sw, 1)))
  removeDevice(s, p.id)
  assert.equal(validate(s).links.length, 2)
})
test('Uma ligação entre racks continua vinculada após mover equipamento', () => {
  const s = sample(),
    c = s.links[0],
    d = s.devices[0]
  s.racks.push({ ...s.racks[0], id: 'outra' })
  d.u = 1
  d.rack = 'outra'
  assert.equal(validate(s).links[0].a, c.a)
  const remote = c.b,
    next = endpoint(d, 2)
  moveCableEnd(s, c.id, c.a, next)
  assert.equal(validate(s).links[0].a, next)
  assert.equal(c.b, remote)
})
test('VM exige host, não ocupa U e protege o host contra exclusão acidental', () => {
  const s = sample()
  const host = instantiate(
    library.find((a) => a.name === 'Mini PC'),
    'principal',
    10,
  )
  const vm = guest(host, 'Financeiro', 3)
  assert.equal(canPlace(s, vm), false)
  s.devices.push(host, vm)
  assert.equal(validate(s).devices.at(-1).ports.length, 3)
  assert.throws(() => removeDevice(s, host.id), /VMs/)
  removeDevice(s, vm.id)
  removeDevice(s, host.id)
  assert.equal(validate(s).devices.length, 14)
})

test('Traçado livre é independente em cada rack e vista e preserva pontos antigos', () => {
  const s = sample(),
    l = s.links[0]
  const rack = s.racks[0],
    other = { ...rack, id: 'remoto' }
  s.racks.push(other)
  s.devices[0].rack = other.id
  l.points = [{ x: 165, y: 245 }]
  const front = routeView(s, rack, l, false, false),
    rear = routeView(s, rack, l, false, true),
    logic = routeView(s, rack, l, true, false)
  freeRoute(l, front).push({ x: 22, y: 66 })
  freeRoute(l, logic).push({ x: 121, y: 75 })
  freeRoute(l, rear).length = 0
  const link = validate(JSON.parse(JSON.stringify(s))).links[0]
  assert.equal(routePoints(link, front).length, 2)
  assert.deepEqual(routePoints(link, rear), [])
  assert.deepEqual(routePoints(link, logic), [{ x: 121, y: 75 }])
  assert.deepEqual(routePoints(link, routeView(s, other, l, false, false)), l.points)
  resetRoute(link, logic)
  assert.equal(routePoints(link, logic), undefined)
  assert.equal(routePoints(link, front).length, 2)
})

test('A etiqueta é opcional em projetos anteriores e tem limite ao importar', () => {
  const s = sample()
  assert.equal(validate(s).racks[0].label, undefined)
  s.racks[0].label = '  Financeiro · 2º andar  '
  assert.equal(validate(s).racks[0].label, 'Financeiro · 2º andar')
  s.racks[0].label = 'x'.repeat(61)
  assert.throws(() => validate(s))
})

test('Mudar as duas pontas preserva rota, dados do cabo e identificação das portas', () => {
  const s = sample(),
    link = s.links[0],
    { a, b } = link
  s.links = [link]
  const switchPort = endpoint(resolve(s, a).d, 2),
    panelPort = endpoint(resolve(s, b).d, 6)
  link.tint = '#ffaa00'
  link.group = 'LAN'
  link.notes = 'Manter os dados'
  link.length = '1.2'
  freeRoute(link, 'front').push({ x: 50, y: 116 })
  const before = structuredClone(link)
  moveCableEnd(s, link.id, a, switchPort)
  assert.equal(cableAt(s, a), undefined)
  assert.equal(cableAt(s, b), link)
  moveCableEnd(s, link.id, b, panelPort)
  assert.deepEqual(validate(s).links[0], { ...before, a: switchPort, b: panelPort })
  assert.equal(cableAt(s, b), undefined)
})
test('Destino ocupado, incompatível, inexistente ou no equipamento oposto mantém o cabo intacto', () => {
  const s = sample(),
    link = s.links[0],
    original = structuredClone(link)
  const wrong = endpoint(resolve(s, link.a).d, 2)
  resolve(s, wrong).p.kind = 'SC'
  for (const to of [s.links[1].a, wrong, 'ausente:1', endpoint(resolve(s, link.b).d, 1)]) {
    assert.throws(() => moveCableEnd(s, link.id, link.a, to))
    assert.deepEqual(link, original)
  }
})
test('Estação externa funciona em rack cheio e mantém host, portas e vínculos', () => {
  const s = sample()
  const pc = instantiate(
    library.find((t) => t.name === 'Computador'),
    'principal',
    1,
  )
  const full = instantiate(make('Fechado', 'blank', 0, '', '', 16), 'principal', 1)
  s.devices = [full]
  s.links = []
  assert.equal(vacancy(s, pc), undefined)
  pc.outside = nextOutside(s, pc)
  const vm = guest(pc, 'Contabilidade', 1)
  s.devices.push(pc, vm)
  s.links.push(newLink(s, endpoint(vm, 0), endpoint(pc, 0)))
  assert.deepEqual(validate(JSON.parse(JSON.stringify(s))), s)
  assert.equal(canPlace(s, { ...pc, outside: { x: 100, y: 20 } }), false)
  assert.equal(canPlace(s, { ...pc, id: 'duplicado' }), false)
  assert.equal(canPlace(s, { ...full, outside: { x: -900, y: 20 } }), false)
  assert.ok(canPlace(s, { ...pc, outside: { x: -300, y: 10 } }))
  s.devices.shift()
  Object.assign(pc, vacancy(s, { ...pc, outside: undefined }))
  assert.equal(validate(s).devices[0].outside, undefined)
  assert.equal(cableAt(s, endpoint(pc, 0)).a, endpoint(vm, 0))
})
test('Telefone IP rastreia o computador até a LAN e telefone fixo exige linha analógica', () => {
  const s = sample()
  const add = (name) => {
    const d = instantiate(
      library.find((t) => t.name === name),
      'principal',
      1,
    )
    d.outside = nextOutside(s, d)
    s.devices.push(d)
    return d
  }
  const fixed = add('Telefone fixo'),
    ip = add('Telefone IP'),
    pc = add('Computador')
  const modem = s.devices.find((d) => d.kind === 'tower'),
    sw = s.devices[0]
  assert.match(connectionError(s, endpoint(fixed, 0), endpoint(ip, 0)), /incompatíveis/)
  assert.equal(connectionError(s, endpoint(fixed, 0), endpoint(modem, 4)), '')
  modem.ports[4].kind = 'Telefone'
  s.links.push(
    newLink(s, endpoint(fixed, 0), endpoint(modem, 4)),
    newLink(s, endpoint(ip, 0), endpoint(sw, 2)),
    newLink(s, endpoint(ip, 1), endpoint(pc, 0)),
  )
  const path = trace(validate(s), endpoint(pc, 0))
  assert.ok(path.found.has(endpoint(sw, 2)))
  assert.ok(!path.found.has(endpoint(fixed, 0)))
})
