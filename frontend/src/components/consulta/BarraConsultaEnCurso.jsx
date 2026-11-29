import { RotateCcw } from 'lucide-react';

const hora = (valor) =>
  new Date(valor).toLocaleTimeString('es-CO', {
    hour: 'numeric',
    minute: '2-digit',
  });

/** «14 min», «1 h 05 min» desde que empezó la consulta. */
function duracion(desde, ahora) {
  const min = Math.max(0, Math.floor((ahora - new Date(desde)) / 60000));
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`;
}

/**
 * Barra fija de «consulta en curso»: muestra cuánto lleva la consulta y si lo escrito ya está guardado.
 * Si se retomó un borrador, ofrece empezar de nuevo.
 */
export default function BarraConsultaEnCurso({
  estado,
  borrador,
  restaurado,
  ahora,
  onReintentar,
  onDescartar,
}) {
  if (estado === 'inactivo' && !borrador) return null;
  return (
    <div className="en-curso" role="region" aria-label="Consulta en curso">
      <div className="en-curso__fila">
        <span className="en-curso__titulo">
          <span className="en-curso__punto" aria-hidden="true" />
          Consulta en curso
          {borrador && (
            <span className="en-curso__tiempo">
              · lleva {duracion(borrador.fecha_inicio, ahora)}
            </span>
          )}
        </span>
        <span
          className={`en-curso__estado${estado === 'error' ? ' en-curso__estado--error' : ''}`}
          role="status"
        >
          {estado === 'pendiente' && 'Cambios por guardar…'}
          {estado === 'guardando' && 'Guardando…'}
          {estado === 'guardado' &&
            borrador &&
            `Borrador guardado a las ${hora(borrador.fecha_actualizacion)}`}
          {estado === 'error' && (
            <>
              No se pudo guardar el borrador.{' '}
              <button
                type="button"
                className="enlace-boton"
                onClick={onReintentar}
              >
                Reintentar
              </button>
            </>
          )}
        </span>
      </div>
      {restaurado && (
        <div className="en-curso__retomada">
          <span>
            Retomaste la consulta que dejaste a medias (iniciada a las{' '}
            {hora(borrador.fecha_inicio)}). Lo escrito se guarda solo; la
            historia clínica se actualiza cuando la finalices.
          </span>
          <button
            type="button"
            className="boton boton--claro boton--cancelar boton--peq"
            onClick={onDescartar}
          >
            <RotateCcw size={14} aria-hidden="true" /> Empezar de nuevo
          </button>
        </div>
      )}
    </div>
  );
}
