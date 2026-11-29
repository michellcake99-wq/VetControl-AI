-- =====================================================================
--  VetControl AI - Migración: imagen de fondo propia en el chat
--
--  Agrega a preferencias_chat la columna fondo_imagen: la imagen que el usuario
--  eligió como fondo de sus conversaciones (data URL JPG/PNG/WebP ya reducida por
--  el navegador, máximo ~400 KB). NULL = sin imagen (se usa el color de fondo).
--
--  No borra datos y se puede ejecutar varias veces.
--  Requiere la migración 013 (tabla preferencias_chat).
--  (Una base nueva no la necesita: schema.sql ya incluye la columna.)
-- =====================================================================
BEGIN;

ALTER TABLE preferencias_chat
  ADD COLUMN IF NOT EXISTS fondo_imagen TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'preferencias_chat_fondo_imagen_tamano'
  ) THEN
    ALTER TABLE preferencias_chat
      ADD CONSTRAINT preferencias_chat_fondo_imagen_tamano
      CHECK (fondo_imagen IS NULL OR length(fondo_imagen) <= 420000);
  END IF;
END $$;

COMMIT;
