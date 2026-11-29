
import Link from 'next/link'
import { redirect } from 'next/navigation'
import {
  BarChart3,
  Database,
  ShieldCheck,
  ArrowUpRight,
  Leaf
} from 'lucide-react'
import { getAdminSession } from '@/lib/admin'
import { SignOutButton } from '@/components/sign-out-button'

export const dynamic = 'force-dynamic'

const choices = [
  {
    href: '/panel',
    title: 'Dashboard',
    description: 'Indicadores, análisis de brechas y reportes territoriales existentes.',
    icon: BarChart3
  },
  {
    href: '/admin/solicitudes',
    title: 'Administrador de accesos',
    description: 'Autorizar cuentas y asignar permisos municipales, provinciales o regionales.',
    icon: ShieldCheck
  },
  {
    href: '/admin/registros-moviles',
    title: 'Registros de la app móvil',
    description: 'Consultar profesionales, personas atendidas, ofertas y postulaciones en Neon (móvil v4).',
    icon: Database
  }
]

export default async function AdminHome() {
  const admin = await getAdminSession()

  if (admin.status === 401) redirect('/')
  if (admin.status !== 200) redirect('/panel')

  return (
    <main className="admin-screen">
      <div
        className="admin-card"
        style={{ maxWidth: 920, margin: 'auto' }}
      >
        <p className="login-eyebrow">
          IMPULSO JUVENIL · ADMINISTRACIÓN CENTRAL
        </p>

        <h1 style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12
        }}>
          <Leaf size={27} />
          Panel del administrador
        </h1>

        <p style={{
          marginTop: 12,
          color: '#758170'
        }}>
          Bienvenido, {admin.user.name}.
          Selecciona el área que deseas gestionar.
        </p>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit,minmax(230px,1fr))',
          gap: 16,
          marginTop: 28
        }}>
          {choices.map(choice => (
            <Link
              key={choice.href}
              href={choice.href}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
                padding: 24,
                border: '1px solid #dee7da',
                borderRadius: 12,
                background: '#fbfcfa',
                textDecoration: 'none',
                color: '#283d32'
              }}
            >
              <choice.icon size={27} color="#32775b" />

              <strong style={{ fontSize: 16 }}>
                {choice.title}
              </strong>

              <span style={{
                fontSize: 12,
                lineHeight: 1.6,
                color: '#71806c',
                flex: 1
              }}>
                {choice.description}
              </span>

              <span style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 11,
                color: '#32775b'
              }}>
                Abrir sección
                <ArrowUpRight size={15} />
              </span>
            </Link>
          ))}
        </div>

        <div style={{ marginTop: 28 }}>
          <SignOutButton />
        </div>
      </div>
    </main>
  )
}
