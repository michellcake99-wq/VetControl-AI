// Mejoras del chat: personalización (fondo y color de burbujas), fijar, archivar, búsqueda y agrupación
const http = require('http');
const { Server } = require('socket.io');
const { io: conectar } = require('socket.io-client');
const { app, pool, reiniciarBase, iniciarSesion, api } = require('./helpers');
const { iniciarChat } = require('../sockets/chat');

let servidor, url, ana, carlos, vet, vet2, admin, tokens = {};
let conMax, conLuna, conGeneral;   // conversaciones de Ana
const sockets = [];

const mensaje = (id, remitente, contenido) => pool.query(
    'INSERT INTO mensajes (id_conversacion, id_remitente, contenido) VALUES ($1, $2, $3)', [id, remitente, contenido]
);
const lista = async (cliente, q) => (await cliente.get(`/api/conversaciones${q === undefined ? '' : `?q=${encodeURIComponent(q)}`}`)).body;
const ids = (conversaciones) => conversaciones.map((c) => c.id_conversacion);

beforeAll(async () => {
    await reiniciarBase();
    for (const correo of ['ana@correo.com', 'carlos@correo.com', 'vet@vetcontrol.com', 'vet2@vetcontrol.com', 'admin@vetcontrol.com']) {
        tokens[correo] = await iniciarSesion(correo);
    }
    ana = api(tokens['ana@correo.com']);
    carlos = api(tokens['carlos@correo.com']);
    vet = api(tokens['vet@vetcontrol.com']);
    vet2 = api(tokens['vet2@vetcontrol.com']);
    admin = api(tokens['admin@vetcontrol.com']);
    conMax = (await ana.post('/api/conversaciones', { id_veterinario: 1, id_mascota: 1 })).body.id_conversacion;
    conLuna = (await ana.post('/api/conversaciones', { id_veterinario: 1, id_mascota: 2 })).body.id_conversacion;
    conGeneral = (await ana.post('/api/conversaciones', { id_veterinario: 2 })).body.id_conversacion;
    await mensaje(conMax, 4, 'Max tiene la pata hinchada');
    await mensaje(conLuna, 4, 'Luna no quiere jugar');
    await mensaje(conGeneral, 4, 'Quisiera una cotización de vacunas');   // el más reciente

    servidor = http.createServer(app);
    iniciarChat(new Server(servidor));
    await new Promise((r) => servidor.listen(0, r));
    url = `http://localhost:${servidor.address().port}`;
});
afterAll(async () => {
    sockets.forEach((s) => s.disconnect());
    await new Promise((r) => servidor.close(r));
    await pool.end();
});

