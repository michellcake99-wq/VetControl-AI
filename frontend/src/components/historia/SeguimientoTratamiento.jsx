import { useEffect, useState } from 'react';
import { HeartPulse } from 'lucide-react';
import { api } from '../../services/api.js';
import { rolActual } from '../../utils/sesion.js';
import { ESTADOS_TRATAMIENTO } from '../../utils/consultas.js';
import './SeguimientoTratamiento.css';

function mostrarFecha(fecha) {
  if (!fecha) return 'Fecha no disponible';
  const valor = new Date(fecha);
  if (Number.isNaN(valor.getTime())) return 'Fecha no disponible';
  return new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(valor);
}

const nombreAutor = (nota) =>
  [nota.autor_nombre, nota.autor_apellido].filter(Boolean).join(' ') ||
  'Usuario registrado';

const inicialAutor = (nota) =>
  (nota.autor_nombre || nota.autor_apellido || '?').charAt(0).toUpperCase();

/**
 * Ep5-Hu5: registro y consulta de notas de evolución de un tratamiento.
 * El propietario puede crear notas únicamente mientras el tratamiento está activo.
 * El veterinario puede consultar el historial en orden cronológico.
 *
 * Se dibuja de dos maneras:
 *  - modo "panel" (por defecto): tarjeta destacada en la parte de arriba de la hoja de consulta.
 *  - modo "pdf": lista de solo lectura que va dentro del documento y únicamente se ve al
 *    descargar el PDF (así las notas siguen quedando en el documento).
 */
