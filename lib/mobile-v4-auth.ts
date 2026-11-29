import 'server-only'
import { createHash, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { pool } from '@/lib/db'
import { emailIsConfigured, sendAccountEmail } from '@/lib/email'

const scrypt = promisify(scryptCb)
const hash = (v:string) => createHash('sha256').update(v).digest('hex')
export class MobileError extends Error { constructor(public status:number,message:string){super(message)} }
export type MobileUser={id:string;email:string;nombre:string;telefono:string;profesion:string;numeroRegistroProfesional:string;institucion:string;comuna:string;provincia:string;region:string}
export function input(v:unknown):Record<string,unknown>{
 if(!v||typeof v!=='object'||Array.isArray(v))throw new MobileError(400,'Datos inválidos.')
 return v as Record<string,unknown>
}
export function str(v:Record<string,unknown>,key:string,max=200):string{
 const x=v[key]??''
 if(typeof x!=='string'||x.length>max)throw new MobileError(400,'Campo inválido: '+key)
 return x.trim()
}
export function required(v:Record<string,unknown>,key:string,max=200):string{
 const s=str(v,key,max);if(!s)throw new MobileError(400,'Completa el campo: '+key);return s
}
export function validPassword(p:unknown){
 if(typeof p!=='string'||p.length<10||p.length>128||!/[a-z]/.test(p)||!/[A-Z]/.test(p)||!/[0-9]/.test(p))
  throw new MobileError(400,'Contraseña: mínimo 10 caracteres, mayúscula, minúscula y número.')
 return p
}
const mail=(v:string)=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
async function encodePassword(p:string){
 const salt=randomBytes(24).toString('hex')
 return salt+':'+(await scrypt(p,Buffer.from(salt,'hex'),64) as Buffer).toString('hex')
}
async function verifyPassword(p:string,encoded:string){
 const a=encoded.split(':')
 if(a.length!==2||!/^[a-f0-9]{48}$/.test(a[0])||!/^[a-f0-9]{128}$/.test(a[1]))return false
 return timingSafeEqual(Buffer.from(a[1],'hex'),await scrypt(p,Buffer.from(a[0],'hex'),64) as Buffer)
}
const user=(x:any):MobileUser=>({
 id:String(x.id),email:String(x.email),nombre:String(x.nombre),telefono:String(x.telefono||''),
 profesion:String(x.profesion),numeroRegistroProfesional:String(x.numero_registro_profesional||''),
 institucion:String(x.institucion||''),comuna:String(x.comuna||''),provincia:String(x.provincia||''),region:String(x.region||''),
})
async function newSession(id:string){
 const token=randomBytes(32).toString('base64url')
 const expiresAt=new Date(Date.now()+14*86400000).toISOString()
 await pool.query('INSERT INTO mobile_v4_sessions(token_hash,professional_id,expires_at) VALUES($1,$2,$3)',[hash(token),id,expiresAt])
 return {token,expiresAt}
}
export async function register(body:Record<string,unknown>){
 const email=required(body,'email',254).toLowerCase()
 if(!mail(email))throw new MobileError(400,'Correo inválido.')
 if(body.aceptaTerminos!==true)throw new MobileError(400,'Debes aceptar los términos.')
 const p=validPassword(body.password)
 const nombre=required(body,'nombre',100)
 if(nombre.length<2)throw new MobileError(400,'Ingresa tu nombre completo.')
 const vals=[email,await encodePassword(p),nombre,str(body,'telefono',40),
  required(body,'profesion',100),str(body,'numeroRegistroProfesional',100),str(body,'institucion',160),
  required(body,'comuna',120),required(body,'provincia',120),required(body,'region',120)]
 const client=await pool.connect()
 try{
  await client.query('BEGIN')
  const row=await client.query('INSERT INTO mobile_v4_professionals(email,password_hash,nombre,telefono,profesion,numero_registro_profesional,institucion,comuna,provincia,region,terms_version) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *',[...vals,'mobile-v4-demo-2026-11'])
  const id=String(row.rows[0].id)
  const token=randomBytes(32).toString('base64url')
  const expiresAt=new Date(Date.now()+14*86400000).toISOString()
  await client.query('INSERT INTO mobile_v4_sessions(token_hash,professional_id,expires_at) VALUES($1,$2,$3)',[hash(token),id,expiresAt])
  await client.query('COMMIT')
  return {user:user(row.rows[0]),token,expiresAt}
 }catch(e){
  await client.query('ROLLBACK').catch(()=>{})
  if((e as {code?:string}).code==='23505')throw new MobileError(409,'Este correo ya está registrado.')
  throw e
 }finally{client.release()}
}
async function failure(email:string){
 const digest=hash(email)
 await pool.query("INSERT INTO mobile_v4_login_guard(email_digest,failure_count) VALUES($1,1) ON CONFLICT(email_digest) DO UPDATE SET failure_count=CASE WHEN mobile_v4_login_guard.window_start<now()-interval '15 minutes' THEN 1 ELSE mobile_v4_login_guard.failure_count+1 END,window_start=CASE WHEN mobile_v4_login_guard.window_start<now()-interval '15 minutes' THEN now() ELSE mobile_v4_login_guard.window_start END,locked_until=CASE WHEN mobile_v4_login_guard.window_start>=now()-interval '15 minutes' AND mobile_v4_login_guard.failure_count>=5 THEN now()+interval '15 minutes' ELSE NULL END",[digest])
}
export async function login(body:Record<string,unknown>){
 const email=str(body,'email',254).toLowerCase()
 const password=typeof body.password==='string'?body.password:''
 if(!mail(email)||!password||password.length>128)throw new MobileError(401,'Correo o contraseña incorrectos.')
 const guard=await pool.query('SELECT locked_until FROM mobile_v4_login_guard WHERE email_digest=$1',[hash(email)])
 if(guard.rows[0]?.locked_until&&new Date(guard.rows[0].locked_until).getTime()>Date.now())throw new MobileError(429,'Demasiados intentos; inténtalo más tarde.')
 const res=await pool.query('SELECT * FROM mobile_v4_professionals WHERE email=$1 AND disabled_at IS NULL',[email])
 const valid=!!res.rowCount&&await verifyPassword(password,res.rows[0].password_hash)
 if(!valid){await failure(email);throw new MobileError(401,'Correo o contraseña incorrectos.')}
 await pool.query('DELETE FROM mobile_v4_login_guard WHERE email_digest=$1',[hash(email)])
 return {user:user(res.rows[0]),...await newSession(String(res.rows[0].id))}
}
export async function session(request:Request){
 const raw=request.headers.get('authorization')||''
 if(!raw.startsWith('Bearer ')||!/^[a-zA-Z0-9_-]{40,64}$/.test(raw.slice(7)))throw new MobileError(401,'Inicia sesión.')
 const sessionHash=hash(raw.slice(7))
 const res=await pool.query('SELECT p.* FROM mobile_v4_sessions s JOIN mobile_v4_professionals p ON p.id=s.professional_id WHERE s.token_hash=$1 AND s.expires_at>now() AND s.revoked_at IS NULL AND p.disabled_at IS NULL',[sessionHash])
 if(!res.rowCount)throw new MobileError(401,'Sesión vencida. Inicia sesión nuevamente.')
 return {...user(res.rows[0]),sessionHash}
}
export async function logout(sessionHash:string){
 await pool.query('UPDATE mobile_v4_sessions SET revoked_at=now() WHERE token_hash=$1',[sessionHash])
}
export async function updateUser(uid:string,body:Record<string,unknown>){
 const vals=[required(body,'nombre',100),required(body,'profesion',100),str(body,'telefono',40),
 str(body,'numeroRegistroProfesional',100),str(body,'institucion',160),
 required(body,'comuna',120),required(body,'provincia',120),required(body,'region',120)]
 const res=await pool.query('UPDATE mobile_v4_professionals SET nombre=$2,profesion=$3,telefono=$4,numero_registro_profesional=$5,institucion=$6,comuna=$7,provincia=$8,region=$9,updated_at=now() WHERE id=$1 RETURNING *',[uid,...vals])
 return user(res.rows[0])
}
export async function changePassword(uid:string,currentHash:string,body:Record<string,unknown>){
 const current=required(body,'currentPassword',128)
 const newPassword=validPassword(body.newPassword)
 const row=await pool.query('SELECT password_hash FROM mobile_v4_professionals WHERE id=$1',[uid])
 if(!row.rowCount||!await verifyPassword(current,row.rows[0].password_hash))throw new MobileError(401,'Contraseña actual incorrecta.')
 const client=await pool.connect()
 try{
  await client.query('BEGIN')
  await client.query('UPDATE mobile_v4_professionals SET password_hash=$2,updated_at=now() WHERE id=$1',[uid,await encodePassword(newPassword)])
  await client.query('UPDATE mobile_v4_sessions SET revoked_at=now() WHERE professional_id=$1 AND token_hash<>$2',[uid,currentHash])
  await client.query('COMMIT')
 }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e}finally{client.release()}
}
export async function requestReset(body:Record<string,unknown>){
 const email=str(body,'email',254).toLowerCase()
 if(!mail(email))throw new MobileError(400,'Correo inválido.')
 if(!emailIsConfigured)throw new MobileError(503,'Recuperación por correo no configurada. Faltan RESEND_API_KEY y EMAIL_FROM.')
 const r=await pool.query('SELECT id FROM mobile_v4_professionals WHERE email=$1 AND disabled_at IS NULL',[email])
 if(!r.rowCount)return
 const id=String(r.rows[0].id)
 const previous=await pool.query('SELECT created_at FROM mobile_v4_resets WHERE professional_id=$1',[id])
 if(previous.rowCount&&Date.now()-new Date(previous.rows[0].created_at).getTime()<60000)return
 const code=String(randomInt(0,1000000)).padStart(6,'0')
 await pool.query("INSERT INTO mobile_v4_resets(professional_id,code_hash,expires_at) VALUES($1,$2,now()+interval '10 minutes') ON CONFLICT(professional_id) DO UPDATE SET code_hash=excluded.code_hash,created_at=now(),expires_at=excluded.expires_at,attempts=0",[id,hash(id+':'+code)])
 await sendAccountEmail(email,'Código de recuperación - Impulso Juvenil','Código móvil: '+code+'. Válido por 10 minutos. No lo compartas.')
}
export async function finishReset(body:Record<string,unknown>){
 const email=str(body,'email',254).toLowerCase(),code=str(body,'code',10)
 const newPassword=validPassword(body.newPassword)
 if(!/^\d{6}$/.test(code))throw new MobileError(400,'Código inválido.')
 const client=await pool.connect()
 try{
  await client.query('BEGIN')
  const r=await client.query('SELECT p.id,r.code_hash,r.expires_at,r.attempts FROM mobile_v4_professionals p JOIN mobile_v4_resets r ON r.professional_id=p.id WHERE p.email=$1 FOR UPDATE OF r',[email])
  const x=r.rows[0]
  if(!x||x.attempts>=5||new Date(x.expires_at).getTime()<Date.now()){await client.query('ROLLBACK');throw new MobileError(400,'Código incorrecto o vencido.')}
  if(!timingSafeEqual(Buffer.from(x.code_hash,'hex'),Buffer.from(hash(String(x.id)+':'+code),'hex'))){
   await client.query('UPDATE mobile_v4_resets SET attempts=attempts+1 WHERE professional_id=$1',[x.id])
   await client.query('COMMIT');throw new MobileError(400,'Código incorrecto o vencido.')
  }
  await client.query('UPDATE mobile_v4_professionals SET password_hash=$2,updated_at=now() WHERE id=$1',[x.id,await encodePassword(newPassword)])
  await client.query('DELETE FROM mobile_v4_sessions WHERE professional_id=$1',[x.id])
  await client.query('DELETE FROM mobile_v4_resets WHERE professional_id=$1',[x.id])
  await client.query('COMMIT')
 }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e}finally{client.release()}
}
export async function deleteUser(uid:string,password:string){
 const r=await pool.query('SELECT password_hash FROM mobile_v4_professionals WHERE id=$1',[uid])
 if(!r.rowCount||!await verifyPassword(password,r.rows[0].password_hash))throw new MobileError(401,'Contraseña incorrecta.')
 await pool.query('DELETE FROM mobile_v4_professionals WHERE id=$1',[uid])
}
