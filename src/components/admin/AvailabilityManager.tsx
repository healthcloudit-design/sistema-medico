import { useEffect, useRef, useState } from 'react'
import { Plus, Trash2, CalendarX, Search, X, Building2 } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { supabase } from '../../lib/supabase'
import type { Professional, AvailabilityBlock, Organization } from '../../types'
import { Button } from '../ui/Button'
import { WeeklyScheduleEditor } from './WeeklyScheduleEditor'
import { AperturasManager } from '../shared/AperturasManager'
import { AvailabilityCalendar } from './AvailabilityCalendar'

const LAST_ORG_KEY = 'availability.lastOrgId'

function toArgTime(iso: string): string {
  const ms = new Date(iso).getTime() - 3 * 60 * 60 * 1000
  const d = new Date(ms)
  return `${d.getUTCHours().toString().padStart(2, '0')}:${d.getUTCMinutes().toString().padStart(2, '0')}`
}

export function AvailabilityManager() {
  const [orgs, setOrgs] = useState<Organization[]>([])
  const [selectedOrgId, setSelectedOrgId] = useState('')
  const [professionals, setProfessionals] = useState<Professional[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [profQuery, setProfQuery] = useState('')
  const [profListOpen, setProfListOpen] = useState(false)
  const [blocks, setBlocks] = useState<AvailabilityBlock[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [newBlock, setNewBlock] = useState({ blocked_date: '', reason: '' })
  const [blockError, setBlockError] = useState('')
  const [openingPrefillDate, setOpeningPrefillDate] = useState('')
  const [refreshSignal, setRefreshSignal] = useState(0)

  const blockRef = useRef<HTMLDivElement>(null)
  const aperturasRef = useRef<HTMLDivElement>(null)

  // ── Centros (organizaciones) ──────────────────────────────────────────────
  useEffect(() => {
    supabase
      .from('organizations')
      .select('id, name')
      .eq('active', true)
      .order('name')
      .then(({ data }) => {
        const os = (data ?? []) as Organization[]
        setOrgs(os)
        let initial = ''
        try { const saved = localStorage.getItem(LAST_ORG_KEY); if (saved && os.some(o => o.id === saved)) initial = saved } catch { /* ignore */ }
        if (!initial && os.length > 0) initial = os[0].id
        setSelectedOrgId(initial)
        setLoading(false)
      })
  }, [])

  // ── Profesionales del centro elegido ──────────────────────────────────────
  useEffect(() => {
    if (!selectedOrgId) { setProfessionals([]); return }
    try { localStorage.setItem(LAST_ORG_KEY, selectedOrgId) } catch { /* ignore */ }
    setSelectedId(''); setProfQuery(''); setProfListOpen(false)
    supabase
      .from('professionals')
      .select('*')
      .eq('organization_id', selectedOrgId)
      .eq('active', true)
      .order('full_name')
      .then(({ data }) => setProfessionals((data ?? []) as Professional[]))
  }, [selectedOrgId])

  const blockSortDate = (b: AvailabilityBlock) => b.blocked_date ?? (b.blocked_start ? b.blocked_start.slice(0, 10) : '')

  const loadBlocks = async () => {
    if (!selectedId) { setBlocks([]); return }
    const { data } = await supabase.from('availability_blocks').select('*').eq('professional_id', selectedId)
    setBlocks(((data ?? []) as AvailabilityBlock[]).sort((a, b) => blockSortDate(a).localeCompare(blockSortDate(b))))
  }

  useEffect(() => {
    setBlockError('')
    loadBlocks()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId])

  const addBlock = async () => {
    if (!newBlock.blocked_date) return
    if (!selectedId) { setBlockError('Elegi un profesional antes de bloquear una fecha.'); return }
    setSaving(true); setBlockError('')
    const { data, error } = await supabase
      .from('availability_blocks')
      .insert({
        professional_id: selectedId,
        blocked_date:    newBlock.blocked_date,
        reason:          newBlock.reason || null,
      })
      .select()
      .single()
    if (error) setBlockError('No se pudo bloquear la fecha: ' + error.message)
    if (data) {
      setBlocks(prev => [...prev, data as AvailabilityBlock].sort((a, b) => blockSortDate(a).localeCompare(blockSortDate(b))))
      setRefreshSignal(s => s + 1)
    }
    setNewBlock({ blocked_date: '', reason: '' })
    setSaving(false)
  }

  const deleteBlock = async (id: string) => {
    setBlockError('')
    const { error, count } = await supabase.from('availability_blocks').delete({ count: 'exact' }).eq('id', id)
    if (error) { setBlockError('No se pudo eliminar el bloqueo: ' + error.message); return }
    if (!count) { setBlockError('No se pudo eliminar el bloqueo (sin permisos o ya no existe). Recargá la página e intentá de nuevo.'); await loadBlocks(); return }
    setBlocks(prev => prev.filter(b => b.id !== id))
    setRefreshSignal(s => s + 1)
  }

  const selectedProfessional = professionals.find(p => p.id === selectedId)

  const filteredProfs = (() => {
    const q = profQuery.trim().toLowerCase()
    if (!q) return professionals
    return professionals.filter(p =>
      p.full_name.toLowerCase().includes(q) || (p.specialty ?? '').toLowerCase().includes(q))
  })()

  const pickProfessional = (p: Professional) => {
    setSelectedId(p.id)
    setProfQuery(`${p.full_name}${p.specialty ? ` (${p.specialty})` : ''}`)
    setProfListOpen(false)
  }

  const scrollTo = (ref: React.RefObject<HTMLDivElement>) =>
    setTimeout(() => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50)

  if (loading) return <div className="h-64 bg-gray-100 rounded-2xl animate-pulse" />

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Disponibilidad</h1>
        <p className="text-sm text-gray-500">Elegí el centro y el profesional para ver y editar sus horarios, habilitaciones y bloqueos</p>
      </div>

      {/* Selección: Centro → Profesional */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 mb-5 grid gap-4 sm:grid-cols-2">
        {orgs.length > 1 && (
          <div>
            <label className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-gray-400" /> Centro
            </label>
            <select
              value={selectedOrgId}
              onChange={e => setSelectedOrgId(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              {orgs.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </div>
        )}

        <div className={orgs.length > 1 ? '' : 'sm:col-span-2'}>
          <label className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-1.5">
            <Search className="w-3.5 h-3.5 text-gray-400" /> Profesional
          </label>
          <div className="relative">
            <input
              value={profQuery}
              onChange={e => { setProfQuery(e.target.value); setProfListOpen(true); setSelectedId('') }}
              onFocus={() => setProfListOpen(true)}
              placeholder={professionals.length ? 'Buscá por nombre o especialidad...' : 'No hay profesionales en este centro'}
              disabled={!professionals.length}
              className="w-full px-4 py-2.5 pr-9 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
            {profQuery && (
              <button
                onClick={() => { setProfQuery(''); setSelectedId(''); setProfListOpen(true) }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-gray-400 hover:text-gray-700"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            {profListOpen && professionals.length > 0 && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setProfListOpen(false)} />
                <div className="absolute z-20 mt-1 w-full max-h-64 overflow-auto bg-white rounded-xl border border-gray-200 shadow-lg">
                  {filteredProfs.length === 0 ? (
                    <div className="px-4 py-3 text-sm text-gray-400">Sin resultados</div>
                  ) : filteredProfs.map(p => (
                    <button
                      key={p.id}
                      onClick={() => pickProfessional(p)}
                      className={`w-full text-left px-4 py-2.5 text-sm hover:bg-sky-50 ${p.id === selectedId ? 'bg-sky-50 text-sky-700' : 'text-gray-700'}`}
                    >
                      {p.full_name}
                      {p.specialty && <span className="text-gray-400"> · {p.specialty}</span>}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {!selectedId && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-10 text-center">
          <Search className="w-8 h-8 text-gray-300 mx-auto mb-3" />
          <p className="text-sm text-gray-400">Elegí un profesional para ver su disponibilidad</p>
        </div>
      )}

      {selectedProfessional && (
        <>
          <div className="flex items-center gap-2 mb-5 px-4 py-2.5 rounded-xl bg-sky-50 border border-sky-100">
            <span className="text-sm text-sky-700">
              Estas editando el horario de <span className="font-semibold">{selectedProfessional.full_name}</span>
              {selectedProfessional.specialty ? ` (${selectedProfessional.specialty})` : ''}
            </span>
          </div>

          <AvailabilityCalendar
            professionalId={selectedId}
            refreshSignal={refreshSignal}
            onPickWorkingDay={d => { setNewBlock(p => ({ ...p, blocked_date: d })); scrollTo(blockRef) }}
            onPickFreeDay={d => { setOpeningPrefillDate(d); scrollTo(aperturasRef) }}
          />

          <div className="mb-5">
            <WeeklyScheduleEditor professionalId={selectedId} />
          </div>

          <div ref={blockRef} className="bg-white rounded-2xl border border-gray-100 shadow-sm">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-2">
              <CalendarX className="w-4 h-4 text-red-400" />
              <h2 className="font-semibold text-gray-900">Dias bloqueados</h2>
            </div>

            {blockError && (
              <div className="mx-5 mt-4 px-4 py-2.5 rounded-xl bg-red-50 border border-red-100 text-sm text-red-700">
                {blockError}
              </div>
            )}

            {blocks.length === 0 ? (
              <div className="p-6 text-center text-gray-400 text-sm">No hay dias bloqueados</div>
            ) : (
              <div className="divide-y divide-gray-50">
                {blocks.map(b => {
                  const dateStr = blockSortDate(b)
                  return (
                    <div key={b.id} className="px-5 py-3 flex items-center gap-3">
                      <div className="text-sm font-medium text-gray-700 w-40">
                        {dateStr ? format(parseISO(dateStr), "d 'de' MMMM", { locale: es }) : '—'}
                        {b.blocked_start && b.blocked_end && (
                          <span className="text-gray-400 font-normal"> {toArgTime(b.blocked_start)}–{toArgTime(b.blocked_end)}</span>
                        )}
                      </div>
                      <div className="flex-1 text-sm text-gray-400">{b.reason ?? 'Sin motivo'}</div>
                      <button
                        onClick={() => deleteBlock(b.id)}
                        className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
            <div className="p-5 border-t border-gray-50 flex gap-3">
              <input
                type="date"
                value={newBlock.blocked_date}
                onChange={e => setNewBlock(p => ({ ...p, blocked_date: e.target.value }))}
                className="px-3 py-2 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <input
                value={newBlock.reason}
                placeholder="Motivo (opcional)"
                onChange={e => setNewBlock(p => ({ ...p, reason: e.target.value }))}
                className="flex-1 px-3 py-2 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <Button onClick={addBlock} loading={saving} size="sm">
                <Plus className="w-4 h-4" /> Bloquear
              </Button>
            </div>
          </div>

          <div ref={aperturasRef} className="mt-5">
            <AperturasManager
              professionalId={selectedId}
              initialDate={openingPrefillDate}
              onChanged={() => setRefreshSignal(s => s + 1)}
            />
          </div>
        </>
      )}
    </div>
  )
}
