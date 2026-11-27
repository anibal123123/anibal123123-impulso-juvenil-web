import 'server-only'
import { pool } from '@/lib/db'

export type MobileKind = 'usuario' | 'perfil' | 'oferta'
export type MobileOrder = 'nombre-asc' | 'nombre-desc' | 'fecha-asc' | 'fecha-desc'

const TABLES: Record<MobileKind, string> = {
  usuario: 'movil_usuario', perfil: 'movil_perfil', oferta: 'movil_oferta',
}

export function isMobileKind(value: string): value is MobileKind {
  return value === 'usuario' || value === 'perfil' || value === 'oferta'
}
export function validOrder(value: string): MobileOrder {
  return ['nombre-asc','nombre-desc','fecha-asc','fecha-desc'].includes(value)
    ? value as MobileOrder : 'fecha-desc'
}

export interface MobileSummary { id: string; nombre: string; creadoEn: Date; actualizadoEn: Date }
export interface MobileItem extends MobileSummary { datos: Record<string, unknown> }
export const MOBILE_PAGE_SIZE = 25

export async function listMobileRecords(kind: MobileKind, order: MobileOrder, page: number) {
  const table = TABLES[kind] // Lista cerrada: no se interpolan identificadores externos.
  const sort = {
    'nombre-asc': 'lower(nombre) ASC, id ASC',
    'nombre-desc': 'lower(nombre) DESC, id ASC',
    'fecha-asc': 'fecha_creacion ASC, id ASC',
    'fecha-desc': 'fecha_creacion DESC, id ASC',
  }[order]
  const safePage = Math.min(Math.max(1, page || 1), 100000)
  const [rows, total] = await Promise.all([
    pool.query<MobileSummary>(
      `SELECT id, nombre, fecha_creacion AS "creadoEn", fecha_actualizacion AS "actualizadoEn" FROM ${table} ORDER BY ${sort} LIMIT $1 OFFSET $2`,
      [MOBILE_PAGE_SIZE, (safePage - 1) * MOBILE_PAGE_SIZE],
    ),
    pool.query<{ total: string }>(`SELECT count(*)::text AS total FROM ${table}`),
  ])
  return { items: rows.rows, total: Number(total.rows[0]?.total ?? 0) }
}

export async function getMobileRecord(kind: MobileKind, id: string) {
  const result = await pool.query<MobileItem>(
    `SELECT id, nombre, fecha_creacion AS "creadoEn", fecha_actualizacion AS "actualizadoEn", datos FROM ${TABLES[kind]} WHERE id = $1 LIMIT 1`,
    [id],
  )
  return result.rows[0] ?? null
}

/** Borrado físico local + marca mínima para impedir reinserción por sincronización. */
export async function deleteMobileRecord(kind: MobileKind, id: string, actorId: string) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`${kind}:${id}`])
    const deleted = await client.query(`DELETE FROM ${TABLES[kind]} WHERE id = $1 RETURNING id`, [id])
    if (!deleted.rowCount) { await client.query('ROLLBACK'); return false }
    await client.query(
      `INSERT INTO movil_eliminado(tipo,id_origen,origen) VALUES($1,$2,'admin') ON CONFLICT (tipo,id_origen) DO NOTHING`,
      [kind, id],
    )
    await client.query(
      `INSERT INTO movil_auditoria(actor_id,accion,tipo,id_origen) VALUES($1,'eliminar_admin',$2,$3)`,
      [actorId, kind, id],
    )
    await client.query('COMMIT')
    return true
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    throw error
  } finally {
    client.release()
  }
}

/** Evento autenticado del BACKEND móvil: nunca se invoca desde FlutterFlow. */
export async function syncMobileRecord(event: {
  tipo: MobileKind; operacion: 'guardar' | 'eliminar'; id: string;
  nombre?: string; creadoEn?: Date; datos?: Record<string, unknown>
}) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`${event.tipo}:${event.id}`])
    if (event.operacion === 'eliminar') {
      await client.query(`DELETE FROM ${TABLES[event.tipo]} WHERE id = $1`, [event.id])
      await client.query(
        `INSERT INTO movil_eliminado(tipo,id_origen,origen) VALUES($1,$2,'movil') ON CONFLICT (tipo,id_origen) DO NOTHING`,
        [event.tipo, event.id],
      )
      await client.query(
        `INSERT INTO movil_auditoria(actor_id,accion,tipo,id_origen) VALUES(NULL,'eliminar_movil',$1,$2)`,
        [event.tipo, event.id],
      )
      await client.query('COMMIT')
      return 'eliminado' as const
    }
    const tombstone = await client.query('SELECT 1 FROM movil_eliminado WHERE tipo=$1 AND id_origen=$2', [event.tipo,event.id])
    if (tombstone.rowCount) { await client.query('COMMIT'); return 'bloqueado' as const }
    await client.query(
      `INSERT INTO ${TABLES[event.tipo]} (id,nombre,fecha_creacion,datos) VALUES ($1,$2,$3,$4::jsonb)
       ON CONFLICT(id) DO UPDATE SET nombre=excluded.nombre, datos=excluded.datos, fecha_actualizacion=now()`,
      [event.id, event.nombre!, event.creadoEn!, JSON.stringify(event.datos!)],
    )
    await client.query('COMMIT')
    return 'guardado' as const
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    throw error
  } finally {
    client.release()
  }
}

/** Claves de credenciales que jamás deben almacenarse ni exponerse. */
const SECRET_KEY = /(password|passwd|passphrase|pwd|contrase(?:n|ñ)a|claveacceso|accesstoken|refreshtoken|idtoken|sessiontoken|apitoken|apikey|privatekey|clientsecret|authsecret|^secret$|^otp$|^pin$|^authorization$)/i
const norm = (key: string) => key.replace(/[\s_\-]/g, '').toLowerCase()
export function hasCredentialData(value: unknown, depth = 0): boolean {
  if (depth > 20) return true
  if (!value || typeof value !== 'object') return false
  if (Array.isArray(value)) return value.some(item => hasCredentialData(item, depth + 1))
  return Object.entries(value).some(([key,item]) => SECRET_KEY.test(norm(key)) || hasCredentialData(item, depth + 1))
}
export function withoutCredentialData(value: unknown, depth = 0): unknown {
  if (depth > 20) return '[contenido omitido]'
  if (Array.isArray(value)) return value.map(item => withoutCredentialData(item, depth + 1))
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value).filter(([key]) => !SECRET_KEY.test(norm(key)))
    .map(([key,item]) => [key, withoutCredentialData(item, depth + 1)]))
}
