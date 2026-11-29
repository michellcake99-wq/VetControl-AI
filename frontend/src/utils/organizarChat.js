// Mejoras del chat: pestañas (Todas / Sin leer / Archivadas) y agrupación por mascota.

export const PESTANAS = [
  { clave: 'todas', nombre: 'Todas' },
  { clave: 'sin_leer', nombre: 'Sin leer' },
  { clave: 'archivadas', nombre: 'Archivadas' },
];

/** Las archivadas solo se ven en su pestaña; «Sin leer» muestra las que tienen mensajes por leer. */
export function filtrarPorPestana(conversaciones, pestana) {
  if (pestana === 'archivadas')
    return conversaciones.filter((c) => c.archivada);
  const activas = conversaciones.filter((c) => !c.archivada);
  return pestana === 'sin_leer'
    ? activas.filter((c) => c.no_leidos > 0)
    : activas;
}

/** Cantidad de conversaciones de cada pestaña. «Todas» no muestra número; las otras sí. */
export const contarPestanas = (conversaciones) => ({
  todas: filtrarPorPestana(conversaciones, 'todas').length,
  sin_leer: filtrarPorPestana(conversaciones, 'sin_leer').length,
  archivadas: filtrarPorPestana(conversaciones, 'archivadas').length,
});

export const SIN_MASCOTA = 'Sin mascota en particular';

/**
 * Agrupa las conversaciones por mascota conservando el orden en que vienen (fijadas y más recientes primero):
 * los grupos salen en el orden de su primera conversación y «Sin mascota en particular» siempre al final.
 */
export function agruparPorMascota(conversaciones) {
  const grupos = new Map();
  for (const c of conversaciones) {
    const clave = c.id_mascota ?? 'ninguna';
    if (!grupos.has(clave)) {
      grupos.set(clave, {
        clave,
        titulo: c.nombre_mascota ?? SIN_MASCOTA,
        conversaciones: [],
      });
    }
    grupos.get(clave).conversaciones.push(c);
  }
  const lista = [...grupos.values()];
  return [
    ...lista.filter((g) => g.clave !== 'ninguna'),
    ...lista.filter((g) => g.clave === 'ninguna'),
  ];
}
