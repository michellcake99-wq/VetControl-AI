const { query } = require('../utils/baseDatos');

const ZONA = 'America/Bogota';

// Alcance según el rol, con los mismos parámetros en todas las consultas:
//   $3 = id del propietario (solo propietario)   $4 = id del veterinario (solo veterinario)
// El administrador no filtra: ve todo lo de la clínica.
const alcance = (columnaVeterinario) =>
    `($3::int IS NULL OR m.id_propietario = $3) AND ($4::int IS NULL OR ${columnaVeterinario} = $4)`;

const DE_MASCOTA = `m.id_mascota, m.nombre AS nombre_mascota`;
const nombreCompleto = (u) => `${u}.nombre || ' ' || ${u}.apellido`;

// Cada tipo de evento: cómo se pide a la base y cómo se muestra
const FUENTES = [
    {
        tipo: 'cita',
        sql: `SELECT c.id_cita AS id_registro, c.fecha_hora AS fecha, c.duracion_min, c.motivo, c.tipo_consulta, c.estado,
                     ${DE_MASCOTA}, ${nombreCompleto('uv')} AS nombre_veterinario
                FROM citas c
                JOIN mascotas m ON m.id_mascota = c.id_mascota
                JOIN veterinarios v ON v.id_veterinario = c.id_veterinario
                JOIN usuarios uv ON uv.id_usuario = v.id_usuario
               WHERE c.fecha_hora >= ($1::date)::timestamp AT TIME ZONE '${ZONA}'
                 AND c.fecha_hora <  (($2::date) + 1)::timestamp AT TIME ZONE '${ZONA}'
                 AND ${alcance('c.id_veterinario')}`,
        evento: (f) => ({
            todo_el_dia: false,
            titulo: `Cita: ${f.motivo}`,
            detalle: `${f.nombre_mascota} · con ${f.nombre_veterinario}`,
            estado: f.estado,
            duracion_min: f.duracion_min,
        }),
    },
    {
        tipo: 'consulta',
        sql: `SELECT c.id_consulta AS id_registro, c.fecha, c.motivo, c.diagnostico, ${DE_MASCOTA}
                FROM consultas c
                JOIN historias_clinicas h ON h.id_historia = c.id_historia
                JOIN mascotas m ON m.id_mascota = h.id_mascota
               WHERE c.fecha >= ($1::date)::timestamp AT TIME ZONE '${ZONA}'
                 AND c.fecha <  (($2::date) + 1)::timestamp AT TIME ZONE '${ZONA}'
                 AND ${alcance('c.id_veterinario')}`,
        evento: (f) => ({
            todo_el_dia: false,
            titulo: `Consulta: ${f.motivo}`,
            detalle: `${f.nombre_mascota} · ${f.diagnostico}`,
        }),
    },
    {
        tipo: 'control',
        sql: `SELECT c.id_consulta AS id_registro, c.proximo_control AS fecha, c.motivo, ${DE_MASCOTA}
                FROM consultas c
                JOIN historias_clinicas h ON h.id_historia = c.id_historia
                JOIN mascotas m ON m.id_mascota = h.id_mascota
               WHERE c.proximo_control BETWEEN $1::date AND $2::date
                 AND ${alcance('c.id_veterinario')}`,
        evento: (f) => ({
            todo_el_dia: true,
            titulo: 'Control de seguimiento',
            detalle: `${f.nombre_mascota} · indicado en la consulta «${f.motivo}»`,
        }),
    },
    {
        tipo: 'vacuna',
        sql: `SELECT v.id_vacuna AS id_registro, v.fecha_aplicacion AS fecha, v.nombre AS vacuna, ${DE_MASCOTA}
                FROM vacunas v
                JOIN historias_clinicas h ON h.id_historia = v.id_historia
                JOIN mascotas m ON m.id_mascota = h.id_mascota
               WHERE v.fecha_aplicacion BETWEEN $1::date AND $2::date
                 AND ${alcance('v.id_veterinario')}`,
        evento: (f) => ({ todo_el_dia: true, titulo: `Vacuna aplicada: ${f.vacuna}`, detalle: f.nombre_mascota }),
    },
    {
        // La próxima dosis deja de mostrarse cuando ya se aplicó una dosis más reciente de esa vacuna
        tipo: 'proxima_vacuna',
        sql: `SELECT v.id_vacuna AS id_registro, v.proxima_dosis AS fecha, v.nombre AS vacuna, ${DE_MASCOTA}
                FROM vacunas v
                JOIN historias_clinicas h ON h.id_historia = v.id_historia
                JOIN mascotas m ON m.id_mascota = h.id_mascota
               WHERE v.proxima_dosis BETWEEN $1::date AND $2::date
                 AND NOT EXISTS (SELECT 1 FROM vacunas v2
                                  WHERE v2.id_historia = v.id_historia
                                    AND lower(v2.nombre) = lower(v.nombre)
                                    AND v2.fecha_aplicacion > v.fecha_aplicacion)
                 AND ${alcance('v.id_veterinario')}`,
        evento: (f) => ({ todo_el_dia: true, titulo: `Próxima dosis: ${f.vacuna}`, detalle: f.nombre_mascota }),
    },
    {
        tipo: 'tratamiento_fin',
        sql: `SELECT t.id_tratamiento AS id_registro, c.id_consulta, t.fecha_fin AS fecha, t.medicamento, t.estado, ${DE_MASCOTA}
                FROM tratamientos t
                JOIN consultas c ON c.id_consulta = t.id_consulta
                JOIN historias_clinicas h ON h.id_historia = c.id_historia
                JOIN mascotas m ON m.id_mascota = h.id_mascota
               WHERE t.fecha_fin BETWEEN $1::date AND $2::date
                 AND ${alcance('c.id_veterinario')}`,
        evento: (f) => ({
            todo_el_dia: true,
            titulo: `Termina el tratamiento: ${f.medicamento}`,
            detalle: f.nombre_mascota,
            estado: f.estado,
            id_consulta: f.id_consulta,
        }),
    },
];

// Para ordenar mezclando horas exactas y eventos de "todo el día" (que cuentan desde las 00:00)
const instante = (e) => (e.todo_el_dia ? Date.parse(`${e.fecha}T00:00:00-05:00`) : new Date(e.fecha).getTime());

// GET /api/calendario?desde=AAAA-MM-DD&hasta=AAAA-MM-DD
// Eventos de la persona que consulta, según su rol:
//   propietario = lo de sus mascotas · veterinario = su agenda y lo que atendió · administrador = toda la clínica
async function listar(req, res) {
    const { desde, hasta } = req.query;
    const { rol, id_propietario, id_veterinario } = req.usuario;
    const parametros = [desde, hasta, rol === 'propietario' ? id_propietario : null, rol === 'veterinario' ? id_veterinario : null];

    const resultados = await Promise.all(FUENTES.map((f) => query(f.sql, parametros)));
    const eventos = FUENTES.flatMap((fuente, i) =>
        resultados[i].rows.map((fila) => ({
            tipo: fuente.tipo,
            fecha: fila.fecha instanceof Date ? fila.fecha.toISOString() : fila.fecha,
            id_registro: fila.id_registro,
            id_mascota: fila.id_mascota,
            nombre_mascota: fila.nombre_mascota,
            ...fuente.evento(fila),
        }))
    );
    eventos.sort((a, b) => instante(a) - instante(b));
    res.json({ desde, hasta, total: eventos.length, datos: eventos });
}

module.exports = { listar };
