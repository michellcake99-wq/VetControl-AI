// Mejoras del chat: opciones de personalización que cada usuario guarda en su cuenta.
// Las claves deben coincidir con las del backend (validators/esquemas.js y los CHECK de preferencias_chat).

/** Fondos del chat. `puntos` es el color del patrón de huellitas que se dibuja sobre el fondo. */
export const FONDOS = [
  {
    clave: 'predeterminado',
    nombre: 'Predeterminado',
    color: '#f5fafb',
    puntos: 'rgba(12, 74, 94, 0.07)',
  },
  {
    clave: 'claro',
    nombre: 'Blanco',
    color: '#ffffff',
    puntos: 'rgba(12, 74, 94, 0.05)',
  },
  {
    clave: 'menta',
    nombre: 'Menta',
    color: '#e4f4ee',
    puntos: 'rgba(29, 122, 85, 0.09)',
  },
  {
    clave: 'cielo',
    nombre: 'Cielo',
    color: '#e1effa',
    puntos: 'rgba(31, 90, 150, 0.09)',
  },
  {
    clave: 'lavanda',
    nombre: 'Lavanda',
    color: '#ece8f8',
    puntos: 'rgba(107, 75, 184, 0.09)',
  },
  {
    clave: 'arena',
    nombre: 'Arena',
    color: '#f6eddc',
    puntos: 'rgba(150, 105, 30, 0.10)',
  },
  {
    clave: 'noche',
    nombre: 'Noche',
    color: '#22343d',
    puntos: 'rgba(255, 255, 255, 0.07)',
  },
];

/** Colores de las burbujas propias (todos con texto blanco legible). */
export const COLORES_BURBUJAS = [
  { clave: 'azul', nombre: 'Azul petróleo', color: '#0c4a5e' },
  { clave: 'verde', nombre: 'Verde', color: '#1d7a55' },
  { clave: 'morado', nombre: 'Morado', color: '#6b4bb8' },
  { clave: 'naranja', nombre: 'Naranja', color: '#bf5a14' },
  { clave: 'rosa', nombre: 'Rosa', color: '#b8386f' },
  { clave: 'grafito', nombre: 'Grafito', color: '#3a4750' },
];

export const PREFERENCIAS_POR_DEFECTO = {
  fondo: 'predeterminado',
  color_burbujas: 'azul',
  agrupar_por_mascota: false,
  fondo_imagen: null, // imagen propia (data URL) o null
};

/** Variables CSS que se aplican al contenedor del chat según las preferencias del usuario. */
export function estiloPersonalizado(preferencias) {
  const fondo =
    FONDOS.find((f) => f.clave === preferencias?.fondo) ?? FONDOS[0];
  const burbuja =
    COLORES_BURBUJAS.find((c) => c.clave === preferencias?.color_burbujas) ??
    COLORES_BURBUJAS[0];
  return {
    // La imagen propia, si hay una, se dibuja sobre el color (ver .chat--con-imagen en Chat.css)
    ...(preferencias?.fondo_imagen && {
      '--chat-fondo-imagen': `url("${preferencias.fondo_imagen}")`,
    }),
    '--chat-fondo': fondo.color,
    '--chat-fondo-puntos': fondo.puntos,
    '--chat-burbuja-propia': burbuja.color,
  };
}
