import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Menu, Moon, Sun } from 'lucide-react';
import { usuario } from '../data/mockData.js';
import { api } from '../services/api.js';
import { obtenerSesion } from '../utils/sesion.js';
import { useCuenta } from '../utils/useCuenta.js';
import { ContenidoAvatar } from './Avatar.jsx';
import { usePreferencias } from '../utils/preferencias.js';
import { prepararSonido, sonarNotificacion } from '../utils/sonido.js';

// Ep5-Hu1: número de notificaciones sin leer. Se renueva cada 15 segundos, al volver a la
// pestaña y cuando la página de notificaciones marca alguna como leída.
export const EVENTO_NOTIFICACIONES = 'vetcontrol:notificaciones';
// Aviso interno: llegó una notificación nueva (la página de notificaciones lo usa para
// actualizar su lista sin que haya que recargar).
export const EVENTO_NOTIFICACION_NUEVA = 'vetcontrol:notificacion-nueva';
const CADA_MS = 15 * 1000;

function useNoLeidas() {
  const [noLeidas, setNoLeidas] = useState(0);
  useEffect(() => {
    if (!obtenerSesion()?.token) return undefined;
    let activo = true;
    // null = todavía no se sabe cuántas había (la primera carga no hace sonar nada)
    let anterior = null;
    const cargar = () =>
      api
        .get('/notificaciones/no-leidas')
        .then((r) => {
          if (!activo) return;
          setNoLeidas(r.no_leidas);
          // Suena solo cuando llega una notificación nueva (no al marcarlas como leídas)
          if (anterior !== null && r.no_leidas > anterior) {
            sonarNotificacion();
            window.dispatchEvent(new Event(EVENTO_NOTIFICACION_NUEVA));
          }
          anterior = r.no_leidas;
        })
        .catch(() => {});
    cargar();
    const reloj = setInterval(cargar, CADA_MS);
    // Al volver a la pestaña se revisa de inmediato (en segundo plano el navegador frena los relojes)
    const alVolver = () => {
      if (document.visibilityState === 'visible') cargar();
    };
    const quitarSonido = prepararSonido();
    window.addEventListener(EVENTO_NOTIFICACIONES, cargar);
    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener('focus', alVolver);
    return () => {
      activo = false;
      clearInterval(reloj);
      quitarSonido();
      window.removeEventListener(EVENTO_NOTIFICACIONES, cargar);
      document.removeEventListener('visibilitychange', alVolver);
      window.removeEventListener('focus', alVolver);
    };
  }, []);
  return noLeidas;
}

export default function Topbar({ onAbrirMenu, menuAbierto }) {
  // Datos del usuario que inició sesión (si no hay sesión, se usan los de ejemplo)
  const cuenta = useCuenta() ?? usuario;
  const noLeidas = useNoLeidas();
  const { temaActual, cambiar } = usePreferencias();
  const oscuro = temaActual === 'oscuro';
  return (
    <header className="topbar">
      <button
        type="button"
        className="topbar__menu"
        onClick={onAbrirMenu}
        aria-label="Abrir menú"
        aria-expanded={menuAbierto}
        aria-controls="menu-principal"
      >
        <Menu size={22} />
      </button>
      <div className="topbar__acciones">
        <button
          type="button"
          className="topbar__boton"
          onClick={() => cambiar({ tema: oscuro ? 'claro' : 'oscuro' })}
          aria-label={oscuro ? 'Activar el modo claro' : 'Activar el modo oscuro'}
          title={oscuro ? 'Modo claro' : 'Modo oscuro'}
        >
          {oscuro ? (
            <Sun size={18} strokeWidth={1.8} />
          ) : (
            <Moon size={18} strokeWidth={1.8} />
          )}
        </button>
        <Link
          to="/notificaciones"
          className="topbar__boton"
          aria-label={
            noLeidas > 0
              ? `Notificaciones (${noLeidas} sin leer)`
              : 'Notificaciones'
          }
        >
          <Bell size={18} strokeWidth={1.8} />
          {noLeidas > 0 && (
            <span className="topbar__contador" aria-hidden="true">
              {noLeidas > 9 ? '9+' : noLeidas}
            </span>
          )}
        </Link>
        <Link
          to="/perfil"
          className="avatar"
          aria-label={`Perfil de ${cuenta.nombre}`}
        >
          <ContenidoAvatar
            foto={cuenta.foto}
            nombre={cuenta.nombre}
            apellido={cuenta.apellido}
          />
        </Link>
      </div>
    </header>
  );
}