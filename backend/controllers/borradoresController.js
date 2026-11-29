const { query } = require('../utils/baseDatos');
const { ErrorHttp, noEncontrado } = require('../utils/errores');

/**
 * Consulta en curso: borradores de lo que el veterinario va diligenciando mientras atiende.
 * Cada veterinario solo ve y cambia los suyos. Cuando la consulta se finaliza
 * (POST /historias/:id/consultas) el borrador se elimina (ver historiasController.crearConsulta).
 */

// GET /api/consultas/borradores?mascota=  — borradores del veterinario (el más reciente primero)
async function listar(req, res) {
    const parametros = [req.usuario.id_veterinario];
    let filtro = '';
    if (req.query.mascota !== undefined) {
        const idMascota = Number(req.query.mascota);
        if (!Number.isInteger(idMascota) || idMascota <= 0) throw new ErrorHttp(400, 'El parámetro mascota debe ser un número válido');
        parametros.push(idMascota);
        filtro = 'AND b.id_mascota = $2';
    }
    const { rows } = await query(
        `SELECT b.id_borrador, b.id_mascota, b.id_cita, b.datos, b.fecha_inicio, b.fecha_actualizacion,
                m.nombre AS nombre_mascota, m.especie,
                p_u.nombre || ' ' || p_u.apellido AS nombre_propietario
           FROM consultas_borrador b
           JOIN mascotas m      ON m.id_mascota = b.id_mascota
           JOIN propietarios p  ON p.id_propietario = m.id_propietario
           JOIN usuarios p_u    ON p_u.id_usuario = p.id_usuario
          WHERE b.id_veterinario = $1 ${filtro}
          ORDER BY b.fecha_actualizacion DESC`,
        parametros
    );
    res.json(rows);
}

// PUT /api/consultas/borradores — guarda (crea o actualiza) el borrador de esa mascota; se llama sola al escribir
async function guardar(req, res) {
    const { id_mascota, id_cita = null, datos } = req.body;
    const mascota = await query('SELECT 1 FROM mascotas WHERE id_mascota = $1', [id_mascota]);
    if (!mascota.rows[0]) throw noEncontrado('Mascota');
    if (id_cita) {
        const cita = await query('SELECT id_mascota, estado FROM citas WHERE id_cita = $1', [id_cita]);
        if (!cita.rows[0]) throw new ErrorHttp(400, 'La cita indicada no existe');
        if (cita.rows[0].id_mascota !== id_mascota) throw new ErrorHttp(400, 'La cita no corresponde a esta mascota');
        if (cita.rows[0].estado === 'cancelada') throw new ErrorHttp(400, 'No se puede atender una cita cancelada');
    }
    const { rows } = await query(
        `INSERT INTO consultas_borrador (id_veterinario, id_mascota, id_cita, datos)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (id_veterinario, id_mascota) DO UPDATE SET
              id_cita = COALESCE(EXCLUDED.id_cita, consultas_borrador.id_cita),
              datos = EXCLUDED.datos,
              fecha_actualizacion = now()
         RETURNING id_borrador, id_mascota, id_cita, fecha_inicio, fecha_actualizacion`,
        [req.usuario.id_veterinario, id_mascota, id_cita, JSON.stringify(datos)]
    );
    res.json(rows[0]);
}

// DELETE /api/consultas/borradores/:id — descarta el borrador (solo el dueño)
async function descartar(req, res) {
    const { rowCount } = await query(
        'DELETE FROM consultas_borrador WHERE id_borrador = $1 AND id_veterinario = $2',
        [Number(req.params.id), req.usuario.id_veterinario]
    );
    if (!rowCount) throw noEncontrado('Borrador');
    res.status(204).end();
}

module.exports = { listar, guardar, descartar };
