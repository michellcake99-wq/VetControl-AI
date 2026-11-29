import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  ArrowLeft,
  MessageCircle,
  Palette,
  Plus,
  SendHorizontal,
} from 'lucide-react';
import {
  chatApi,
  conectarChat,
  obtenerToken,
  usuarioDelToken,
} from '../api/chat.js';
import { estadoHorario, textoProximaAtencion } from '../utils/atencion.js';
import {
  cambiaDeDia,
  etiquetaDia,
  formatoHoraChat,
  ordenarConversaciones,
} from '../utils/fechasChat.js';
import EstadoAtencion from '../components/EstadoAtencion.jsx';
import BarraListaChat from '../components/chat/BarraListaChat.jsx';
import ItemConversacion from '../components/chat/ItemConversacion.jsx';
import Avatar from '../components/Avatar.jsx';
import PanelPersonalizar from '../components/chat/PanelPersonalizar.jsx';
import {
  estiloPersonalizado,
  PREFERENCIAS_POR_DEFECTO,
} from '../utils/chatPersonalizacion.js';
import {
  agruparPorMascota,
  contarPestanas,
  filtrarPorPestana,
} from '../utils/organizarChat.js';
import './Chat.css';

// Ep8-Hu1: envío de mensajes entre propietario y veterinario
const MAX_CARACTERES = 1000;

// Ep8-Hu3: el historial se carga por páginas; al llegar arriba se piden los mensajes anteriores
const UMBRAL_SCROLL = 60;
// Ep8-Hu2: si el usuario está cerca del final, un mensaje nuevo lo lleva hasta abajo;
// si está leyendo mensajes antiguos, no se le mueve la pantalla.
const CERCA_DEL_FINAL = 120;

/** Junta dos listas de mensajes sin repetir ninguno y en orden cronológico. */
const fusionar = (a, b) => {
  const porId = new Map([...a, ...b].map((m) => [m.id_mensaje, m]));
  return [...porId.values()].sort((x, y) => x.id_mensaje - y.id_mensaje);
};

export default function Chat() {
  const token = obtenerToken();
  const yo = token && usuarioDelToken(token);

  if (!yo) {
    return (
      <section className="vacio">
        <h1 className="saludo__titulo">Mensajes</h1>
        <p className="texto-sec">
          Inicia sesión para chatear con tu veterinario.
        </p>
      </section>
    );
  }
  return <SalaChat token={token} yo={yo} />;
}

