import test from 'node:test'
import assert from 'node:assert/strict'
import {
  sample,
  validate,
  instantiate,
  endpoint,
  newLink,
  removeDevice,
  nativeNode,
  nodeTypes,
  canPlace,
  make,
} from '../src/model.ts'
import { preset, draftOf, arrange, updatePanel, libraryCopy, insertPart, mark } from '../src/panel.ts'

test('Painéis iniciais, componentes nas duas faces e distribuição em lote', () => {
  const s = sample()
  s.custom = ['blank', '8', '16', '24', '48', 'router'].map(preset)
  const draft = draftOf(s.custom[1])
  const led = mark('led', 0, 0, 'WAN')
  assert.ok(insertPart(draft, led, true))
  assert.equal(led.rear, true)
  const settings = { count: 10, columns: 10, kind: 'SFP+', pitch: 20, prefix: 'LAN', first: 1 }
  const next = arrange(draft, false, settings)
  assert.equal(next.t.ports.filter((p) => !p.rear).length, 10)
  assert.equal(next.t.ports.at(-1).label, 'LAN10')
  assert.equal(next.t.ports[0].kind, 'SFP+')
  assert.throws(() => arrange(draft, false, { ...settings, count: 100 }), /não cabem/)
  assert.equal(draft.t.ports.filter((p) => !p.rear).length, 8)
  s.custom.push(next.t)
  validate(s)
})

test('Editar o painel preserva portas ligadas, referências e dados privados', () => {
  const s = sample(),
    d = instantiate(preset('8'), 'principal', 10)
  s.devices.push(d)
  d.meta = { ip: '10.0.0.1', uplink: '2' }
  d.ports[2].meta = { vlan: '8' }
  const link = newLink(s, endpoint(d, 2), endpoint(s.devices[0], 2))
  s.links.push(link)
  const draft = draftOf(d)
  const copy = libraryCopy(draft.t)
  assert.equal(copy.id, undefined)
  assert.equal(copy.meta, undefined)
  assert.deepEqual(copy.ports[2].meta, {})
  draft.t.ports.splice(1, 1)
  draft.origins.splice(1, 1)
  updatePanel(s, d.id, draft)
  assert.equal(link.a, endpoint(d, 1))
  assert.equal(d.meta.uplink, '1')
  assert.equal(d.ports[1].meta.vlan, '8')
  const invalid = draftOf(d)
  invalid.t.ports[1].kind = 'USB'
  assert.throws(() => updatePanel(s, d.id, invalid), /Desconecte/)
  invalid.t.ports.splice(1, 1)
  invalid.origins.splice(1, 1)
  assert.throws(() => updatePanel(s, d.id, invalid), /Desconecte/)
  assert.equal(d.ports.filter((p) => !p.rear).length, 7)
  validate(s)
})

test('15 tipos lógicos, protocolos de IoT, vínculo Proxmox, anotações e ocupação física', () => {
  const s = sample()
  const rack = 'principal'
  const nodes = nodeTypes.map(([kind, label, , n]) => [kind, label, n])
  assert.equal(new Set(nodes.map((n) => n[0])).size, 15)
  const lookup = (k) => s.devices.find((d) => d.logicalOnly && d.kind === k)
  for (const [kind, label, count] of nodes)
    s.devices.push(nativeNode(kind, label, rack, count, lookup('proxmox')))
  assert.ok(canPlace(s, instantiate(make('Livre', 'blank'), rack, 10)))
  const host = lookup('proxmox')
  const lxc = s.devices.find((d) => d.kind === 'lxc')
  assert.throws(() => removeDevice(s, host.id), /VMs/)
  assert.throws(() => nativeNode('lxc', 'Erro', rack, 1, lookup('server')), /compatível/)
  for (const [kind, radio] of [
    ['zigbee', 'Zigbee'],
    ['zwave', 'Z-Wave'],
    ['ap', 'Wi-Fi'],
  ]) {
    const iot = nativeNode('iot', 'Sensor', rack, 1, undefined, radio)
    s.devices.push(iot)
    s.links.push(newLink(s, endpoint(iot, 0), endpoint(lookup(kind), 1)))
  }
  s.notes = [
    {
      id: 'nota',
      rack,
      device: lxc.id,
      color: '#2683ee',
      title: 'Manutenção',
      text: 'Às 08h',
      position: { x: 50, y: 80 },
    },
  ]
  assert.deepEqual(validate(s).notes, s.notes)
  removeDevice(s, lxc.id)
  assert.equal(s.notes[0].device, undefined)
  validate(s)
  s.notes[0].device = 'invalido'
  assert.throws(() => validate(s), /anotação/)
})
