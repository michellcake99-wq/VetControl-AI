import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarX, ChevronLeft, ChevronRight } from 'lucide-react';
import { api } from '../services/api.js';
import { rolActual } from '../utils/sesion.js';
import {
  ESTADOS_CITA,
  ETIQUETA_ENLACE,
  NOMBRES_DIAS,
  TIPOS_EVENTO,
  agruparPorDia,
  claveDia,
  enlaceDeEvento,
  fechaLargaDeClave,
  horaDeEvento,
  semanasDelMes,
} from '../utils/calendario.js';
import Alerta from '../components/Alerta.jsx';
import './Calendario.css';

const SUBTITULO = {
  propietario:
    'Las citas, consultas, vacunas y tratamientos de tus mascotas, pasados y próximos.',
  veterinario: 'Tu agenda de citas y lo que has atendido, pasado y próximo.',
  administrador: 'Todo lo que ocurre en la clínica, pasado y próximo.',
};

const capitalizar = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const MAX_VISIBLES = 2; // etiquetas dentro de cada día (el resto se resume como "+N")

/**
 * Calendario mensual con los eventos del usuario según su rol: citas, consultas, controles,
 * vacunas, próximas dosis y fin de tratamientos. Al elegir un día se ven sus eventos.
 */
export default function Calendario() {
  const rol = rolActual();
  const hoy = new Date();
  const claveHoy = claveDia(hoy);

  const [cursor, setCursor] = useState({
    anio: hoy.getFullYear(),
    mes: hoy.getMonth(),
  });
  const [seleccionado, setSeleccionado] = useState(claveHoy);
  const [eventos, setEventos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  // Tipos de evento que se muestran (todos al empezar)
  const [activos, setActivos] = useState(
    () => new Set(Object.keys(TIPOS_EVENTO))
  );

  const semanas = useMemo(
    () => semanasDelMes(cursor.anio, cursor.mes),
    [cursor]
  );
  const desde = semanas[0][0].clave;
  const hasta = semanas[semanas.length - 1][6].clave;

  useEffect(() => {
    let cancelado = false;
    api
      .get(`/calendario?desde=${desde}&hasta=${hasta}`)
      .then((r) => {
        if (cancelado) return;
        setEventos(r.datos);
        setError('');
      })
      .catch((err) => {
        if (!cancelado)
          setError(err.message || 'No se pudo cargar el calendario.');
      })
      .finally(() => {
        if (!cancelado) setCargando(false);
      });
    return () => {
      cancelado = true;
    };
  }, [desde, hasta]);

  const visibles = useMemo(
    () => eventos.filter((e) => activos.has(e.tipo)),
    [eventos, activos]
  );
  const porDia = useMemo(() => agruparPorDia(visibles), [visibles]);
  const delDia = porDia[seleccionado] ?? [];

  function irAMes(anio, mes, dia) {
    setCargando(true);
    setCursor({ anio, mes });
    setSeleccionado(claveDia(new Date(anio, mes, dia)));
  }
  const mover = (cantidad) => irAMes(cursor.anio, cursor.mes + cantidad, 1);
  const irAHoy = () => {
    setSeleccionado(claveHoy);
    if (cursor.anio !== hoy.getFullYear() || cursor.mes !== hoy.getMonth()) {
      irAMes(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    }
  };
  const alternar = (tipo) =>
    setActivos((actuales) => {
      const nuevos = new Set(actuales);
      if (nuevos.has(tipo)) nuevos.delete(tipo);
      else nuevos.add(tipo);
      return nuevos;
    });

  const tituloMes = capitalizar(
    new Intl.DateTimeFormat('es-CO', { month: 'long', year: 'numeric' }).format(
      new Date(cursor.anio, cursor.mes, 1)
    )
  );

  return (
    <section className="calendario">
      <div className="encabezado-pagina">
        <div>
          <h1 className="saludo__titulo">Calendario</h1>
          <p className="texto-sec">{SUBTITULO[rol] ?? SUBTITULO.propietario}</p>
        </div>
      </div>

      <div className="cal__barra">
        <div className="cal__navegacion">
          <button
            type="button"
            className="cal__flecha"
            onClick={() => mover(-1)}
            aria-label="Mes anterior"
          >
            <ChevronLeft size={20} />
          </button>
          <h2 className="cal__mes-titulo" aria-live="polite">
            {tituloMes}
          </h2>
          <button
            type="button"
            className="cal__flecha"
            onClick={() => mover(1)}
            aria-label="Mes siguiente"
          >
            <ChevronRight size={20} />
          </button>
        </div>
        <button type="button" className="boton boton--claro" onClick={irAHoy}>
          Hoy
        </button>
      </div>

      <div className="cal__filtros" role="group" aria-label="Tipos de evento">
        {Object.entries(TIPOS_EVENTO).map(([tipo, { etiqueta, color }]) => (
          <button
            key={tipo}
            type="button"
            className={`cal__chip${activos.has(tipo) ? ' cal__chip--activo' : ''}`}
            aria-pressed={activos.has(tipo)}
            onClick={() => alternar(tipo)}
            style={{ '--color-tipo': color }}
          >
            <span className="cal__punto" aria-hidden="true" />
            {etiqueta}
          </button>
        ))}
      </div>

      <Alerta tipo="error">{error}</Alerta>

      <div className="cal__cuerpo">
        <div
          className={`cal__mes tarjeta${cargando ? ' cal__mes--cargando' : ''}`}
          role="grid"
          aria-label={`Calendario de ${tituloMes}`}
          aria-busy={cargando}
        >
          <div className="cal__cabecera" role="row">
            {NOMBRES_DIAS.map((d) => (
              <span key={d} role="columnheader">
                {d}
              </span>
            ))}
          </div>
          {semanas.map((semana) => (
            <div className="cal__semana" role="row" key={semana[0].clave}>
              {semana.map(({ fecha, clave, delMes }) => {
                const delDiaCelda = porDia[clave] ?? [];
                const ocultos = delDiaCelda.length - MAX_VISIBLES;
                return (
                  <button
                    key={clave}
                    type="button"
                    role="gridcell"
                    className={[
                      'cal__dia',
                      !delMes && 'cal__dia--fuera',
                      clave === claveHoy && 'cal__dia--hoy',
                      clave === seleccionado && 'cal__dia--elegido',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    aria-pressed={clave === seleccionado}
                    aria-label={`${fecha.getDate()} de ${new Intl.DateTimeFormat('es-CO', { month: 'long' }).format(fecha)}: ${
                      delDiaCelda.length === 0
                        ? 'sin eventos'
                        : `${delDiaCelda.length} ${delDiaCelda.length === 1 ? 'evento' : 'eventos'}`
                    }`}
                    onClick={() => setSeleccionado(clave)}
                  >
                    <span className="cal__numero">{fecha.getDate()}</span>
                    <span className="cal__etiquetas" aria-hidden="true">
                      {delDiaCelda.slice(0, MAX_VISIBLES).map((e, i) => (
                        <span
                          key={`${e.tipo}-${e.id_registro}-${i}`}
                          className={`cal__etiqueta${e.estado === 'cancelada' ? ' cal__etiqueta--cancelada' : ''}`}
                          style={{ '--color-tipo': TIPOS_EVENTO[e.tipo].color }}
                        >
                          {e.titulo}
                        </span>
                      ))}
                      {ocultos > 0 && (
                        <span className="cal__mas">+{ocultos} más</span>
                      )}
                    </span>
                    <span className="cal__puntos" aria-hidden="true">
                      {delDiaCelda.slice(0, 4).map((e, i) => (
                        <span
                          key={`${e.tipo}-${e.id_registro}-${i}`}
                          className="cal__punto"
                          style={{ '--color-tipo': TIPOS_EVENTO[e.tipo].color }}
                        />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <aside className="cal__detalle tarjeta" aria-label="Eventos del día">
          <h2 className="cal__detalle-titulo">
            {capitalizar(fechaLargaDeClave(seleccionado))}
          </h2>
          {delDia.length === 0 ? (
            <div className="cal__vacio">
              <CalendarX size={28} strokeWidth={1.6} aria-hidden="true" />
              <p className="texto-sec">No hay eventos este día.</p>
            </div>
          ) : (
            <ul className="cal__lista">
              {delDia.map((e, i) => (
                <li
                  key={`${e.tipo}-${e.id_registro}-${i}`}
                  className={`cal__evento${e.estado === 'cancelada' ? ' cal__evento--cancelado' : ''}`}
                  style={{ '--color-tipo': TIPOS_EVENTO[e.tipo].color }}
                >
                  <span className="cal__evento-hora">{horaDeEvento(e)}</span>
                  <span className="cal__evento-tipo">
                    {TIPOS_EVENTO[e.tipo].singular}
                    {e.tipo === 'cita' && e.estado && (
                      <span className={`cal__estado cal__estado--${e.estado}`}>
                        {ESTADOS_CITA[e.estado] ?? e.estado}
                      </span>
                    )}
                  </span>
                  <strong className="cal__evento-titulo">{e.titulo}</strong>
                  <span className="texto-sec">{e.detalle}</span>
                  <Link to={enlaceDeEvento(e)} className="cal__enlace">
                    {ETIQUETA_ENLACE[e.tipo]}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </section>
  );
}
