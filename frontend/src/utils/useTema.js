import { useLayoutEffect } from 'react';
import { usePreferencias } from './preferencias.js';

/**
 * Aplica el tema elegido (claro u oscuro) a toda la página mientras el componente esté en
 * pantalla. Al salir (por ejemplo, cerrar sesión) se quita, y la página pública vuelve a ser clara.
 */
export function useTema() {
  const { temaActual } = usePreferencias();
  useLayoutEffect(() => {
    const raiz = document.documentElement;
    if (temaActual === 'oscuro') raiz.dataset.tema = 'oscuro';
    else delete raiz.dataset.tema;
    return () => {
      delete raiz.dataset.tema;
    };
  }, [temaActual]);
}
