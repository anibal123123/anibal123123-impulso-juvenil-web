# Impulso Juvenil · v5 (paquete de integración)

## Qué incluye

Se preparó un **overlay** para colocar encima del código actual de la rama `main` del repositorio. **No es un repositorio completo** ni despliega cambios por sí solo.

- Menú `/admin` con tres opciones: dashboard existente, administrador de accesos existente y registros móviles nuevos.
- Ruta `/inicio`: redirige ADMIN a `/admin`; las cuentas municipales/provinciales/regionales siguen a `/panel`.
- Módulo `/admin/registros-moviles` con categorías usuarios, perfiles y ofertas, paginación y orden alfabético/fecha de creación.
- Ficha con los campos recibidos; los datos personales nunca se muestran a cuentas territoriales.
- Botón de borrado individual con confirmación, borrado físico de la fila en Neon y marca que evita que una sincronización posterior la restaure.
- Endpoint `POST /api/integracion/movil` para recibir eventos **firmados desde el servidor de la app móvil**, nunca directamente desde un cliente Flutter/FlutterFlow.
- Migración `scripts/08-admin-movil-v5.sql` que crea las tablas independientes de las cuentas web y de las estadísticas agregadas.

## Instalación, sin tocar la v4 en producción

1. En GitHub Desktop, realiza primero una copia o una rama de respaldo de la versión actual. Crea una rama nueva de trabajo, por ejemplo `desarrollo-v5-admin-movil`. Para las pruebas, usa una rama/base de Neon separada de los datos de producción.
2. Descomprime el ZIP y **copia el contenido de la carpeta** `impulso_juvenil_v5_overlay/` a la raíz de tu repositorio local. Acepta agregar los archivos nuevos. No borres ni reemplaces archivos ajenos a este paquete.
3. Abre una terminal en la raíz del repositorio y ejecuta:

   ```bash
   node scripts/aplicar-login-v5.mjs
   ```

   Este script cambia exactamente una línea de `components/login-screen.tsx`, del destino `/panel` a `/inicio` tras iniciar sesión. Si la línea ya cambió o no coincide, no edita nada.
