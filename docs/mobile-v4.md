# API móvil v4 (Vercel + Neon)

Esta API está totalmente separada de la autenticación institucional (Better Auth). Los profesionales móviles usan tablas mobile_v4_* y NO pasan por la aprobación municipal/provincial/regional.

## Activación
1. En Neon SQL Editor (misma DATABASE_URL que Vercel), ejecutar scripts/09-mobile-v4-neon.sql.
2. Desplegar esta rama en Vercel (o fusionar tras revisión).
3. Consultar GET /api/movil/v4/health; esperar 200 {"ok":true,"db":true}.
4. La aplicación móvil debe configurar EXPO_PUBLIC_API_URL=https://DOMINIO-VERCEL-REAL sin sufijo /api.
5. Opcional: variables RESEND_API_KEY y EMAIL_FROM en Vercel habilitan el envío de códigos de recuperación de 6 dígitos.

## Contrato HTTP
- POST auth/register: {nombre,email,password,profesion,comuna,provincia,region,telefono?,numeroRegistroProfesional?,institucion?,aceptaTerminos:true} -> {user,token,expiresAt}
- POST auth/login: {email,password} -> {user,token,expiresAt}
- POST auth/request-reset: {email}; POST auth/reset: {email,code,newPassword}
- GET auth/me, PATCH auth/me, POST auth/logout, POST auth/change-password, POST auth/delete
- GET/POST profiles, GET/PATCH/DELETE profiles/{uuid}
- GET/POST jobs, GET/PATCH/DELETE jobs/{uuid}
- GET/POST applications.

Todos los endpoints salvo health, register, login y recuperación requieren Authorization: Bearer TOKEN.
POST/PUT devuelven JSON; los cambios de datos se comprueban por propietario en SQL.
Los tokens de sesión son aleatorios de 32 bytes y en Neon solo se almacena SHA-256 del token.
Las contraseñas se derivan con scrypt y sal aleatoria independiente.
La sesión móvil caduca a los 14 días o se revoca en logout. Nunca compartir DATABASE_URL en Expo.
Los mensajes de error evitan exponer valores de SQL.

## Notas
- Los 10.000 beneficiarios ficticios institucionales y las tablas Better Auth no son tocados por este SQL.
- Al eliminar un profesional se eliminan sus registros dependientes mediante claves foráneas.
- Las cuentas antiguas de otros sistemas NO se pueden iniciar en el móvil v4.
- Las ofertas son visibles solo para profesionales móviles autenticados; el autor puede modificarlas o eliminarlas.
- Una postulación requiere un perfil propio, una oferta vigente y no puede duplicarse.
- NO se envían postulaciones automáticamente por correo a una empresa.
- Para mostrar estadísticas móviles en el dashboard institucional se requiere conectar las agregaciones a las tablas mobile_v4_*; esta etapa no modifica el dashboard.
- No introducir datos sensibles reales hasta completar revisión de privacidad, consentimiento y retención.
