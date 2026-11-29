// Consulta en curso: el veterinario va diligenciando la consulta y se guarda un borrador automático
const { pool, reiniciarBase, iniciarSesion, api, request, app } = require('./helpers');

let vet, vet2, ana, admin;
const datos = (extra = {}) => ({
    valores: { motivo: 'Cojera', anamnesis: 'Desde ayer', temperatura_c: '39.1', organos_sistemas: { ojos: 'N', oidos: 'AN' }, ...extra },
    tratamientos: [],
});

beforeAll(async () => {
    await reiniciarBase();
    vet = api(await iniciarSesion('vet@vetcontrol.com'));
    vet2 = api(await iniciarSesion('vet2@vetcontrol.com'));
    ana = api(await iniciarSesion('ana@correo.com'));
    admin = api(await iniciarSesion('admin@vetcontrol.com'));
});
afterAll(() => pool.end());

describe('Guardado automático del borrador', () => {
    let idBorrador;

    test('el primer guardado crea el borrador', async () => {
        const res = await vet.put('/api/consultas/borradores', { id_mascota: 1, datos: datos() });
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ id_mascota: 1, id_cita: null });
        idBorrador = res.body.id_borrador;
        expect(res.body.fecha_inicio).toBeDefined();
    });

    test('los siguientes guardados actualizan el mismo borrador y conservan la hora de inicio', async () => {
        const antes = (await vet.get('/api/consultas/borradores?mascota=1')).body[0];
        await new Promise((r) => setTimeout(r, 20));
        const res = await vet.put('/api/consultas/borradores', { id_mascota: 1, datos: datos({ diagnostico: 'Esguince' }) });
        expect(res.body.id_borrador).toBe(idBorrador);
        expect(res.body.fecha_inicio).toBe(antes.fecha_inicio);
        expect(new Date(res.body.fecha_actualizacion) > new Date(antes.fecha_actualizacion)).toBe(true);
        const { rows } = await pool.query('SELECT count(*)::int AS n FROM consultas_borrador');
        expect(rows[0].n).toBe(1);
    });

    test('se puede leer lo guardado, con el paciente y el propietario', async () => {
        const res = await vet.get('/api/consultas/borradores?mascota=1');
        expect(res.status).toBe(200);
        expect(res.body).toHaveLength(1);
        expect(res.body[0]).toMatchObject({
            id_borrador: idBorrador, id_mascota: 1, nombre_mascota: 'Max', nombre_propietario: 'Ana Torres',
        });
        expect(res.body[0].datos.valores).toMatchObject({ motivo: 'Cojera', diagnostico: 'Esguince', organos_sistemas: { ojos: 'N', oidos: 'AN' } });
    });

    test('el listado sin filtro trae todos los del veterinario y con otra mascota, ninguno', async () => {
        await vet.put('/api/consultas/borradores', { id_mascota: 3, datos: datos({ motivo: 'Piel' }) });
        expect((await vet.get('/api/consultas/borradores')).body.map((b) => b.id_mascota).sort()).toEqual([1, 3]);
        expect((await vet.get('/api/consultas/borradores?mascota=2')).body).toEqual([]);
    });

    test('guarda también los tratamientos que se van agregando', async () => {
        await vet.put('/api/consultas/borradores', {
            id_mascota: 1, datos: { valores: { motivo: 'Cojera' }, tratamientos: [{ medicamento: 'Meloxicam', dosis: '1 ml', frecuencia: 'cada 24 h', via: null }] },
        });
        expect((await vet.get('/api/consultas/borradores?mascota=1')).body[0].datos.tratamientos[0]).toMatchObject({ medicamento: 'Meloxicam' });
    });

    test('es individual: otro veterinario no ve ni descarta los borradores ajenos', async () => {
        expect((await vet2.get('/api/consultas/borradores')).body).toEqual([]);
        expect((await vet2.delete(`/api/consultas/borradores/${idBorrador}`)).status).toBe(404);
        // y puede tener el suyo para la misma mascota sin pisar el de Laura
        await vet2.put('/api/consultas/borradores', { id_mascota: 1, datos: datos({ motivo: 'Otro motivo' }) });
        expect((await vet.get('/api/consultas/borradores?mascota=1')).body[0].datos.valores.motivo).toBe('Cojera');
        expect((await vet2.get('/api/consultas/borradores?mascota=1')).body[0].datos.valores.motivo).toBe('Otro motivo');
    });

    test('descartar elimina el borrador (204) y repetirlo es 404', async () => {
        const nuevo = (await vet.put('/api/consultas/borradores', { id_mascota: 4, datos: datos() })).body.id_borrador;
        expect((await vet.delete(`/api/consultas/borradores/${nuevo}`)).status).toBe(204);
        expect((await vet.delete(`/api/consultas/borradores/${nuevo}`)).status).toBe(404);
        expect((await vet.get('/api/consultas/borradores?mascota=4')).body).toEqual([]);
    });
});

describe('Permisos', () => {
    test('solo el veterinario: propietario y administrador reciben 403, sin sesión 401', async () => {
        for (const cliente of [ana, admin]) {
            expect((await cliente.get('/api/consultas/borradores')).status).toBe(403);
            expect((await cliente.put('/api/consultas/borradores', { id_mascota: 1, datos: datos() })).status).toBe(403);
            expect((await cliente.delete('/api/consultas/borradores/1')).status).toBe(403);
        }
        expect((await request(app).get('/api/consultas/borradores')).status).toBe(401);
    });

    test('la ruta /borradores no se confunde con /consultas/:id', async () => {
        expect((await vet.get('/api/consultas/borradores')).status).toBe(200);
    });
});

