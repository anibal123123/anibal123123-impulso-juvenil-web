import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Database, Users, BriefcaseBusiness, UserRound, ShieldCheck } from 'lucide-react'
import { getAdminSession } from '@/lib/admin'
import { isMobileKind, listMobileRecords, MOBILE_PAGE_SIZE, validOrder, type MobileKind } from '@/lib/mobile-records'
import { AdminMobileDeleteButton } from '@/components/admin-mobile-delete-button'

export const dynamic = 'force-dynamic'

const tabs: { kind: MobileKind; label: string; icon: typeof Users }[] = [
  { kind: 'usuario', label: 'Usuarios', icon: Users },
  { kind: 'perfil', label: 'Perfiles', icon: UserRound },
  { kind: 'oferta', label: 'Ofertas', icon: BriefcaseBusiness },
]

const formatDate = (date: Date) => new Date(date).toLocaleString('es-CL', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Santiago',
})

export default async function MobileRecordsPage({ searchParams }: {
  searchParams: Promise<{ tipo?: string; orden?: string; page?: string }>
}) {
  const admin = await getAdminSession()
  if (admin.status === 401) redirect('/')
  if (admin.status !== 200) redirect('/panel')

  const params = await searchParams
  const kind: MobileKind = isMobileKind(params.tipo ?? '') ? params.tipo as MobileKind : 'usuario'
  const order = validOrder(params.orden ?? '')
  const page = Math.min(100000, Math.max(1, Number.parseInt(params.page ?? '1', 10) || 1))
  const { items, total } = await listMobileRecords(kind, order, page)
  const pages = Math.max(1, Math.ceil(total / MOBILE_PAGE_SIZE))
  const urlFor = (next: Record<string, string | number>) => `/admin/registros-moviles?${new URLSearchParams({ tipo: kind, orden: order, page: String(page), ...Object.fromEntries(Object.entries(next).map(([k, v]) => [k, String(v)])) }).toString()}`

  return <main className="admin-screen"><div className="admin-card" style={{ maxWidth: 1150, margin: 'auto' }}>
    <div className="admin-heading">
      <div><p className="login-eyebrow">ADMIN · REGISTROS CONFIDENCIALES</p><h1><Database size={25} /> Registros de la aplicación móvil</h1><p>Solo el ADMIN puede consultar y eliminar registros completos.</p></div>
      <Link href="/admin">Volver al menú ADMIN</Link>
    </div>

    <nav aria-label="Categorías de registros" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, margin: '24px 0 18px' }}>
      {tabs.map(tab => <Link key={tab.kind} href={urlFor({ tipo: tab.kind, page: 1 })}
        aria-current={tab.kind === kind ? 'page' : undefined}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 8, border: `1px solid ${tab.kind === kind ? '#32775b' : '#dce5da'}`, borderRadius: 7, padding: '10px 15px', color: tab.kind === kind ? '#fff' : '#32775b', background: tab.kind === kind ? '#32775b' : 'white', fontWeight: 600 }}>
        <tab.icon size={16} /> {tab.label}
      </Link>)}
    </nav>

    <div className="admin-toolbar" style={{ gap: 14, display: 'flex', flexWrap: 'wrap' }}>
      <form method="get" action="/admin/registros-moviles" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input type="hidden" name="tipo" value={kind} />
        <label htmlFor="mobile-order">Ordenar por</label>
        <select id="mobile-order" name="orden" defaultValue={order} style={{ border: '1px solid #dce5da', borderRadius: 6, padding: 9 }}>
          <option value="nombre-asc">Nombre (A–Z)</option>
          <option value="nombre-desc">Nombre (Z–A)</option>
          <option value="fecha-desc">Más recientes</option>
          <option value="fecha-asc">Más antiguos</option>
        </select>
        <button className="primary-button" type="submit">Aplicar</button>
      </form>
    </div>
    <p className="admin-count"><ShieldCheck size={16} /> {total} registros · Página {Math.min(page, pages)} de {pages}. Los datos completos se muestran solo al abrir un registro.</p>
    <div className="admin-table"><table><thead><tr>
      <th>{kind === 'oferta' ? 'Título de la oferta' : 'Nombre'}</th><th>Fecha de creación</th><th>Identificador</th><th>Acciones</th>
    </tr></thead><tbody>
      {items.map(item => <tr key={item.id}>
        <td>{item.nombre}</td><td>{formatDate(item.creadoEn)}</td><td><code>{item.id}</code></td>
        <td style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <Link href={`/admin/registros-moviles/${kind}/${encodeURIComponent(item.id)}`}>Ver detalles</Link>
          <AdminMobileDeleteButton tipo={kind} id={item.id} label={item.nombre} />
        </td>
      </tr>)}
      {items.length === 0 && <tr><td colSpan={4}>No se encontraron registros para esta categoría.</td></tr>}
    </tbody></table></div>
    <div className="admin-pagination">
      {page > 1 ? <Link href={urlFor({ page: page - 1 })}>← Anterior</Link> : <span />}
      <span>{Math.min(page, pages)} / {pages}</span>
      {page < pages ? <Link href={urlFor({ page: page + 1 })}>Siguiente →</Link> : <span />}
    </div>
  </div></main>
}
