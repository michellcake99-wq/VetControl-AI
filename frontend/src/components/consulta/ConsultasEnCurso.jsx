import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Play, Trash2 } from 'lucide-react';
import { api } from '../../services/api.js';
import ModalConfirmar from '../ModalConfirmar.jsx';

const hora = (valor) =>
  new Date(valor).toLocaleString('es-CO', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });

/**
 * Consultas que el veterinario dejó a medias (borradores). Desde aquí las retoma o las descarta.
 * No aparecen en la historia clínica hasta que se finalizan.
 */
export default function ConsultasEnCurso() {
  const [borradores, setBorradores] = useState([]);
  const [porDescartar, setPorDescartar] = useState(null);
  const [descartando, setDescartando] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelado = false;
    api
      .get('/consultas/borradores')
      .then((lista) => {
        if (!cancelado) setBorradores(lista);
      })
      .catch(() => {}); // si falla, simplemente no se muestra la sección
    return () => {
      cancelado = true;
    };
  }, []);

  async function descartar() {
    setDescartando(true);
    try {
      await api.delete(`/consultas/borradores/${porDescartar.id_borrador}`);
      setBorradores((lista) =>
        lista.filter((b) => b.id_borrador !== porDescartar.id_borrador)
      );
      setPorDescartar(null);
      setError('');
    } catch (err) {
      setError(err.message || 'No se pudo descartar el borrador.');
      setPorDescartar(null);
    } finally {
      setDescartando(false);
    }
  }

  if (borradores.length === 0 && !error) return null;
  return (
    <section className="en-curso-lista" aria-labelledby="en-curso-titulo">
      <h2 id="en-curso-titulo" className="en-curso-lista__titulo">
        <span className="en-curso__punto" aria-hidden="true" /> Consultas en
        curso
      </h2>
      {error && (
        <p className="chat__error" role="alert">
          {error}
        </p>
      )}
      <ul>
        {borradores.map((b) => {
          const motivo = b.datos?.valores?.motivo;
          const enlace = `/consultas/nueva?mascota=${b.id_mascota}${b.id_cita ? `&cita=${b.id_cita}` : ''}`;
          return (
            <li key={b.id_borrador} className="en-curso-lista__item tarjeta">
              <div className="en-curso-lista__datos">
                <strong>{b.nombre_mascota}</strong>
                <span className="texto-sec">
                  {b.nombre_propietario}
                  {motivo ? ` · ${motivo}` : ''}
                </span>
                <span className="texto-sec">
                  Iniciada {hora(b.fecha_inicio)} · guardada{' '}
                  {hora(b.fecha_actualizacion)}
                </span>
              </div>
              <div className="en-curso-lista__acciones">
                <Link to={enlace} className="boton boton--oscuro boton--peq">
                  <Play size={14} aria-hidden="true" /> Continuar
                </Link>
                <button
                  type="button"
                  className="boton boton--claro boton--cancelar boton--peq"
                  onClick={() => setPorDescartar(b)}
                >
                  <Trash2 size={14} aria-hidden="true" /> Descartar
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {porDescartar && (
        <ModalConfirmar
          titulo="¿Descartar esta consulta en curso?"
          mensaje={`Se perderá lo que se alcanzó a escribir de ${porDescartar.nombre_mascota}. Esto no afecta la historia clínica.`}
          textoConfirmar="Sí, descartar"
          confirmando={descartando}
          onConfirmar={descartar}
          onCancelar={() => setPorDescartar(null)}
        />
      )}
    </section>
  );
}
