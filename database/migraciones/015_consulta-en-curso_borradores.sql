-- =====================================================================
--  VetControl AI - Migración: consulta en curso (borradores)
--
--  consultas_borrador guarda lo que el veterinario va diligenciando MIENTRAS atiende
--  al paciente (guardado automático). No forma parte de la historia clínica hasta que
--  se finaliza la consulta: ahí se crea la consulta real y el borrador se elimina.
--  Un veterinario tiene como máximo un borrador por mascota.
--
--  No borra datos y se puede ejecutar varias veces.
--  (Una base nueva no la necesita: schema.sql ya incluye la tabla.)
-- =====================================================================
BEGIN;

CREATE TABLE IF NOT EXISTS consultas_borrador (
  id_borrador          SERIAL PRIMARY KEY,
  id_veterinario       INT NOT NULL REFERENCES veterinarios(id_veterinario) ON DELETE CASCADE,
  id_mascota           INT NOT NULL REFERENCES mascotas(id_mascota) ON DELETE CASCADE,
  id_cita              INT REFERENCES citas(id_cita) ON DELETE SET NULL,
  datos                JSONB NOT NULL CHECK (length(datos::text) <= 80000),   -- { valores, tratamientos }
  fecha_inicio         TIMESTAMPTZ NOT NULL DEFAULT now(),
  fecha_actualizacion  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (id_veterinario, id_mascota)
);

COMMIT;
