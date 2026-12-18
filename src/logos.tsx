import type { Device, Template } from './model.ts'
import proxmox from './logos/proxmox.svg'
import vmware from './logos/vmware.png'
import adguard from './logos/adguard.svg'
import home from './logos/homeassistant.svg'
import docker from './logos/docker.png'
import k8s from './logos/kubernetes.png'
import pihole from './logos/pihole.png'
import truenas from './logos/truenas.png'
import portainer from './logos/portainer.svg'
import grafana from './logos/grafana.svg'
import debian from './logos/debian.png'

const logos = [
  ['Proxmox', proxmox, /\b(?:proxmox|pve)(?:\d+)?\b/i],
  ['VMware', vmware, /\b(?:vmware|esxi|vsphere|vcenter)(?:\d+)?\b/i],
  ['AdGuard', adguard, /\badguard(?:home)?\b/i],
  ['Debian', debian, /\bdebian\d*\b/i],
  ['Docker', docker, /\bdocker\b/i],
  ['Grafana', grafana, /\bgrafana\b/i],
  ['Home Assistant', home, /\b(?:home[ -]?assistant|hassio|haos)\b/i],
  ['Kubernetes', k8s, /\b(?:kubernetes|k8s)\b/i],
  ['Pi-hole', pihole, /\bpi[ -]?hole\b/i],
  ['Portainer', portainer, /\bportainer\b/i],
  ['TrueNAS', truenas, /\btruenas\b/i],
] as const
export const logoOptions: [string, string][] = [
  ['', 'Automático'],
  ...logos.map(([label]): [string, string] => [label, label]),
  ['none', 'Sem logotipo'],
]
export function logoFor(d: Template | Device) {
  const choice = 'meta' in d && d.meta.logo
  if (choice) return logos.find(([label]) => label === choice)
  if (d.kind === 'proxmox') return logos[0]
  return logos.find(([, , match]) => match.test([d.name, d.brand, d.model].join(' ').replaceAll('_', ' ')))
}
export function ToolLogo({ item, size = 24 }: { item: Template | Device; size?: number }) {
  const logo = logoFor(item)
  return logo ? (
    <img width={size} height={size} style={{ objectFit: 'contain' }} src={logo[1]} alt="" title={logo[0]} />
  ) : null
}
export function LogoField({ value, change }: { value: string; change: (key: string) => void }) {
  const logo = logos.find(([name]) => value === name)
  return (
    <label>
      Logotipo
      <div className="logoPicker">
        {logo && <img src={logo[1]} width={22} height={22} alt="" />}
        <select value={value} onChange={(e) => change(e.target.value)}>
          {logoOptions.map(([key, label]) => (
            <option value={key} key={key}>
              {label}
            </option>
          ))}
        </select>
      </div>
    </label>
  )
}
