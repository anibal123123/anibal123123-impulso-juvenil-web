import { getAdminSession } from '@/lib/admin'
import { deleteMobileRecord, isMobileKind } from '@/lib/mobile-records'

export const dynamic = 'force-dynamic'

export async function DELETE(request: Request, { params }: { params: Promise<{ tipo: string; id: string }> }) {
  const admin = await getAdminSession()
  if (admin.status !== 200) return Response.json({ error: 'No autorizado' }, { status: admin.status, headers: { 'Cache-Control': 'no-store' } })

  // Protege esta acción destructiva frente a solicitudes de otros orígenes.
  const origin = request.headers.get('origin')
  if (!origin || origin !== new URL(request.url).origin) {
    return Response.json({ error: 'Origen no autorizado' }, { status: 403 })
  }
  const { tipo, id } = await params
  if (!isMobileKind(tipo) || !id || id.length > 128) return Response.json({ error: 'Identificador inválido' }, { status: 400 })
  try {
    const done = await deleteMobileRecord(tipo, id, admin.user.id)
    if (!done) return Response.json({ error: 'Registro no encontrado' }, { status: 404 })
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    console.error('[v5] Falló eliminación de registro móvil', error instanceof Error ? error.name : 'error')
    return Response.json({ error: 'No se pudo eliminar el registro' }, { status: 500 })
  }
}
