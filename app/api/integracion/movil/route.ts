import { createHmac, timingSafeEqual } from 'node:crypto'
import { hasCredentialData, isMobileKind, syncMobileRecord } from '@/lib/mobile-records'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const MAX_BYTES = 1024 * 1024
const MAX_AGE_SEC = 300

/**
 * Solo para servidores (backend de la app móvil). Nunca usar desde el cliente móvil.
 * Firmar SHA256 HMAC de `${timestamp}.${cuerpoJSON}` con MOBILE_SYNC_SECRET.
 */
export async function POST(request: Request) {
  const secret = process.env.MOBILE_SYNC_SECRET ?? ''
  if (secret.length < 32) return Response.json({ error: 'Integración no configurada' }, { status: 503 })
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    return Response.json({ error: 'Se requiere application/json' }, { status: 415 })
  }
  const contentLength = Number(request.headers.get('content-length') ?? '0')
  if (contentLength > MAX_BYTES) return Response.json({ error: 'Máximo 1 MB por evento' }, { status: 413 })

  const timestamp = request.headers.get('x-ij-timestamp') ?? ''
  const signature = request.headers.get('x-ij-signature') ?? ''
  const seconds = Number(timestamp)
  if (!/^\d{10}$/.test(timestamp) || !Number.isSafeInteger(seconds) || Math.abs(Math.floor(Date.now() / 1000) - seconds) > MAX_AGE_SEC) {
    return Response.json({ error: 'Fecha de firma inválida' }, { status: 401 })
  }
  if (!/^[a-f0-9]{64}$/i.test(signature)) return Response.json({ error: 'Firma no válida' }, { status: 401 })

  try {
    const raw = await request.text()
    if (Buffer.byteLength(raw, 'utf8') > MAX_BYTES) return Response.json({ error: 'Máximo 1 MB por evento' }, { status: 413 })
    const actual = Buffer.from(signature, 'hex')
    const expected = createHmac('sha256', secret).update(timestamp).update('.').update(raw).digest()
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      return Response.json({ error: 'Firma no válida' }, { status: 401 })
    }
    const body: unknown = JSON.parse(raw)
    if (!body || Array.isArray(body) || typeof body !== 'object') return Response.json({ error: 'Formato inválido' }, { status: 400 })
    const b = body as Record<string, unknown>
    if (typeof b.tipo !== 'string' || !isMobileKind(b.tipo) || !['guardar', 'eliminar'].includes(String(b.operacion)) ||
        typeof b.id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(b.id)) {
      return Response.json({ error: 'Tipo, operación o identificador inválidos' }, { status: 422 })
    }
    // Si el backend envía credenciales por error, rechazamos el evento completo.
    if (hasCredentialData(b)) return Response.json({ error: 'No se permiten contraseñas ni credenciales' }, { status: 422 })
    if (b.operacion === 'eliminar') {
      const status = await syncMobileRecord({ tipo: b.tipo, operacion: 'eliminar', id: b.id })
      return Response.json({ ok: true, status }, { headers: { 'Cache-Control': 'no-store' } })
    }
    if (typeof b.nombre !== 'string' || !b.nombre.trim() || b.nombre.length > 300 ||
        typeof b.creadoEn !== 'string' || !Number.isFinite(Date.parse(b.creadoEn)) ||
        !b.datos || typeof b.datos !== 'object' || Array.isArray(b.datos)) {
      return Response.json({ error: 'Nombre, fecha o datos inválidos' }, { status: 422 })
    }
    // Prohíbe contraseñas y credenciales en TODOS los niveles del objeto.
    const status = await syncMobileRecord({ tipo: b.tipo, operacion: 'guardar', id: b.id,
      nombre: b.nombre.trim(), creadoEn: new Date(b.creadoEn), datos: b.datos as Record<string, unknown> })
    if (status === 'bloqueado') return Response.json({ ok: false, status, error: 'Registro eliminado anteriormente' }, { status: 409 })
    return Response.json({ ok: true, status }, { status: 201, headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    // Nunca registrar cuerpos, nombres, RUT, direcciones o claves de integración.
    if (error instanceof SyntaxError) return Response.json({ error: 'JSON inválido' }, { status: 400 })
    console.error('[v5] Error de sincronización', error instanceof Error ? error.name : 'error')
    return Response.json({ error: 'No fue posible sincronizar el registro' }, { status: 500 })
  }
}
