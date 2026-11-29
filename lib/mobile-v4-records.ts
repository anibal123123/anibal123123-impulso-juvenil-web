import 'server-only'
import { pool } from '@/lib/db'

/** Consultas ADMIN exclusivamente a la base real v4; no incluyen las tablas v5 antiguas. */
export type MobileV4Kind = 'usuario' | 'perfil' | 'oferta' | 'postulacion'
export type EditableMobileV4Kind = Exclude<MobileV4Kind, 'postulacion'>
export type MobileV4Order = 'nombre-asc' | 'nombre-desc' | 'fecha-asc' | 'fecha-desc'
export interface MobileV4Summary { id: string; nombre: string; creadoEn: Date; actualizadoEn: Date }
export interface MobileV4Detail extends MobileV4Summary { datos: Record<string, unknown> }
export const MOBILE_V4_PAGE_SIZE = 25
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function isMobileV4Kind(value: string): value is MobileV4Kind {
  return value === 'usuario' || value === 'perfil' || value === 'oferta' || value === 'postulacion'
}
export function isEditableMobileV4Kind(value: string): value is EditableMobileV4Kind {
  return value === 'usuario' || value === 'perfil' || value === 'oferta'
}
export function isMobileV4Id(value: string): boolean { return uuid.test(value) }
export function mobileV4Order(value: string): MobileV4Order {
  return ['nombre-asc','nombre-desc','fecha-asc','fecha-desc'].includes(value)
    ? value as MobileV4Order : 'fecha-desc'
}

const TABLES: Record<MobileV4Kind,string> = {
  usuario: 'mobile_v4_professionals',
  perfil: 'mobile_v4_profiles',
  oferta: 'mobile_v4_jobs',
  postulacion: 'mobile_v4_applications',
}
const SELECTS: Record<MobileV4Kind,string> = {
  usuario: 'SELECT id::text AS id, nombre, created_at AS "creadoEn",updated_at AS "actualizadoEn" FROM mobile_v4_professionals',
  perfil: 'SELECT id::text AS id, nombre, created_at AS "creadoEn",updated_at AS "actualizadoEn" FROM mobile_v4_profiles',
  oferta: 'SELECT id::text AS id, titulo AS nombre, created_at AS "creadoEn",updated_at AS "actualizadoEn" FROM mobile_v4_jobs',
  postulacion: [
    'SELECT a.id::text AS id,(p.nombre || \' · \' || j.titulo) AS nombre,',
    'a.created_at AS "creadoEn",a.created_at AS "actualizadoEn"',
    'FROM mobile_v4_applications a',
    'JOIN mobile_v4_profiles p ON p.id=a.profile_id',
    'JOIN mobile_v4_jobs j ON j.id=a.job_id',
  ].join(' '),
}

export async function getMobileV4Counts(): Promise<Record<MobileV4Kind,number>> {
  const res=await pool.query<{
    usuario:number;perfil:number;oferta:number;postulacion:number
  }>([
    'SELECT (SELECT count(*)::int FROM mobile_v4_professionals) AS usuario,',
    '(SELECT count(*)::int FROM mobile_v4_profiles) AS perfil,',
    '(SELECT count(*)::int FROM mobile_v4_jobs) AS oferta,',
    '(SELECT count(*)::int FROM mobile_v4_applications) AS postulacion',
  ].join(' '))
  return res.rows[0] ?? {usuario:0,perfil:0,oferta:0,postulacion:0}
}

export async function listMobileV4Records(kind:MobileV4Kind,order:MobileV4Order,page:number) {
  const sort={
    'nombre-asc':'lower(nombre) ASC,id ASC',
    'nombre-desc':'lower(nombre) DESC,id ASC',
    'fecha-asc':'"creadoEn" ASC,id ASC',
    'fecha-desc':'"creadoEn" DESC,id ASC',
  }[order]
  const current=Math.min(100000,Math.max(1,page||1))
  const [rows,total]=await Promise.all([
    pool.query<MobileV4Summary>(
      'SELECT * FROM ('+SELECTS[kind]+') AS registros ORDER BY '+sort+' LIMIT $1 OFFSET $2',
      [MOBILE_V4_PAGE_SIZE,(current-1)*MOBILE_V4_PAGE_SIZE],
    ),
    pool.query<{total:string}>('SELECT count(*)::text AS total FROM '+TABLES[kind]),
  ])
  return {items:rows.rows,total:Number(total.rows[0]?.total||0)}
}

