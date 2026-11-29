import { useEffect, useState } from 'react';
import { EVENTO_SESION, obtenerSesion } from './sesion.js';

/** Datos del usuario con sesión (nombre, foto…). Se actualiza solo cuando cambia su perfil. */
export function useCuenta() {
  const [cuenta, setCuenta] = useState(() => obtenerSesion()?.usuario ?? null);
  useEffect(() => {
    const alCambiar = () => setCuenta(obtenerSesion()?.usuario ?? null);
    window.addEventListener(EVENTO_SESION, alCambiar);
    return () => window.removeEventListener(EVENTO_SESION, alCambiar);
  }, []);
  return cuenta;
}
