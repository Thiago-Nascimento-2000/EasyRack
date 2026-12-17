import { type Port, type Template, type Device, endpoint, U, W } from './model.ts'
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
  const round = ['BNC', 'Energia'].includes(p.kind)
  return (
    <g
      transform={'translate(' + p.x + ' ' + p.y + ') scale(' + scale + ')'}
      className={mini ? '' : 'jack'}
      data-port={k || undefined}
    >
      <title>{p.label + ' · ' + p.kind + (p.rear ? ' · traseira' : '')}</title>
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
      {round ? (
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
      {on && (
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
export function Body({ t, rear = false }: { t: Template; rear?: boolean }) {
  const { w, kind: k, brand, model, name, color } = t,
    h = t.h * U,
    mid = h / 2,
    dark = parseInt(color.slice(1, 3), 16) < 180,
    ink = dark ? '#e4e8ed' : '#252a31'
  const switcher = k === 'switch',
    patch = k === 'patch',
    classic = w === W
  const typeface = { fontFamily: 'Arial, sans-serif', fontWeight: 700 }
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
  // Projeção ortogonal. O visor do gateway fica no chassi e as tomadas ficam atrás.
  if (k === 'ap' && !rear) {
    const radius = Math.min(w, h) / 2 - 2
    return (
      <g transform={'translate(' + w / 2 + ' ' + (h - radius - 2) + ') scale(' + radius / 88 + ')'}>
        <circle cy="1" r="88" fill="#070a12" />
        <circle r="87" fill="url(#bowl)" stroke="#c3cbd4" strokeWidth="1" />
        <circle r="80" fill="#fff" opacity=".18" />
        <circle r="36" stroke="#bdc9dc" strokeWidth="2" fill="#e5e9ee" />
        <circle r="32.5" stroke="#41a5ff" strokeOpacity=".22" strokeWidth="10" fill="none" />
        <circle r="32.5" stroke="#1475fa" strokeWidth="4" fill="#f7f9fc" />
        <circle r="32.5" stroke="#72cbff" strokeWidth="1.5" fill="none" />
        <path d="M-9 -12v15a9 9 0 0 0 18 0v-15" stroke="#b8c3ce" strokeWidth="5" fill="none" />
        <path d="M-12 -12v6" stroke="#eef2f6" strokeWidth="8" />
      </g>
    )
  }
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
      {switcher && !rear && (
        <>
          <rect x="1" y="2" width="95" height={h - 4} fill="url(#rubber)" />
          <rect x="492" y="2" width="47" height={h - 4} fill="url(#rubber)" />
          <rect x="13" y="17" width="71" height="16" rx="1.5" fill="#e9eae1" />
          <text x="48" y="28.5" textAnchor="middle" fontSize="9" fill="#282c30">
            {name.slice(0, 11).toUpperCase()}
          </text>
          <text
            x={t.ports.length > 24 ? 6 : 107}
            y={t.ports.length > 24 ? 12 : 19}
            fontSize={t.ports.length > 24 ? 8 : 12}
            fill={ink}
          >
            {brand}
          </text>
          <text x={t.ports.length > 24 ? 6 : 107} y={t.ports.length > 24 ? 42 : 32} fontSize="7.5" fill={ink}>
            {model.slice(0, 14)}
          </text>
          {t.ports.length <= 24 && (
            <>
              <Diodes x={179} y={20} />
              <Diodes x={179} y={29} />
            </>
          )}
          {t.ports.length <= 16 && <rect x="240" y="9" width="60" height="32" fill="url(#vent)" />}
          <rect
            x={t.ports[0].x - 11}
            y={t.ports.length === 8 ? 15 : 6}
            width={t.ports.at(-1)!.x - t.ports[0].x + 22}
            height={t.ports.length === 8 ? 20 : 38}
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
      {!rear && k === 'tower' && (
        <>
          <text x={w / 2} y="32" textAnchor="middle" fill={ink} fontSize="16">
            Claro
          </text>
          {range(8).map((i) => (
            <g key={i}>
              <circle cx="19" cy={57 + i * 21} r="2" fill={i % 3 ? '#5bf6bc' : '#abbbc1'} />
              <text x="27" y={59 + i * 21} fontSize="6.5" fill={ink}>
                {['POWER', 'DS', 'US', 'ONLINE', 'LAN', 'WLAN', 'TEL', 'USB'][i]}
              </text>
            </g>
          ))}
          <text x="24" y={h - 16} fontSize="8" fill={ink}>
            EMTA
          </text>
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
      {!rear && ['modem', 'dvr', 'ups', 'pc'].includes(k) && (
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
        ['server', 'nas'].includes(k) &&
        range(Math.floor(w / 44)).map((i) => (
          <g key={i} transform={'translate(' + (i * 44 + 4) + ' 7)'}>
            <rect width="39" height={h - 14} fill="#16181a" stroke="#707882" />
            <rect x="4" y="6" width="31" height={h - 38} fill="url(#mesh)" />
            <Diodes x={12} y={h - 24} n={3} />
          </g>
        ))}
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
      <Body t={d} rear={rear} />
      {d.ports.map((p, i) => {
        if (p.rear !== rear) return null
        const key = 'id' in d ? endpoint(d, i) : ''
        return (
          <g key={i}>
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
