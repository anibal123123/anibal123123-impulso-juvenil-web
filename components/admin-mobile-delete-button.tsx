'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import type { EditableMobileV4Kind } from '@/lib/mobile-v4-records'

export function AdminMobileDeleteButton({ tipo, id, label, redirectAfterDelete }: {
  tipo: EditableMobileV4Kind; id: string; label: string; redirectAfterDelete?: string
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function onDelete() {
    if (busy) return
    if (!window.confirm(`¿Eliminar definitivamente "${label}" de Neon? ${tipo === 'usuario' ? 'Se eliminarán también sus personas atendidas, ofertas y postulaciones.' : 'Las postulaciones asociadas también se eliminarán.'} Esta acción no se puede deshacer.`)) return
    setBusy(true); setError('')
    try {
      const response = await fetch(`/api/admin/registros-moviles/${tipo}/${encodeURIComponent(id)}`, {
        method: 'DELETE', credentials: 'same-origin', cache: 'no-store',
      })
      if (!response.ok) throw new Error('No se pudo eliminar el registro. Verifica tu sesión o inténtalo nuevamente.')
      if (redirectAfterDelete) router.replace(redirectAfterDelete)
      router.refresh()
    } catch (e) { setError(e instanceof Error ? e.message : 'Error al eliminar el registro.') }
    finally { setBusy(false) }
  }
  return <span style={{ display: 'inline-flex', flexDirection: 'column', gap: 4 }}>
    <button type="button" onClick={onDelete} disabled={busy}
      style={{ border: '1px solid #d9b8b7', borderRadius: 6, padding: '8px 11px', background: 'white', color: '#a23e3e', fontSize: 11 }}>
      {busy ? 'Eliminando…' : 'Eliminar'}
    </button>
    {error && <small role="alert" style={{ color: '#a23e3e', maxWidth: 220 }}>{error}</small>}
  </span>
}
