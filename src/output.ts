import { strToU8, zipSync } from 'fflate'
import qr from 'qrcode-generator'
import {
  locationOf,
  resolve,
  powerCable,
  connectorName,
  topologyOnly,
  locationLabel,
  type State,
  type Device,
  type Rack,
  describe,
  cableAt,
  endpoint,
  other,
} from './model.ts'
export function download(file: string, content: string | Uint8Array | Blob, mime = 'text/plain') {
  const blob =
    content instanceof Blob
      ? content
      : new Blob([typeof content === 'string' ? content : new Uint8Array(content)], { type: mime })
  const url = URL.createObjectURL(blob),
    a = document.createElement('a')
  a.href = url
  a.download = file
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
export function assetUrl(id: string) {
  const url = new URL(location.origin)
  url.hash = 'item=' + encodeURIComponent(id)
  return url.href
}
export function sticker(item: { id: string }) {
  const code = qr(0, 'M')
  code.addData(assetUrl(item.id))
  code.make()
  return code.createDataURL(6, 20)
}
const escapeXml = (value: unknown) =>
  String(value ?? '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
// Inline strings mantêm IPs, etiquetas e zeros à esquerda como texto literal.
export function workbook(s: State) {
  const files: Record<string, Uint8Array> = {}
  const add = (name: string, xml: string) =>
    (files[name] = strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + xml))
  const ns = 'http://schemas.openxmlformats.org/',
    sheet = ns + 'spreadsheetml/2006/main',
    rel = ns + 'officeDocument/2006/relationships',
    pack = ns + 'package/2006/relationships'
  const tables: Record<string, string[][]> = {
    Equipamentos: [
      [
        'Empresa',
        'Unidade',
        'Setor',
        'Ambiente',
        'Rack',
        'Etiqueta do rack',
        'U inicial',
        'Altura',
        'Nome',
        'Fabricante',
        'Modelo',
        'Série',
        'Patrimônio',
        'IP',
        'VLAN',
        'MAC',
        'Observações',
        'Host da VM ou LXC',
        'Ramal',
      ],
    ],
    Portas: [
      [
        'Equipamento',
        'Porta',
        'Face',
        'Tipo',
        'Destino',
        'Cabo',
        'IP',
        'MAC',
        'VLAN',
        'Velocidade',
        'PoE',
        'Setor',
        'Localização',
        'Status',
        'Observações',
        'Tensão (V)',
        'Potência (W)',
        'Circuito',
      ],
    ],
    Cabos: [
      [
        'Etiqueta',
        'Origem',
        'Destino',
        'Classe',
        'Cor',
        'Comprimento (m)',
        'Grupo',
        'Ilustrativo',
        'Observações',
        'Tipo de cabo',
      ],
    ],
    Manutenções: [['Equipamento', 'Data', 'Serviço']],
    Racks: [['Rack', 'Etiqueta', 'Altura (U)', 'Empresa', 'Unidade', 'Setor', 'Ambiente']],
  }
  if (s.notes?.length) {
    tables.Anotações = [['Ambiente', 'Rack', 'Equipamento', 'Título', 'Texto']]
    for (const note of s.notes) {
      const rack = s.racks.find((r) => r.id === note.rack)!
      tables.Anotações.push([
        s.places.find((p) => p.id === rack.place)!.room,
        rack.name,
        s.devices.find((d) => d.id === note.device)?.name || '',
        note.title,
        note.text,
      ])
    }
  }
  for (const r of s.racks) {
    const p = s.places.find((v) => v.id === r.place)!
    tables.Racks.push([r.name, r.label || '', String(r.units), p.company, p.unit, p.sector, p.room])
  }
  for (const d of s.devices) {
    const r = s.racks.find((v) => v.id === d.rack)!,
      p = s.places.find((v) => v.id === r.place)!,
      m = d.meta
    tables.Equipamentos.push([
      p.company,
      p.unit,
      p.sector,
      p.room,
      r.name,
      r.label || '',
      d.outside ? 'Fora do rack' : topologyOnly(d) ? locationLabel(d) : String(d.u),
      d.outside || topologyOnly(d) ? '0' : String(d.h),
      d.name,
      d.brand,
      d.model,
      m.serial,
      m.asset,
      m.ip,
      m.vlan,
      m.mac,
      m.notes,
      s.devices.find((h) => h.id === m.host)?.name || '',
      m.extension,
    ])
    d.ports.forEach((a, i) => {
      const k = endpoint(d, i),
        l = cableAt(s, k),
        b = a.meta
      tables.Portas.push([
        d.name,
        a.label,
        topologyOnly(d) ? 'Topologia' : a.rear ? 'Traseira' : 'Frente',
        connectorName(a.kind),
        l ? locationOf(s, other(l, k)) : '',
        l?.tag || '',
        b.ip,
        b.mac,
        b.vlan,
        b.speed,
        b.poe,
        b.sector,
        b.location,
        b.status,
        b.notes,
        b.voltage,
        b.watts,
        b.circuit,
      ])
    })
  }
  for (const c of s.links) {
    const a = s.categories.find((v) => v.id === c.category)!
    tables.Cabos.push([
      c.tag,
      locationOf(s, c.a),
      locationOf(s, c.b),
      a.name,
      c.tint || a.color,
      c.length,
      c.group,
      c.demo ? 'Sim' : 'Não',
      c.notes,
      powerCable(s, c) ? 'Energia ' + powerCable(s, c) : resolve(s, c.a).p.kind,
    ])
  }
  s.maintenance.forEach((m) => tables.Manutenções.push([m.name, m.date, m.notes]))
  const names = Object.keys(tables)
  add(
    '[Content_Types].xml',
    '<Types xmlns="' +
      ns +
      'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      names
        .map(
          (_, i) =>
            '<Override PartName="/xl/worksheets/sheet' +
            (i + 1) +
            '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>',
        )
        .join('') +
      '</Types>',
  )
  add(
    '_rels/.rels',
    '<Relationships xmlns="' +
      pack +
      '"><Relationship Id="rId1" Type="' +
      rel +
      '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
  )
  add(
    'xl/workbook.xml',
    '<workbook xmlns="' +
      sheet +
      '" xmlns:r="' +
      rel +
      '"><sheets>' +
      names
        .map((n, i) => '<sheet name="' + n + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>')
        .join('') +
      '</sheets></workbook>',
  )
  add(
    'xl/_rels/workbook.xml.rels',
    '<Relationships xmlns="' +
      pack +
      '">' +
      names
        .map(
          (n, i) =>
            '<Relationship Id="rId' +
            (i + 1) +
            '" Type="' +
            rel +
            '/worksheet" Target="worksheets/sheet' +
            (i + 1) +
            '.xml"/>',
        )
        .join('') +
      '</Relationships>',
  )
  names.forEach((n, i) =>
    add(
      'xl/worksheets/sheet' + (i + 1) + '.xml',
      '<worksheet xmlns="' +
        sheet +
        '"><cols><col min="1" max="20" width="24" customWidth="1"/></cols><sheetData>' +
        tables[n]
          .map(
            (row, j) =>
              '<row r="' +
              (j + 1) +
              '">' +
              row
                .map(
                  (v, k) =>
                    '<c r="' +
                    String.fromCharCode(65 + k) +
                    (j + 1) +
                    '" t="inlineStr"><is><t xml:space="preserve">' +
                    escapeXml(v) +
                    '</t></is></c>',
                )
                .join('') +
              '</row>',
          )
          .join('') +
        '</sheetData></worksheet>',
    ),
  )
  return zipSync(files)
}
// PDF de uma página com o diagrama inteiro em alta resolução.
function pdf(c: HTMLCanvasElement) {
  const jpg = atob(c.toDataURL('image/jpeg', 0.96).split(',')[1]),
    w = 800,
    h = Math.round((w * c.height) / c.width)
  const op = 'q ' + w + ' 0 0 ' + h + ' 0 0 cm /Img Do Q'
  let data = '%PDF-1.4\n',
    offsets = '0000000000 65535 f \n'
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' +
      w +
      ' ' +
      h +
      '] /Resources << /XObject << /Img 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /XObject /Subtype /Image /Width ' +
      c.width +
      ' /Height ' +
      c.height +
      ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' +
      jpg.length +
      ' >>\nstream\n' +
      jpg +
      '\nendstream',
    '<< /Length ' + op.length + ' >>\nstream\n' + op + '\nendstream',
  ]
  objs.forEach((obj, i) => {
    offsets += String(data.length).padStart(10, '0') + ' 00000 n \n'
    data += i + 1 + ' 0 obj\n' + obj + '\nendobj\n'
  })
  data +=
    'xref\n0 6\n' + offsets + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + data.length + '\n%%EOF'
  return Uint8Array.from(data, (v) => v.charCodeAt(0))
}
export async function diagram(el: SVGSVGElement, name: string, format: string, demo: boolean) {
  const svg = el.cloneNode(true) as SVGSVGElement
  svg.removeAttribute('style')
  svg.querySelectorAll('[data-bend],.hit').forEach((el) => el.remove())
  // A câmera pode estar fixa após um arraste. Exporte o ambiente completo.
  if (svg.dataset.bounds) {
    svg.setAttribute('viewBox', svg.dataset.bounds)
    delete svg.dataset.bounds
  }
  let { x, y, width, height } = svg.viewBox.baseVal
  const footer = document.createElementNS('http://www.w3.org/2000/svg', 'text')
  footer.setAttribute('y', String(y + height + 20))
  footer.setAttribute('x', String(x + 20))
  footer.setAttribute('fill', '#64748b')
  footer.setAttribute('font-size', '13')
  footer.textContent = name + (demo ? '   •   Demonstração com conexões ilustrativas' : '')
  svg.append(footer)
  height += 36
  svg.setAttribute('viewBox', [x, y, width, height].join(' '))
  svg.setAttribute('width', String(width))
  svg.setAttribute('height', String(height))
  const text = new XMLSerializer().serializeToString(svg)
  if (format === 'SVG') return download(name + '.svg', text, 'image/svg+xml')
  const img = new Image(),
    url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }))
  try {
    img.src = url
    await img.decode()
    const c = document.createElement('canvas'),
      scale = Math.min(3, 8000 / Math.max(width, height), Math.sqrt(15000000 / (width * height)))
    c.width = Math.floor(width * scale)
    c.height = Math.floor(height * scale)
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.drawImage(img, 0, 0, c.width, c.height)
    if (format === 'PDF') download(name + '.pdf', pdf(c), 'application/pdf')
    else
      c.toBlob((b) => {
        if (b) download(name + '.png', b)
      })
  } finally {
    URL.revokeObjectURL(url)
  }
}