describe('Validación', () => {
    test.each([
        ['sin datos', { id_mascota: 1 }],
        ['sin id_mascota', { datos: datos() }],
        ['id_mascota inválido', { id_mascota: 'uno', datos: datos() }],
        ['tratamientos no es una lista', { id_mascota: 1, datos: { valores: {}, tratamientos: 'x' } }],
        ['demasiados tratamientos', { id_mascota: 1, datos: { valores: {}, tratamientos: Array.from({ length: 21 }, () => ({ medicamento: 'a' })) } }],
        ['un texto demasiado largo', { id_mascota: 1, datos: datos({ anamnesis: 'a'.repeat(5001) }) }],
        ['un valor que no es texto ni número', { id_mascota: 1, datos: datos({ motivo: ['a'] }) }],
        ['un campo no permitido', { id_mascota: 1, datos: { ...datos(), otro: 1 } }],
        ['un campo extra arriba', { id_mascota: 1, datos: datos(), otro: 1 }],
    ])('rechaza %s (400)', async (_motivo, cuerpo) => {
        expect((await vet.put('/api/consultas/borradores', cuerpo)).status).toBe(400);
    });

    test('rechaza un borrador demasiado grande', async () => {
        const valores = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`campo${i}`, 'x'.repeat(4000)]));
        expect((await vet.put('/api/consultas/borradores', { id_mascota: 1, datos: { valores, tratamientos: [] } })).status).toBe(400);
    });

    test('la mascota debe existir (404)', async () => {
        expect((await vet.put('/api/consultas/borradores', { id_mascota: 9999, datos: datos() })).status).toBe(404);
    });

    test('el filtro mascota debe ser un número (400)', async () => {
        expect((await vet.get('/api/consultas/borradores?mascota=abc')).status).toBe(400);
    });

    test('la cita debe existir, ser de esa mascota y no estar cancelada', async () => {
        expect((await vet.put('/api/consultas/borradores', { id_mascota: 3, id_cita: 9999, datos: datos() })).status).toBe(400);
        expect((await vet.put('/api/consultas/borradores', { id_mascota: 1, id_cita: 2, datos: datos() })).status).toBe(400);   // la cita 2 es de Rocky
        await pool.query(`UPDATE citas SET estado = 'cancelada' WHERE id_cita = 2`);
        expect((await vet.put('/api/consultas/borradores', { id_mascota: 3, id_cita: 2, datos: datos() })).status).toBe(400);
        await pool.query(`UPDATE citas SET estado = 'confirmada' WHERE id_cita = 2`);
        const res = await vet.put('/api/consultas/borradores', { id_mascota: 3, id_cita: 2, datos: datos() });
        expect(res.status).toBe(200);
        expect(res.body.id_cita).toBe(2);
        // un guardado posterior sin cita no la pierde
        expect((await vet.put('/api/consultas/borradores', { id_mascota: 3, datos: datos() })).body.id_cita).toBe(2);
    });
});

describe('Finalizar la consulta', () => {
    test('al registrar la consulta se elimina el borrador de esa mascota (solo ese)', async () => {
        await vet.put('/api/consultas/borradores', { id_mascota: 3, datos: datos() });
        await vet.put('/api/consultas/borradores', { id_mascota: 1, datos: datos() });
        const { rows } = await pool.query('SELECT id_historia FROM historias_clinicas WHERE id_mascota = 3');
        const res = await vet.post(`/api/historias/${rows[0].id_historia}/consultas`, { motivo: 'Piel', diagnostico: 'Dermatitis', id_cita: 2 });
        expect(res.status).toBe(201);
        expect((await vet.get('/api/consultas/borradores?mascota=3')).body).toEqual([]);
        expect((await vet.get('/api/consultas/borradores?mascota=1')).body).toHaveLength(1);   // el de otra mascota sigue
        expect((await vet2.get('/api/consultas/borradores?mascota=1')).body).toHaveLength(1);  // y el de otro veterinario también
    });

    test('un borrador a medias no aparece en el historial clínico', async () => {
        const antes = (await vet.get('/api/consultas')).body;
        await vet.put('/api/consultas/borradores', { id_mascota: 2, datos: datos({ motivo: 'Solo borrador' }) });
        const despues = (await vet.get('/api/consultas')).body;
        expect(despues.meta.total).toBe(antes.meta.total);
        expect((await ana.get('/api/consultas')).body.datos.some((c) => c.motivo === 'Solo borrador')).toBe(false);
    });

    test('si la consulta falla (datos inválidos) el borrador se conserva', async () => {
        await vet.put('/api/consultas/borradores', { id_mascota: 2, datos: datos() });
        const { rows } = await pool.query('SELECT id_historia FROM historias_clinicas WHERE id_mascota = 2');
        expect((await vet.post(`/api/historias/${rows[0].id_historia}/consultas`, { motivo: 'Sin diagnóstico' })).status).toBe(400);
        expect((await vet.get('/api/consultas/borradores?mascota=2')).body).toHaveLength(1);
    });

    test('si se elimina la mascota, su borrador se elimina con ella', async () => {
        await vet.put('/api/consultas/borradores', { id_mascota: 4, datos: datos() });
        await pool.query('DELETE FROM mascotas WHERE id_mascota = 4');
        const { rows } = await pool.query('SELECT count(*)::int AS n FROM consultas_borrador WHERE id_mascota = 4');
        expect(rows[0].n).toBe(0);
    });
});
