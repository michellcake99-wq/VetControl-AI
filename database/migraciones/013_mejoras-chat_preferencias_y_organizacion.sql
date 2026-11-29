-- =====================================================================
--  VetControl AI - Migración: mejoras del chat
--
--  1) preferencias_chat: fondo del chat, color de las burbujas propias y
--     si se agrupan las conversaciones por mascota. Se guardan en la CUENTA
--     del usuario, así que lo acompañan en cualquier dispositivo.
--  2) conversaciones_usuario: lo que cada participante hace con su copia de
--     una conversación (fijarla o archivarla). Es individual: si el veterinario
--     archiva una conversación, el propietario la sigue viendo igual.
--
--  No borra datos y se puede ejecutar varias veces.
--  Supabase: SQL Editor > New query > pegar este archivo > Run.
--  (Una base nueva no lo necesita: schema.sql ya trae estas tablas.)
-- =====================================================================
BEGIN;

CREATE TABLE IF NOT EXISTS preferencias_chat (
  id_usuario           INT PRIMARY KEY REFERENCES usuarios(id_usuario) ON DELETE CASCADE,
  fondo                VARCHAR(20) NOT NULL DEFAULT 'predeterminado'
                         CHECK (fondo IN ('predeterminado', 'claro', 'menta', 'cielo', 'lavanda', 'arena', 'noche')),
  color_burbujas       VARCHAR(20) NOT NULL DEFAULT 'azul'
                         CHECK (color_burbujas IN ('azul', 'verde', 'morado', 'naranja', 'rosa', 'grafito')),
  agrupar_por_mascota  BOOLEAN NOT NULL DEFAULT FALSE,
  fecha_actualizacion  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS conversaciones_usuario (
  id_conversacion  INT NOT NULL REFERENCES conversaciones(id_conversacion) ON DELETE CASCADE,
  id_usuario       INT NOT NULL REFERENCES usuarios(id_usuario) ON DELETE CASCADE,
  fijada           BOOLEAN NOT NULL DEFAULT FALSE,
  archivada        BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (id_conversacion, id_usuario)
);
CREATE INDEX IF NOT EXISTS idx_conversaciones_usuario_usuario ON conversaciones_usuario(id_usuario);

COMMIT;