function SalaChat({ token, yo }) {
  const [conversaciones, setConversaciones] = useState([]);
  const [activa, setActiva] = useState(null);
  const [mensajes, setMensajes] = useState([]);
  const [hayMas, setHayMas] = useState(false);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [texto, setTexto] = useState('');
  const [conexion, setConexion] = useState('conectando');
  const [error, setError] = useState('');
  const [nueva, setNueva] = useState(false);
  // Ep8-Hu4: quién está en línea (llega por el socket) y la hora actual para el horario de atención
  const [presencia, setPresencia] = useState({});
  const [ahora, setAhora] = useState(() => new Date());
  // Avisos de «fuera de horario» que se muestran justo después del mensaje enviado
  const [avisos, setAvisos] = useState({});
  // Mejoras del chat: personalización guardada en la cuenta y organización de la lista
  const [preferencias, setPreferencias] = useState(PREFERENCIAS_POR_DEFECTO);
  const [personalizando, setPersonalizando] = useState(false);
  const [pestana, setPestana] = useState('todas');
  const [busqueda, setBusqueda] = useState('');
  // Ids de las conversaciones que coinciden con la búsqueda (el servidor también mira dentro de los mensajes)
  const [coincidencias, setCoincidencias] = useState(null);

  const socketRef = useRef(null);
  const listaMensajesRef = useRef(null);
  const activaRef = useRef(null);
  // Qué hacer con el scroll tras cambiar los mensajes: ir al final (abrir o enviar)
  // o conservar la posición al agregar mensajes antiguos arriba.
  const scrollRef = useRef(null);
  // Ep8-Hu2: los listeners del socket se crean una sola vez y necesitan los datos actuales
  const conversacionesRef = useRef([]);
  const mensajesRef = useRef([]);
  const busquedaRef = useRef('');
  const peticionBusqueda = useRef(0);
  useEffect(() => {
    conversacionesRef.current = conversaciones;
    mensajesRef.current = mensajes;
  }, [conversaciones, mensajes]);

  const cargarConversaciones = useCallback(
    () =>
      chatApi
        .conversaciones()
        .then(setConversaciones)
        .catch((e) => setError(e.message)),
    []
  );

  // Lupa: pide al servidor las conversaciones que coinciden y se queda con sus ids
  const buscar = useCallback(async (texto) => {
    const numero = ++peticionBusqueda.current;
    try {
      const lista = await chatApi.conversaciones(texto);
      // Si mientras tanto el texto cambió, esta respuesta ya no sirve
      if (numero === peticionBusqueda.current)
        setCoincidencias(lista.map((c) => c.id_conversacion));
    } catch (e) {
      if (numero === peticionBusqueda.current) setError(e.message);
    }
  }, []);

  const abrir = useCallback(async (id) => {
    activaRef.current = id;
    setActiva(id);
    setError('');
    setMensajes([]);
    setHayMas(false);
    try {
      const pagina = await chatApi.mensajes(id);
      if (activaRef.current !== id) return; // el usuario ya abrió otra conversación
      scrollRef.current = 'final';
      // Se fusiona por si ya llegó algún mensaje en tiempo real mientras se cargaba
      setMensajes((ms) => fusionar(ms, pagina.datos));
      setHayMas(pagina.hay_mas);
      // Ep8-Hu2: al abrir la conversación lo recibido pasa a «leído»
      await chatApi.marcarLeidos(id);
      setConversaciones((cs) =>
        cs.map((c) => (c.id_conversacion === id ? { ...c, no_leidos: 0 } : c))
      );
    } catch (e) {
      if (activaRef.current === id) setError(e.message);
    }
  }, []);

  // Ep8-Hu3: carga la página de mensajes anteriores al más antiguo que ya se ve
  async function cargarAnteriores() {
    if (!hayMas || cargandoMas || mensajes.length === 0) return;
    const id = activa;
    setCargandoMas(true);
    try {
      const pagina = await chatApi.mensajes(id, {
        antes: mensajes[0].id_mensaje,
      });
      if (activaRef.current !== id) return;
      const lista = listaMensajesRef.current;
      scrollRef.current = {
        altura: lista.scrollHeight,
        arriba: lista.scrollTop,
      };
      setMensajes((ms) => [...pagina.datos, ...ms]);
      setHayMas(pagina.hay_mas);
    } catch (e) {
      if (activaRef.current === id) setError(e.message);
    } finally {
      setCargandoMas(false);
    }
  }

  // Conexión con el servidor de chat (valida el token JWT)
  useEffect(() => {
    cargarConversaciones();
    const socket = conectarChat(token);
    socketRef.current = socket;

    socket.on('connect', () => {
      setConexion('conectado');
      // Al (re)conectar se pide todo de nuevo: pudo cambiar algo mientras no había conexión
      setPresencia({});
      cargarConversaciones();
      if (busquedaRef.current) buscar(busquedaRef.current);
      // Ep8-Hu2: se recupera lo que llegó mientras no había conexión
      const id = activaRef.current;
      if (id) {
        chatApi
          .mensajes(id)
          .then((pagina) => {
            if (activaRef.current !== id) return;
            const ultimoConocido = mensajesRef.current.at(-1)?.id_mensaje ?? 0;
            const sinContinuidad =
              pagina.hay_mas && pagina.datos[0]?.id_mensaje > ultimoConocido;
            // Si llegaron más mensajes de los que caben en una página, se empieza de nuevo desde los recientes
            scrollRef.current = 'final';
            setMensajes((ms) =>
              sinContinuidad ? pagina.datos : fusionar(ms, pagina.datos)
            );
            if (sinContinuidad) setHayMas(pagina.hay_mas);
            return chatApi.marcarLeidos(id);
          })
          .catch(() => {});
      }
    });
    socket.on('disconnect', () => setConexion('reconectando'));
    // Ep8-Hu2: mensaje recibido en tiempo real (también llega el que uno mismo envía desde otra pestaña)
    socket.on('nuevo_mensaje', (m) => {
      const esMio = m.id_remitente === yo.id_usuario;
      const abierta = m.id_conversacion === activaRef.current;

      // Un mensaje nuevo saca la conversación del archivo (el servidor lo hace para los dos participantes)
      if (busquedaRef.current) buscar(busquedaRef.current);
      if (abierta) {
        const lista = listaMensajesRef.current;
        const cerca =
          !lista ||
          lista.scrollHeight - lista.scrollTop - lista.clientHeight <
            CERCA_DEL_FINAL;
        scrollRef.current = cerca || esMio ? 'final' : null;
        setMensajes((ms) => fusionar(ms, [m]));
        if (!esMio) chatApi.marcarLeidos(m.id_conversacion).catch(() => {});
      }
      // Conversación que todavía no está en la lista (p. ej. el primer mensaje que recibe el veterinario)
      if (
        !conversacionesRef.current.some(
          (c) => c.id_conversacion === m.id_conversacion
        )
      ) {
        cargarConversaciones();
        return;
      }
      setConversaciones((cs) =>
        ordenarConversaciones(
          cs.map((c) =>
            c.id_conversacion === m.id_conversacion
              ? {
                  ...c,
                  ultimo_mensaje: m,
                  archivada: false,
                  no_leidos: abierta || esMio ? c.no_leidos : c.no_leidos + 1,
                }
              : c
          )
        )
      );
    });
    // Ep8-Hu4: estado del veterinario en tiempo real
    socket.on('estados_veterinarios', (lista) =>
      setPresencia(
        Object.fromEntries(lista.map((e) => [e.id_veterinario, e.en_linea]))
      )
    );
    socket.on('estado_veterinario', ({ id_veterinario, en_linea }) =>
      setPresencia((p) => ({ ...p, [id_veterinario]: en_linea }))
    );
    socket.on('horario_actualizado', () => cargarConversaciones());
    socket.on('connect_error', (e) => {
      if (socket.active) setConexion('reconectando');
      else setError(`${e.message}. Vuelve a iniciar sesión.`); // token inválido o vencido
    });

    return () => socket.disconnect();
  }, [token, yo.id_usuario, cargarConversaciones, buscar]);
  // El horario de atención se vuelve a evaluar cada 30 segundos (por si empieza o termina mientras tanto)
  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), 30000);
    return () => clearInterval(t);
  }, []);
  // Mejoras del chat: fondo, color de burbujas y agrupación guardados en la cuenta
  useEffect(() => {
    chatApi
      .preferencias()
      .then(setPreferencias)
      .catch(() => {}); // si falla se usan las opciones predeterminadas
  }, []);
  // Lupa: espera un instante después de escribir para no pedir datos en cada letra
  const textoBusqueda = busqueda.trim();
  useEffect(() => {
    busquedaRef.current = textoBusqueda;
    peticionBusqueda.current++; // cualquier respuesta anterior queda descartada
    if (!textoBusqueda) return;
    const espera = setTimeout(() => buscar(textoBusqueda), 300);
    return () => clearTimeout(espera);
  }, [textoBusqueda, buscar]);
  // Al abrir o enviar se muestra el último mensaje; al cargar mensajes antiguos
  // se mantiene a la vista lo que el usuario estaba leyendo.
  useLayoutEffect(() => {
    const lista = listaMensajesRef.current;
    const accion = scrollRef.current;
    scrollRef.current = null;
    if (!lista || !accion) return;
    lista.scrollTop =
      accion === 'final'
        ? lista.scrollHeight
        : accion.arriba + (lista.scrollHeight - accion.altura);
  }, [mensajes]);

  async function enviar(e) {
    e.preventDefault();
    const contenido = texto.trim();
    if (!contenido || contenido.length > MAX_CARACTERES) return;
    try {
      const r = await socketRef.current
        .timeout(5000)
        .emitWithAck('enviar_mensaje', { id_conversacion: activa, contenido });
      if (r.error) return setError(r.error);
      scrollRef.current = 'final';
      // El mismo mensaje también llega por 'nuevo_mensaje': fusionar evita mostrarlo dos veces
      setMensajes((ms) => fusionar(ms, [r.mensaje]));
      if (r.aviso)
        setAvisos((a) => ({ ...a, [r.mensaje.id_mensaje]: r.aviso }));
      // La conversación con el mensaje más reciente sube al primer lugar de la lista
      setConversaciones((cs) =>
        ordenarConversaciones(
          cs.map((c) =>
            c.id_conversacion === activa
              ? { ...c, ultimo_mensaje: r.mensaje }
              : c
          )
        )
      );
      setTexto('');
      setError('');
    } catch {
      setError('No se pudo enviar el mensaje. Revisa tu conexión.');
    }
  }

  // Mejoras del chat: el cambio se ve al instante y, si no se pudo guardar, se vuelve a lo anterior
  async function cambiarPreferencias(cambios) {
    const anteriores = preferencias;
    setPreferencias({ ...preferencias, ...cambios });
    try {
      setPreferencias(await chatApi.guardarPreferencias(cambios));
      setError('');
    } catch (e) {
      setPreferencias(anteriores);
      setError(e.message);
    }
  }
  // Fijar y archivar solo cambian lo que ve quien lo hace
  async function cambiarEstado(c, campo, valor) {
    const llamada = campo === 'fijada' ? chatApi.fijar : chatApi.archivar;
    try {
      const r = await llamada(c.id_conversacion, valor);
      setConversaciones((cs) =>
        ordenarConversaciones(
          cs.map((x) =>
            x.id_conversacion === c.id_conversacion
              ? { ...x, fijada: r.fijada, archivada: r.archivada }
              : x
          )
        )
      );
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }
  const fijar = (c) => cambiarEstado(c, 'fijada', !c.fijada);
  const archivar = (c) => cambiarEstado(c, 'archivada', !c.archivada);

  const conversacion = conversaciones.find((c) => c.id_conversacion === activa);
  // Lista que se ve: primero lo que coincide con la lupa y luego la pestaña elegida
  const coincide = textoBusqueda && coincidencias && new Set(coincidencias);
  const resultadoBusqueda = coincide
    ? conversaciones.filter((c) => coincide.has(c.id_conversacion))
    : conversaciones;
  const conteo = contarPestanas(resultadoBusqueda);
  const visibles = filtrarPorPestana(resultadoBusqueda, pestana);
  const grupos = preferencias.agrupar_por_mascota
    ? agruparPorMascota(visibles)
    : null;
  const largo = texto.trim().length;

  // Ep8-Hu4: estado de atención de cada veterinario (solo lo ve el propietario)
  const estadoDe = (c) =>
    c?.estado_atencion && {
      ...c.estado_atencion,
      en_linea: presencia[c.id_veterinario] ?? c.estado_atencion.en_linea,
    };
  const estadoActivo = estadoDe(conversacion);
  const horarioActivo =
    estadoActivo && estadoHorario(estadoActivo.horario, ahora);
  const avisoHorario =
    horarioActivo?.en_horario === false
      ? `${conversacion.nombre_contacto} está fuera de su horario de atención. Puedes dejarle tu mensaje: te responderá cuando vuelva a atender${
          horarioActivo.proxima_atencion
            ? ` (${textoProximaAtencion(horarioActivo.proxima_atencion)})`
            : ''
        }.`
      : '';

  return (
    <div
      className={`chat${preferencias.fondo_imagen ? ' chat--con-imagen' : ''}`}
      style={estiloPersonalizado(preferencias)}
    >
      <header className="chat__cabecera">
        <h1 className="saludo__titulo">Mensajes</h1>
        {conexion !== 'conectado' && (
          <span className="chat__estado" role="status">
            {conexion === 'conectando' ? 'Conectando…' : 'Reconectando…'}
          </span>
        )}
        <button
          type="button"
          className="chat__personalizar-boton"
          aria-expanded={personalizando}
          onClick={() => setPersonalizando((v) => !v)}
        >
          <Palette size={16} aria-hidden="true" /> Personalizar
        </button>
        {personalizando && (
          <PanelPersonalizar
            preferencias={preferencias}
            onCambiar={cambiarPreferencias}
            onCerrar={() => setPersonalizando(false)}
          />
        )}
      </header>

      {error && (
        <p className="chat__error" role="alert">
          {error}
        </p>
      )}

      <div
        className={`chat__cuerpo tarjeta${activa ? ' chat__cuerpo--abierta' : ''}`}
      >
        <aside className="chat__lista" aria-label="Conversaciones">
          {yo.rol === 'propietario' && (
            <button
              type="button"
              className="boton boton--oscuro chat__nueva"
              onClick={() => setNueva((v) => !v)}
            >
              <Plus size={16} aria-hidden="true" /> Nueva conversación
            </button>
          )}
          {nueva && (
            <NuevaConversacion
              onCreada={async (c) => {
                setNueva(false);
                // Ep8-Hu4: empieza a recibir el estado en línea de este veterinario
                socketRef.current
                  ?.timeout(3000)
                  .emitWithAck('seguir_veterinario', {
                    id_veterinario: c.id_veterinario,
                  })
                  .then((r) => {
                    if (r.estado)
                      setPresencia((p) => ({
                        ...p,
                        [r.estado.id_veterinario]: r.estado.en_linea,
                      }));
                  })
                  .catch(() => {});
                await cargarConversaciones();
                abrir(c.id_conversacion);
              }}
              onError={setError}
            />
          )}
          {conversaciones.length > 0 && (
            <BarraListaChat
              busqueda={busqueda}
              onBusqueda={(texto) => {
                setBusqueda(texto);
                if (!texto.trim()) setCoincidencias(null);
              }}
              pestana={pestana}
              onPestana={setPestana}
              conteo={conteo}
              agrupar={preferencias.agrupar_por_mascota}
              onAgrupar={(agrupar) =>
                cambiarPreferencias({ agrupar_por_mascota: agrupar })
              }
            />
          )}
          {visibles.length === 0 && (
            <p className="texto-sec chat__sin" role="status">
              {conversaciones.length === 0
                ? 'Aún no tienes conversaciones.'
                : textoBusqueda && coincidencias
                  ? `No hay conversaciones que coincidan con «${textoBusqueda}».`
                  : pestana === 'sin_leer'
                    ? 'No tienes conversaciones sin leer.'
                    : pestana === 'archivadas'
                      ? 'No tienes conversaciones archivadas.'
                      : 'No tienes conversaciones en esta bandeja.'}
            </p>
          )}
          <div
            id="chat-lista-conversaciones"
            role="tabpanel"
            aria-labelledby={`chat-pestana-${pestana}`}
          >
            {grupos ? (
              <ul className="chat__grupos">
                {grupos.map((g) => (
                  <li key={g.clave} className="chat__grupo">
                    <h2 className="chat__grupo-titulo">
                      {g.titulo}
                      <span>{g.conversaciones.length}</span>
                    </h2>
                    <ul>
                      {g.conversaciones.map((c) => (
                        <ItemConversacion
                          key={c.id_conversacion}
                          conversacion={c}
                          activa={c.id_conversacion === activa}
                          estado={estadoDe(c)}
                          ahora={ahora}
                          ocultarMascota
                          onAbrir={abrir}
                          onFijar={fijar}
                          onArchivar={archivar}
                        />
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            ) : (
              <ul>
                {visibles.map((c) => (
                  <ItemConversacion
                    key={c.id_conversacion}
                    conversacion={c}
                    activa={c.id_conversacion === activa}
                    estado={estadoDe(c)}
                    ahora={ahora}
                    onAbrir={abrir}
                    onFijar={fijar}
                    onArchivar={archivar}
                  />
                ))}
              </ul>
            )}
          </div>
        </aside>

        <section className="chat__panel" aria-label="Conversación">
          {!conversacion ? (
            <div className="chat__placeholder texto-sec">
              <MessageCircle size={32} aria-hidden="true" />
              Elige una conversación para ver los mensajes.
            </div>
          ) : (
            <>
              <div className="chat__panel-cabecera">
                <button
                  type="button"
                  className="chat__volver"
                  onClick={() => {
                    // Ya no está mirando la conversación: lo que llegue cuenta como no leído
                    activaRef.current = null;
                    setActiva(null);
                  }}
                  aria-label="Volver a las conversaciones"
                >
                  <ArrowLeft size={20} />
                </button>
                <Avatar
                  className="avatar-iniciales avatar-iniciales--teal chat__avatar"
                  foto={conversacion.foto_contacto}
                  nombre={conversacion.nombre_contacto}
                  apellido={
                    conversacion.nombre_contacto.split(' ').slice(-1)[0]
                  }
                />
                <div>
                  <p className="chat__item-nombre">
                    {conversacion.nombre_contacto}
                  </p>
                  {conversacion.nombre_mascota && (
                    <p className="texto-sec">
                      Sobre {conversacion.nombre_mascota}
                    </p>
                  )}
                  <EstadoAtencion
                    estado={estadoActivo}
                    ahora={ahora}
                    detallado
                  />
                </div>
              </div>

              <ol
                className="chat__mensajes"
                ref={listaMensajesRef}
                onScroll={(e) => {
                  if (e.currentTarget.scrollTop < UMBRAL_SCROLL)
                    cargarAnteriores();
                }}
              >
                {hayMas && (
                  <li className="chat__mas">
                    <button
                      type="button"
                      className="chat__mas-boton"
                      onClick={cargarAnteriores}
                      disabled={cargandoMas}
                    >
                      {cargandoMas ? 'Cargando…' : 'Ver mensajes anteriores'}
                    </button>
                  </li>
                )}
                {mensajes.length === 0 && !hayMas && (
                  <li className="chat__dia">
                    <span>Aún no hay mensajes. Escribe el primero.</span>
                  </li>
                )}
                {mensajes.map((m, i) => {
                  const mio = m.id_remitente === yo.id_usuario;
                  const nuevoDia =
                    i === 0 ||
                    cambiaDeDia(mensajes[i - 1].fecha_envio, m.fecha_envio);
                  return (
                    <Fragment key={m.id_mensaje}>
                      {nuevoDia && (
                        <li className="chat__dia">
                          <span>{etiquetaDia(m.fecha_envio, ahora)}</span>
                        </li>
                      )}
                      <li
                        className={`chat__burbuja chat__burbuja--${mio ? 'enviado' : 'recibido'}`}
                      >
                        <span className="sr-only">
                          {mio ? 'Tú:' : `${conversacion.nombre_contacto}:`}
                        </span>
                        <p>{m.contenido}</p>
                        <time dateTime={m.fecha_envio}>
                          {formatoHoraChat(m.fecha_envio)}
                        </time>
                      </li>
                      {avisos[m.id_mensaje] && (
                        <li className="chat__aviso-mensaje" role="status">
                          {avisos[m.id_mensaje]}
                        </li>
                      )}
                    </Fragment>
                  );
                })}
              </ol>

              {avisoHorario && (
                <p className="chat__aviso-horario" role="status">
                  {avisoHorario}
                </p>
              )}

              <form className="chat__form" onSubmit={enviar}>
                <label htmlFor="chat-texto" className="sr-only">
                  Escribe un mensaje
                </label>
                <textarea
                  id="chat-texto"
                  rows={2}
                  value={texto}
                  maxLength={MAX_CARACTERES}
                  placeholder="Escribe un mensaje…"
                  onChange={(e) => setTexto(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) enviar(e);
                  }}
                />
                <span className="chat__contador texto-sec">
                  {largo}/{MAX_CARACTERES}
                </span>
                <button
                  type="submit"
                  className="boton boton--oscuro chat__enviar"
                  disabled={!largo || conexion !== 'conectado'}
                  aria-label="Enviar mensaje"
                >
                  <SendHorizontal size={18} />
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function NuevaConversacion({ onCreada, onError }) {
  const [veterinarios, setVeterinarios] = useState([]);
  const [mascotas, setMascotas] = useState([]);
  const [idVeterinario, setIdVeterinario] = useState('');
  const [idMascota, setIdMascota] = useState('');

  useEffect(() => {
    Promise.all([chatApi.veterinarios(), chatApi.misMascotas()])
      .then(([v, m]) => {
        setVeterinarios(v);
        setMascotas(m);
      })
      .catch((e) => onError(e.message));
  }, [onError]);

  async function crear(e) {
    e.preventDefault();
    try {
      const c = await chatApi.crearConversacion({
        id_veterinario: Number(idVeterinario),
        id_mascota: idMascota ? Number(idMascota) : null,
      });
      onCreada(c);
    } catch (err) {
      onError(err.message);
    }
  }

  return (
    <form className="chat__form-nueva" onSubmit={crear}>
      <label>
        Veterinario
        <select
          required
          value={idVeterinario}
          onChange={(e) => setIdVeterinario(e.target.value)}
        >
          <option value="">Elige un veterinario</option>
          {veterinarios.map((v) => (
            <option key={v.id_veterinario} value={v.id_veterinario}>
              {v.nombre} {v.apellido}
              {v.estado_atencion?.en_linea ? ' · en línea' : ''}
            </option>
          ))}
        </select>
      </label>
      <label>
        Mascota (opcional)
        <select
          value={idMascota}
          onChange={(e) => setIdMascota(e.target.value)}
        >
          <option value="">Ninguna en particular</option>
          {mascotas.map((m) => (
            <option key={m.id_mascota} value={m.id_mascota}>
              {m.nombre}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="boton boton--oscuro">
        Iniciar
      </button>
    </form>
  );
}
