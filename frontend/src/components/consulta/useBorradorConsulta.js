import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../services/api.js';

// Espera después del último cambio antes de guardar (para no guardar en cada letra)
const ESPERA_MS = 1500;

/**
 * Consulta en curso: guarda automáticamente en el servidor lo que el veterinario va diligenciando
 * mientras atiende al paciente (un borrador por mascota) y lo recupera si vuelve a abrir la consulta,
 * incluso desde otro equipo. El borrador NO es parte de la historia clínica: al finalizar la consulta
 * el servidor lo elimina.
 *
 * - activo:       solo funciona al registrar una consulta nueva (no al editar una existente)
 * - idMascota:    el borrador se guarda cuando ya se sabe a qué mascota se atiende
 * - idCita:       cita que se está atendiendo (opcional)
 * - iniciar:      si es true y no había borrador, se crea de inmediato (viene de «Iniciar consulta»)
 * - obtenerDatos: devuelve { valores, tratamientos } con lo que hay en el formulario en ese momento
 * - alRestaurar:  recibe esos mismos datos cuando se encuentra un borrador anterior
 */
export default function useBorradorConsulta({
  activo,
  idMascota,
  idCita,
  iniciar,
  obtenerDatos,
  alRestaurar,
}) {
  // inactivo | pendiente (hay cambios por guardar) | guardando | guardado | error
  const [estado, setEstado] = useState('inactivo');
  const [borrador, setBorrador] = useState(null); // { id_borrador, fecha_inicio, fecha_actualizacion }
  const [restaurado, setRestaurado] = useState(false);
  const [cambios, setCambios] = useState(0);

  const pendiente = useRef(false); // hay cambios sin guardar
  const terminado = useRef(false); // la consulta se está finalizando: ya no se guarda más
  const cola = useRef(Promise.resolve()); // los guardados salen uno detrás de otro, en orden
  const ultimo = useRef({});
  useEffect(() => {
    ultimo.current = { idMascota, idCita, obtenerDatos, alRestaurar };
  });

  const enviar = useCallback(async () => {
    const {
      idMascota: mascota,
      idCita: cita,
      obtenerDatos: datos,
    } = ultimo.current;
    if (terminado.current || !mascota) return;
    pendiente.current = false;
    setEstado('guardando');
    try {
      const r = await api.put('/consultas/borradores', {
        id_mascota: Number(mascota),
        ...(cita && { id_cita: Number(cita) }),
        datos: datos(),
      });
      setBorrador(r);
      setEstado(pendiente.current ? 'guardando' : 'guardado');
    } catch {
      pendiente.current = true;
      setEstado('error');
    }
  }, []);

  const guardarAhora = useCallback(() => {
    cola.current = cola.current.then(enviar);
    return cola.current;
  }, [enviar]);

  /** Avisa que el formulario cambió: se guardará solo, un instante después del último cambio. */
  const registrarCambio = useCallback(() => {
    pendiente.current = true;
    setEstado((e) => (e === 'guardando' ? e : 'pendiente'));
    setCambios((n) => n + 1);
  }, []);

  // Guardado automático (se reinicia con cada cambio)
  useEffect(() => {
    if (!activo || !idMascota || cambios === 0) return undefined;
    const espera = setTimeout(guardarAhora, ESPERA_MS);
    return () => clearTimeout(espera);
  }, [activo, idMascota, cambios, guardarAhora]);

  // Al saber la mascota, se busca si había una consulta a medias para retomarla
  useEffect(() => {
    if (!activo || !idMascota) return undefined;
    let cancelado = false;
    api
      .get(`/consultas/borradores?mascota=${Number(idMascota)}`)
      .then((lista) => {
        if (cancelado) return;
        const previo = lista[0];
        if (previo) {
          ultimo.current.alRestaurar(previo.datos);
          setBorrador(previo);
          setRestaurado(true);
          setEstado('guardado');
        } else if (iniciar) {
          registrarCambio(); // «Iniciar consulta»: queda registrada como en curso desde ya
        }
      })
      .catch(() => {}); // si no se puede consultar, se trabaja normal (se guardará al escribir)
    return () => {
      cancelado = true;
    };
  }, [activo, idMascota, iniciar, registrarCambio]);

  // Si sale de la pantalla (p. ej. «Volver») con cambios sin guardar, se guardan antes de irse
  useEffect(
    () => () => {
      if (pendiente.current && !terminado.current) guardarAhora();
    },
    [guardarAhora]
  );

  /** Descarta el borrador y deja de contarlo como consulta en curso. */
  async function descartar() {
    if (borrador)
      await api.delete(`/consultas/borradores/${borrador.id_borrador}`);
    pendiente.current = false;
    setCambios(0); // cancela cualquier guardado que estuviera por salir
    setBorrador(null);
    setRestaurado(false);
    setEstado('inactivo');
  }

  /** Se va a finalizar la consulta: espera el guardado en curso y evita que otro lo recree. */
  async function terminar() {
    terminado.current = true;
    await cola.current;
  }
  /** La consulta no se pudo finalizar: el guardado automático sigue funcionando. */
  const reanudar = () => {
    terminado.current = false;
  };

  return {
    estado,
    borrador,
    restaurado,
    registrarCambio,
    reintentar: guardarAhora,
    descartar,
    terminar,
    reanudar,
  };
}