describe('Preferencias del chat (fondo, color de burbujas y agrupación)', () => {
    test('sin haber elegido nada devuelve los valores predeterminados', async () => {
        const res = await ana.get('/api/conversaciones/preferencias');
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ fondo: 'predeterminado', color_burbujas: 'azul', agrupar_por_mascota: false, fondo_imagen: null });
    });

    test('se pueden cambiar de a una opción y las demás se conservan', async () => {
        let res = await ana.put('/api/conversaciones/preferencias', { fondo: 'menta' });
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ fondo: 'menta', color_burbujas: 'azul', agrupar_por_mascota: false, fondo_imagen: null });
        res = await ana.put('/api/conversaciones/preferencias', { color_burbujas: 'morado' });
        expect(res.body).toEqual({ fondo: 'menta', color_burbujas: 'morado', agrupar_por_mascota: false, fondo_imagen: null });
        res = await ana.put('/api/conversaciones/preferencias', { agrupar_por_mascota: true, fondo_imagen: null });
        expect(res.body).toEqual({ fondo: 'menta', color_burbujas: 'morado', agrupar_por_mascota: true, fondo_imagen: null });
        // quedan guardadas en la cuenta (otra consulta, como si fuera otro dispositivo)
        expect((await ana.get('/api/conversaciones/preferencias')).body).toEqual(res.body);
    });

    test('se pueden cambiar todas a la vez', async () => {
        const res = await vet.put('/api/conversaciones/preferencias', { fondo: 'noche', color_burbujas: 'grafito', agrupar_por_mascota: true, fondo_imagen: null });
        expect(res.body).toEqual({ fondo: 'noche', color_burbujas: 'grafito', agrupar_por_mascota: true, fondo_imagen: null });
    });

    test('cada usuario tiene las suyas (no se mezclan)', async () => {
        expect((await carlos.get('/api/conversaciones/preferencias')).body.fondo).toBe('predeterminado');
        expect((await vet2.get('/api/conversaciones/preferencias')).body.color_burbujas).toBe('azul');
        expect((await ana.get('/api/conversaciones/preferencias')).body.fondo).toBe('menta');
    });

    describe('imagen de fondo propia', () => {
        const PEQUENA = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAHnOcXQAAAABJRU5ErkJggg==';

        test('se guarda, se devuelve y no cambia las demás opciones', async () => {
            let res = await carlos.put('/api/conversaciones/preferencias', { fondo_imagen: PEQUENA });
            expect(res.status).toBe(200);
            expect(res.body).toEqual({ fondo: 'predeterminado', color_burbujas: 'azul', agrupar_por_mascota: false, fondo_imagen: PEQUENA });
            res = await carlos.put('/api/conversaciones/preferencias', { color_burbujas: 'verde' });
            expect(res.body.fondo_imagen).toBe(PEQUENA);   // si no se envía, la imagen no se toca
            expect((await carlos.get('/api/conversaciones/preferencias')).body.fondo_imagen).toBe(PEQUENA);
        });

        test('es de cada usuario', async () => {
            expect((await vet2.get('/api/conversaciones/preferencias')).body.fondo_imagen).toBeNull();
        });

        test('se cambia junto con otras opciones y con null se quita', async () => {
            let res = await carlos.put('/api/conversaciones/preferencias', { fondo: 'noche', fondo_imagen: null });
            expect(res.body).toEqual({ fondo: 'noche', color_burbujas: 'verde', agrupar_por_mascota: false, fondo_imagen: null });
            res = await carlos.put('/api/conversaciones/preferencias', { fondo_imagen: null });   // quitarla otra vez no falla
            expect(res.status).toBe(200);
        });

        test('quitar la imagen cuando el usuario aún no tiene preferencias guardadas también funciona', async () => {
            const res = await vet2.put('/api/conversaciones/preferencias', { fondo_imagen: null });
            expect(res.status).toBe(200);
            expect(res.body.fondo_imagen).toBeNull();
        });

        test.each([
            ['no es una imagen', 'data:text/html;base64,PGgxPmhvbGE8L2gxPg=='],
            ['no es un data URL', 'https://ejemplo.com/fondo.png'],
            ['trae caracteres peligrosos', 'data:image/png;base64,AAAA");background:url(x'],
            ['no es texto', 123],
        ])('rechaza una imagen que %s', async (_motivo, valor) => {
            const res = await carlos.put('/api/conversaciones/preferencias', { fondo_imagen: valor });
            expect(res.status).toBe(400);
        });

        test('rechaza una imagen demasiado pesada', async () => {
            const res = await carlos.put('/api/conversaciones/preferencias', { fondo_imagen: `data:image/jpeg;base64,${'A'.repeat(400001)}` });
            expect(res.status).toBe(400);
            expect(res.body.mensaje).toBeDefined();
        });

        test('el administrador no puede (403)', async () => {
            expect((await admin.put('/api/conversaciones/preferencias', { fondo_imagen: PEQUENA })).status).toBe(403);
        });
    });

    test.each([
        [{ fondo: 'rojo' }],
        [{ color_burbujas: 'fucsia' }],
        [{ agrupar_por_mascota: 'si' }],
        [{}],
        [{ otro: 1 }],
    ])('rechaza datos inválidos %j', async (cuerpo) => {
        const res = await ana.put('/api/conversaciones/preferencias', cuerpo);
        expect(res.status).toBe(400);
    });

    test('el administrador no usa el chat (403) y sin sesión es 401', async () => {
        expect((await admin.get('/api/conversaciones/preferencias')).status).toBe(403);
        expect((await admin.put('/api/conversaciones/preferencias', { fondo: 'claro' })).status).toBe(403);
        expect((await api(null).get('/api/conversaciones/preferencias')).status).toBe(401);
    });
});

