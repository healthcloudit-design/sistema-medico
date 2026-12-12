import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

// ============================================================================
// tts — Convierte texto en audio (MP3) usando Google Cloud Text-to-Speech.
// Lo usa el llamador (WaitingRoomScreen) para anunciar por voz en navegadores
// que NO tienen voz propia (ej. el navegador de la TV). Devuelve audio/mpeg.
// Secreto requerido: GOOGLE_TTS_KEY (API key de Google Cloud con TTS habilitado).
// Deploy:  supabase functions deploy tts --no-verify-jwt
// ============================================================================

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}

const KEY = Deno.env.get('GOOGLE_TTS_KEY') ?? ''

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

  try {
    const url = new URL(req.url)
    let text = url.searchParams.get('text') ?? ''
    if (!text && req.method === 'POST') {
      const b = await req.json().catch(() => ({} as any))
      text = b.text ?? ''
    }
    text = (text ?? '').toString().slice(0, 160).trim()  // tope para evitar abuso
    if (!text) return new Response(JSON.stringify({ error: 'no text' }), { status: 400, headers: { ...CORS, 'Content-Type': 'application/json' } })
    if (!KEY)  return new Response(JSON.stringify({ error: 'GOOGLE_TTS_KEY no configurado' }), { status: 500, headers: { ...CORS, 'Content-Type': 'application/json' } })

    const g = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: { text },
        voice: { languageCode: 'es-US', name: 'es-US-Neural2-A' },
        audioConfig: { audioEncoding: 'MP3', speakingRate: 0.98 },
      }),
    })
    const data = await g.json()
    if (!g.ok || !data.audioContent) {
      return new Response(JSON.stringify({ error: 'tts_failed', detail: data }), { status: 502, headers: { ...CORS, 'Content-Type': 'application/json' } })
    }

    // base64 -> bytes
    const bin = atob(data.audioContent)
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)

    return new Response(bytes, {
      headers: { ...CORS, 'Content-Type': 'audio/mpeg', 'Cache-Control': 'public, max-age=86400' },
    })
  } catch (e) {
    return new Response(JSON.stringify({ error: String((e as any)?.message ?? e) }), { status: 500, headers: { ...CORS, 'Content-Type': 'application/json' } })
  }
})
