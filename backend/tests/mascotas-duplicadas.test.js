// Una persona no puede registrar dos veces la misma mascota (mismo nombre y especie)
const { pool, reiniciarBase, iniciarSesion, api } = require('./helpers');

let admin, ana, carlos;
beforeAll(async () => {
    await reiniciarBase();
    admin = api(await iniciarSesion('admin@vetcontrol.com'));
    ana = api(await iniciarSesion('ana@correo.com'));         // id_propietario 1 (Max canino, Luna)
    carlos = api(await iniciarSesion('carlos@correo.com'));   // id_propietario 2 (Rocky)
});
afterAll(() => pool.end());

const nueva = (extra = {}) => ({ nombre: 'Pelusa', especie: 'felino', sexo: 'hembra', ...extra });

describe('Mascotas: no se repite una mascota ya registrada', () => {
    test('el propietario no puede registrar otra vez a Max (aunque cambie mayúsculas, tildes o espacios)', async () => {
        const r = await ana.post('/api/mascotas', nueva({ nombre: '  MÁX ', especie: 'Canino' }));
        expect(r.status).toBe(409);
        expect(r.body.mensaje).toMatch(/Ya tienes registrada/);
        expect(r.body.detalles[0].campo).toBe('nombre');
    });

    test('mismo nombre pero otra especie sí se permite', async () => {
        expect((await ana.post('/api/mascotas', nueva({ nombre: 'Max', especie: 'felino' }))).status).toBe(201);
    });

    test('dos propietarios distintos pueden tener mascotas con el mismo nombre', async () => {
        expect((await carlos.post('/api/mascotas', nueva({ nombre: 'Max', especie: 'canino' }))).status).toBe(201);
    });

    test('el personal recibe el aviso redactado para la clínica', async () => {
        const r = await admin.post('/api/mascotas', nueva({ nombre: 'Max', especie: 'canino', id_propietario: 1 }));
        expect(r.status).toBe(409);
        expect(r.body.mensaje).toMatch(/Este propietario ya tiene/);
    });

    test('al editar, no se puede dejar a una mascota con el nombre de otra', async () => {
        const creada = await ana.post('/api/mascotas', nueva({ nombre: 'Nube', especie: 'canino' }));
        expect(creada.status).toBe(201);
        expect((await ana.put(`/api/mascotas/${creada.body.id_mascota}`, { nombre: 'max' })).status).toBe(409);
    });

    test('editar otros datos o guardar con su mismo nombre no se considera duplicado', async () => {
        expect((await ana.put('/api/mascotas/1', { nombre: 'Max', color: 'Dorado' })).status).toBe(200);
    });

    test('una mascota desactivada no bloquea registrar otra con ese nombre', async () => {
        const vieja = await ana.post('/api/mascotas', nueva({ nombre: 'Toby', especie: 'canino' }));
        expect(vieja.status).toBe(201);
        expect((await admin.delete(`/api/mascotas/${vieja.body.id_mascota}`)).status).toBe(204);
        expect((await ana.post('/api/mascotas', nueva({ nombre: 'Toby', especie: 'canino' }))).status).toBe(201);
    });
});
