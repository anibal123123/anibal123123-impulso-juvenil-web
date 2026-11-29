import { pool } from '@/lib/db'
import { MobileError, input, required, str, login, register, session, logout, updateUser, changePassword,
  requestReset, finishReset, deleteUser } from '@/lib/mobile-v4-auth'

export const runtime='nodejs'
export const dynamic='force-dynamic'
type Context={params:Promise<{path:string[]}>}
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
const allowedMethods=['GET','POST','PATCH','DELETE']
const uuid=(v:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v)
async function body(request:Request){
 const length=Number(request.headers.get('content-length')||0)
 if(length>20000)throw new MobileError(413,'Datos demasiado grandes.')
 const raw=await request.text()
 if(raw.length>20000)throw new MobileError(413,'Datos demasiado grandes.')
 try{return input(JSON.parse(raw))}catch(e){if(e instanceof MobileError)throw e;throw new MobileError(400,'JSON incorrecto.')}
}
function profileInput(x:Record<string,unknown>){
 const keys=['nombre','rut','direccion','comuna','provincia','region','edad','sexo','educativo',
  'discapacidadCondicion','situacionLaboral','habilidades','experiencia','disponibilidad',
  'preferenciasLaborales','estadoIntervencion','vulnerabilidad']
 const out:Record<string,string|number>={}
 for(const key of keys){
  if(key==='edad'||key==='vulnerabilidad'){
   const n=Number(x[key]);if(!Number.isInteger(n)||n<(key==='edad'?0:1)||n>(key==='edad'?120:7))
    throw new MobileError(400,'Valor inválido: '+key)
   out[key]=n
  }else out[key]=str(x,key,key==='habilidades'||key==='experiencia'?1500:400)
 }
 for(const key of ['nombre','comuna','provincia','region'])if(!out[key])throw new MobileError(400,'Completa: '+key)
 return out
}
function jobInput(x:Record<string,unknown>){
 const keys=['Titulo','Empresa','Detail','rubro','comuna','provincia','region',
  'requisitosMinimos','modalidad','jornada','remuneracion','contactoEmail']
 const out:Record<string,string>={}
 for(const key of keys)out[key]=str(x,key,key==='Detail'||key==='requisitosMinimos'?2000:300)
 for(const key of ['Titulo','Empresa','Detail','rubro','comuna','provincia','region','requisitosMinimos','remuneracion']){
  if(!out[key])throw new MobileError(400,'Completa: '+key)
 }
 if(out.contactoEmail&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.contactoEmail))throw new MobileError(400,'Correo de contacto inválido.')
 if(!['','Presencial','Remota','Híbrida'].includes(out.modalidad)||!['','Completa','Parcial','Por turnos','Flexible'].includes(out.jornada))
  throw new MobileError(400,'Modalidad o jornada inválida.')
 return out
}
function profileRow(row:any){
 return {...row.data,id:String(row.id),profesionalUid:String(row.professional_id),createdAt:row.created_at,updatedAt:row.updated_at}
}
function jobRow(row:any){
 return {...row.data,id:String(row.id),estado:row.estado,publicadoPorUid:String(row.professional_id),
  fechaPublicacion:row.created_at,createdAt:row.created_at,updatedAt:row.updated_at}
}
async function handler(request:Request,ctx:Context,method:string){
 const parts=(await ctx.params).path||[]
 const path=parts.join('/')
 try{
  if(method==='GET'&&path==='health'){
   const r=await pool.query("SELECT to_regclass('public.mobile_v4_professionals') AS ready")
   return json({ok:!!r.rows[0]?.ready,service:'impulso-movil-v4',db:!!r.rows[0]?.ready},r.rows[0]?.ready?200:503)
  }
  if(method==='POST'&&path==='auth/register')return json(await register(await body(request)),201)
  if(method==='POST'&&path==='auth/login')return json(await login(await body(request)))
  if(method==='POST'&&path==='auth/request-reset'){await requestReset(await body(request));return json({ok:true})}
  if(method==='POST'&&path==='auth/reset'){await finishReset(await body(request));return json({ok:true})}

  const person=await session(request)
  const uid=person.id
  if(method==='GET'&&path==='auth/me')return json({user:person})
  if(method==='PATCH'&&path==='auth/me')return json({user:await updateUser(uid,await body(request))})
  if(method==='POST'&&path==='auth/logout'){await logout(person.sessionHash);return json({ok:true})}
  if(method==='POST'&&path==='auth/change-password'){
   await changePassword(uid,person.sessionHash,await body(request));return json({ok:true})
  }
  if(method==='POST'&&path==='auth/delete'){
   const x=await body(request)
   await deleteUser(uid,required(x,'password',128));return json({ok:true})
  }
  if(method==='GET'&&path==='profiles'){
   const res=await pool.query(
    'SELECT * FROM mobile_v4_profiles WHERE professional_id=$1 ORDER BY lower(nombre),id LIMIT 500',[uid])
   return json({items:res.rows.map(profileRow)})
  }
  if(method==='POST'&&path==='profiles'){
   const x=profileInput(await body(request))
   const res=await pool.query(
    'INSERT INTO mobile_v4_profiles(professional_id,nombre,comuna,data) VALUES($1,$2,$3,$4::jsonb) RETURNING *',
    [uid,x.nombre,x.comuna,JSON.stringify(x)])
   return json({item:profileRow(res.rows[0])},201)
  }
  if(parts[0]==='profiles'&&parts.length===2&&uuid(parts[1])){
   const id=parts[1]
   if(method==='GET'){
    const res=await pool.query('SELECT * FROM mobile_v4_profiles WHERE id=$1 AND professional_id=$2',[id,uid])
    if(!res.rowCount)throw new MobileError(404,'Perfil no encontrado.')
    return json({item:profileRow(res.rows[0])})
   }
   if(method==='PATCH'){
    const current=await pool.query('SELECT data FROM mobile_v4_profiles WHERE id=$1 AND professional_id=$2',[id,uid])
    if(!current.rowCount)throw new MobileError(404,'Perfil no encontrado.')
    const x=profileInput({...current.rows[0].data,...await body(request)})
    const res=await pool.query(
     'UPDATE mobile_v4_profiles SET nombre=$3,comuna=$4,data=$5::jsonb,updated_at=now() WHERE id=$1 AND professional_id=$2 RETURNING *',
     [id,uid,x.nombre,x.comuna,JSON.stringify(x)])
    return json({item:profileRow(res.rows[0])})
   }
   if(method==='DELETE'){
    const res=await pool.query('DELETE FROM mobile_v4_profiles WHERE id=$1 AND professional_id=$2 RETURNING id',[id,uid])
    if(!res.rowCount)throw new MobileError(404,'Perfil no encontrado.')
    return json({ok:true})
   }
  }
  if(method==='GET'&&path==='jobs'){
   const res=await pool.query("SELECT * FROM mobile_v4_jobs WHERE estado='Vigente' ORDER BY created_at DESC LIMIT 300")
   return json({items:res.rows.map(jobRow)})
  }
  if(method==='POST'&&path==='jobs'){
   const x=jobInput(await body(request))
   const res=await pool.query(
    "INSERT INTO mobile_v4_jobs(professional_id,titulo,empresa,detail,comuna,rubro,estado,data) VALUES($1,$2,$3,$4,$5,$6,'Vigente',$7::jsonb) RETURNING *",
    [uid,x.Titulo,x.Empresa,x.Detail,x.comuna,x.rubro,JSON.stringify(x)])
   return json({item:jobRow(res.rows[0])},201)
  }
  if(parts[0]==='jobs'&&parts.length===2&&uuid(parts[1])){
   const id=parts[1]
   if(method==='GET'){
    const res=await pool.query('SELECT * FROM mobile_v4_jobs WHERE id=$1',[id])
    if(!res.rowCount)throw new MobileError(404,'Oferta no encontrada.')
    return json({item:jobRow(res.rows[0])})
   }
   if(method==='PATCH'){
    const before=await pool.query('SELECT * FROM mobile_v4_jobs WHERE id=$1 AND professional_id=$2',[id,uid])
    if(!before.rowCount)throw new MobileError(404,'No puedes modificar esta oferta.')
    const update=await body(request)
    const estado=update.estado===undefined?before.rows[0].estado:update.estado
    if(!['Vigente','Cerrada'].includes(String(estado)))throw new MobileError(400,'Estado inválido.')
    const x=jobInput({...before.rows[0].data,...update})
    const res=await pool.query(
     'UPDATE mobile_v4_jobs SET titulo=$3,empresa=$4,detail=$5,comuna=$6,rubro=$7,estado=$8,data=$9::jsonb,updated_at=now() WHERE id=$1 AND professional_id=$2 RETURNING *',
     [id,uid,x.Titulo,x.Empresa,x.Detail,x.comuna,x.rubro,estado,JSON.stringify(x)])
    return json({item:jobRow(res.rows[0])})
   }
   if(method==='DELETE'){
    const res=await pool.query('DELETE FROM mobile_v4_jobs WHERE id=$1 AND professional_id=$2 RETURNING id',[id,uid])
    if(!res.rowCount)throw new MobileError(404,'No puedes eliminar esta oferta.')
    return json({ok:true})
   }
  }
  if(method==='GET'&&path==='applications'){
   const res=await pool.query(
    'SELECT a.id,a.job_id AS "empleoId",a.profile_id AS "perfilId",a.professional_id AS "profesionalUid",a.estado,a.created_at AS "fechaPostulacion",p.nombre AS "perfilNombre",j.titulo AS "empleoTitulo",j.empresa FROM mobile_v4_applications a JOIN mobile_v4_profiles p ON p.id=a.profile_id JOIN mobile_v4_jobs j ON j.id=a.job_id WHERE a.professional_id=$1 ORDER BY a.created_at DESC LIMIT 500',[uid])
   return json({items:res.rows})
  }
  if(method==='POST'&&path==='applications'){
   const x=await body(request)
   const perfilId=required(x,'perfilId',80),empleoId=required(x,'empleoId',80)
   if(!uuid(perfilId)||!uuid(empleoId))throw new MobileError(400,'Identificador inválido.')
   const result=await pool.query(
    "INSERT INTO mobile_v4_applications(professional_id,profile_id,job_id) SELECT $1,p.id,j.id FROM mobile_v4_profiles p JOIN mobile_v4_jobs j ON j.id=$3 AND j.estado='Vigente' WHERE p.id=$2 AND p.professional_id=$1 ON CONFLICT (professional_id,profile_id,job_id) DO NOTHING RETURNING id",
    [uid,perfilId,empleoId])
   if(!result.rowCount)throw new MobileError(409,'La postulación ya existe o la oferta/perfil no están disponibles.')
   return json({ok:true,id:result.rows[0].id},201)
  }
  throw new MobileError(404,'Recurso no encontrado.')
 }catch(error){
  if(error instanceof MobileError)return json({error:error.message},error.status)
  if((error as {code?:string})?.code==='42P01')return json({error:'Base de datos móvil no inicializada. Ejecuta scripts/09-mobile-v4-neon.sql en Neon.'},503)
  if((error as {code?:string})?.code==='23503')return json({error:'El perfil o empleo ya no existe.'},409)
  console.error('[mobile-v4] request failed',method,path,(error as {code?:string})?.code||'internal')
  return json({error:'Error de servidor. Comprueba la configuración de Neon y vuelve a intentar.'},500)
 }
}
export async function GET(request:Request,ctx:Context){return handler(request,ctx,'GET')}
export async function POST(request:Request,ctx:Context){return handler(request,ctx,'POST')}
export async function PATCH(request:Request,ctx:Context){return handler(request,ctx,'PATCH')}
export async function DELETE(request:Request,ctx:Context){return handler(request,ctx,'DELETE')}