export default function SeguimientoTratamiento({
  tratamiento,
  modo = 'panel',
}) {
  const [notas, setNotas] = useState([]);
  const [descripcion, setDescripcion] = useState('');
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');

  const esPropietario = rolActual() === 'propietario';
  const puedeRegistrar = esPropietario && tratamiento.estado === 'activo';
  const estado =
    ESTADOS_TRATAMIENTO.find((e) => e.valor === tratamiento.estado)?.etiqueta ??
    tratamiento.estado;

  // La carga inicial se hace dentro del efecto y solo cambia el estado cuando
  // responde el servidor (así se evita volver a dibujar el componente en cascada).
  useEffect(() => {
    let vigente = true;
    api
      .get(`/tratamientos/${tratamiento.id_tratamiento}/evoluciones`)
      .then((datos) => {
        if (vigente) setNotas(Array.isArray(datos) ? datos : []);
      })
      .catch((err) => {
        if (vigente)
          setError(err.message || 'No se pudieron cargar los seguimientos.');
      })
      .finally(() => {
        if (vigente) setCargando(false);
      });
    return () => {
      vigente = false;
    };
  }, [tratamiento.id_tratamiento]);

  async function registrar(e) {
    e.preventDefault();
    const texto = descripcion.trim();
    if (!texto) {
      setError('Escribe una descripción para registrar el seguimiento.');
      return;
    }

    setGuardando(true);
    setError('');
    setMensaje('');
    try {
      const nuevaNota = await api.post(
        `/tratamientos/${tratamiento.id_tratamiento}/evoluciones`,
        { descripcion: texto }
      );
      setNotas((actuales) => [...actuales, nuevaNota]);
      setDescripcion('');
      setMensaje('El seguimiento se registró correctamente.');
    } catch (err) {
      setError(err.message || 'No se pudo registrar el seguimiento.');
    } finally {
      setGuardando(false);
    }
  }

  // Versión para el PDF: solo las notas, sin botones ni formulario
  if (modo === 'pdf') {
    if (notas.length === 0) return null;
    return (
      <div className="seguimiento-pdf solo-pdf pdf-bloque">
        <h3>Seguimiento de {tratamiento.medicamento}</h3>
        {notas.map((nota) => (
          <p key={nota.id_evolucion}>
            <strong>{nombreAutor(nota)}</strong> · {mostrarFecha(nota.fecha)}
            <br />
            {nota.descripcion}
          </p>
        ))}
      </div>
    );
  }

  const titulo = `seguimiento-titulo-${tratamiento.id_tratamiento}`;
  // Sin nada que mostrar ni registrar (por ejemplo, el veterinario antes de que haya notas),
  // la tarjeta se queda en una sola línea para no ocupar espacio.
  const compacta = !cargando && notas.length === 0 && !puedeRegistrar;

  return (
    <section
      id={`seguimiento-${tratamiento.id_tratamiento}`}
      className={`seguimiento-tratamiento${compacta ? ' seguimiento-tratamiento--compacta' : ''}${
        puedeRegistrar ? ' seguimiento-tratamiento--destacada' : ''
      }`}
      aria-labelledby={titulo}
    >
      <div className="seguimiento-tratamiento__encabezado">
        <span className="seguimiento-tratamiento__icono" aria-hidden="true">
          <HeartPulse size={20} strokeWidth={1.9} />
        </span>
        <div className="seguimiento-tratamiento__titulos">
          <h3 id={titulo}>Seguimiento del tratamiento</h3>
          <p>
            <strong>{tratamiento.medicamento}</strong> · {estado}
          </p>
        </div>
        <span className="seguimiento-tratamiento__cantidad">
          {notas.length} {notas.length === 1 ? 'nota' : 'notas'}
        </span>
      </div>

      {error && (
        <p
          className="seguimiento-tratamiento__alerta seguimiento-tratamiento__alerta--error"
          role="alert"
        >
          {error}
        </p>
      )}
      {mensaje && (
        <p
          className="seguimiento-tratamiento__alerta seguimiento-tratamiento__alerta--exito"
          role="status"
        >
          {mensaje}
        </p>
      )}

      {puedeRegistrar && (
        <form
          className="seguimiento-tratamiento__formulario"
          onSubmit={registrar}
        >
          <label
            htmlFor={`descripcion-seguimiento-${tratamiento.id_tratamiento}`}
          >
            ¿Cómo ha evolucionado tu mascota?
          </label>
          <textarea
            id={`descripcion-seguimiento-${tratamiento.id_tratamiento}`}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            maxLength={2000}
            rows={3}
            placeholder="Describe los cambios que has observado, síntomas, mejorías o dificultades..."
            required
          />
          <div className="seguimiento-tratamiento__pie-formulario">
            <small>
              {descripcion.length}/2000 · La fecha, la hora y tu usuario se
              guardan automáticamente.
            </small>
            <button
              type="submit"
              className="boton boton--oscuro"
              disabled={guardando || !descripcion.trim()}
            >
              {guardando ? 'Guardando…' : 'Registrar seguimiento'}
            </button>
          </div>
        </form>
      )}

      {!puedeRegistrar && esPropietario && (
        <p className="seguimiento-tratamiento__solo-lectura">
          Este tratamiento no está activo. Puedes consultar los seguimientos
          registrados, pero no agregar nuevas notas.
        </p>
      )}

      <div className="seguimiento-tratamiento__lista" aria-live="polite">
        {cargando ? (
          <p className="seguimiento-tratamiento__vacio">
            Cargando seguimientos…
          </p>
        ) : notas.length === 0 ? (
          <p className="seguimiento-tratamiento__vacio">
            Todavía no hay notas de seguimiento para este tratamiento.
          </p>
        ) : (
          notas.map((nota) => (
            <article
              className="seguimiento-tratamiento__nota"
              key={nota.id_evolucion}
            >
              <span
                className="seguimiento-tratamiento__autor-inicial"
                aria-hidden="true"
              >
                {inicialAutor(nota)}
              </span>
              <div className="seguimiento-tratamiento__nota-cuerpo">
                <div className="seguimiento-tratamiento__nota-meta">
                  <strong>{nombreAutor(nota)}</strong>
                  <time dateTime={nota.fecha}>{mostrarFecha(nota.fecha)}</time>
                </div>
                <p>{nota.descripcion}</p>
              </div>
            </article>
          ))
        )}
      </div>
      {!compacta && (
        <p className="seguimiento-tratamiento__inmutabilidad">
          Los registros de seguimiento son permanentes y no se pueden eliminar
          desde la aplicación.
        </p>
      )}
    </section>
  );
}