describe('Fijar y archivar conversaciones', () => {
    test('por defecto ninguna está fijada ni archivada y salen por la actividad más reciente', async () => {
        const conversaciones = await lista(ana);
        expect(ids(conversaciones)).toEqual([conGeneral, conLuna, conMax]);
        expect(conversaciones.every((c) => c.fijada === false && c.archivada === false)).toBe(true);
    });

    test('al fijar una conversación sube al principio', async () => {
        const res = await ana.put(`/api/conversaciones/${conMax}/fijar`, { fijada: true });
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ id_conversacion: conMax, fijada: true, archivada: false });
        const conversaciones = await lista(ana);
        expect(ids(conversaciones)).toEqual([conMax, conGeneral, conLuna]);
        expect(conversaciones[0].fijada).toBe(true);
    });

    test('al desfijarla vuelve a su lugar', async () => {
        const res = await ana.put(`/api/conversaciones/${conMax}/fijar`, { fijada: false });
        expect(res.body.fijada).toBe(false);
        expect(ids(await lista(ana))).toEqual([conGeneral, conLuna, conMax]);
    });

    test('archivar y restaurar: sigue en la lista marcada como archivada', async () => {
        let res = await ana.put(`/api/conversaciones/${conLuna}/archivar`, { archivada: true });
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ id_conversacion: conLuna, fijada: false, archivada: true });
        const luna = (await lista(ana)).find((c) => c.id_conversacion === conLuna);
        expect(luna.archivada).toBe(true);
        res = await ana.put(`/api/conversaciones/${conLuna}/archivar`, { archivada: false });
        expect(res.body.archivada).toBe(false);
    });

    test('fijar y archivar son independientes entre sí', async () => {
        await ana.put(`/api/conversaciones/${conMax}/fijar`, { fijada: true });
        const res = await ana.put(`/api/conversaciones/${conMax}/archivar`, { archivada: true });
        expect(res.body).toEqual({ id_conversacion: conMax, fijada: true, archivada: true });
        await ana.put(`/api/conversaciones/${conMax}/fijar`, { fijada: false });
        await ana.put(`/api/conversaciones/${conMax}/archivar`, { archivada: false });
    });

    test('es individual: lo que archiva Ana no cambia lo que ve el veterinario', async () => {
        await ana.put(`/api/conversaciones/${conMax}/archivar`, { archivada: true });
        await ana.put(`/api/conversaciones/${conMax}/fijar`, { fijada: true });
        const delVet = (await lista(vet)).find((c) => c.id_conversacion === conMax);
        expect(delVet).toMatchObject({ fijada: false, archivada: false });
        // y viceversa
        await vet.put(`/api/conversaciones/${conMax}/fijar`, { fijada: true });
        expect((await lista(vet)).find((c) => c.id_conversacion === conMax).fijada).toBe(true);
        await ana.put(`/api/conversaciones/${conMax}/archivar`, { archivada: false });
        await ana.put(`/api/conversaciones/${conMax}/fijar`, { fijada: false });
        await vet.put(`/api/conversaciones/${conMax}/fijar`, { fijada: false });
    });

    test('solo los participantes pueden fijar o archivar (403) y la conversación debe existir (404)', async () => {
        expect((await carlos.put(`/api/conversaciones/${conMax}/fijar`, { fijada: true })).status).toBe(403);
        expect((await carlos.put(`/api/conversaciones/${conMax}/archivar`, { archivada: true })).status).toBe(403);
        expect((await vet2.put(`/api/conversaciones/${conMax}/fijar`, { fijada: true })).status).toBe(403);   // veterinario de otra conversación
        expect((await ana.put('/api/conversaciones/99999/fijar', { fijada: true })).status).toBe(404);
        expect((await ana.put('/api/conversaciones/99999/archivar', { archivada: true })).status).toBe(404);
        expect((await admin.put(`/api/conversaciones/${conMax}/fijar`, { fijada: true })).status).toBe(403);
        // lo rechazado no dejó rastro
        expect((await lista(ana)).find((c) => c.id_conversacion === conMax).fijada).toBe(false);
    });

    test('valida el cuerpo y el id', async () => {
        expect((await ana.put(`/api/conversaciones/${conMax}/fijar`, {})).status).toBe(400);
        expect((await ana.put(`/api/conversaciones/${conMax}/fijar`, { fijada: 'si' })).status).toBe(400);
        expect((await ana.put(`/api/conversaciones/${conMax}/archivar`, { archivada: 1 })).status).toBe(400);
        expect((await ana.put('/api/conversaciones/abc/fijar', { fijada: true })).status).toBe(400);
    });
});

