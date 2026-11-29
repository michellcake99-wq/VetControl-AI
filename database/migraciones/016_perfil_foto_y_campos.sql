-- =====================================================================
--  VetControl AI - Migración: foto de perfil y campos nuevos del perfil
--
--  * usuarios.foto: foto de perfil de cualquier usuario (propietario, veterinario o
--    administrador), como "data URL" (el navegador la reduce antes de enviarla).
--  * veterinarios: universidad, años de experiencia y una biografía corta.
--
--  No borra datos y se puede ejecutar varias veces.
--  Supabase: SQL Editor > New query > pegar este archivo > Run.
--  (Una base nueva no la necesita: schema.sql ya incluye estos cambios.)
-- =====================================================================
BEGIN;

ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS foto TEXT;
ALTER TABLE usuarios DROP CONSTRAINT IF EXISTS usuarios_foto_check;
ALTER TABLE usuarios ADD CONSTRAINT usuarios_foto_check
  CHECK (foto IS NULL OR length(foto) <= 500000);

ALTER TABLE veterinarios ADD COLUMN IF NOT EXISTS universidad       VARCHAR(100);
ALTER TABLE veterinarios ADD COLUMN IF NOT EXISTS anios_experiencia SMALLINT;
ALTER TABLE veterinarios ADD COLUMN IF NOT EXISTS biografia         VARCHAR(400);

ALTER TABLE veterinarios DROP CONSTRAINT IF EXISTS veterinarios_anios_experiencia_check;
ALTER TABLE veterinarios ADD CONSTRAINT veterinarios_anios_experiencia_check
  CHECK (anios_experiencia IS NULL OR anios_experiencia BETWEEN 0 AND 70);

COMMIT;
