import { Monitor, Moon, Sun, Volume2 } from 'lucide-react';
import { usePreferencias } from '../utils/preferencias.js';
import { sonarNotificacion } from '../utils/sonido.js';

const TEMAS = [
  { valor: 'claro', etiqueta: 'Claro', Icono: Sun },
  { valor: 'oscuro', etiqueta: 'Oscuro', Icono: Moon },
  { valor: 'sistema', etiqueta: 'Automático', Icono: Monitor },
];

/**
 * Preferencias de este navegador: apariencia (claro, oscuro o el del equipo) y sonido de las
 * notificaciones. Se aplican al instante y no hace falta guardar.
 */
export default function PreferenciasApariencia() {
  const { tema, sonido, cambiar } = usePreferencias();

  return (
    <section
      className="formulario formulario--medio tarjeta preferencias"
      aria-labelledby="preferencias-titulo"
    >
      <h2 id="preferencias-titulo" className="formulario__seccion">
        Preferencias
      </h2>
      <p className="texto-sec">
        Se guardan en este navegador y se aplican al instante.
      </p>

      <fieldset className="preferencias__grupo">
        <legend>Apariencia</legend>
        <div className="preferencias__temas" role="radiogroup">
          {TEMAS.map(({ valor, etiqueta, Icono }) => (
            <button
              key={valor}
              type="button"
              role="radio"
              aria-checked={tema === valor}
              className={`preferencias__tema${tema === valor ? ' preferencias__tema--activo' : ''}`}
              onClick={() => cambiar({ tema: valor })}
            >
              <Icono size={18} aria-hidden="true" />
              {etiqueta}
            </button>
          ))}
        </div>
        {tema === 'sistema' && (
          <small className="texto-sec">
            Usa el modo claro u oscuro que tenga configurado tu equipo.
          </small>
        )}
      </fieldset>

      <div className="preferencias__grupo">
        <div className="preferencias__fila">
          <div>
            <strong id="sonido-etiqueta">Sonido de notificaciones</strong>
            <p className="texto-sec">
              Suena un aviso corto cuando llega una notificación nueva.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={sonido}
            aria-labelledby="sonido-etiqueta"
            className={`interruptor${sonido ? ' interruptor--activo' : ''}`}
            onClick={() => cambiar({ sonido: !sonido })}
          >
            <span className="interruptor__bola" />
          </button>
        </div>
        <button
          type="button"
          className="boton boton--claro boton--peq preferencias__probar"
          onClick={() => sonarNotificacion({ forzar: true })}
        >
          <Volume2 size={15} aria-hidden="true" />
          Probar el sonido
        </button>
      </div>
    </section>
  );
}
