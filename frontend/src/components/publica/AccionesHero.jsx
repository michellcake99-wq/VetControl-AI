import { Link } from 'react-router-dom';
import { CirclePlay, LayoutDashboard, LayoutGrid } from 'lucide-react';
import { obtenerSesion } from '../../utils/sesion.js';

/**
 * Botones principales de la página pública. Quien visita la plataforma por primera vez no tiene
 * cuenta, así que los botones llevan a lo que puede ver sin registrarse: la demo interactiva y las
 * funcionalidades (secciones de esta misma página). Quien ya inició sesión ve, además, un acceso
 * directo a su panel.
 */
export default function AccionesHero() {
  const sesion = obtenerSesion();

  return (
    <div className="lp-hero__botones">
      {sesion ? (
        <Link to="/inicio" className="lp-boton">
          <LayoutDashboard size={18} aria-hidden="true" />
          Ir a mi panel
        </Link>
      ) : (
        <a href="#demo" className="lp-boton">
          <CirclePlay size={18} aria-hidden="true" />
          Ver la demo interactiva
        </a>
      )}
      <a href="#funcionalidades" className="lp-boton lp-boton--borde">
        <LayoutGrid size={18} aria-hidden="true" />
        Conocer las funcionalidades
      </a>
    </div>
  );
}
