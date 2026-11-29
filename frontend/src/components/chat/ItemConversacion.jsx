import { Archive, ArchiveRestore, Pin, PinOff } from 'lucide-react';
import { fechaCompleta, fechaDeLista } from '../../utils/fechasChat.js';
import EstadoAtencion from '../EstadoAtencion.jsx';
import Avatar from '../Avatar.jsx';

/**
 * Una conversación de la lista. El botón principal la abre; a un lado están las acciones
 * de fijar y archivar (que solo cambian lo que ve quien las usa, no la otra persona).
 */
export default function ItemConversacion({
  conversacion: c,
  activa,
  estado,
  ahora,
  ocultarMascota = false,
  onAbrir,
  onFijar,
  onArchivar,
}) {
  return (
    <li
      className={`chat__fila${activa ? ' chat__fila--activa' : ''}${c.fijada ? ' chat__fila--fijada' : ''}`}
    >
      <button
        type="button"
        className="chat__item"
        aria-current={activa ? 'true' : undefined}
        onClick={() => onAbrir(c.id_conversacion)}
      >
        <Avatar
          className="avatar-iniciales avatar-iniciales--teal chat__avatar"
          foto={c.foto_contacto}
          nombre={c.nombre_contacto}
          apellido={c.nombre_contacto.split(' ').slice(-1)[0]}
        />
        <span className="chat__item-texto">
          <span className="chat__item-fila">
            <span className="chat__item-nombre">
              {c.fijada && (
                <Pin
                  size={12}
                  className="chat__item-pin"
                  aria-label="Fijada"
                  role="img"
                />
              )}
              {c.nombre_contacto}
            </span>
            {c.ultimo_mensaje && (
              <time
                className="chat__item-fecha"
                dateTime={c.ultimo_mensaje.fecha_envio}
                title={fechaCompleta(c.ultimo_mensaje.fecha_envio)}
              >
                {fechaDeLista(c.ultimo_mensaje.fecha_envio, ahora)}
              </time>
            )}
          </span>
          {c.nombre_mascota && !ocultarMascota && (
            <span className="chat__item-mascota">{c.nombre_mascota}</span>
          )}
          <EstadoAtencion estado={estado} ahora={ahora} />
          <span className="texto-sec chat__item-ultimo">
            {c.ultimo_mensaje?.contenido ?? 'Sin mensajes'}
          </span>
        </span>
        {c.no_leidos > 0 && (
          <span
            className="chat__no-leidos"
            aria-label={`${c.no_leidos} sin leer`}
          >
            {c.no_leidos}
          </span>
        )}
      </button>
      <div className="chat__acciones">
        <button
          type="button"
          className="chat__accion"
          onClick={() => onFijar(c)}
          aria-pressed={c.fijada}
          aria-label={`${c.fijada ? 'Desfijar' : 'Fijar'} la conversación con ${c.nombre_contacto}`}
          title={c.fijada ? 'Desfijar' : 'Fijar arriba'}
        >
          {c.fijada ? <PinOff size={15} /> : <Pin size={15} />}
        </button>
        <button
          type="button"
          className="chat__accion"
          onClick={() => onArchivar(c)}
          aria-label={`${c.archivada ? 'Restaurar' : 'Archivar'} la conversación con ${c.nombre_contacto}`}
          title={c.archivada ? 'Restaurar' : 'Archivar'}
        >
          {c.archivada ? <ArchiveRestore size={15} /> : <Archive size={15} />}
        </button>
      </div>
    </li>
  );
}
