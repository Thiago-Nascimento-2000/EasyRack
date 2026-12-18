import { logoFor } from './logos'
import { bounds, caption, contrast, radioPorts } from './panel'
import { powerKind, connectorName, type Port, type Template, type Device, endpoint, U, W } from './model.ts'
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
export function Definitions() {
  const gradients: Record<string, string[]> = {
    gatewayFace: ['#ffffff', '#f2f4f8', '#e9ecf2', '#e1e6ee', '#bec5cf'],
    frame: ['#535965', '#202329', '#121417', '#272a30', '#101216'],
    rail: ['#101216', '#363941', '#4c5056', '#26292c', '#14171d'],
    metal: ['#ffffff59', '#ffffff12', '#00000005', '#00000022', '#0000008c'],
    steel: ['#f8fafc', '#d4d9e2', '#fafbff', '#b3b8c0'],
    rubber: ['#61666c', '#34383f', '#292d32', '#17191d', '#464a51'],
    screw: ['#737880', '#f5fbff', '#969ca5', '#5b626a', '#222835'],
    shade: ['#000b', '#0000'],
    led: ['#e7ffbb', '#64df48', '#178b16'],
  }
  return (
    <defs>
      {Object.entries(gradients).map(([k, colors]) => (
        <linearGradient id={k} key={k} x2={k === 'rail' ? 1 : 0} y2={k === 'rail' ? 0 : 1}>
          {colors.map((stopColor, i) => (
            <stop key={i} offset={i / (colors.length - 1)} stopColor={stopColor} />
          ))}
        </linearGradient>
      ))}
      <radialGradient id="bowl" cx=".46" cy=".34" r=".67">
        <stop stopColor="#fff" />
        <stop offset=".7" stopColor="#e8ebf1" />
        <stop offset=".9" stopColor="#c0c6d0" />
        <stop offset="1" stopColor="#767d89" />
      </radialGradient>
      <pattern id="mesh" width="6" height="5" patternUnits="userSpaceOnUse">
        <circle cx="1.7" cy="1.7" r="1.35" fill="#080b10" />
        <circle cx="4.6" cy="4.5" r="1.3" fill="#0b0c10" />
      </pattern>
      <pattern id="vent" width="5" height="16" patternUnits="userSpaceOnUse">
        <rect x="1" y="2" width="2.6" height="12" rx="1.2" fill="#0009" />
      </pattern>
    </defs>
  )
}
export function Screw({ x, y, r = 4.5 }: { x: number; y: number; r?: number }) {
  return (
    <g transform={'translate(' + x + ' ' + y + ')'}>
      <circle cy="1" r={r + 1.5} fill="#000b" />
      <circle r={r} fill="url(#screw)" stroke="#777d87" strokeWidth=".6" />
      <path d="M-2 0H2M0 -2V2" stroke="#31363c" strokeWidth="1.4" transform="rotate(28)" />
    </g>
  )
}
function Diodes({ n = 8, x, y }: { n?: number; x: number; y: number }) {
  return (
    <g transform={'translate(' + x + ' ' + y + ')'}>
      {range(n).map((i) => (
        <g key={i} transform={'translate(' + i * 5.8 + ' 0)'}>
          <circle r="2.1" fill="#0008" />
          <circle r="1.45" fill={i % 5 === 3 ? '#425044' : i % 4 ? '#9cfa51' : '#ffce51'} />
          <circle r="2.9" opacity=".14" fill="#adff42" />
        </g>
      ))}
    </g>
  )
}
export function Jack({
  p,
  k = '',
  on,
  selected,
  mini = false,
  scale = 1,
}: {
  p: Port
  k?: string
  on?: string
  selected?: boolean
  mini?: boolean
  scale?: number
}) {
  const round = ['BNC', 'DC', 'Saída DC'].includes(p.kind)
  const radio = radioPorts.includes(p.kind)
  return (
    <g
      transform={'translate(' + p.x + ' ' + p.y + ') scale(' + scale + ')'}
      className={mini ? '' : 'jack'}
      data-port={k || undefined}
    >
      <title>{p.label + ' · ' + connectorName(p.kind) + (p.rear ? ' · traseira' : '')}</title>
      {p.kind === 'Entrada AC' ? (
        <g>
          <rect
            x="-10"
            y="-8"
            width="20"
            height="16"
            rx="2"
            fill="#0b1017"
            stroke="#bac5d0"
            strokeWidth=".85"
          />
          <path d="M-8 6V-2L-4 -6H4L8 -2V6Z" stroke="#536070" strokeWidth=".8" fill="#242a33" />
          <path d="M-4 0v4M0 -4v4M4 0v4" stroke="#f1d190" strokeWidth="1.65" />
        </g>
      ) : p.kind === 'Energia' ? (
        <g>
          <rect
            x="-9"
            y="-8"
            width="18"
            height="16"
            rx="3"
            fill="#080b10"
            stroke="#77818c"
            strokeWidth=".7"
          />
          <path d="M-7 -3 -3 -6H3L7 -3V4L4 6H-4L-7 4Z" fill="#303741" stroke="#505966" strokeWidth=".5" />
          {[-4, 0, 4].map((x) => (
            <circle key={x} cx={x} cy={x ? 1.5 : -1.8} r="1.4" fill="#05080c" />
          ))}
        </g>
      ) : ['Wi-Fi', 'Zigbee', 'Z-Wave'].includes(p.kind) ? (
        <g>
          <circle r="8" fill={p.kind === 'Wi-Fi' ? '#1d6fba' : p.kind === 'Zigbee' ? '#ae4e25' : '#7353b4'} />
          <path
            d="M-5 -2Q0 -7 5 -2M-3 0.5Q0 -2.5 3 0.5"
            stroke="white"
            strokeWidth="1.4"
            strokeLinecap="round"
            fill="none"
          />
          <circle cy="3" r="1.3" fill="white" />
        </g>
      ) : radio ? (
        <g>
          <path d="M-8 0 -4 -7H4L8 0 4 7H-4Z" fill="#c2944a" stroke="#664a29" />
          <circle r="5.6" fill="#f3d694" stroke="#926733" />
          <circle r="3.6" fill="#3c3021" />
          <circle r="1.5" fill="#ffda77" />
        </g>
      ) : (
        <>
          <rect
            x="-8.6"
            y="-7.7"
            width="17.2"
            height="15.4"
            fill={p.kind === 'SC' ? '#1d8ed2' : '#888e94'}
            stroke="#10151e"
            strokeWidth=".8"
            rx=".9"
          />
          {p.kind === 'USB-C' ? (
            <g>
              <rect x="-7" y="-3" width="14" height="6" rx="3" fill="#080f18" stroke="#ced3dd" />
              <path d="M-4 0h8" stroke="#627186" strokeWidth="1.4" />
            </g>
          ) : ['SFP', 'SFP+', 'LC', 'SC'].includes(p.kind) ? (
            <g>
              <rect x="-7" y="-5" width="14" height="10" rx="1" fill="#111820" />
              <path d="M-5 3H5M-6 -4H6" stroke="#b0bdce" strokeWidth="1.2" />
              <path d="M-4 0H4" stroke="#508eae" strokeWidth="2" />
            </g>
          ) : p.kind === 'RJ11' || p.kind === 'Telefone' ? (
            <g>
              <path fill="#0b111b" d="M-5 -5H5V2H2V5H-2V2H-5Z" />
              <path d="M-2.4 -4v3m1.6 -3v3m1.6 -3v3m1.6 -3v3" stroke="#e9bb66" />
            </g>
          ) : p.kind === 'USB' || p.kind === 'HDMI' ? (
            <g>
              <path fill="#0b111b" d={p.kind === 'USB' ? 'M-7 -4H7V4H-7Z' : 'M-7 -4H7V1L4 4H-4L-7 1Z'} />
              <path d="M-5 0H5" stroke={p.kind === 'USB' ? '#3184d9' : '#b7ac88'} strokeWidth="2" />
            </g>
          ) : round ? (
            <>
              <circle r="6.8" fill="#1d222b" />
              <circle r="3.6" fill="url(#screw)" />
              <circle r="1.6" />
            </>
          ) : (
            <>
              <rect x="-7.6" y="-6.4" width="15.2" height="13" fill="#0c1016" />
              <path fill="#393f45" d="M-7 -5h14v6H4v2H2v2h-4V3h-2V1h-3Z" />
              <path fill="#0a0e14" d="M-6 -4H6v5H3v2H1v1h-2V3h-2V1h-3Z" />
              {!mini && (
                <path
                  d="M-5 -4.8v3m1.4 -3v3m1.4 -3v3m1.4 -3v3m1.4 -3v3m1.4 -3v3m1.4 -3v3m1.4 -3v3"
                  stroke="#cbab69"
                  strokeWidth=".78"
                />
              )}
            </>
          )}
        </>
      )}
      {on && !powerKind(p) && (
        <>
          <rect
            x="-6.6"
            y="-5.2"
            width="13.2"
            height="11"
            rx="1"
            fill="#bdc7ca"
            stroke="#edf4f9"
            strokeWidth=".7"
          />
          <rect x="-5" y="-3.6" width="10" height="9" rx="1" fill={on} />
          <path d="M-4 -3h8v3h-8z" fill="#ffffff78" />
          <rect x="-7" y="-7" width="3" height="1.8" fill="#93ff47" />
        </>
      )}
      <rect
        className="halo"
        x="-9"
        y="-8"
        width="18"
        height="16"
        rx="2"
        stroke={selected ? '#00e5ff' : 'transparent'}
        fill="transparent"
        strokeWidth="2"
      />
    </g>
  )
}
function DeskPhone({ ip, rear, color }: { ip: boolean; rear: boolean; color: string }) {
  const ink = ip ? '#edf1f6' : '#252b31'
  return (
    <g fontFamily="Arial" fontWeight="bold" fill={ink}>
      <rect x="1" y="2" width="126" height="96" rx="9" fill={color} stroke="#161c26" strokeWidth="2" />
      <rect x="2" y="3" width="124" height="94" rx="8" fill="url(#metal)" />
      {rear ? (
        <>
          <rect x="15" y="12" width="98" height="17" fill="url(#vent)" />
          <rect x="23" y="38" width="82" height="43" rx="5" fill="#191e25" stroke="#646a71" />
          {ip ? <path d="M64 42V76" stroke="#404756" /> : null}
          {(ip ? ['LAN', 'PC'] : ['RJ11']).map((label, i) => (
            <text key={i} x={ip ? 45 + 38 * i : 64} y="52" fill="#f0f5fb" fontSize="9" textAnchor="middle">
              {label}
            </text>
          ))}
          {[11, 117].map((x) => (
            <g key={x}>
              <Screw x={x} y={11} r={3} />
              <Screw x={x} y={89} r={3} />
            </g>
          ))}
        </>
      ) : (
        <>
          <rect x="7" y="7" width="34" height="87" rx="11" fill="#0006" />
          <path
            d="M16 6H31Q40 6 39 17L36 32Q31 50 36 68L39 82Q40 93 30 93H16Q6 93 7 81L10 68Q15 50 10 32L7 18Q6 6 16 6Z"
            fill={ip ? 'url(#rubber)' : 'url(#gatewayFace)'}
            stroke="#151a2280"
            strokeWidth="1.6"
          />
          <path d="M14 11Q9 11 13 24L16 38Q18 51 15 63" fill="none" stroke="#ffffff52" strokeWidth="2" />
          {ip ? (
            <>
              <rect x="47" y="7" width="71" height="32" rx="3" fill="#10151b" stroke="#79858f" />
              <rect x="51" y="10" width="63" height="25" rx="1" fill="#2862a0" />
              <path d="M51 26L82 18L114 28V35H51Z" fill="#4496c7" />
              <text x="56" y="24" fontSize="11">
                VoIP
              </text>
              <path d="M55 30h14m4 0h14m4 0h14" stroke="#c1ecff" strokeWidth="2" />
              <circle cx="108" cy="15" r="2" fill="#8ef6a3" />
            </>
          ) : (
            <>
              <rect x="48" y="10" width="68" height="16" fill="#fafaf3" stroke="#7c8387" />
              <path d="M53 16H111M53 21H111" stroke="#bec6d0" />
              {range(4).map((i) => (
                <rect key={i} x={49 + i * 17} y="31" width="14" height="6" rx="1.5" fill="#858a92" />
              ))}
            </>
          )}
          {Array.from('123456789*0#', (digit, i) => (
            <g
              key={i}
              transform={'translate(' + (48 + (i % 3) * 16) + ' ' + (43 + Math.floor(i / 3) * 12) + ')'}
            >
              <rect width="14" height="10" rx="2" fill={ip ? '#1b2028' : '#f2f3f5'} stroke="#1117" />
              <text x="7" y="8" textAnchor="middle" fontSize="8.5">
                {digit}
              </text>
            </g>
          ))}
          <circle cx="108" cy="54" r="11" fill="url(#screw)" stroke="#32383d" />
          <circle cx="108" cy="54" r="6" fill={color} />
          <rect x="98" y="69" width="20" height="8" rx="3" fill="#247d66" />
          <rect x="98" y="81" width="20" height="8" rx="3" fill="#ba4747" />
        </>
      )}
    </g>
  )
}
function Workstation({ rear }: { rear: boolean }) {
  return (
    <g>
      <rect x="78" y="98" width="26" height="48" fill="url(#rail)" />
      <rect x="39" y="142" width="104" height="6" rx="3" fill="url(#rubber)" />
      <rect x="1" y="9" width="181" height="111" rx="4" fill="#171b22" stroke="#535a64" strokeWidth="2" />
      <rect
        x="189"
        y="3"
        width="46"
        height="145"
        rx="4"
        fill="url(#frame)"
        stroke="#0c111a"
        strokeWidth="2"
      />
      {rear ? (
        <>
          <rect x="9" y="20" width="166" height="17" fill="url(#vent)" />
          <rect x="60" y="41" width="62" height="58" rx="4" fill="url(#rubber)" />
          <rect x="193" y="9" width="38" height="28" fill="url(#mesh)" />
          <rect x="195" y="40" width="34" height="94" rx="2" fill="#656c74" />
        </>
      ) : (
        <>
          <rect x="6" y="14" width="171" height="96" fill="#132e65" />
          <path d="M6 90Q62 5 177 46V110H6Z" fill="#1756ab" />
          <path d="M6 110Q42 40 177 70V110Z" fill="#2e8bdb" />
          <path d="M54 110Q94 82 177 74V110Z" fill="#4ebfdb" />
          <circle cx="170" cy="115" r="1.6" fill="#68ddff" />
          <circle cx="212" cy="21" r="7" stroke="#77c8ff" strokeWidth="2" fill="#15232f" />
          <path d="M199 42H225M199 50H225" stroke="#11151c" strokeWidth="5" />
          <rect x="194" y="61" width="36" height="80" fill="url(#mesh)" />
        </>
      )}
    </g>
  )
}
function BackupBody({ t, rear }: { t: Template; rear: boolean }) {
  const { w, brand, model } = t
  const center = w / 2
  const sms = brand === 'SMS',
    intel = brand === 'Intelbras'
  const light = sms ? '#62befc' : '#76e09e'
  return (
    <g fontFamily="Arial,sans-serif" data-ups={brand || 'UPS'}>
      <rect
        x="1.5"
        y="1.5"
        width={w - 3}
        height="96"
        rx={sms ? 9 : 5}
        fill="#1a1e24"
        stroke="#090c11"
        strokeWidth="1.5"
      />
      <rect x="2" y="2" width={w - 4} height="95" rx={sms ? 9 : 5} fill="url(#metal)" opacity=".55" />
      {[7, w - 18].map((x) => (
        <rect key={x} x={x} y="96" width="11" height="3" rx="1" fill="#090d11" />
      ))}
      {rear ? (
        <g>
          <rect
            x="6"
            y="7"
            width={w - 12}
            height="83"
            rx="3"
            fill="#151a20"
            stroke="#48505c"
            strokeWidth=".7"
          />
          <text x={center} y="17" fontSize="5.6" fill="#d9e1eb" textAnchor="middle">
            {t.ports.filter((p) => p.kind === 'Energia').length} SAÍDAS
          </text>
          <text x={center - 13} y="80" textAnchor="end" fontSize="5.5" fill="#e9c271">
            IN
          </text>
          <rect x={center + 13} y="73" width={w / 2 - 21} height="10" fill="url(#vent)" />
        </g>
      ) : (
        <>
          {sms ? (
            <path
              d={
                'M5 13Q5 5 14 5H' +
                (w - 14) +
                'Q' +
                (w - 5) +
                ' 5 ' +
                (w - 5) +
                ' 13V55Q' +
                center +
                ' 70 5 55Z'
              }
              fill="#11161d"
              stroke="#414952"
            />
          ) : (
            <rect x="5" y="5" width={w - 10} height="52" rx="3" fill="#171b21" stroke="#3c434c" />
          )}
          <text
            x={center}
            y="20"
            textAnchor="middle"
            fontWeight="700"
            fontStyle={sms ? 'italic' : 'normal'}
            fontSize={sms ? 12 : 9}
            fill={intel ? '#65ca7e' : '#f0f4f8'}
          >
            {intel ? 'intelbras' : brand || 'UPS'}
          </text>
          <circle cx={center} cy="35" r="8" stroke="#5b6874" fill="#0c1016" />
          <path
            transform={'translate(' + center + ' 35)'}
            d="M0 -5V0M-2.6 -3.4A4.3 4.3 0 1 0 2.6 -3.4"
            stroke={light}
            strokeWidth="1.3"
            fill="none"
            strokeLinecap="round"
          />
          {[-6, 0, 6].map((x) => (
            <circle key={x} cx={center + x} cy="50" r="1.4" fill={x === -6 ? light : '#4c535c'} />
          ))}
          <text x={center} y="71" textAnchor="middle" fontSize="6.1" fill="#d0d6df">
            {brand ? model : '8 SAÍDAS'}
          </text>
          {range(4).map((i) => (
            <rect
              key={i}
              x="10"
              y={77 + i * 4}
              width={w - 20}
              height="2"
              rx="1"
              fill="#080d11"
              stroke="#ffffff21"
              strokeWidth=".45"
            />
          ))}
        </>
      )}
    </g>
  )
}
export function apCircle(t: Template) {
  const height = t.h * U
  const r = Math.min(t.w, height) / 2 - 2
  return { cx: t.w / 2, cy: height - r - 2, r }
}

