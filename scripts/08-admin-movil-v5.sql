-- IMPULSO JUVENIL v5 · Registros móviles de acceso exclusivo ADMIN.
-- Ejecución: Neon SQL Editor, sobre la misma base de la web.
-- No modifica tablas de Better Auth ni indicadores/dashboard.
BEGIN;

CREATE TABLE IF NOT EXISTS movil_usuario (
  id text PRIMARY KEY,
  nombre text NOT NULL CHECK (length(btrim(nombre)) BETWEEN 1 AND 300),
  fecha_creacion timestamptz NOT NULL,
  fecha_actualizacion timestamptz NOT NULL DEFAULT now(),
  datos jsonb NOT NULL CHECK (jsonb_typeof(datos) = 'object')
);
CREATE TABLE IF NOT EXISTS movil_perfil (
  id text PRIMARY KEY,
  nombre text NOT NULL CHECK (length(btrim(nombre)) BETWEEN 1 AND 300),
  fecha_creacion timestamptz NOT NULL,
  fecha_actualizacion timestamptz NOT NULL DEFAULT now(),
  datos jsonb NOT NULL CHECK (jsonb_typeof(datos) = 'object')
);
CREATE TABLE IF NOT EXISTS movil_oferta (
  id text PRIMARY KEY,
  nombre text NOT NULL CHECK (length(btrim(nombre)) BETWEEN 1 AND 300),
  fecha_creacion timestamptz NOT NULL,
  fecha_actualizacion timestamptz NOT NULL DEFAULT now(),
  datos jsonb NOT NULL CHECK (jsonb_typeof(datos) = 'object')
);

CREATE INDEX IF NOT EXISTS movil_usuario_orden_nombre_idx ON movil_usuario (lower(nombre), id);
CREATE INDEX IF NOT EXISTS movil_perfil_orden_nombre_idx ON movil_perfil (lower(nombre), id);
CREATE INDEX IF NOT EXISTS movil_oferta_orden_nombre_idx ON movil_oferta (lower(nombre), id);
CREATE INDEX IF NOT EXISTS movil_usuario_orden_fecha_idx ON movil_usuario (fecha_creacion DESC, id);
CREATE INDEX IF NOT EXISTS movil_perfil_orden_fecha_idx ON movil_perfil (fecha_creacion DESC, id);
CREATE INDEX IF NOT EXISTS movil_oferta_orden_fecha_idx ON movil_oferta (fecha_creacion DESC, id);

-- Barrera anti-resurrección: un registro borrado no reaparece al sincronizar.
-- No se almacenan nombres, RUT ni direcciones en esta tabla.
CREATE TABLE IF NOT EXISTS movil_eliminado (
  tipo text NOT NULL CHECK (tipo IN ('usuario', 'perfil', 'oferta')),
  id_origen text NOT NULL,
  origen text NOT NULL CHECK (origen IN ('admin', 'movil')),
  fecha_eliminacion timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tipo, id_origen)
);

-- Bitácora mínima de acciones, sin datos personales del registro.
CREATE TABLE IF NOT EXISTS movil_auditoria (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id text,
  accion text NOT NULL CHECK (accion IN ('eliminar_admin', 'eliminar_movil')),
  tipo text NOT NULL CHECK (tipo IN ('usuario', 'perfil', 'oferta')),
  id_origen text NOT NULL,
  fecha timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS movil_auditoria_fecha_idx ON movil_auditoria (fecha DESC);

COMMIT;
