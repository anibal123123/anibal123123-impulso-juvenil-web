import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getAdminSession } from '@/lib/admin'
import { withoutCredentialData } from '@/lib/mobile-records'
import { getMobileV4Record, isMobileV4Kind, isMobileV4Id } from '@/lib/mobile-v4-records'
import { AdminMobileDeleteButton } from '@/components/admin-mobile-delete-button'

export const dynamic = 'force-dynamic'

function prettyLabel(key: string) {
  return key.replace(/_/g, ' ').replace(/([a-záéíóú])([A-Z])/g, '$1 $2')
}

export default async function MobileRecordDetail({ params }: {
  params: Promise<{ tipo: string; id: string }>
}) {
  const admin = await getAdminSession()
  if (admin.status === 401) redirect('/')
  if (admin.status !== 200) redirect('/panel')
  const { tipo, id } = await params
  if (!isMobileV4Kind(tipo) || !isMobileV4Id(id)) notFound()
  const record = await getMobileV4Record(tipo, id)
  if (!record) notFound()
  const details = withoutCredentialData(record.datos) as Record<string, unknown>
  const back = `/admin/registros-moviles?tipo=${tipo}`

  return <main className="admin-screen"><div className="admin-card" style={{ maxWidth: 920, margin: 'auto' }}>
    <p className="login-eyebrow">ADMIN · INFORMACIÓN CONFIDENCIAL · MÓVIL V4</p>
    <h1>{record.nombre}</h1>
    <p style={{ marginTop: 10, color: '#71806c' }}>Categoría: {tipo} · Creación: {new Date(record.creadoEn).toLocaleString('es-CL', { timeZone: 'America/Santiago' })}</p>
    <p style={{ marginTop: 8, color: '#71806c' }}>Identificador de origen: <code>{record.id}</code></p>
    <section aria-label="Datos del registro" style={{ marginTop: 25 }}>
      <h2 style={{ fontSize: 17, fontWeight: 600, marginBottom: 16 }}>Información registrada en Neon por la aplicación móvil v4</h2>
      <dl style={{ display: 'grid', gridTemplateColumns: 'minmax(140px,1fr) 3fr', gap: 12, fontSize: 12 }}>
        {Object.entries(details).map(([key, value]) => <div key={key} style={{ display: 'contents' }}>
          <dt style={{ fontWeight: 600, padding: 12, background: '#f7f9f6', overflowWrap: 'anywhere' }}>{prettyLabel(key)}</dt>
          <dd style={{ padding: 12, overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>
            {value === null || value === undefined ? '—' : typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value)}
          </dd>
        </div>)}
      </dl>
      {Object.keys(details).length === 0 && <p>Este registro no contiene campos adicionales.</p>}
    </section>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, marginTop: 28, alignItems: 'center' }}>
      <Link href={back}>← Volver a la lista</Link>
      {tipo !== 'postulacion' && <AdminMobileDeleteButton tipo={tipo} id={record.id} label={record.nombre} redirectAfterDelete={back} />}
    </div>
  </div></main>
}
