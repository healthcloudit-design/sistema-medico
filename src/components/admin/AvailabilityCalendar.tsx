import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react'
import {
  format, startOfMonth, endOfMonth, startOfWeek, endOfWeek,
  eachDayOfInterval, addMonths, isSameMonth, isBefore, startOfDay, isToday,
} from 'date-fns'
import { es } from 'date-fns/locale'
import { supabase } from '../../lib/supabase'

interface Props {
  professionalId: string
  /** Al hacer click en un día que el profesional atiende o ya tiene habilitado (para bloquearlo). */
  onPickWorkingDay?: (dateStr: string) => void
  /** Al hacer click en un día libre (para habilitarlo puntualmente). */
  onPickFreeDay?: (dateStr: string) => void
  /** Cambiá este número para forzar una recarga de los datos (tras agregar/eliminar). */
  refreshSignal?: number
}

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

/**
 * Calendario mensual que muestra, de un vistazo, la disponibilidad de un profesional:
 * días que atiende (horario semanal), habilitaciones puntuales y bloqueos.
 * Click en un día libre → sugiere habilitarlo; click en un día que atiende → sugiere bloquearlo.
 */
export function AvailabilityCalendar({ professionalId, onPickWorkingDay, onPickFreeDay, refreshSignal }: Props) {
  const [cursor, setCursor] = useState(() => startOfMonth(new Date()))
  const [workDays, setWorkDays] = useState<Set<number>>(new Set())
  const [fullBlocked, setFullBlocked] = useState<Set<string>>(new Set())
  const [partialBlocked, setPartialBlocked] = useState<Set<string>>(new Set())
  const [openDates, setOpenDates] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!professionalId) return
    let cancelled = false
    setLoading(true)
    Promise.all([
      supabase.from('schedules').select('day_of_week').eq('professional_id', professionalId).eq('active', true),
      supabase.from('availability_blocks').select('blocked_date, blocked_start').eq('professional_id', professionalId),
      supabase.from('availability_openings').select('opening_date').eq('professional_id', professionalId),
    ]).then(([schedRes, blockRes, openRes]) => {
      if (cancelled) return
      setWorkDays(new Set(((schedRes.data ?? []) as { day_of_week: number }[]).map(s => s.day_of_week)))
      const full = new Set<string>()
      const partial = new Set<string>()
      for (const b of (blockRes.data ?? []) as { blocked_date: string | null; blocked_start: string | null }[]) {
        if (b.blocked_date) full.add(b.blocked_date)
        else if (b.blocked_start) partial.add(b.blocked_start.slice(0, 10))
      }
      setFullBlocked(full)
      setPartialBlocked(partial)
      setOpenDates(new Set(((openRes.data ?? []) as { opening_date: string }[]).map(o => o.opening_date)))
      setLoading(false)
    })
    return () => { cancelled = true }
  }, [professionalId, refreshSignal])

  const gridStart = startOfWeek(startOfMonth(cursor), { weekStartsOn: 1 })
  const gridEnd = endOfWeek(endOfMonth(cursor), { weekStartsOn: 1 })
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd })
  const today = startOfDay(new Date())

  const handleClick = (dateStr: string, isWorking: boolean, isOpen: boolean, isPast: boolean) => {
    if (isPast) return
    if (isWorking || isOpen) onPickWorkingDay?.(dateStr)
    else onPickFreeDay?.(dateStr)
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 mb-5">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <CalendarDays className="w-4 h-4 text-sky-600" />
          <h3 className="font-semibold text-gray-900">Vista mensual</h3>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={() => setCursor(c => addMonths(c, -1))}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-50">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-medium text-gray-700 w-32 text-center capitalize">
            {format(cursor, 'MMMM yyyy', { locale: es })}
          </span>
          <button onClick={() => setCursor(c => addMonths(c, 1))}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-50">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className={`grid grid-cols-7 gap-1 ${loading ? 'opacity-50' : ''}`}>
        {WEEKDAYS.map(d => (
          <div key={d} className="text-center text-[11px] font-medium text-gray-400 py-1">{d}</div>
        ))}
        {days.map(day => {
          const dateStr = format(day, 'yyyy-MM-dd')
          const inMonth = isSameMonth(day, cursor)
          const isPast = isBefore(day, today)
          const isOpen = openDates.has(dateStr)
          const isFull = fullBlocked.has(dateStr)
          const isPartial = partialBlocked.has(dateStr)
          const isWorking = workDays.has(day.getDay())

          let cls = 'border-gray-100 bg-white text-gray-400 hover:border-emerald-300'
          let label = ''
          if (isFull) { cls = 'border-red-200 bg-red-100 text-red-700'; label = 'Bloqueado' }
          else if (isOpen) { cls = 'border-emerald-200 bg-emerald-100 text-emerald-700'; label = 'Habilitado' }
          else if (isWorking) { cls = 'border-sky-100 bg-sky-50 text-sky-700'; label = 'Atiende' }

          const ring = isToday(day) ? 'ring-2 ring-sky-400' : (isPartial && !isFull ? 'ring-1 ring-amber-300' : '')

          return (
            <button
              key={dateStr}
              type="button"
              disabled={!inMonth || isPast}
              title={label ? `${label}${isPartial && !isFull ? ' (con bloqueo parcial)' : ''}` : 'Libre'}
              onClick={() => handleClick(dateStr, isWorking, isOpen, isPast)}
              className={[
                'relative h-11 rounded-lg border text-sm flex items-center justify-center transition-colors',
                inMonth ? cls : 'border-transparent bg-transparent text-gray-300',
                ring,
                (!inMonth || isPast) ? 'cursor-default opacity-40' : 'cursor-pointer',
              ].join(' ')}
            >
              {format(day, 'd')}
              {isPartial && !isFull && inMonth && (
                <span className="absolute bottom-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-400" />
              )}
            </button>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-4 text-[11px] text-gray-500">
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-sky-50 border border-sky-100" /> Atiende</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-emerald-100 border border-emerald-200" /> Habilitado extra</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-red-100 border border-red-200" /> Bloqueado</span>
        <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-amber-400" /> Bloqueo parcial</span>
      </div>
      <p className="text-[11px] text-gray-400 mt-2">
        Tocá un día <span className="text-gray-500">libre</span> para habilitarlo, o un día que <span className="text-gray-500">atiende</span> para bloquearlo.
      </p>
    </div>
  )
}
