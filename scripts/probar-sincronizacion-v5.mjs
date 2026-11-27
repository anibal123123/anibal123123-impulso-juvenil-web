/** Prueba solo en un entorno de desarrollo. Usa datos ficticios. */
import { createHmac } from 'node:crypto'
const baseUrl = process.env.IJ_DEV_URL ?? 'http://localhost:3000'
const secret = process.env.MOBILE_SYNC_SECRET
if (!secret || secret.length < 32) throw Error('Configura MOBILE_SYNC_SECRET de al menos 32 caracteres.')
if (!/^(http:\/\/localhost|http:\/\/127\.0\.0\.1)/.test(baseUrl)) throw Error('Solo se permiten pruebas en localhost.')
const body = {
  tipo: 'oferta', operacion: 'guardar', id: 'demo_oferta_v5_001',
  nombre: 'Auxiliar de bodega (ficticio)', creadoEn: new Date().toISOString(),
  datos: { titulo: 'Auxiliar de bodega (ficticio)', comuna: 'Concepción', rubro: 'Logística', jornada: 'Completa', remuneracion: 'No indicada', origen: 'prueba' },
}
const raw = JSON.stringify(body)
const timestamp = String(Math.floor(Date.now() / 1000))
const signature = createHmac('sha256', secret).update(`${timestamp}.${raw}`).digest('hex')
const result = await fetch(`${baseUrl}/api/integracion/movil`, { method: 'POST', headers: {
  'content-type': 'application/json', 'x-ij-timestamp': timestamp, 'x-ij-signature': signature,
}, body: raw })
console.log('Resultado HTTP', result.status)
console.log(await result.json())
if (!result.ok) process.exitCode = 1
