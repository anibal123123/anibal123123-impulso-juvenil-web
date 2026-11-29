'use client'
import { useEffect, useState, type ChangeEvent } from 'react'
import { ArrowUpRight, ArrowRight, BriefcaseBusiness, CalendarDays, ChevronRight, Download, FileDown, FileSpreadsheet, FileText, GraduationCap, HeartHandshake, LayoutDashboard, MapPin, Menu, ShieldCheck, Sprout, Users, X, CircleHelp, UserRoundCheck, School, ChartNoAxesCombined, Radar } from 'lucide-react'
import { exportReport } from '@/lib/export-report'
import { PROVINCES } from '@/lib/geography'
import { ImpactCharts } from './impact-charts'
import { LaborGapDetector } from './labor-gap-detector'
import { byTerritoryMunicipal, distribution, filterMunicipal, formatCount, periodOptionsFor, summarizeMunicipal, type MunicipalMetric } from '@/lib/municipal-analytics'

const sections = [
  {label:'Resumen general',icon:LayoutDashboard},
  {label:'Beneficiarios',icon:Users},
  {label:'Empleabilidad',icon:BriefcaseBusiness},
  {label:'Detector de brechas',icon:Radar},
  {label:'Profesionales',icon:UserRoundCheck},
  {label:'Bolsa de trabajo',icon:ChartNoAxesCombined},
  {label:'Territorios',icon:MapPin},
  {label:'Reportes',icon:FileText},
]

type Props = {authenticatedUser?: string, data?:MunicipalMetric[], organismoNombre?:string, canImport?:boolean}

function Breakdown({title,subtitle,items,total}: {title:string,subtitle:string,items:{label:string,value:number}[],total:number}) {
  return <section className="panel breakdown-panel"><div className="panel-heading"><div><h2>{title}</h2><p>{subtitle}</p></div></div>
    <div className="breakdown-list">{items.length ? items.map(({label,value}) => <div key={label} className="breakdown-row"><div><span>{label}</span><strong>{formatCount(value)}</strong></div><div className="breakdown-track"><span style={{width:`${total ? 100*value/total : 0}%`}}/></div></div>) : <p className="analytics-note">Sin datos para estos filtros.</p>}</div>
  </section>
}
function InlineStat({label,value,detail}: {label:string,value:string,detail:string}) {
  return <div className="inline-stat"><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>
}

