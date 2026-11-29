import { iniciales } from '../utils/format.js';

/**
 * Contenido de un avatar: la foto de perfil si la tiene; si no, las iniciales.
 * Se pone dentro del círculo que ya existe (la barra, el menú, la lista…).
 */
export function ContenidoAvatar({ foto, nombre, apellido }) {
  if (foto) return <img className="avatar__img" src={foto} alt="" />;
  return iniciales(nombre, apellido);
}

/** Círculo con la foto o las iniciales de una persona (clase = estilo del círculo). */
export default function Avatar({ foto, nombre, apellido, className = '' }) {
  return (
    <span className={className} aria-hidden="true">
      <ContenidoAvatar foto={foto} nombre={nombre} apellido={apellido} />
    </span>
  );
}