function AccessPoint({ t, rear }: { t: Template; rear: boolean }) {
  const { cx, cy, r } = apCircle(t)
  const port = t.ports.find((p) => p.rear && p.kind === 'RJ45')
  return (
    <g>
      <circle cx={cx} cy={cy + 1} r={r} fill="#070a12" />
      <circle cx={cx} cy={cy} r={r - 1} fill="url(#bowl)" stroke="#c3cbd4" />
      <g transform={`translate(${cx} ${cy}) scale(${r / 88})`}>
        {rear ? (
          <>
            <circle r="79" fill="url(#gatewayFace)" stroke="#aeb8c6" />
            <circle r="70" fill="none" stroke="#8996a7" strokeWidth="7" strokeDasharray="2 4" />
            <circle r="60" fill="#cbd2dc" stroke="#a3adbc" />
            <circle r="56" fill="url(#gatewayFace)" stroke="#fff" strokeWidth="2" />
            {[0, 120, 240].map((angle) => (
              <g key={angle} transform={`rotate(${angle})`}>
                <path
                  d="M-12 -49Q0 -52 12 -49"
                  fill="none"
                  stroke="#778393"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                <Screw x={0} y={-39} r={3} />
              </g>
            ))}
          </>
        ) : (
          <>
            <circle r="80" fill="#fff" opacity=".18" />
            <circle r="36" stroke="#bdc9dc" strokeWidth="2" fill="#e5e9ee" />
            <circle r="32.5" stroke="#41a5ff" strokeOpacity=".22" strokeWidth="10" fill="none" />
            <circle r="32.5" stroke="#1475fa" strokeWidth="4" fill="#f7f9fc" />
            <circle r="32.5" stroke="#72cbff" strokeWidth="1.5" fill="none" />
            <path d="M-9 -12v15a9 9 0 0 0 18 0v-15" stroke="#b8c3ce" strokeWidth="5" fill="none" />
            <path d="M-12 -12v6" stroke="#eef2f6" strokeWidth="8" />
          </>
        )}
      </g>
      {rear && port && (
        <g transform={`translate(${t.w - port.x} ${port.y})`}>
          <path d={`M-8 10V${cy + r - port.y - 3}h16V10`} fill="#c1cbd7" stroke="#9caaba" />
          <rect
            x="-16"
            y="-14"
            width="32"
            height="28"
            rx="5"
            fill="#798697"
            stroke="#f8fafc"
            strokeWidth="2"
          />
        </g>
      )}
    </g>
  )
}

