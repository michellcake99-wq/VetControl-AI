import { useEffect, useRef, useState } from 'react';
import { Check, ImagePlus, Trash2, X } from 'lucide-react';
import { reducirFondo } from '../../utils/imagen.js';
import {
  COLORES_BURBUJAS,
  FONDOS,
  PREFERENCIAS_POR_DEFECTO,
} from '../../utils/chatPersonalizacion.js';

/**
 * Panel para elegir el fondo del chat y el color de las burbujas propias.
 * Los cambios se ven al instante en el chat y quedan guardados en la cuenta.
 */
export default function PanelPersonalizar({
  preferencias,
  onCambiar,
  onCerrar,
}) {
  const panel = useRef(null);
  const entradaImagen = useRef(null);
  const [error, setError] = useState('');
  const [procesando, setProcesando] = useState(false);

  // Se cierra con Escape y el foco entra al panel al abrirlo
  useEffect(() => {
    panel.current?.focus();
    const alTeclear = (e) => e.key === 'Escape' && onCerrar();
    document.addEventListener('keydown', alTeclear);
    return () => document.removeEventListener('keydown', alTeclear);
  }, [onCerrar]);

  const esPorDefecto =
    preferencias.fondo === PREFERENCIAS_POR_DEFECTO.fondo &&
    preferencias.color_burbujas === PREFERENCIAS_POR_DEFECTO.color_burbujas &&
    !preferencias.fondo_imagen;

  const elegidoColor = (clave) =>
    !preferencias.fondo_imagen && preferencias.fondo === clave;

  // Al elegir un color de fondo, la imagen propia (si había) se quita
  const elegirFondo = (clave) =>
    onCambiar(
      preferencias.fondo_imagen
        ? { fondo: clave, fondo_imagen: null }
        : { fondo: clave }
    );

  async function elegirImagen(evento) {
    const archivo = evento.target.files?.[0];
    evento.target.value = ''; // permite volver a elegir el mismo archivo
    if (!archivo) return;
    setError('');
    setProcesando(true);
    try {
      onCambiar({ fondo_imagen: await reducirFondo(archivo) });
    } catch (err) {
      setError(err.message);
    } finally {
      setProcesando(false);
    }
  }

  return (
    <section
      className="chat__personalizar tarjeta"
      role="dialog"
      aria-label="Personalizar el chat"
      tabIndex={-1}
      ref={panel}
    >
      <header className="chat__personalizar-cabecera">
        <h2>Personalizar el chat</h2>
        <button
          type="button"
          className="chat__accion"
          onClick={onCerrar}
          aria-label="Cerrar la personalización"
        >
          <X size={16} />
        </button>
      </header>

      <fieldset className="chat__opciones">
        <legend>Fondo de la conversación</legend>
        <div className="chat__muestras">
          {FONDOS.map((f) => (
            <button
              key={f.clave}
              type="button"
              className={`chat__muestra chat__muestra--fondo${elegidoColor(f.clave) ? ' chat__muestra--elegida' : ''}`}
              style={{ '--muestra': f.color, '--muestra-puntos': f.puntos }}
              aria-pressed={elegidoColor(f.clave)}
              aria-label={`Fondo ${f.nombre}`}
              title={f.nombre}
              onClick={() => elegirFondo(f.clave)}
            >
              {elegidoColor(f.clave) && <Check size={14} aria-hidden="true" />}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="chat__opciones">
        <legend>O usa tu propia imagen</legend>
        <div className="chat__imagen">
          {preferencias.fondo_imagen && (
            <img
              className="chat__imagen-vista"
              src={preferencias.fondo_imagen}
              alt="Imagen de fondo elegida"
            />
          )}
          <div className="chat__imagen-acciones">
            <button
              type="button"
              className="boton boton--claro boton--peq"
              onClick={() => entradaImagen.current?.click()}
              disabled={procesando}
            >
              <ImagePlus size={14} aria-hidden="true" />
              {procesando
                ? 'Procesando…'
                : preferencias.fondo_imagen
                  ? 'Cambiar imagen'
                  : 'Elegir imagen'}
            </button>
            {preferencias.fondo_imagen && (
              <button
                type="button"
                className="boton boton--claro boton--cancelar boton--peq"
                onClick={() => onCambiar({ fondo_imagen: null })}
              >
                <Trash2 size={14} aria-hidden="true" /> Quitar
              </button>
            )}
          </div>
          <input
            ref={entradaImagen}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={elegirImagen}
          />
        </div>
        <p className="chat__imagen-ayuda">
          JPG, PNG o WebP. Se ajusta sola y solo la ves tú.
        </p>
        {error && (
          <p className="chat__imagen-error" role="alert">
            {error}
          </p>
        )}
      </fieldset>

      <fieldset className="chat__opciones">
        <legend>Color de tus mensajes</legend>
        <div className="chat__muestras">
          {COLORES_BURBUJAS.map((c) => (
            <button
              key={c.clave}
              type="button"
              className={`chat__muestra chat__muestra--color${preferencias.color_burbujas === c.clave ? ' chat__muestra--elegida' : ''}`}
              style={{ '--muestra': c.color }}
              aria-pressed={preferencias.color_burbujas === c.clave}
              aria-label={`Color ${c.nombre}`}
              title={c.nombre}
              onClick={() => onCambiar({ color_burbujas: c.clave })}
            >
              {preferencias.color_burbujas === c.clave && (
                <Check size={14} aria-hidden="true" />
              )}
            </button>
          ))}
        </div>
      </fieldset>

      <button
        type="button"
        className="chat__restablecer"
        disabled={esPorDefecto}
        onClick={() =>
          onCambiar({
            fondo: PREFERENCIAS_POR_DEFECTO.fondo,
            color_burbujas: PREFERENCIAS_POR_DEFECTO.color_burbujas,
            fondo_imagen: null,
          })
        }
      >
        Restablecer
      </button>
    </section>
  );
}