const DETAILS:Record<MobileV4Kind,string>={
  usuario:[
    'SELECT id::text AS id,nombre,created_at AS "creadoEn",updated_at AS "actualizadoEn",',
    "jsonb_build_object('email',email,'telefono',telefono,'profesion',profesion,",
    "'numeroRegistroProfesional',numero_registro_profesional,'institucion',institucion,",
    "'comuna',comuna,'provincia',provincia,'region',region,",
    "'terminosAceptadosEn',terms_accepted_at,'creadoEn',created_at) AS datos",
    'FROM mobile_v4_professionals',
  ].join(' '),
  perfil:[
    'SELECT p.id::text AS id,p.nombre,p.created_at AS "creadoEn",p.updated_at AS "actualizadoEn",',
    "p.data || jsonb_build_object('profesionalResponsable',u.nombre,'correoProfesional',u.email) AS datos",
    'FROM mobile_v4_profiles p JOIN mobile_v4_professionals u ON u.id=p.professional_id',
  ].join(' '),
  oferta:[
    'SELECT j.id::text AS id,j.titulo AS nombre,j.created_at AS "creadoEn",j.updated_at AS "actualizadoEn",',
    "j.data || jsonb_build_object('estado',j.estado,'publicadoPor',u.nombre) AS datos",
    'FROM mobile_v4_jobs j JOIN mobile_v4_professionals u ON u.id=j.professional_id',
  ].join(' '),
  postulacion:[
    'SELECT a.id::text AS id,(p.nombre || \' · \' || j.titulo) AS nombre,',
    'a.created_at AS "creadoEn",a.created_at AS "actualizadoEn",',
    "jsonb_build_object('personaAtendida',p.nombre,'oferta',j.titulo,",
    "'empresa',j.empresa,'comuna',p.comuna,'profesionalResponsable',u.nombre,",
    "'estado',a.estado,'fechaPostulacion',a.created_at) AS datos",
    'FROM mobile_v4_applications a',
    'JOIN mobile_v4_profiles p ON p.id=a.profile_id',
    'JOIN mobile_v4_jobs j ON j.id=a.job_id',
    'JOIN mobile_v4_professionals u ON u.id=a.professional_id',
  ].join(' '),
}

export async function getMobileV4Record(kind:MobileV4Kind,id:string):Promise<MobileV4Detail|null>{
  if(!isMobileV4Id(id))return null
  const result=await pool.query<MobileV4Detail>(
    'SELECT * FROM ('+DETAILS[kind]+') AS registro WHERE id=$1 LIMIT 1',[id],
  )
  return result.rows[0]??null
}

/**
 * Eliminar datos reales v4: FK CASCADE elimina registros dependientes.
 * Se conserva auditoría ADMIN existente (sin fichas personales).
 * No se introducen marcas de borrado v5, porque los identificadores v4 no se resincornizan.
 */
export async function deleteMobileV4Record(kind:EditableMobileV4Kind,id:string,actorId:string) {
  if(!isMobileV4Id(id))return false
  const client=await pool.connect()
  try{
    await client.query('BEGIN')
    const deleted=await client.query(
      'DELETE FROM '+TABLES[kind]+' WHERE id=$1::uuid RETURNING id',[id],
    )
    if(!deleted.rowCount){await client.query('ROLLBACK');return false}
    await client.query(
      "INSERT INTO movil_auditoria(actor_id,accion,tipo,id_origen) VALUES($1,'eliminar_admin',$2,$3)",
      [actorId,kind,id],
    )
    await client.query('COMMIT')
    return true
  }catch(error){
    await client.query('ROLLBACK').catch(()=>{})
    throw error
  }finally{client.release()}
}