export function Body({ t, rear = false }: { t: Template; rear?: boolean }) {
  const { w, kind: k, brand, model, name, color } = t,
    h = t.h * U,
    mid = h / 2,
    dark = parseInt(color.slice(1, 3), 16) < 180,
    ink = dark ? '#e4e8ed' : '#252a31'
  const switcher = k === 'switch',
    switchPorts = switcher ? t.ports.filter((p) => !p.rear) : [],
    patch = k === 'patch',
    classic = w === W
  const logo = logoFor(t)
  const typeface = { fontFamily: 'Arial, sans-serif', fontWeight: 700 }
  if (k === 'ups' && w <= 100 && h === 100) return <BackupBody t={t} rear={rear} />
  if (k === 'voip' || k === 'phone') return <DeskPhone ip={k === 'voip'} rear={rear} color={color} />
  if (k === 'pc' && !rear && h === 50 && 'id' in t && !(t as Device).compact)
    return (
      <g transform={'translate(' + (w - 75) / 2 + ' 1) scale(.315)'}>
        <Workstation rear={false} />
      </g>
    )
  if (k === 'pc' && h === 150 && w === 236)
    return (
      <g transform={rear ? 'translate(236 0) scale(-1 1)' : undefined}>
        <Workstation rear={rear} />
      </g>
    )
  if (k === 'guide')
    return (
      <g>
        <rect width={w} height={h} fill="#16181e" />
        <rect width={w} height={h} fill="url(#mesh)" opacity=".38" />
        <rect
          x="18"
          y={mid - h * 0.26}
          width={w - 36}
          height={h * 0.52}
          rx={h * 0.2}
          fill="#080a0f"
          stroke="#393b43"
          strokeWidth="4"
        />
        {[false, true].map((b) => (
          <g key={+b} transform={b ? 'translate(0 ' + h + ') scale(1 -1)' : ''}>
            <rect width={w} height={h * 0.18} fill="url(#rubber)" />
            {range(11).map((i) => (
              <path
                key={i}
                transform={'translate(' + (6 + i * 48) + ' 0)'}
                d={'M0 4H46L42 ' + h * 0.25 + 'q0 4 -5 4H10q-5 0 -6 -4Z'}
                fill="url(#rubber)"
                stroke="#14161b"
                strokeWidth=".7"
              />
            ))}
            <path d="M0 1H540" stroke="#686d78" strokeWidth="1.1" />
          </g>
        ))}
      </g>
    )
  if (k === 'vertical')
    return (
      <g>
        <rect width={w} height={h} fill="#101216" />
        {range(Math.floor(h / 21)).map((i) => (
          <rect key={i} x="0" y={i * 21} width={w} height="11" rx="2" fill="url(#rubber)" />
        ))}
      </g>
    )
  if (k === 'ap') return <AccessPoint t={t} rear={rear} />
  // Projeção ortogonal. O visor do gateway fica no chassi e as tomadas ficam atrás.
  if (k === 'gateway' && !rear) {
    const fh = Math.min(h - 2, w * 0.23)
    return (
      <g transform={'translate(0 ' + (h - fh - 1) + ')'}>
        <rect
          x=".5"
          y=".5"
          width={w - 1}
          height={fh - 1}
          rx="5"
          fill="url(#gatewayFace)"
          stroke="#bdc4ce"
          strokeWidth="1"
        />
        <path d={'M4 1 H' + (w - 4)} stroke="#ffffff" strokeWidth="1.1" />
        <g transform={'translate(' + w * 0.31 + ' ' + fh / 2 + ')'}>
          <rect
            x="-15"
            y="-7.5"
            width="30"
            height="15"
            rx="7.5"
            stroke="#bbc4d3"
            strokeWidth=".8"
            fill="#0d1421"
          />
          <path d="M-10 -3h4m-4 3h7m-7 3h3" stroke="#49bfff" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M0 -2H9M0 1H5M0 3H7" stroke="#b6e4ff" strokeWidth="1" />
        </g>
      </g>
    )
  }
  return (
    <g {...typeface}>
      <rect
        y="1"
        width={w}
        height={h - 2}
        rx={classic ? 1 : 5}
        fill={color}
        stroke="#0a0e15"
        strokeWidth="1.6"
      />
      <rect y="1" width={w} height={h - 2} rx={classic ? 1 : 5} fill="url(#metal)" />
      {rear && !patch && (
        <>
          <rect x="5" y="4" width={w - 10} height={h - 8} fill="url(#mesh)" />
          {w > 270 && !t.ports.some((p) => p.rear && p.x < 55) && (
            <g transform={'translate(' + (w - 54) + ' 8)'}>
              <rect width="41" height="31" rx="2" fill="#14151a" stroke="#888" />
              <path d="M6 24V10L11 5h19l5 5v14Z" fill="#050609" stroke="#343941" />
              <path d="M13 13v7m7-11v7m7-3v7" stroke="#cacbc8" strokeWidth="2" />
            </g>
          )}
        </>
      )}
      {switcher && !rear && switchPorts.length > 0 && (
        <>
          <rect x="1" y="2" width="95" height={h - 4} fill="url(#rubber)" />
          <rect x="492" y="2" width="47" height={h - 4} fill="url(#rubber)" />
          <rect x="13" y="17" width="71" height="16" rx="1.5" fill="#e9eae1" />
          <text x="48" y="28.5" textAnchor="middle" fontSize="9" fill="#282c30">
            {name.slice(0, 11).toUpperCase()}
          </text>
          <text
            x={switchPorts.length > 24 ? 6 : 107}
            y={switchPorts.length > 24 ? 12 : 19}
            fontSize={switchPorts.length > 24 ? 8 : 12}
            fill={ink}
          >
            {brand}
          </text>
          <text
            x={switchPorts.length > 24 ? 6 : 107}
            y={switchPorts.length > 24 ? 42 : 32}
            fontSize="7.5"
            fill={ink}
          >
            {model.slice(0, 14)}
          </text>
          {switchPorts.length <= 24 && (
            <>
              <Diodes x={179} y={20} />
              <Diodes x={179} y={29} />
            </>
          )}
          {switchPorts.length <= 16 && <rect x="240" y="9" width="60" height="32" fill="url(#vent)" />}
          <rect
            x={switchPorts[0].x - 11}
            y={switchPorts.length === 8 ? 15 : 6}
            width={switchPorts.at(-1)!.x - switchPorts[0].x + 22}
            height={switchPorts.length === 8 ? 20 : 38}
            fill="#111419"
            stroke="#92969a"
          />
        </>
      )}
      {patch && (
        <>
          {range(4).map((i) => (
            <g key={i} transform={'translate(' + (25 + i * 123) + ' 4)'}>
              <rect width="121" height="42" rx="2" fill="#14171a" stroke="#080a0e" />
              <rect x="3" y="2" width="115" height="8" rx="1" fill="#b2b7ba" />
              <path stroke="#69707b" d="M20 2v8m20-8v8m20-8v8m20-8v8m20-8v8" />
            </g>
          ))}
          <text x="4" y="29" fontSize="6.3" fill="#fff">
            CAT
          </text>
          <text x="520" y="29" fontSize="8" fill="#fff">
            {model.slice(3)}
          </text>
        </>
      )}
      {!rear && (k === 'mains' || k === 'adapter') && (
        <g textAnchor="middle">
          <path transform={'translate(' + w / 2 + ' 17)'} d="M2 -9 -6 1H-1L-3 9 6 -2H1Z" fill="#ffc556" />
          <text x={w / 2} y="39" fill="#eef3f8" fontSize="8">
            {model}
          </text>
        </g>
      )}
      {!rear && k === 'tower' && (
        <g transform={'scale(' + w / 46 + ' ' + h / 150 + ')'} fontWeight="400">
          <rect x="2" y="3" width="42" height="144" rx="4" fill="#141a22" opacity=".36" />
          <text x="23" y="17" fill={ink} textAnchor="middle" fontWeight="600" fontSize="9">
            {brand || 'Claro'}
          </text>
          {['POWER', 'DS', 'US', 'ONLINE', 'LAN', 'WLAN', 'TEL', 'USB'].map((label, i) => (
            <g key={label} transform={'translate(10 ' + (31 + i * 13) + ')'}>
              <circle r="1.3" fill={i % 3 ? '#5bf6bc' : '#abbbc1'} />
              <text x="6" y="1.8" fontSize="5.2" fill={ink}>
                {label}
              </text>
            </g>
          ))}
          <text x="23" y="139" textAnchor="middle" fill={ink} fontSize="5.5">
            EMTA
          </text>
        </g>
      )}
      {!rear && k === 'pc' && (
        <>
          <rect x="5" y="5" width={w - 10} height={h - 10} rx="4" fill="url(#rubber)" />
          <rect x="11" y="9" width="56" height="32" fill="url(#vent)" />
          <rect x="77" y="21" width="15" height="7" fill="#111827" stroke="#94a3b8" />
          <rect x="99" y="21" width="15" height="7" fill="#111827" stroke="#94a3b8" />
          <path d="M79 24h11m11 0h11" stroke="#2485e2" strokeWidth="2" />
          <circle cx="130" cy="25" r="4" fill="#0b1019" stroke="#abb3bc" />
          <circle cx="162" cy="25" r="10" fill="#12171e" stroke="#89d1ff" strokeWidth="1.6" />
          <path d="M162 19v6m-3 -4a5 5 0 1 0 6 0" stroke="#98d9ff" fill="none" />
        </>
      )}
      {!rear && k === 'kvm' && (
        <>
          <text x="28" y="30" fontSize="16" fill="#e1e6f1">
            KVM
          </text>
          {range(4).map((i) => (
            <g key={i}>
              <circle cx={190 + i * 55} cy="24" r="9" fill="url(#screw)" stroke="#16171d" />
              <text x={204 + i * 55} y="27" fontSize="8" fill="white">
                {i + 1}
              </text>
            </g>
          ))}
          <Diodes x={412} y={25} n={4} />
        </>
      )}
      {!rear && ['modem', 'dvr', 'ups'].includes(k) && (
        <>
          <rect x="4" y={h - 15} width={w - 8} height="12" fill="url(#mesh)" />
          <text x={w - 20} y="22" textAnchor="end" fontSize="14" fill={ink}>
            {brand || model || name}
          </text>
          <Diodes x={28} y={19} n={6} />
          <rect x={w * 0.47} y="16" width="18" height="6" rx="1" fill="#070a0c" stroke="#aaa" />
        </>
      )}
      {!rear &&
        ['server', 'nas', 'proxmox'].includes(k) &&
        range(Math.floor(w / 44)).map((i) => (
          <g key={i} transform={'translate(' + (i * 44 + 4) + ' 7)'}>
            <rect width="39" height={h - 14} fill="#16181a" stroke="#707882" />
            <rect x="4" y="6" width="31" height={h - 38} fill="url(#mesh)" />
            <Diodes x={12} y={h - 24} n={3} />
          </g>
        ))}
      {!rear && logo && ['server', 'proxmox', 'nas'].includes(k) && (
        <g transform="translate(10 14)">
          <rect width="27" height="27" rx="4" fill="#fafcff" />
          <image x="3" y="3" width="21" height="21" href={logo[1]} />
        </g>
      )}
      {k === 'tray' && (
        <>
          <rect width={w} height="41" fill="#101216" />
          <rect x="6" y="9" width={w - 12} height="31" fill="url(#mesh)" />
          <rect y="40" width={w} height="10" fill="url(#rubber)" />
        </>
      )}
    </g>
  )
}
function PanelBody({ d, rear }: { d: Template; rear: boolean }) {
  const h = d.h * U,
    ink = contrast(d.color)
  return (
    <g fontFamily="Arial, sans-serif">
      <rect y="1" width={d.w} height={h - 2} rx="4" fill={d.color} stroke="#101822" strokeWidth="1.5" />
      <rect y="1" width={d.w} height={h - 2} rx="4" fill="url(#metal)" opacity=".64" />
      <path d={'M5 3H' + (d.w - 5)} stroke="#ffffff57" />
      {d.w >= 100 && [9, d.w - 9].map((x) => <Screw key={x} x={x} y={h / 2} r={2.9} />)}
      {d.panel!.map((m, i) => {
        if (m.rear !== rear) return null
        const { w } = bounds(d, m)
        const r = m.size / 2
        return (
          <g key={i} data-mark={i} transform={'translate(' + (rear ? d.w - m.x : m.x) + ' ' + m.y + ')'}>
            {m.kind === 'led' ? (
              <>
                <circle r={r + 1.2} fill="#09131b" stroke="#ffffff55" strokeWidth=".55" />
                {!m.off && <circle r={r * 2.1} fill={m.color} opacity=".14" />}
                <circle r={r} fill={m.off ? '#455162' : m.color} />
                <circle r={r * 0.43} cx={-r * 0.22} cy={-r * 0.35} fill="#fff" opacity={m.off ? 0.12 : 0.7} />
                <text
                  textAnchor="middle"
                  y={m.y + r + 11 > h ? -r - 4 : r + 10}
                  fontSize="6.5"
                  fontWeight="bold"
                  fill={ink}
                  textLength={m.label.length > 6 ? 24 : undefined}
                  lengthAdjust="spacingAndGlyphs"
                >
                  {m.label}
                </text>
              </>
            ) : m.kind === 'vent' ? (
              <rect x={-w / 2} y="-8" width={w} height="16" rx="1" fill="url(#vent)" />
            ) : (
              <text
                y={m.size * 0.34}
                textAnchor="middle"
                fontSize={m.size}
                fontWeight={m.bold ? 800 : 400}
                textLength={Math.max(1, Math.min(w, 2 * m.x, 2 * (d.w - m.x)))}
                lengthAdjust="spacingAndGlyphs"
                fill={m.color}
              >
                {caption(d, m)}
              </text>
            )}
          </g>
        )
      })}
    </g>
  )
}
function Aerial({ p, x, w }: { p: Port; x: number; w: number }) {
  const len = Math.max(0, Math.min(84, p.y - 4))
  const limit =
    (Math.asin(Math.min(1, Math.max(0, (p.aerial === 'left' ? x : w - x) - 6) / Math.max(1, len))) * 180) /
    Math.PI
  const angle = (p.aerial === 'left' ? -1 : p.aerial === 'right' ? 1 : 0) * Math.min(22, limit)
  if (len < 12) return null
  return (
    <g transform={'translate(' + x + ' ' + p.y + ') rotate(' + angle + ')'}>
      <rect
        x="-3.5"
        y={-len}
        width="7"
        height={len}
        rx="3.5"
        fill="#121b26"
        stroke="#8994a5"
        strokeWidth=".8"
      />
      <rect
        x="-5"
        y={-len * 0.6}
        width="10"
        height={len * 0.6}
        rx="2"
        fill="#222c38"
        stroke="#8390a1"
        strokeWidth=".7"
      />
      <path d={'M-1.5 -7V' + (-len + 4)} stroke="#ffffff38" strokeWidth="1.4" />
    </g>
  )
}
export function Face({
  d,
  rear = false,
  lit = {},
  focus = new Set(),
  mini = false,
}: {
  d: Template | Device
  rear?: boolean
  lit?: Record<string, string>
  focus?: Set<string>
  mini?: boolean
}) {
  return (
    <g>
      {d.panel ? <PanelBody d={d} rear={rear} /> : <Body t={d} rear={rear} />}
      {d.ports.map((p, i) => {
        if (p.rear !== rear) return null
        const key = 'id' in d ? endpoint(d, i) : ''
        const x = rear ? d.w - p.x : p.x
        return (
          <g key={i} data-socket={i}>
            {p.aerial && p.aerial !== 'socket' && radioPorts.includes(p.kind) && (
              <Aerial p={p} x={x} w={d.w} />
            )}
            {!mini && p.showLabel && (
              <text
                x={x}
                y={p.y + 16 < d.h * U - 2 ? p.y + 16 : p.y - 11}
                textAnchor="middle"
                fontSize="6.6"
                fontWeight="bold"
                textLength={p.label.length > 5 ? 19 : undefined}
                lengthAdjust="spacingAndGlyphs"
                fill={contrast(d.color)}
              >
                {p.label}
              </text>
            )}
            <Jack
              k={key}
              p={rear ? { ...p, x: d.w - p.x } : p}
              on={lit[key]}
              selected={focus.has(key)}
              mini={mini}
            />
            {!mini && d.kind === 'patch' && (
              <text
                x={rear ? d.w - p.x : p.x}
                y="44"
                fontFamily="Arial"
                fontWeight="bold"
                fontSize="8.4"
                textAnchor="middle"
                fill="#e7ecf0"
              >
                {p.label}
              </text>
            )}
          </g>
        )
      })}
    </g>
  )
}
export function Thumbnail({ t }: { t: Template }) {
  const w = Math.max(t.w, 160),
    h = t.h * U
  return (
    <svg width="70" height="34" viewBox={[(t.w - w) / 2, 0, w, h].join(' ')} style={{ flexShrink: 0 }}>
      <Face d={t} mini />
    </svg>
  )
}
