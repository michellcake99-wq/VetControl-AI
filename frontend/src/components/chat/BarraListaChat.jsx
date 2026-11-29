import { PawPrint, Search, X } from 'lucide-react';
import { PESTANAS } from '../../utils/organizarChat.js';

/** Lupa, pestañas (Todas / Sin leer / Archivadas) y opción de agrupar por mascota. */
export default function BarraListaChat({
  busqueda,
  onBusqueda,
  pestana,
  onPestana,
  conteo,
  agrupar,
  onAgrupar,
}) {
  return (
    <div className="chat__barra">
      <div className="chat__buscador">
        <Search size={15} aria-hidden="true" />
        <input
          type="search"
          value={busqueda}
          maxLength={60}
          placeholder="Buscar conversaciones…"
          aria-label="Buscar conversaciones"
          onChange={(e) => onBusqueda(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onBusqueda('');
          }}
        />
        {busqueda && (
          <button
            type="button"
            className="chat__buscador-limpiar"
            onClick={() => onBusqueda('')}
            aria-label="Borrar la búsqueda"
          >
            <X size={14} />
          </button>
        )}
      </div>

      <div
        className="chat__pestanas"
        role="tablist"
        aria-label="Filtrar conversaciones"
      >
        {PESTANAS.map(({ clave, nombre }) => (
          <button
            key={clave}
            type="button"
            role="tab"
            id={`chat-pestana-${clave}`}
            aria-selected={pestana === clave}
            aria-controls="chat-lista-conversaciones"
            className={`chat__pestana${pestana === clave ? ' chat__pestana--activa' : ''}`}
            onClick={() => onPestana(clave)}
          >
            {nombre}
            {clave !== 'todas' && conteo[clave] > 0 && (
              <span className="chat__pestana-cantidad">{conteo[clave]}</span>
            )}
          </button>
        ))}
      </div>

      <button
        type="button"
        className={`chat__agrupar${agrupar ? ' chat__agrupar--activo' : ''}`}
        aria-pressed={agrupar}
        onClick={() => onAgrupar(!agrupar)}
      >
        <PawPrint size={14} aria-hidden="true" /> Agrupar por mascota
      </button>
    </div>
  );
}
