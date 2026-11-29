# Integración de datos: app móvil v4 → portal institucional

## Arquitectura (no hay sincronizador externo)

Ambos clientes usan la MISMA base Neon a través de la aplicación Next.js publicada en Vercel.

- La app Expo registra profesionales, personas atendidas, ofertas y postulaciones por la API autenticada `/api/movil/v4/*`.
- El ADMIN de la web consulta las tablas operativas `mobile_v4_*` mediante Server Components autenticados.
- El dashboard consulta únicamente agregados por **comuna + mes + métrica**, calculados en SQL; nunca envía nombres, RUT, diagnósticos o correos al navegador.
- El ADMIN ve todos los registros móviles de Chile. Los usuarios municipales, provinciales y regionales siguen recibiendo exclusivamente los agregados de sus comunas autorizadas.
- Los permisos institucionales de la web no cambian: municipal ve su comuna, provincial sus comunas, regional toda la Región del Biobío. Solo ADMIN puede consultar el agregado móvil nacional. La validación ocurre en el servidor antes de enviar las filas.
- Las cuentas de acceso del móvil no pueden iniciar sesión en el portal institucional.
- No se modifican ni duplican registros en `movil_usuario`, `movil_perfil`, `movil_oferta` ni `estadistica_municipal`: siguen disponibles para compatibilidad y datos de muestra.

## Indicadores en la web

Se suman únicamente las métricas de incorporación/registro de v4:
- Profesional registrado: +1 en **profesionales** (territorio de su cuenta, fecha de registro).
- Crear persona atendida: +1 en **beneficiarios** (comuna del perfil, fecha de creación).
- Crear oferta: +1 en **ofertas** (comuna de la oferta, fecha de publicación).
- Crear postulación: +1 en **postulaciones** (comuna de la persona atendida, fecha de postulación).

Se reflejan automáticamente al consultar el dashboard (actualización de la vista cada **15 segundos** mientras la pestaña está visible) y al abrir la lista del ADMIN. Para refrescar manualmente, actualiza el navegador o usa **Actualizar registros** en el panel ADMIN.

Las cifras sintéticas anteriores (10.000 beneficiarios, 220 profesionales y 1.200 ofertas distribuidas por el año 2026) se conservan y no se sobrescriben. Con **ADMIN, Todos los territorios y Todos los períodos**, el contador de personas incorporadas suma los 10.000 registros sintéticos del Biobío más los perfiles móviles de **todo Chile**. Un perfil nuevo de Caldera, Arica, Santiago o Chiguayante aumenta el mismo contador en +1, siempre que la creación haya sido exitosa. El **registro de un profesional** incrementa el contador de profesionales, NO el de beneficiarios.

Los gráficos por edad, barreras laborales, profesión y sector de trabajo siguen reflejando las distribuciones de la muestra estadística. Los registros móviles v4 se incluyen **solo en las cifras generales**, evitando publicar categorías potencialmente sensibles o grupos pequeños de nuevas personas.

## Territorios

El **ADMIN** ve los agregados móviles de **todas las regiones de Chile** en el dashboard `/panel`. La muestra sintética existente sigue correspondiendo exclusivamente a las **33 comunas de la Región del Biobío**. Los filtros de comuna y período siguen operativos; la vista inicial «Todos los territorios / Todos los períodos» muestra el total combinado. Las comparaciones provinciales históricas siguen referidas a las tres provincias del Biobío.

Los usuarios municipales, provinciales y regionales mantienen el alcance definido por sus cuentas, actualmente las 33 comunas del Biobío. El servidor no envía a estos usuarios datos móviles de otras regiones. La app móvil v4 incluye validaciones encadenadas de región, provincia y comuna (16 regiones, 56 provincias, 346 comunas).

## Gestión ADMIN

Ruta: `/admin/registros-moviles`. Requiere `getAdminSession` con ADMIN_USER_ID.
Pestañas: profesionales, personas atendidas, ofertas de trabajo y postulaciones; ordenación, paginación, detalle y actualización cada 15 segundos.

El panel nunca consulta ni expone `password_hash`, sesiones ni tokens móviles. El detalle de perfiles puede contener información confidencial y está estrictamente restringido al ADMIN.

Eliminar un profesional, persona atendida u oferta desde el ADMIN elimina el registro v4 en Neon, registra la acción en `movil_auditoria` y aplica las cascadas de la base de datos. Las postulaciones son de consulta: no hay botón de borrado en esta versión de la web.
La API HMAC heredada `/api/integracion/movil` se conserva por compatibilidad, pero **NO** es utilizada por la app móvil v4 y no afecta al listado ADMIN v4.

## Pruebas recomendadas tras desplegar

1. Login de ADMIN: abrir `/admin/registros-moviles` y comprobar que aparecen profesionales móviles existentes; deben estar ausentes `password_hash` y tokens.
2. Como ADMIN, seleccionar **Todos los territorios** y **Todos los períodos**. Crear desde el teléfono una persona atendida en **Caldera (Atacama)** u otra comuna fuera del Biobío: en la siguiente actualización de 15 segundos debe aumentar +1 en **Personas incorporadas** y en **Personas atendidas nuevas (app v4)**.
3. Crear otra persona atendida en una comuna del Biobío; comprobar que se suma en ADMIN y en los usuarios cuyo ámbito territorial incluye esa comuna.
4. Abrir el dashboard municipal de otra comuna: los perfiles externos a su ámbito NO deben contarse allí.
5. Crear una oferta y una postulación; comprobar los respectivos contadores v4.
6. Un profesional móvil nuevo debe sumar **profesionales**, no **beneficiarios**.
7. Actualizar/modificar un perfil no debe duplicarlo. Eliminarlo debe reducir el total, y eliminar también sus postulaciones relacionadas.
8. Comprobar que un usuario web no aprobado recibe rechazo; un usuario municipal aprobado solo obtiene agregados de su territorio; sin sesión no hay acceso a registros ADMIN.
9. Comprobar filtros de mes y provincia, exportación de reportes agregados y que se mantienen los 10.000 registros sintéticos de la muestra.

## Activación

No requiere migración SQL nueva ni variables de entorno nuevas: utiliza la configuración `DATABASE_URL` ya compartida en Vercel y las tablas `mobile_v4_*` previamente creadas. Los archivos modificados pertenecen **solo al repositorio web**. Fusionar esta PR en `main` después de que pase los checks y revisar el despliegue de producción. No es necesario actualizar la app Expo.
