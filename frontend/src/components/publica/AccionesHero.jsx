import { Link } from 'react-router-dom';
import {
  CalendarPlus,
  ClipboardList,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import { obtenerSesion } from '../../utils/sesion.js';

/**
 * Botones principales de la página pública. Llevan directo a lo que más se usa de la plataforma:
 * quien ya inició sesión entra a la pantalla (según su rol) y quien no, pasa primero por iniciar
 * sesión y la app lo devuelve a esa pantalla (RutaProtegida recuerda a dónde quería ir).
 */
const ACCION_POR_ROL = {
  veterinario: {
    ruta: '/consultas',
    texto: 'Ver mis consultas',
    Icono: ClipboardList,
  },
  administrador: {
    ruta: '/veterinarios',
    texto: 'Gestionar veterinarios',
    Icono: Stethoscope,
  },
};
const ACCION_PROPIETARIO = {
  ruta: '/citas/nueva',
  texto: 'Agendar una cita',
  Icono: CalendarPlus,
};

export default function AccionesHero() {
  const sesion = obtenerSesion();
  const principal = ACCION_POR_ROL[sesion?.usuario?.rol] ?? ACCION_PROPIETARIO;
  const Principal = principal.Icono;

  return (
    <>
      <div className="lp-hero__botones">
        <Link to={principal.ruta} className="lp-boton">
          <Principal size={18} aria-hidden="true" />
          {principal.texto}
        </Link>
        <Link to="/asistente" className="lp-boton lp-boton--borde">
          <Sparkles size={18} aria-hidden="true" />
          Hablar con el asistente IA
        </Link>
      </div>
      {!sesion && (
        <p className="lp-hero__nota">
          Si aún no has iniciado sesión, te lo pediremos primero y luego te
          llevamos a la pantalla elegida.
        </p>
      )}
    </>
  );
}