export function Dashboard({authenticatedUser,data,organismoNombre,canImport=false}:Props={}) {
  const [sourceRows,setSourceRows] = useState<MunicipalMetric[]>(data ?? [])
  const [actualizadoEn,setActualizadoEn] = useState('')
  useEffect(()=>{
    let mounted=true
    let pending=false
    const refresh=async()=>{
      if(!mounted||pending||document.visibilityState!=='visible')return
      pending=true
      try{
        const response=await fetch('/api/municipal/indicadores',{
          method:'GET',credentials:'same-origin',cache:'no-store',
        })
        if(!response.ok)return
        const result: {indicadores?:MunicipalMetric[];actualizadoEn?:string}=await response.json()
        if(mounted&&Array.isArray(result.indicadores)){
          setSourceRows(result.indicadores)
          setActualizadoEn(new Date(result.actualizadoEn||Date.now()).toLocaleTimeString('es-CL',{
            hour:'2-digit',minute:'2-digit',timeZone:'America/Santiago',
          }))
        }
      }catch{
        // Conserva la última vista autorizada si se pierde la conexión.
      }finally{pending=false}
    }
    const timer=window.setInterval(()=>{void refresh()},15000)
    const onFocus=()=>{void refresh()}
    window.addEventListener('focus',onFocus)
    return()=>{mounted=false;window.clearInterval(timer);window.removeEventListener('focus',onFocus)}
  },[])
  const territories = [...new Set(sourceRows.map(r=>r.territory))].sort((a,b)=>a.localeCompare(b,'es'))
  const [active,setActive] = useState('Resumen general')
  const [territory,setTerritory] = useState('Todos los territorios')
  const periodOptions=periodOptionsFor(sourceRows)
  const [period,setPeriod] = useState<string>('todo')
  const [menu,setMenu] = useState(false)
  const [busy,setBusy] = useState('')
  const [notice,setNotice] = useState('')
  const selectedPeriod=period==='todo'?periodOptions[0].value:period
  const rows=filterMunicipal(sourceRows,selectedPeriod,territory)
  const s=summarizeMunicipal(rows)
  const liveRows=rows.filter(r=>r.source==='movil_v4')
  const liveS=summarizeMunicipal(liveRows)
  const historicalS=summarizeMunicipal(rows.filter(r=>r.source!=='movil_v4'))
  const isDemo=rows.some(r=>r.source==='sintetico')
  const hasMixedOrigins=rows.some(r=>r.source==='sintetico')&&rows.some(r=>r.source==='importado')
  const scopes = periodOptions.find(p=>p.value===selectedPeriod)?.label ?? selectedPeriod
  const periodLabel=`${territory} · ${scopes}`
  const territoryBreakdown=byTerritoryMunicipal(rows)
  const displayedTerritories=territory==='Todos los territorios'?territories:territory.startsWith('Provincia: ')?territories.filter(t=>(PROVINCES[territory.slice(11) as keyof typeof PROVINCES] as readonly string[] | undefined)?.includes(t)): [territory]
  async function download(format:'pdf'|'xlsx') {
    setBusy(format);setNotice('')
    try {await exportReport(format, rows, `${organismoNombre ?? 'Portal territorial'} · ${periodLabel}`);setNotice('Reporte generado correctamente.')}
    catch {setNotice('No se pudo generar el reporte. Intenta nuevamente.')}
    finally {setBusy('')}
  }
  async function uploadCsv(event:ChangeEvent<HTMLInputElement>){
    const file=event.target.files?.[0];if(!file)return
    event.target.value='';setBusy('import');setNotice('')
    try{
      const form=new FormData();form.set('file',file)
      const response=await fetch('/api/municipal/import',{method:'POST',body:form})
      const result=await response.json()
      setNotice(response.ok?`${result.guardadas} indicadores importados. Actualiza la página para verlos.`:(result.error??'No se pudo importar el archivo.'))
    }catch {setNotice('Error de red al importar el archivo.')}
    finally{setBusy('')}
  }
  const changeSection=(label:string)=>{setActive(label);setMenu(false)}
  const mainMetrics=[
    {label:'Personas incorporadas',value:formatCount(s.beneficiaries),icon:Users,foot:canImport?'Muestra Biobío + registros móviles de todo Chile':'Muestra + altas móviles de tu territorio',tag:'Cobertura'},
    {label:'Contrataciones confirmadas',value:formatCount(s.hires),icon:BriefcaseBusiness,foot:'Entre quienes ingresaron sin empleo',tag:'Resultados'},
    {label:'Tasa de inserción laboral',value:`${s.insertionRate.toLocaleString('es-CL')}%`,icon:ArrowUpRight,foot:'Contrataciones / sin empleo inicial',tag:'Indicador'},
    {label:'Ofertas publicadas',value:formatCount(s.offers),icon:FileText,foot:canImport?'Muestra Biobío + nuevas ofertas de todo Chile':'Muestra + nuevas ofertas de tu territorio',tag:'Oportunidades'},
  ]
  const kpiCards=<div className="metric-grid">{mainMetrics.map(({label,value,icon:Icon,foot,tag})=><section className="metric-card" key={label}><div className="metric-label">{label}<span><Icon size={17}/></span></div><strong className="metric-value">{value}</strong><div className="metric-footer"><span>{tag}</span>{foot}</div></section>)}</div>
  const totals=<div className="inline-stat-grid"><InlineStat label="Profesionales incorporados" value={formatCount(s.professionals)} detail="Registros profesionales (sin datos personales)"/><InlineStat label="Sin empleo al ingreso" value={formatCount(s.unemployedAtEntry)} detail="Denominador para la tasa de inserción"/><InlineStat label="Postulaciones" value={formatCount(s.applications)} detail="Eventos registrados, no personas únicas"/><InlineStat label="Entrevistas" value={formatCount(s.interviews)} detail="Entrevistas registradas"/></div>
  const provincialSummary=Object.keys(PROVINCES).map(prov=>{
    const metrics=rows.filter(r=>(PROVINCES[prov as keyof typeof PROVINCES] as readonly string[]).includes(r.territory))
    return {province:prov,summary:summarizeMunicipal(metrics)}
  }).filter(x=>x.summary.beneficiaries>0)
  const provinceTable=provincialSummary.length>1?<section className="panel territory-panel"><div className="panel-heading"><div><h2>Comparación entre provincias</h2><p>Resultados agregados de las tres provincias del Biobío</p></div></div><div className="table-scroll"><table><thead><tr><th>Provincia</th><th>Beneficiarios</th><th>Inserciones</th><th>Tasa</th><th>Ofertas</th></tr></thead><tbody>{provincialSummary.map(({province,summary})=><tr key={province}><td>{province}</td><td>{formatCount(summary.beneficiaries)}</td><td>{formatCount(summary.hires)}</td><td>{summary.insertionRate}%</td><td>{formatCount(summary.offers)}</td></tr>)}</tbody></table></div></section>:null
  const territoryTable=<section className="panel territory-panel"><div className="panel-heading"><div><h2>Resultados por comuna</h2><p>Beneficiarios, inserciones y cobertura institucional</p></div><button className="text-button" onClick={()=>active==='Territorios'?download('xlsx'):changeSection('Territorios')}>{active==='Territorios'?'Exportar Excel':'Ver detalle'}<ArrowRight size={15}/></button></div><div className="table-scroll"><table><thead><tr><th>Comuna</th><th>Incorporados</th><th>Sin empleo inicial</th><th>Inserciones</th><th>Tasa</th><th>Profesionales</th><th>Ofertas</th></tr></thead><tbody>{displayedTerritories.map(t=>{const item=territoryBreakdown.find(r=>r.territory===t);return <tr key={t}><td><span className="territory-icon"><MapPin size={14}/></span>{t}</td><td>{formatCount(item?.beneficiaries??0)}</td><td>{formatCount(item?.unemployedAtEntry??0)}</td><td>{formatCount(item?.hires??0)}</td><td>{item?.insertionRate??0}%</td><td>{item?.professionals??0}</td><td>{item?.offers??0}</td></tr>})}</tbody></table></div></section>
  const profileTotal=historicalS.beneficiaries
  const offersTotal=historicalS.offers
  return <div className="app-shell"><aside className={`sidebar ${menu?'open':''}`}><a className="brand" href="/"><span className="brand-icon"><Sprout size={25}/></span><span>impulso<span className="brand-second">juvenil<span className="brand-period">.</span></span></span></a><div className="workspace"><span className="workspace-icon"><HeartHandshake size={18}/></span><div><strong>Portal territorial</strong><small>Datos que apoyan decisiones</small></div></div><p className="nav-label">INTELIGENCIA SOCIAL Y LABORAL</p><nav aria-label="Navegación principal">{sections.map(({label,icon:Icon})=><button key={label} onClick={()=>changeSection(label)} className={`nav-item ${active===label?'active':''}`} aria-current={active===label?'page':undefined}><Icon size={18}/>{label}{active===label&&<ChevronRight size={15}/>}</button>)}</nav>

{canImport && (
  <>
    <p className="nav-label">ADMINISTRACIÓN</p>

    <nav aria-label="Administración">
      <a className="nav-item" href="/admin">
        <LayoutDashboard size={18} />
        Menú principal ADMIN
      </a>

      <a className="nav-item" href="/admin/solicitudes">
        <ShieldCheck size={18} />
        Administrador de accesos
      </a>

      <a className="nav-item" href="/admin/registros-moviles">
        <Users size={18} />
        Registros de la app móvil
      </a>
    </nav>
  </>
)}

<div className="sidebar-bottom"><div className="purpose"><span className="purpose-icon"><Sprout size={20}/></span><h3>Detrás de cada dato,<br/>una nueva oportunidad.</h3><p>Información útil para programas municipales de inclusión laboral.</p><span className="purpose-line"/></div><button className="help-link" onClick={()=>setNotice('La muestra histórica del Biobío incluye 10.000 perfiles ficticios, 220 profesionales y 1.200 ofertas. Los nuevos registros de la app v4 se agregan a los contadores según mes y comuna; las distribuciones antiguas representan la muestra histórica. No se exponen fichas individuales.') }><CircleHelp size={17}/>Acerca de los datos<ArrowUpRight size={14}/></button><div className="sidebar-footer">IMPULSO JUVENIL <span>© 2026</span></div></div></aside>{menu&&<button className="mobile-backdrop" aria-label="Cerrar menú" onClick={()=>setMenu(false)}/>}
    <div className="main-shell"><header className="topbar"><div className="breadcrumb"><button className="mobile-menu" onClick={()=>setMenu(!menu)} aria-label="Abrir menú"><Menu size={20}/></button><span>{organismoNombre ?? 'Portal territorial'}</span><ChevronRight size={13}/><strong>{active}</strong></div><div className="topbar-right"><span className="demo-pill"><i/>{isDemo?'Datos de demostración':'Indicadores municipales'}</span><div className="header-divider"/><div className="avatar">{authenticatedUser?authenticatedUser.slice(0,2).toUpperCase():'IM'}</div><div className="visitor"><strong>{authenticatedUser??'Área institucional'}</strong><span>{authenticatedUser?'Sesión iniciada':'Acceso institucional'}</span></div>{authenticatedUser&&<a className="dashboard-account-link" href="/cuenta">Mi cuenta</a>}</div></header>
    <main className="dashboard"><div className="page-heading"><div><div className="eyebrow">DATOS SOCIALES QUE ORIENTAN DECISIONES PÚBLICAS</div><h1>{active}</h1><p>{canImport?'Indicadores de la muestra del Biobío y nuevos registros móviles de todo Chile.':'Análisis del acompañamiento social y las oportunidades laborales en tu ámbito territorial autorizado.'}</p></div><button className="primary-button" onClick={()=>changeSection('Reportes')}><Download size={16}/>Generar reporte</button></div>
    <div className="demo-banner"><span className="banner-icon"><ShieldCheck size={17}/></span><p>
      <strong>{isDemo?'Muestra sintética + nuevos registros móviles v4.':'Indicadores territoriales agregados.'}</strong>
      {' '}{canImport?'Los registros de la app v4 se incorporan desde cualquier región de Chile, según los filtros seleccionados.':'Las incorporaciones reales de v4 se suman únicamente desde tus comunas autorizadas, por fecha;'}
      los datos de prueba se mantienen identificados. No se muestran fichas personales.
      {hasMixedOrigins&&' Los datos importados y de muestra siguen identificados por origen.'}
    </p><span className="example-badge">{isDemo?'MUESTRA + V4':'AGREGADOS'}</span></div>
    <div className="filter-bar"><div className="filters"><label className="filter"><CalendarDays size={16}/><span className="sr-only">Periodo de ingreso o publicación</span><select value={period} onChange={e=>setPeriod(e.target.value)}><option value="todo">Todos los períodos · {periodOptions[0].label}</option>{periodOptions.slice(1).map(p=><option key={p.value} value={p.value}>{p.label}</option>)}</select></label><label className="filter"><MapPin size={16}/><span className="sr-only">Comuna</span><select value={territory} onChange={e=>setTerritory(e.target.value)}><option>Todos los territorios</option>{Object.keys(PROVINCES).filter(p=>territories.some(t=>(PROVINCES[p as keyof typeof PROVINCES] as readonly string[]).includes(t))).map(p=><option key={`prov-${p}`} value={`Provincia: ${p}`}>Provincia: {p}</option>)}{territories.map(t=><option key={t}>{t}</option>)}</select></label></div><span className="filter-note"><i/>Registros por fecha de incorporación/publicación · {actualizadoEn?`Última consulta ${actualizadoEn}`:'Actualiza automáticamente cada 15 s'}</span></div>
    {notice&&<div className="notice" role="status">{notice}<button aria-label="Cerrar aviso" onClick={()=>setNotice('')}><X size={16}/></button></div>}
    {active==='Resumen general'&&<>{kpiCards}
      <section className="panel" aria-label="Nuevos datos de la app móvil v4" style={{margin:'20px 0',padding:22}}>
        <div className="panel-heading"><div><h2>Registros recibidos desde la app móvil v4</h2>
          <p>{canImport?'Incluye todas las regiones de Chile; los filtros de comuna y periodo siguen aplicando.':'Solo las comunas de tu ámbito autorizado.'} Actualización automática cada 15 segundos.</p></div></div>
        <div className="inline-stat-grid">
          <InlineStat label="Profesionales móviles" value={formatCount(liveS.professionals)} detail="Cuentas profesionales registradas"/>
          <InlineStat label="Personas atendidas nuevas" value={formatCount(liveS.beneficiaries)} detail="Perfiles creados desde la app"/>
          <InlineStat label="Ofertas móviles" value={formatCount(liveS.offers)} detail="Ofertas publicadas desde la app"/>
          <InlineStat label="Postulaciones móviles" value={formatCount(liveS.applications)} detail="Acciones registradas, no personas únicas"/>
        </div>
      </section>
      {totals}<ImpactCharts rows={rows}/>{territoryTable}<p className="analytics-note">Las cifras reflejan cohortes incorporadas en el periodo; las contrataciones corresponden a resultados confirmados hasta el cierre de la muestra. Una oferta publicada no equivale a una contratación. {canImport?'Para ADMIN, los registros móviles v4 abarcan todo Chile y la muestra histórica sigue perteneciendo al Biobío.':'Las nuevas incorporaciones se limitan a los territorios autorizados.'} No se muestran fichas personales.</p></>}
    {active==='Beneficiarios'&&<><div className="metric-grid"><section className="metric-card"><div className="metric-label">Beneficiarios incorporados<Users size={17}/></div><strong className="metric-value">{formatCount(s.beneficiaries)}</strong></section><section className="metric-card"><div className="metric-label">Sin empleo inicial<BriefcaseBusiness size={17}/></div><strong className="metric-value">{formatCount(s.unemployedAtEntry)}</strong></section><section className="metric-card"><div className="metric-label">En formación ahora<School size={17}/></div><strong className="metric-value">{formatCount(s.inTraining)}</strong></section><section className="metric-card"><div className="metric-label">Participaron en capacitación<GraduationCap size={17}/></div><strong className="metric-value">{formatCount(s.trainingParticipants)}</strong></section></div><p className="analytics-note">Las distribuciones por edad, educación y barreras corresponden a la muestra histórica. Los registros móviles v4 están incluidos en el contador general, pero no en esos desgloses.</p><div className="detail-grid"><Breakdown title="Distribución etaria" subtitle="Rangos amplios para minimizar la identificación" items={distribution(rows,'edad','beneficiarios')} total={profileTotal}/><Breakdown title="Nivel educativo" subtitle="Nivel declarado por el profesional" items={distribution(rows,'educacion','beneficiarios')} total={profileTotal}/><Breakdown title="Barreras laborales principales" subtitle="Categorías generales, no diagnósticos clínicos" items={distribution(rows,'barrera','beneficiarios')} total={profileTotal}/><Breakdown title="Áreas de interés" subtitle="Sectores laborales preferidos por las personas atendidas" items={distribution(rows,'interes_laboral','beneficiarios')} total={profileTotal}/></div></>}
    {active==='Empleabilidad'&&<>{kpiCards}<div className="inline-stat-grid"><InlineStat label="Postulaciones" value={formatCount(s.applications)} detail="Número de acciones, no personas"/><InlineStat label="Entrevistas" value={formatCount(s.interviews)} detail="Entrevistas registradas"/><InlineStat label="Capacitación" value={formatCount(s.trainingParticipants)} detail="Beneficiarios participantes"/><InlineStat label="En búsqueda actual" value={formatCount(s.searching)} detail="Situación al cierre de la muestra"/></div><ImpactCharts rows={rows}/><p className="analytics-note">Tasa de inserción = contrataciones confirmadas de quienes ingresaron sin empleo ÷ personas sin empleo al ingreso. Los datos de seguimiento son ficticios y no demuestran causalidad.</p></>}
    {active==='Detector de brechas'&&<LaborGapDetector rows={rows.filter(r=>r.source!=='movil_v4')} scope={`${organismoNombre ?? 'Portal territorial'} · ${periodLabel}`}/>}
    {active==='Profesionales'&&<><div className="single-stats"><InlineStat label="Profesionales registrados" value={formatCount(s.professionals)} detail="Altas registradas en el periodo, no número de profesionales activos simultáneamente"/><InlineStat label="Beneficiarios incorporados" value={formatCount(s.beneficiaries)} detail="Cobertura acumulada de las cohortes seleccionadas"/></div><div className="detail-grid"><Breakdown title="Composición profesional" subtitle="Trabajo social, psicología, terapia ocupacional y otros" items={distribution(rows,'profesion','profesionales')} total={historicalS.professionals}/></div><p className="analytics-note">El total incluye profesionales registrados en la app v4. El gráfico por profesión solo representa los agregados históricos; no se publican nombres, correos ni contraseñas de las cuentas móviles.</p></>}
    {active==='Bolsa de trabajo'&&<><div className="single-stats"><InlineStat label="Ofertas publicadas" value={formatCount(s.offers)} detail="Publicaciones del periodo seleccionado"/><InlineStat label="Postulaciones registradas" value={formatCount(s.applications)} detail="Total de postulaciones asociadas a beneficiarios"/><InlineStat label="Entrevistas registradas" value={formatCount(s.interviews)} detail="Eventos confirmados en la demostración"/></div><p className="analytics-note">Los desgloses por sector y jornada corresponden a los datos históricos de muestra; las nuevas ofertas v4 se muestran en el total.</p><div className="detail-grid"><Breakdown title="Ofertas por sector" subtitle="Dónde se concentran las oportunidades" items={distribution(rows,'sector_oferta','ofertas')} total={offersTotal}/><Breakdown title="Jornadas de trabajo" subtitle="Condiciones generales de las ofertas publicadas" items={distribution(rows,'jornada','ofertas')} total={offersTotal}/><Breakdown title="Experiencia requerida" subtitle="Adecuación a perfiles con poca experiencia" items={distribution(rows,'experiencia_requerida','ofertas')} total={offersTotal}/><Breakdown title="Estado de las ofertas" subtitle="Situación al cierre de la muestra ficticia" items={distribution(rows,'estado_oferta','ofertas')} total={offersTotal}/></div></>}
    {active==='Territorios'&&<>{kpiCards}{provinceTable}{territoryTable}<p className="analytics-note">{canImport?'El ADMIN puede ver agregados móviles de todas las comunas de Chile; la comparación provincial muestra únicamente las tres provincias del Biobío porque la muestra histórica se limita a esa región.':'Los usuarios municipales, provinciales y regionales solo pueden consultar las comunas de su ámbito autorizado.'}</p></>}
    {active==='Reportes'&&<section className="reports-section"><div className="report-intro"><span className="report-symbol"><FileDown size={30}/></span><h2>Información útil para la gestión territorial.</h2><p>Genera informes basados en los filtros seleccionados.<br/>Los datos individuales no se exportan: solo se incluyen estadísticas agregadas.</p></div><div className="report-grid">{([{type:'pdf',title:'Informe territorial ejecutivo',subtitle:'Indicadores, definición de inserción y resultados por comuna.',icon:FileText},{type:'xlsx',title:'Libro de indicadores agregados',subtitle:'Hojas de resumen, profesiones, ofertas, barreras y comunas; sin fichas personales.',icon:FileSpreadsheet}] as const).map(({type,title,subtitle,icon:Icon})=><section className="panel report-card" key={type}><Icon size={28}/><span className="subtle-tag">{type.toUpperCase()}</span><h2>{title}</h2><p>{subtitle}</p><button className="primary-button" disabled={!!busy} onClick={()=>download(type)}><Download size={16}/>{busy===type?'Generando…':`Descargar ${type==='pdf'?'PDF':'Excel'}`}</button></section>)}</div>{canImport&&<section className="panel import-panel"><h2>Importar indicadores municipales</h2><p>Solo usuarios autorizados. Archivo CSV con filas agregadas, nunca perfiles individuales.</p><input type="file" accept=".csv,text/csv" onChange={uploadCsv} disabled={!!busy} aria-label="Archivo CSV de indicadores municipales"/></section>}</section>}
    <footer className="content-footer"><span><ShieldCheck size={14}/>Datos agregados. Sin información personal en reportes municipales.</span><span>Impulsando oportunidades, transformando vidas.</span></footer>
    </main></div></div>
}
