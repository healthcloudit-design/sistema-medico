import { Building2 } from 'lucide-react'

interface OrgOption { id: string; name: string }

interface Props {
  value: string
  onChange: (orgId: string) => void
  organizations: OrgOption[]
  /** Si true, agrega la opción "Todos los centros" (value ''). */
  includeAll?: boolean
  allLabel?: string
  className?: string
}

/**
 * Selector de Centro (organización) reutilizable en las vistas de admin.
 * Se oculta solo si hay un único centro (admin de un solo centro no necesita elegir).
 */
export function CenterFilter({
  value,
  onChange,
  organizations,
  includeAll = false,
  allLabel = 'Todos los centros',
  className = '',
}: Props) {
  if (organizations.length <= 1) return null

  return (
    <div className={className}>
      <label className="text-sm font-medium text-gray-700 mb-1.5 flex items-center gap-1.5">
        <Building2 className="w-3.5 h-3.5 text-gray-400" /> Centro
      </label>
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
      >
        {includeAll && <option value="">{allLabel}</option>}
        {organizations.map(o => (
          <option key={o.id} value={o.id}>{o.name}</option>
        ))}
      </select>
    </div>
  )
}
