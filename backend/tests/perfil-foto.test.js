// Perfil: foto de perfil, campos del veterinario, fecha de ingreso y eliminar la propia cuenta
const { pool, request, app, reiniciarBase, iniciarSesion, api } = require('./helpers');

const FOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAHnOcXQAAAABJRU5ErkJggg==';

let ana, carlos, vet, admin;
beforeAll(async () => {
    await reiniciarBase();
    ana = api(await iniciarSesion('ana@correo.com'));
    carlos = api(await iniciarSesion('carlos@correo.com'));
    vet = api(await iniciarSesion('vet@vetcontrol.com'));
    admin = api(await iniciarSesion('admin@vetcontrol.com'));
});
afterAll(() => pool.end());

describe('Fecha de ingreso', () => {
    test.each([['ana', () => ana], ['vet', () => vet], ['admin', () => admin]])('%s ve desde cuándo está en la plataforma', async (_n, quien) => {
        const r = await quien().get('/api/perfil');
        expect(r.status).toBe(200);
        expect(Number.isNaN(Date.parse(r.body.fecha_registro))).toBe(false);
    });
});

describe('Foto de perfil', () => {
    test('sin foto, el perfil la trae como null', async () => {
        expect((await ana.get('/api/perfil')).body.foto).toBeNull();
    });

    test.each([['propietario', () => ana], ['veterinario', () => vet], ['administrador', () => admin]])('el %s sube y quita su foto', async (_n, quien) => {
        const sube = await quien().put('/api/perfil', { foto: FOTO });
        expect(sube.status).toBe(200);
        expect(sube.body.foto).toBe(FOTO);
        expect((await quien().get('/api/perfil')).body.foto).toBe(FOTO);
        const quita = await quien().put('/api/perfil', { foto: null });
        expect(quita.status).toBe(200);
        expect(quita.body.foto).toBeNull();
    });

    test.each([
        ['no es imagen', 'hola'],
        ['es un SVG', 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='],
        ['trae caracteres peligrosos', 'data:image/png;base64,AAAA");background:url(x'],
        ['pesa demasiado', `data:image/jpeg;base64,${'A'.repeat(480001)}`],
    ])('se rechaza una foto que %s', async (_n, foto) => {
        const r = await carlos.put('/api/perfil', { foto });
        expect(r.status).toBe(400);
        expect((await carlos.get('/api/perfil')).body.foto).toBeNull();
    });

    test('el login devuelve la foto para mostrarla en la barra', async () => {
        await carlos.put('/api/perfil', { foto: FOTO });
        const r = await request(app).post('/api/auth/login').send({ correo: 'carlos@correo.com', contrasena: 'Vet12345' });
        expect(r.body.usuario.foto).toBe(FOTO);
    });

    test('la foto aparece en las listas de veterinarios y propietarios (personal) y en el chat', async () => {
        await vet.put('/api/perfil', { foto: FOTO });
        const vets = await admin.get('/api/veterinarios');
        expect(vets.body.datos.find((v) => v.correo === 'vet@vetcontrol.com').foto).toBe(FOTO);
        const props = await admin.get('/api/propietarios');
        expect(props.body.datos.find((p) => p.correo === 'carlos@correo.com').foto).toBe(FOTO);
        const contactos = await carlos.get('/api/conversaciones/veterinarios');
        expect(contactos.body.find((v) => v.nombre === 'Laura').foto).toBe(FOTO);
    });

    test('en la lista de conversaciones cada uno ve la foto de la otra persona', async () => {
        const lista = await carlos.get('/api/conversaciones/veterinarios');
        const laura = lista.body.find((v) => v.nombre === 'Laura');
        const conv = await carlos.post('/api/conversaciones', { id_veterinario: laura.id_veterinario });
        expect([200, 201]).toContain(conv.status);
        const comoPropietario = (await carlos.get('/api/conversaciones')).body.find((c) => c.id_conversacion === conv.body.id_conversacion);
        expect(comoPropietario.foto_contacto).toBe(FOTO);                 // la del veterinario
        const comoVet = (await vet.get('/api/conversaciones')).body.find((c) => c.id_conversacion === conv.body.id_conversacion);
        expect(comoVet.foto_contacto).toBe(FOTO);                         // la de Carlos
    });
});

describe('Campos del veterinario', () => {
    test('guarda universidad, años de experiencia y biografía', async () => {
        const r = await vet.put('/api/perfil', { universidad: 'Universidad Nacional', anios_experiencia: 8, biografia: 'Me encantan los gatos.' });
        expect(r.status).toBe(200);
        expect(r.body).toMatchObject({ universidad: 'Universidad Nacional', anios_experiencia: 8, biografia: 'Me encantan los gatos.' });
    });

    test('se pueden borrar (null)', async () => {
        const r = await vet.put('/api/perfil', { universidad: null, anios_experiencia: null, biografia: null });
        expect(r.status).toBe(200);
        expect(r.body).toMatchObject({ universidad: null, anios_experiencia: null, biografia: null });
    });

    test.each([
        ['años negativos', { anios_experiencia: -1 }],
        ['años de más', { anios_experiencia: 71 }],
        ['años con decimales', { anios_experiencia: 2.5 }],
        ['años como texto', { anios_experiencia: 'ocho' }],
        ['biografía muy larga', { biografia: 'x'.repeat(401) }],
        ['universidad muy larga', { universidad: 'x'.repeat(101) }],
    ])('rechaza %s', async (_n, cuerpo) => {
        expect((await vet.put('/api/perfil', cuerpo)).status).toBe(400);
    });

    test('el propietario no puede guardar campos de veterinario', async () => {
        await ana.put('/api/perfil', { biografia: 'hola', nombre: 'Ana' });
        expect((await ana.get('/api/perfil')).body).not.toHaveProperty('biografia');
    });
});

describe('Eliminar la propia cuenta', () => {
    test('exige sesión', async () => {
        expect((await request(app).post('/api/perfil/eliminar-cuenta').send({ contrasena: 'Vet12345' })).status).toBe(401);
    });

    test('veterinario y administrador no pueden usarla', async () => {
        expect((await vet.post('/api/perfil/eliminar-cuenta', { contrasena: 'Vet12345' })).status).toBe(403);
        expect((await admin.post('/api/perfil/eliminar-cuenta', { contrasena: 'Vet12345' })).status).toBe(403);
    });

    test('sin contraseña o con una incorrecta no hace nada (400, la sesión sigue)', async () => {
        expect((await carlos.post('/api/perfil/eliminar-cuenta', {})).status).toBe(400);
        const mala = await carlos.post('/api/perfil/eliminar-cuenta', { contrasena: 'incorrecta' });
        expect(mala.status).toBe(400);
        expect(mala.body.detalles[0].campo).toBe('contrasena');
        expect((await carlos.get('/api/perfil')).status).toBe(200);
    });

    test('desactiva la cuenta y las mascotas, cancela las citas pendientes y conserva la historia clínica', async () => {
        const antes = await pool.query(
            `SELECT count(*)::int AS n FROM citas c JOIN mascotas m ON m.id_mascota = c.id_mascota
              JOIN propietarios p ON p.id_propietario = m.id_propietario JOIN usuarios u ON u.id_usuario = p.id_usuario
              WHERE u.correo = 'ana@correo.com' AND c.estado IN ('programada','confirmada','reprogramada')`
        );
        const historias = (await pool.query(
            `SELECT count(*)::int AS n FROM historias_clinicas h JOIN mascotas m ON m.id_mascota = h.id_mascota
              JOIN propietarios p ON p.id_propietario = m.id_propietario JOIN usuarios u ON u.id_usuario = p.id_usuario
              WHERE u.correo = 'ana@correo.com'`
        )).rows[0].n;
        expect(historias).toBeGreaterThan(0);

        const r = await ana.post('/api/perfil/eliminar-cuenta', { contrasena: 'Vet12345' });
        expect(r.status).toBe(200);
        expect(r.body.citas_canceladas).toBe(antes.rows[0].n);

        const estado = await pool.query(
            `SELECT u.activo, (SELECT count(*)::int FROM mascotas m WHERE m.id_propietario = p.id_propietario AND m.activo) AS mascotas_activas,
                    (SELECT count(*)::int FROM citas c JOIN mascotas m ON m.id_mascota = c.id_mascota
                      WHERE m.id_propietario = p.id_propietario AND c.estado IN ('programada','confirmada','reprogramada')) AS citas_activas
               FROM usuarios u JOIN propietarios p ON p.id_usuario = u.id_usuario WHERE u.correo = 'ana@correo.com'`
        );
        expect(estado.rows[0]).toEqual({ activo: false, mascotas_activas: 0, citas_activas: 0 });
        const despues = (await pool.query(
            `SELECT count(*)::int AS n FROM historias_clinicas h JOIN mascotas m ON m.id_mascota = h.id_mascota
              JOIN propietarios p ON p.id_propietario = m.id_propietario JOIN usuarios u ON u.id_usuario = p.id_usuario
              WHERE u.correo = 'ana@correo.com'`
        )).rows[0].n;
        expect(despues).toBe(historias);
    });

    test('después no puede entrar ni usar el token que tenía', async () => {
        expect((await ana.get('/api/perfil')).status).toBe(401);
        const login = await request(app).post('/api/auth/login').send({ correo: 'ana@correo.com', contrasena: 'Vet12345' });
        expect(login.status).toBe(403);
    });

    test('las demás cuentas no se tocan', async () => {
        expect((await carlos.get('/api/perfil')).status).toBe(200);
    });
});
