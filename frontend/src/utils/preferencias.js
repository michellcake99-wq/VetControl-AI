// Preferencias de la persona en este navegador: tema (claro, oscuro o el del sistema) y
// sonido de las notificaciones. Se guardan en localStorage; si el navegador lo bloquea,
// duran mientras no se recargue la página.
import { useCallback, useEffect, useState } from 'react';

const CLAVE = 'vetcontrol_preferencias';
export const EVENTO_PREFERENCIAS = 'vetcontrol:preferencias';
export const TEMAS = ['claro', 'oscuro', 'sistema'];
const PREDETERMINADAS = { tema: 'claro', sonido: true };

let respaldo = null;

export function leerPreferencias() {
  let guardadas = respaldo;
  try {
    const texto = localStorage.getItem(CLAVE);
    if (texto) guardadas = JSON.parse(texto);
  } catch {
    /* sin almacenamiento: se usa el respaldo en memoria */
  }
  const tema = TEMAS.includes(guardadas?.tema)
    ? guardadas.tema
    : PREDETERMINADAS.tema;
  const sonido =
    typeof guardadas?.sonido === 'boolean'
      ? guardadas.sonido
      : PREDETERMINADAS.sonido;
  return { tema, sonido };
}

export function guardarPreferencias(cambios) {
  respaldo = { ...leerPreferencias(), ...cambios };
  try {
    localStorage.setItem(CLAVE, JSON.stringify(respaldo));
  } catch {
    /* sin almacenamiento: queda solo en memoria */
  }
  window.dispatchEvent(new Event(EVENTO_PREFERENCIAS));
}

const consultaOscuro = () =>
  typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;

/** Tema que se está mostrando de verdad ("claro" u "oscuro"), resolviendo "sistema". */
export function temaEfectivo(tema) {
  if (tema === 'sistema') return consultaOscuro()?.matches ? 'oscuro' : 'claro';
  return tema;
}

/** Preferencias actuales; el componente se actualiza cuando cambian (aquí o en otra pestaña). */
export function usePreferencias() {
  const [preferencias, setPreferencias] = useState(leerPreferencias);
  // Cambia cuando el sistema pasa de claro a oscuro (solo importa con el tema "sistema")
  const [, setSistema] = useState(0);

  useEffect(() => {
    const alCambiar = () => setPreferencias(leerPreferencias());
    window.addEventListener(EVENTO_PREFERENCIAS, alCambiar);
    window.addEventListener('storage', alCambiar);
    const sistema = consultaOscuro();
    const alCambiarSistema = () => setSistema((n) => n + 1);
    sistema?.addEventListener?.('change', alCambiarSistema);
    return () => {
      window.removeEventListener(EVENTO_PREFERENCIAS, alCambiar);
      window.removeEventListener('storage', alCambiar);
      sistema?.removeEventListener?.('change', alCambiarSistema);
    };
  }, []);

  const cambiar = useCallback((cambios) => guardarPreferencias(cambios), []);
  return {
    ...preferencias,
    temaActual: temaEfectivo(preferencias.tema),
    cambiar,
  };
}
