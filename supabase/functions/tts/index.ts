import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

// ============================================================================
// tts — Convierte texto en audio (MP3) usando VoiceRSS (gratis, sin tarjeta).
// Lo usa el llamador (WaitingRoomScreen) para anunciar por voz en navegadores
// que NO tienen voz propia (ej. el navegador de la TV). Devuelve audio/mpeg.
// Secreto requerido: VOICERSS_KEY (API key de voicerss.org).
// Deploy:  supabase functions deploy tts --no-verify-jwt
// ============================================================================

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}

const KEY = Deno.env.get('VOICERSS_KEY') ?? ''

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

  try {
    const url = new URL(req.url)
    let text = url.searchParams.get('text') ?? ''
    if (!text && req.method === 'POST') {
      const b = await req.json().catch(() => ({} as any))
      text = b.text ?? ''
    }
    text = (text ?? '').toString().slice(0, 160).trim()
    if (!text) return new Response(JSON.stringify({ error: 'no text' }), { status: 400, headers: { ...CORS, 'Content-Type': 'application/json' } })
    if (!KEY)  return new Response(JSON.stringify({ error: 'VOICERSS_KEY no configurado' }), { status: 500, headers: { ...CORS, 'Content-Type': 'application/json' } })

    const api = new URL('https://api.voicerss.org/')
    api.searchParams.set('key', KEY)
    api.searchParams.set('hl', 'es-mx')
    api.searchParams.set('src', text)
    api.searchParams.set('c', 'MP3')
    api.searchParams.set('f', '44khz_16bit_mono')
    api.searchParams.set('r', '0')

    const g = await fetch(api.toString())
    const arr = new Uint8Array(await g.arrayBuffer())

    const head = new TextDecoder().decode(arr.slice(0, 5))
    if (!g.ok || head === 'ERROR') {
      const detail = new TextDecoder().decode(arr).slice(0, 200)
      return new Response(JSON.stringify({ error: 'voicerss_failed', detail }), { status: 502, headers: { ...CORS, 'Content-Type': 'application/json' } })
    }

    return new Response(arr, {
      headers: { ...CORS, 'Content-Type': 'audio/mpeg', 'Cache-Control': 'public, max-age=86400' },
    })
  } catch (e) {
    return new Response(JSON.stringify({ error: String((e as any)?.message ?? e) }), { status: 500, headers: { ...CORS, 'Content-Type': 'application/json' } })
  }
})
