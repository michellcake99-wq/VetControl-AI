import { useRef, useState } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { reducirImagen } from '../utils/imagen.js';
import { ContenidoAvatar } from './Avatar.jsx';

/**
 * Foto de perfil grande con los botones para subirla, cambiarla o quitarla.
 * `onCambio(dataUrl | null)` guarda la foto; mientras guarda se bloquean los botones.
 */
export default function SelectorFotoPerfil({
  foto,
  nombre,
  apellido,
  onCambio,
}) {
  const entrada = useRef(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function ejecutar(accion) {
    setError('');
    setOcupado(true);
    try {
      await accion();
    } catch (err) {
      setError(err.message || 'No se pudo guardar la foto.');
    } finally {
      setOcupado(false);
    }
  }

  function elegir(evento) {
    const archivo = evento.target.files?.[0];
    evento.target.value = ''; // permite volver a elegir el mismo archivo
    if (!archivo) return;
    ejecutar(async () => onCambio(await reducirImagen(archivo, 256, 0.82)));
  }

  return (
    <div className="foto-perfil">
      <span className="foto-perfil__circulo">
        <ContenidoAvatar foto={foto} nombre={nombre} apellido={apellido} />
      </span>
      <div className="foto-perfil__acciones">
        <button
          type="button"
          className="boton boton--claro boton--peq"
          onClick={() => entrada.current?.click()}
          disabled={ocupado}
        >
          <Camera size={14} aria-hidden="true" />
          {ocupado ? 'Guardando…' : foto ? 'Cambiar foto' : 'Subir foto'}
        </button>
        {foto && (
          <button
            type="button"
            className="boton boton--claro boton--peq"
            onClick={() => ejecutar(() => onCambio(null))}
            disabled={ocupado}
          >
            <Trash2 size={14} aria-hidden="true" />
            Quitar
          </button>
        )}
        <span className="texto-sec foto-perfil__ayuda">
          JPG, PNG o WebP. Se recorta en círculo y se ajusta sola.
        </span>
        {error && (
          <span className="campo__error" role="alert">
            {error}
          </span>
        )}
      </div>
      <input
        ref={entrada}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={elegir}
        aria-label="Elegir foto de perfil"
      />
    </div>
  );
}
