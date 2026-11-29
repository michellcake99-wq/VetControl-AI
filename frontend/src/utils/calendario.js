// Utilidades del calendario: tipos de evento, armado de la cuadrícula del mes y agrupación por día.

import { aFecha } from './format.js';

/** Tipos de evento que devuelve GET /api/calendario (color = variable CSS definida en Calendario.css). */
export const TIPOS_EVENTO = {
  cita: { etiqueta: 'Citas', singular: 'Cita', color: 'var(--cal-cita)' },
  consulta: {
    etiqueta: 'Consultas',
    singular: 'Consulta',
    color: 'var(--cal-consulta)',
  },
  control: {
    etiqueta: 'Controles',
    singular: 'Control',
    color: 'var(--cal-control)',
  },
  vacuna: {
    etiqueta: 'Vacunas aplicadas',
    singular: 'Vacuna',
    color: 'var(--cal-vacuna)',
  },
  proxima_vacuna: {
    etiqueta: 'Próximas dosis',
    singular: 'Próxima dosis',
    color: 'var(--cal-proxima)',
  },
  tratamiento_fin: {
    etiqueta: 'Fin de tratamiento',
    singular: 'Tratamiento',
    color: 'var(--cal-tratamiento)',
  },
};

export const NOMBRES_DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const dos = (n) => String(n).padStart(2, '0');

/** 'AAAA-MM-DD' en hora local (no UTC, para que no se corra un día). */
export const claveDia = (fecha) =>
  `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`;

/** Día en que cae un evento: las fechas sin hora se leen tal cual; las demás, en hora local. */
export const claveDeEvento = (evento) =>
  evento.todo_el_dia ? evento.fecha : claveDia(new Date(evento.fecha));

/**
 * Semanas (lunes a domingo) que cubren un mes. Cada semana es una lista de 7 días:
 * { fecha: Date, clave: 'AAAA-MM-DD', delMes: boolean }
 */
export function semanasDelMes(anio, mes) {
  const primero = new Date(anio, mes, 1);
  const desfase = (primero.getDay() + 6) % 7; // lunes = 0
  const inicio = new Date(anio, mes, 1 - desfase);
  const ultimo = new Date(anio, mes + 1, 0);
  const sobrante = 6 - ((ultimo.getDay() + 6) % 7);
  const fin = new Date(anio, mes + 1, sobrante === 0 ? 0 : sobrante);
  const semanas = [];
  for (
    let d = new Date(inicio);
    d <= fin;
    d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7)
  ) {
    semanas.push(
      Array.from({ length: 7 }, (_, i) => {
        const fecha = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i);
        return {
          fecha,
          clave: claveDia(fecha),
          delMes: fecha.getMonth() === mes,
        };
      })
    );
  }
  return semanas;
}

/** Agrupa los eventos por día: { 'AAAA-MM-DD': [evento, ...] } */
export function agruparPorDia(eventos) {
  const grupos = {};
  for (const evento of eventos) {
    (grupos[claveDeEvento(evento)] ??= []).push(evento);
  }
  return grupos;
}

/** Hora legible de un evento ("10:30 a. m.") o "Todo el día". */
export function horaDeEvento(evento) {
  if (evento.todo_el_dia) return 'Todo el día';
  return new Intl.DateTimeFormat('es-CO', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(evento.fecha));
}

/** Pantalla a la que lleva cada evento. */
export function enlaceDeEvento(evento) {
  switch (evento.tipo) {
    case 'cita':
      return '/citas';
    case 'consulta':
    case 'control':
      return `/consultas/${evento.id_registro}`;
    case 'tratamiento_fin':
      return `/consultas/${evento.id_consulta}`;
    default:
      return `/mascotas/${evento.id_mascota}/carne`;
  }
}

export const ETIQUETA_ENLACE = {
  cita: 'Ver mis citas',
  consulta: 'Ver la consulta',
  control: 'Ver la consulta',
  tratamiento_fin: 'Ver el tratamiento',
  vacuna: 'Ver el carné de vacunación',
  proxima_vacuna: 'Ver el carné de vacunación',
};

export const ESTADOS_CITA = {
  programada: 'Por confirmar',
  reprogramada: 'Reprogramada',
  confirmada: 'Confirmada',
  atendida: 'Atendida',
  cancelada: 'Cancelada',
  no_asistio: 'No asistió',
};

/** Fecha larga de un día del calendario: "viernes, 28 de noviembre de 2026". */
export const fechaLargaDeClave = (clave) =>
  new Intl.DateTimeFormat('es-CO', { dateStyle: 'full' }).format(aFecha(clave));