describe('Búsqueda de conversaciones (lupa)', () => {
    test('sin texto devuelve todas', async () => {
        expect(await lista(ana, '')).toHaveLength(3);
        expect(await lista(ana, '   ')).toHaveLength(3);
    });

    test('busca por el nombre del contacto, sin importar mayúsculas ni tildes', async () => {
        expect(ids(await lista(ana, 'laura'))).toEqual([conLuna, conMax]);
        expect(ids(await lista(ana, 'ANDRES'))).toEqual([conGeneral]);          // «Andrés» sin tilde
        expect(ids(await lista(ana, 'andrés pérez'))).toEqual([conGeneral]);
        expect(ids(await lista(vet, 'torres'))).toEqual([conLuna, conMax]);     // el veterinario busca a su propietario
    });

    test('busca por el nombre de la mascota', async () => {
        expect(ids(await lista(ana, 'Max'))).toEqual([conMax]);
        expect(ids(await lista(vet, 'luna'))).toEqual([conLuna]);
    });

    test('busca dentro del texto de los mensajes', async () => {
        expect(ids(await lista(ana, 'cotizacion'))).toEqual([conGeneral]);      // el mensaje dice «cotización»
        expect(ids(await lista(vet, 'hinchada'))).toEqual([conMax]);
    });

    test('sin coincidencias devuelve una lista vacía', async () => {
        const res = await ana.get('/api/conversaciones?q=zzzz');
        expect(res.status).toBe(200);
        expect(res.body).toEqual([]);
    });

    test('solo busca entre las conversaciones del usuario', async () => {
        expect(await lista(carlos, 'Max')).toEqual([]);
        expect(await lista(carlos, 'hinchada')).toEqual([]);
    });

    test('los comodines se buscan como texto normal', async () => {
        expect(await lista(ana, '%')).toEqual([]);
        expect(await lista(ana, '_')).toEqual([]);
        expect(await lista(ana, '\\')).toEqual([]);
        await mensaje(conLuna, 4, 'Se le cayó el 50% del pelo');
        expect(ids(await lista(ana, '50%'))).toEqual([conLuna]);
    });

    test('el texto de la búsqueda admite máximo 60 caracteres', async () => {
        expect((await ana.get(`/api/conversaciones?q=${'a'.repeat(61)}`)).status).toBe(400);
        expect((await ana.get(`/api/conversaciones?q=${'a'.repeat(60)}`)).status).toBe(200);
    });

    test('la búsqueda conserva el orden (fijadas primero) y la información de cada conversación', async () => {
        await ana.put(`/api/conversaciones/${conMax}/fijar`, { fijada: true });
        const resultado = await lista(ana, 'laura');
        expect(ids(resultado)).toEqual([conMax, conLuna]);
        expect(resultado[0]).toMatchObject({ nombre_mascota: 'Max', nombre_contacto: 'Laura Quintero', no_leidos: 0, fijada: true });
        expect(resultado[0].estado_atencion).toBeDefined();
        await ana.put(`/api/conversaciones/${conMax}/fijar`, { fijada: false });
    });
});

describe('Un mensaje nuevo saca la conversación del archivo', () => {
    const abrirSocket = (token) => new Promise((resolve, reject) => {
        const s = conectar(url, { auth: { token }, reconnection: false, forceNew: true });
        sockets.push(s);
        s.on('connect', () => resolve(s));
        s.on('connect_error', reject);
    });

    test('si el veterinario escribe, la conversación vuelve a la bandeja de Ana (y de él)', async () => {
        await ana.put(`/api/conversaciones/${conGeneral}/archivar`, { archivada: true });
        await vet2.put(`/api/conversaciones/${conGeneral}/archivar`, { archivada: true });
        const sVet2 = await abrirSocket(tokens['vet2@vetcontrol.com']);
        const ack = await sVet2.timeout(2000).emitWithAck('enviar_mensaje', { id_conversacion: conGeneral, contenido: 'Claro, le envío los precios' });
        expect(ack.mensaje).toBeDefined();
        expect((await lista(ana)).find((c) => c.id_conversacion === conGeneral).archivada).toBe(false);
        expect((await lista(vet2)).find((c) => c.id_conversacion === conGeneral).archivada).toBe(false);
    });

    test('no toca las demás conversaciones archivadas ni lo fijado', async () => {
        await ana.put(`/api/conversaciones/${conLuna}/archivar`, { archivada: true });
        await ana.put(`/api/conversaciones/${conGeneral}/fijar`, { fijada: true });
        await ana.put(`/api/conversaciones/${conGeneral}/archivar`, { archivada: true });
        const sAna = await abrirSocket(tokens['ana@correo.com']);
        await sAna.timeout(2000).emitWithAck('enviar_mensaje', { id_conversacion: conGeneral, contenido: 'Gracias' });
        const conversaciones = await lista(ana);
        expect(conversaciones.find((c) => c.id_conversacion === conGeneral)).toMatchObject({ archivada: false, fijada: true });
        expect(conversaciones.find((c) => c.id_conversacion === conLuna).archivada).toBe(true);
    });

    test('un mensaje rechazado no desarchiva nada', async () => {
        await ana.put(`/api/conversaciones/${conGeneral}/archivar`, { archivada: true });
        const sCarlos = await abrirSocket(tokens['carlos@correo.com']);
        const ack = await sCarlos.timeout(2000).emitWithAck('enviar_mensaje', { id_conversacion: conGeneral, contenido: 'Intruso' });
        expect(ack.estado).toBe(403);
        expect((await lista(ana)).find((c) => c.id_conversacion === conGeneral).archivada).toBe(true);
    });
});