4. En **Neon → SQL Editor**, ejecuta el contenido completo de `scripts/08-admin-movil-v5.sql` en la misma base que usa `DATABASE_URL`. No ejecutes `initialize-db.sql` otra vez por esta actualización.
5. En **Vercel → Variables de entorno**, verifica que `ADMIN_USER_ID` corresponda al **ID real** del administrador web. Configura una variable de servidor `MOBILE_SYNC_SECRET` con una cadena aleatoria de al menos 32 caracteres (puedes generar una con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`). **No** agregues ese secreto al cliente móvil ni con un prefijo `NEXT_PUBLIC_`.
6. Asegúrate de que el **backend de la app móvil** tenga el mismo secreto en su entorno seguro y envíe eventos firmados a `https://TU-DOMINIO/api/integracion/movil`. Este paquete no modifica la aplicación móvil ni crea su servidor de sincronización.
7. En local, prueba con `pnpm build` antes del merge. Luego crea un commit desde GitHub Desktop, sube la rama y prueba el despliegue **Preview** de Vercel. Haz merge a `main` solo después de verificar los permisos.

**Importante:** los datos nuevos permanecen vacíos hasta que el servidor móvil comience a sincronizarlos. Los 10.000 beneficiarios ficticios de la v4 no se convierten automáticamente en registros individuales.

## Contrato de sincronización (backend → web)

Enviar un evento individual a `POST /api/integracion/movil` con encabezados:

- `Content-Type: application/json`
- `X-IJ-Timestamp: <timestamp Unix en segundos>`
- `X-IJ-Signature: <hexadecimal de HMAC-SHA256>`

La firma se calcula con `MOBILE_SYNC_SECRET` sobre la concatenación exacta del timestamp, un punto y **el cuerpo JSON enviado sin modificar**:

```js
const signature = createHmac('sha256', process.env.MOBILE_SYNC_SECRET)
  .update(`${timestamp}.${rawJson}`)
  .digest('hex')
```

Ejemplo exclusivamente ficticio:

```json
{
  "tipo": "usuario",
  "operacion": "guardar",
  "id": "ejemplo_usuario_001",
  "nombre": "Profesional de prueba",
  "creadoEn": "2026-11-27T14:30:00-03:00",
  "datos": {
    "nombre": "Profesional de prueba",
    "rut": "RUT-FICTICIO",
    "direccion": "Dirección de prueba",
    "comuna": "Concepción",
    "profesion": "Asistente social",
    "institucion": "Institución de prueba"
  }
}
```

Para una persona acompañada usar `"tipo": "perfil"`; para un empleo `"tipo": "oferta"` y en `"nombre"` su **título**. Los campos dentro de `datos` son flexibles y se guardan como JSONB, salvo contraseñas, tokens y otras credenciales, que causan rechazo del evento.

Para eliminar desde el backend móvil (si el titular borra sus datos allá), enviar:

```json
{ "tipo": "perfil", "operacion": "eliminar", "id": "ejemplo_perfil_001" }
```

El backend requiere identificadores estables y **opacos** (idealmente UUID, nunca RUT), firma válida con reloj sincronizado (máximo cinco minutos de diferencia) y un máximo de 1 MB por evento. Los archivos binarios, fotografías y documentos requieren almacenamiento privado independiente; no se reciben como adjuntos en este endpoint.

## Tablas nuevas

- `movil_usuario`: personas profesionales usuarias de la app.
- `movil_perfil`: personas acompañadas, separadas de las cuentas web.
- `movil_oferta`: empleos publicados.
- `movil_eliminado`: identificadores mínimos bloqueados para evitar que vuelvan a insertarse.
- `movil_auditoria`: registro mínimo del borrado sin RUT, dirección ni contenido de fichas.

Las tablas principales almacenan `id`, `nombre`, `fecha_creacion`, `fecha_actualizacion` y `datos JSONB`. Por tanto, nombre, RUT, dirección y demás atributos móviles autorizados quedan dentro de `datos` sin tener que alterar SQL cada vez que la app agregue un campo.

Consultas de verificación en Neon:

```sql
SELECT count(*) FROM movil_usuario;
SELECT count(*) FROM movil_perfil;
SELECT count(*) FROM movil_oferta;
SELECT id, nombre, fecha_creacion FROM movil_perfil ORDER BY fecha_creacion DESC LIMIT 20;
SELECT accion, tipo, fecha FROM movil_auditoria ORDER BY fecha DESC LIMIT 20;
```

## Matriz de pruebas

1. ADMIN inicia sesión → menú de tres opciones.
2. Cuenta municipal aprobada inicia sesión → dashboard habitual, sin enlace al módulo móvil.
3. Cuenta provincial/regional → dashboard con permisos previos, sin datos personales nuevos.
4. ADMIN abre administrador de accesos → aprobaciones y asignaciones de la v4 siguen operativas.
5. ADMIN abre registros móviles vacíos → listas con cero elementos, sin error.
6. El backend móvil envía evento firmado ficticio → registro aparece en la pestaña correspondiente.
7. Probar orden por nombre A-Z/Z-A y fecha antiguo/reciente.
8. ADMIN abre detalle → observa únicamente los campos JSON autorizados.
9. ADMIN elimina → desaparece y queda registro de auditoría sin PII; reenvío posterior del mismo ID responde 409.
10. Invitado y cuenta municipal intentan abrir páginas/API ADMIN → acceso denegado.
11. Evento sin firma o con contraseña → rechazado.
12. Panel, detector y exportación antiguos → funcionan sin cambios.

## Límites y decisiones necesarias antes de usar datos reales

- **Este paquete no despliega cambios ni aplica SQL en Neon.** El desarrollador debe completar la instalación y pruebas.
- **Borrado ADMIN local:** elimina el registro de las tablas activas de la base web e impide su reimportación. Las copias de respaldo siguen su propia política de retención; los borrados completos y solicitudes de titulares requieren un procedimiento definido. **No borra automáticamente la fuente en el backend móvil o en el teléfono**. Para ello se necesita una API de eliminación en la app/backend y reglas de propagación bidireccional.
- Si se borra un `movil_usuario`, **no se borran automáticamente** sus perfiles asociados: los ID son independientes. Debe definirse una política de eliminación y trazabilidad entre fuentes.
- **Dashboard v4 intacto:** el endpoint nuevo almacena registros completos, pero **no recalcula automáticamente las estadísticas de `estadistica_municipal`**. El backend móvil debe seguir suministrando los indicadores mínimos por su flujo autorizado o incorporar una etapa agregadora separada antes de usar datos reales.
- Las tablas y páginas contienen potencialmente RUT, domicilios y datos sensibles. Deben aplicarse medidas de seguridad, legitimación del tratamiento, avisos de privacidad, control de acceso, retención y derechos de las personas antes de transferir información real. No basta con excluir contraseñas. Evitar datos innecesarios incluso para ADMIN.
- No enviar a herramientas de análisis del navegador el contenido de los registros personales. La lista solo contiene identificadores opacos, nombre/título y fechas; el detalle exige sesión ADMIN.
- Los scripts y componentes están revisados sintácticamente, **no probados en un despliegue real con Neon/Vercel ni con la app móvil**.
