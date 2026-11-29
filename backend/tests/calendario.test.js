// Calendario: eventos por rol (citas, consultas, controles, vacunas y fin de tratamientos)
const { pool, request, app, reiniciarBase, iniciarSesion, api } = require('./helpers');

let ana, carlos, vet, vet2, admin;
beforeAll(async () => {
    await reiniciarBase();
    ana = api(await iniciarSesion('ana@correo.com'));
    carlos = api(await iniciarSesion('carlos@correo.com'));
    vet = api(await iniciarSesion('vet@vetcontrol.com'));
    vet2 = api(await iniciarSesion('vet2@vetcontrol.com'));
    admin = api(await iniciarSesion('admin@vetcontrol.com'));
});
afterAll(() => pool.end());

const dia = (desplazamiento) => {
    const f = new Date(Date.now() + desplazamiento * 86400000);
    return f.toISOString().slice(0, 10);
};
// Un mes alrededor de hoy (seed: cita y consulta hace 10 días, cita en 3, control en 20, tratamiento hasta en 4)
const MES = `desde=${dia(-30)}&hasta=${dia(30)}`;
// Más adelante, donde cae la próxima dosis de las vacunas del seed (en 65 días)
const MAS_ADELANTE = `desde=${dia(10)}&hasta=${dia(70)}`;
const tipos = (r) => r.body.datos.map((e) => e.tipo);

describe('Acceso', () => {
    test('sin token responde 401', async () => {
        expect((await request(app).get(`/api/calendario?${MES}`)).status).toBe(401);
    });

    test.each([
        ['sin fechas', ''],
        ['fecha mal escrita', 'desde=ayer&hasta=hoy'],
        ['fin anterior al inicio', `desde=${dia(5)}&hasta=${dia(1)}`],
        ['rango de más de 62 días', `desde=${dia(0)}&hasta=${dia(90)}`],
    ])('rechaza el rango: %s', async (_n, consulta) => {
        const r = await ana.get(`/api/calendario?${consulta}`);
        expect(r.status).toBe(400);
    });
});

describe('Propietario', () => {
    test('ve los eventos de sus mascotas, ordenados por fecha', async () => {
        const r = await ana.get(`/api/calendario?${MES}`);
        expect(r.status).toBe(200);
        expect(r.body.total).toBe(r.body.datos.length);
        expect(tipos(r)).toEqual(expect.arrayContaining(['cita', 'consulta', 'control', 'tratamiento_fin']));
        const propias = (await ana.get('/api/mascotas')).body.datos.map((m) => m.id_mascota);
        expect(r.body.datos.every((e) => propias.includes(e.id_mascota))).toBe(true);
        const instantes = r.body.datos.map((e) => (e.todo_el_dia ? Date.parse(`${e.fecha}T00:00:00-05:00`) : Date.parse(e.fecha)));
        expect(instantes).toEqual([...instantes].sort((a, b) => a - b));
    });

    test('no ve lo de otros propietarios', async () => {
        const rAna = await ana.get(`/api/calendario?${MES}`);
        const rCarlos = await carlos.get(`/api/calendario?${MES}`);
        const mascotasCarlos = (await carlos.get('/api/mascotas')).body.datos.map((m) => m.id_mascota);
        expect(rCarlos.body.datos.every((e) => mascotasCarlos.includes(e.id_mascota))).toBe(true);
        expect(rCarlos.body.datos.some((e) => e.tipo === 'cita')).toBe(true); // la cita de Rocky en 3 días
        expect(rAna.body.datos.some((e) => e.nombre_mascota === 'Rocky')).toBe(false);
    });

    test('los eventos de todo el día traen la fecha sin hora', async () => {
        const r = await ana.get(`/api/calendario?${MES}`);
        const control = r.body.datos.find((e) => e.tipo === 'control');
        expect(control.todo_el_dia).toBe(true);
        expect(control.fecha).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        const cita = r.body.datos.find((e) => e.tipo === 'cita');
        expect(cita.todo_el_dia).toBe(false);
        expect(Number.isNaN(Date.parse(cita.fecha))).toBe(false);
    });
});

describe('Próximas dosis de vacunas', () => {
    test('aparecen en su fecha y desaparecen cuando se aplica una dosis más reciente', async () => {
        const antes = await ana.get(`/api/calendario?${MAS_ADELANTE}`);
        const rabia = antes.body.datos.filter((e) => e.tipo === 'proxima_vacuna' && /Rabia/.test(e.titulo));
        expect(rabia).toHaveLength(1);

        const catalogo = (await vet.get('/api/vacunas/catalogo')).body;
        const idRabia = (catalogo.datos ?? catalogo).find((v) => /rabia/i.test(v.nombre))?.id_catalogo;
        const nueva = await vet.post('/api/historias/1/vacunas', {
            ...(idRabia ? { id_catalogo: idRabia } : { nombre: 'Rabia' }),
            fecha_aplicacion: dia(0),
            proxima_dosis: dia(365),
        });
        expect(nueva.status).toBe(201);

        const despues = await ana.get(`/api/calendario?${MAS_ADELANTE}`);
        expect(despues.body.datos.filter((e) => e.tipo === 'proxima_vacuna' && /Rabia/.test(e.titulo))).toHaveLength(0);
    });
});

describe('Veterinario y administrador', () => {
    test('el veterinario ve solo su agenda y lo que atendió', async () => {
        const r = await vet.get(`/api/calendario?${MES}`);
        expect(tipos(r)).toEqual(expect.arrayContaining(['cita', 'consulta']));
        const otro = await vet2.get(`/api/calendario?${MES}`);
        expect(otro.body.datos.filter((e) => ['cita', 'consulta', 'control', 'tratamiento_fin'].includes(e.tipo))).toHaveLength(0);
    });

    test('el administrador ve todo lo de la clínica', async () => {
        const r = await admin.get(`/api/calendario?${MES}`);
        const rVet = await vet.get(`/api/calendario?${MES}`);
        expect(r.body.total).toBeGreaterThanOrEqual(rVet.body.total);
        expect(r.body.datos.some((e) => e.nombre_mascota === 'Max')).toBe(true);
        expect(r.body.datos.some((e) => e.nombre_mascota === 'Rocky')).toBe(true);
    });
});
