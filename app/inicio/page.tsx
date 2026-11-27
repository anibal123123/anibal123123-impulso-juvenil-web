import { redirect } from 'next/navigation'
import { requireMemberPage } from '@/lib/session'

export const dynamic = 'force-dynamic'

/** Punto de entrada tras iniciar sesión: solo ADMIN ve el menú nuevo. */
export default async function InicioAutenticado() {
  const member = await requireMemberPage()
  redirect(member.plan === 'admin' ? '/admin' : '/panel')
}
