import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Database, Users, BriefcaseBusiness, UserRound, ShieldCheck, ClipboardList } from 'lucide-react'
import { getAdminSession } from '@/lib/admin'
import {
  getMobileV4Counts, isMobileV4Kind, listMobileV4Records,
  MOBILE_V4_PAGE_SIZE, mobileV4Order, type MobileV4Kind,
} from '@/lib/mobile-v4-records'
import { AdminMobileDeleteButton } from '@/components/admin-mobile-delete-button'
import { MobileRecordsRefresh } from '@/components/mobile-records-refresh'

export const dynamic = 'force-dynamic'

const tabs: { kind: MobileV4Kind; label: string; icon: typeof Users }[] = [
  {kind:'usuario',label:'Profesionales',icon:Users},
  {kind:'perfil',label:'Personas atendidas',icon:UserRound},
  {kind:'oferta',label:'Ofertas de trabajo',icon:BriefcaseBusiness},
  {kind:'postulacion',label:'Postulaciones',icon:ClipboardList},
]
const formatDate=(date:Date)=>new Date(date).toLocaleString('es-CL',{
  dateStyle:'medium',timeStyle:'short',timeZone:'America/Santiago',
})

export default async function MobileRecordsPage({searchParams}:{
  searchParams:Promise<{tipo?:string;orden?:string;page?:string}>
}){
  const admin=await getAdminSession()
  if(admin.status===401)redirect('/')
  if(admin.status!==200)redirect('/panel')

  const params=await searchParams
  const kind:MobileV4Kind=isMobileV4Kind(params.tipo??'')?params.tipo as MobileV4Kind:'usuario'
  const order=mobileV4Order(params.orden??'')
  const page=Math.min(100000,Math.max(1,Number.parseInt(params.page??'1',10)||1))
  const [{items,total},counts]=await Promise.all([
    listMobileV4Records(kind,order,page),
    getMobileV4Counts(),
  ])
  const pages=Math.max(1,Math.ceil(total/MOBILE_V4_PAGE_SIZE))
  const urlFor=(next:Record<string,string|number>)=>
    '/admin/registros-moviles?'+new URLSearchParams({
      tipo:kind,orden:order,page:String(page),
      ...Object.fromEntries(Object.entries(next).map(([k,v])=>[k,String(v)])),
    }).toString()

  return <main className="admin-screen"><div className="admin-card" style={{maxWidth:1150,margin:'auto'}}>
    <div className="admin-heading">
      <div>
        <p className="login-eyebrow">ADMIN · DATOS MÓVILES V4</p>
        <h1><Database size={25}/>Registros de la aplicación móvil</h1>
        <p>Información de Vercel + Neon. Solo el administrador central puede consultar fichas individuales.</p>
      </div>
      <Link href="/admin">Volver al menú ADMIN</Link>
    </div>

    <section aria-label="Totales actuales de la aplicación móvil" style={{
      display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:12,margin:'23px 0',
    }}>
      {tabs.map(({kind:tabKind,label,icon:Icon})=><Link key={tabKind} href={urlFor({tipo:tabKind,page:1})}
        style={{display:'flex',gap:13,alignItems:'center',padding:16,background:'#f7faf6',
          border:'1px solid #dce5da',borderRadius:10,color:'#283d32',textDecoration:'none'}}>
        <Icon size={23} color="#32775b"/>
        <div><span style={{display:'block',fontSize:12,color:'#71806c'}}>{label}</span>
          <strong style={{fontSize:25}}>{counts[tabKind].toLocaleString('es-CL')}</strong></div>
      </Link>)}
    </section>

    <div style={{display:'flex',gap:14,flexWrap:'wrap',alignItems:'center',justifyContent:'space-between'}}>
      <p className="analytics-note">Actualización automática cada 15 segundos. Los registros no se duplican en las tablas antiguas.</p>
      <MobileRecordsRefresh/>
    </div>
    <nav aria-label="Categorías de registros" style={{display:'flex',flexWrap:'wrap',gap:10,margin:'20px 0 18px'}}>
      {tabs.map(tab=><Link key={tab.kind} href={urlFor({tipo:tab.kind,page:1})}
        aria-current={tab.kind===kind?'page':undefined}
        style={{display:'inline-flex',alignItems:'center',gap:8,
          border:'1px solid '+(tab.kind===kind?'#32775b':'#dce5da'),borderRadius:7,padding:'10px 15px',
          color:tab.kind===kind?'#fff':'#32775b',background:tab.kind===kind?'#32775b':'white',fontWeight:600}}>
        <tab.icon size={16}/>{tab.label}
      </Link>)}
    </nav>
    <div className="admin-toolbar" style={{gap:14,display:'flex',flexWrap:'wrap'}}>
      <form method="get" action="/admin/registros-moviles" style={{display:'flex',gap:8,alignItems:'center'}}>
        <input type="hidden" name="tipo" value={kind}/>
        <label htmlFor="mobile-order">Ordenar por</label>
        <select id="mobile-order" name="orden" defaultValue={order} style={{border:'1px solid #dce5da',borderRadius:6,padding:9}}>
          <option value="nombre-asc">Nombre (A–Z)</option>
          <option value="nombre-desc">Nombre (Z–A)</option>
          <option value="fecha-desc">Más recientes</option>
          <option value="fecha-asc">Más antiguos</option>
        </select>
        <button className="primary-button" type="submit">Aplicar</button>
      </form>
    </div>
    <p className="admin-count"><ShieldCheck size={16}/> {total} registros · Página {Math.min(page,pages)} de {pages}.</p>
    {kind==='usuario'&&<p className="analytics-note">
      Advertencia: eliminar un profesional también elimina sus perfiles, ofertas y postulaciones asociadas.
    </p>}
    <div className="admin-table"><table><thead><tr>
      <th>{kind==='oferta'?'Título':kind==='postulacion'?'Persona y oferta':'Nombre'}</th>
      <th>Fecha de creación</th><th>Identificador</th><th>Acciones</th>
    </tr></thead><tbody>
      {items.map(item=><tr key={item.id}>
        <td>{item.nombre}</td><td>{formatDate(item.creadoEn)}</td><td><code>{item.id}</code></td>
        <td style={{display:'flex',gap:12,alignItems:'center'}}>
          <Link href={'/admin/registros-moviles/'+kind+'/'+encodeURIComponent(item.id)}>Ver detalles</Link>
          {kind!=='postulacion'&&<AdminMobileDeleteButton tipo={kind} id={item.id} label={item.nombre}/>}
        </td>
      </tr>)}
      {items.length===0&&<tr><td colSpan={4}>No hay registros de este tipo en la versión móvil v4.</td></tr>}
    </tbody></table></div>
    <div className="admin-pagination">
      {page>1?<Link href={urlFor({page:page-1})}>← Anterior</Link>:<span/>}
      <span>{Math.min(page,pages)} / {pages}</span>
      {page<pages?<Link href={urlFor({page:page+1})}>Siguiente →</Link>:<span/>}
    </div>
  </div></main>
}
