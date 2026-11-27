/**
 * Cambio acotado del destino poslogin. Ejecutar desde la raíz del repositorio.
 * No toca el componente Dashboard ni los permisos territoriales.
 */
import { readFileSync, writeFileSync } from 'node:fs'
const path = 'components/login-screen.tsx'
const before = readFileSync(path, 'utf8')
const oldText = "router.replace('/panel'); router.refresh()"
const newText = "router.replace('/inicio'); router.refresh()"
if (before.includes(newText)) {
  console.log('Login v5 ya está aplicado.')
} else if (before.includes(oldText)) {
  writeFileSync(path, before.replace(oldText, newText), 'utf8')
  console.log('Login v5 aplicado: ADMIN → /admin, demás usuarios → /panel.')
} else {
  console.error('El login actual no tiene el texto esperado. No se realizaron cambios.')
  process.exitCode = 1
}
