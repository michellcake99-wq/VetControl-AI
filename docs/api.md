# VetControl AI — Documentación de la API

Base: `http://localhost:3000/api`. Todas las rutas requieren el token del login existente:

```
POST /api/auth/login   {"correo": "vet@vetcontrol.com", "contrasena": "Vet12345"}
→ usar el token en el header:  Authorization: Bearer <token>
```

### Sesión y seguridad del inicio de sesión (Ep7-Hu3)

- El token JWT dura **2 horas**. Con el token vencido las rutas responden `401` con `{ "mensaje": "Tu sesión expiró. Inicia sesión de nuevo para continuar.", "codigo": "sesion_expirada" }`; la interfaz cierra la sesión y lleva al inicio de sesión con ese mensaje. «Cerrar sesión» borra el token y vuelve a la página principal.
- Una cuenta desactivada no puede iniciar sesión (`403`) y su token deja de servir (`401`).
- **Bloqueo:** tras **5 intentos fallidos en 15 minutos** (contraseña incorrecta o correo inexistente) el login de ese correo responde `429` con `{ "codigo": "cuenta_bloqueada", "reintentar_en_minutos": N }` durante 15 minutos, incluso con la contraseña correcta. Un inicio de sesión correcto borra los intentos. Los intentos se guardan en la tabla `intentos_login` (migración `008`).

### Recuperación de contraseña (Ep7-Hu4)

Rutas públicas (no necesitan token):

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/auth/olvide-contrasena` | `{ "correo": "..." }` — envía un enlace por correo. Responde **siempre lo mismo** exista o no el correo (y no envía a cuentas desactivadas). Máximo 5 solicitudes por hora por cuenta; un enlace nuevo anula el anterior |
| POST | `/auth/verificar-token-recuperacion` | `{ "token": "..." }` — `200` si el enlace sirve; `400` si ya se usó, venció o no existe |
| POST | `/auth/restablecer-contrasena` | `{ "token", "contrasena", "confirmacion" }` — mínimo 8 caracteres y deben coincidir. El token es de **un solo uso**, vale **1 hora** y en la base solo se guarda su hash SHA-256 (tabla `tokens_recuperacion`, migración `009`). Al cambiar la contraseña también se quita el bloqueo por intentos fallidos |

El enlace del correo apunta a `FRONTEND_URL/restablecer-contrasena?token=...`. Variables del `.env`: `FRONTEND_URL` (por defecto `http://localhost:5173`) y las del correo (`BREVO_API_KEY`, `CORREO_REMITENTE`). Sin correo configurado y fuera de producción, el enlace se escribe en la consola del servidor para poder probar.

Usuarios de `database/seed.sql` (clave `Vet12345`): `admin@vetcontrol.com` (administrador), `vet@vetcontrol.com` y `vet2@vetcontrol.com` (veterinarios), `ana@correo.com` (dueña de Max y Luna), `carlos@correo.com` (dueño de Rocky), `marta@correo.com` (dueña de Kiwi).

"Personal" = veterinario o administrador.

## Mi perfil (Ep4-Hu4)

Cualquier rol; cada usuario solo ve y edita **su propio** perfil (se usa el usuario del token, nunca un id enviado).

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/perfil` | Datos del usuario: nombre, apellido, correo y rol; propietario: + teléfono, tipo y número de documento, dirección; veterinario: + teléfono, tarjeta profesional, especialidad, universidad, años de experiencia y biografía. Todos los roles traen además `foto` (data URL o `null`) y `fecha_registro` (cuándo se unió a la plataforma). El administrador no tiene teléfono en el modelo |
| PUT | `/perfil` | Edita los datos del rol (propietario: `nombre, apellido, telefono, direccion, tipo_documento, numero_documento`; veterinario: `nombre, apellido, telefono, especialidad, tarjeta_profesional, universidad, anios_experiencia (0–70), biografia (máx. 400)`; administrador: `nombre, apellido`; todos pueden enviar `foto`: data URL JPG/PNG/WebP de máx. ≈350 KB, o `null` para quitarla). El **correo y el rol no se pueden cambiar** (`400`). El documento y la tarjeta profesional, una vez registrados, solo los cambia el personal (`403`); un valor ya usado por otra persona responde `409` |
| PUT | `/perfil/contrasena` | `{ "contrasena_actual", "contrasena_nueva", "confirmacion" }` — exige la actual (si es incorrecta responde `400` con `campo: contrasena_actual`, sin cerrar la sesión), mínimo 8 caracteres, que coincidan y que sea distinta de la actual. Se guarda encriptada |
| POST | `/perfil/eliminar-cuenta` | Solo propietarios (`403` para los demás). `{ "contrasena" }` — si es incorrecta responde `400` con `campo: contrasena` y no cambia nada. «Eliminar» es **desactivar**: la cuenta y sus mascotas quedan inactivas, las citas pendientes (programada, confirmada o reprogramada) se cancelan —con aviso al veterinario— y la historia clínica se conserva. Responde `{ mensaje, citas_canceladas }`; el token deja de servir (`401`) y el login responde `403 La cuenta está desactivada`. Se usa POST y no DELETE porque lleva cuerpo |

**Foto de perfil:** vive en `usuarios.foto` (la reduce el navegador a 256 × 256 px). Se devuelve en el login (`usuario.foto`), en `GET /perfil`, en las listas de veterinarios y propietarios, en `GET /conversaciones/veterinarios` (`foto`) y en cada conversación (`foto_contacto`: la de la otra persona). Requiere la migración `database/migraciones/016_perfil_foto_y_campos.sql` (una base nueva ya la trae en `schema.sql`).

## Propietarios (Ep3-Hu4)

| Método | Ruta | Quién |
|---|---|---|
| GET | `/propietarios?q=&activo=&pagina=&limite=` | personal |
| GET | `/propietarios/me` | propietario |
| POST | `/propietarios` | personal — crea la cuenta y el perfil |
| GET | `/propietarios/:id` | personal o el mismo propietario |
| PUT | `/propietarios/:id` | personal o el mismo propietario (puede completar su documento, no cambiarlo) |
| DELETE | `/propietarios/:id` | personal — desactiva cuenta y mascotas |
| POST | `/propietarios/:id/reactivar` | solo administrador (`403` para los demás) — vuelve a activar la cuenta y **todas** sus mascotas. `409` si ya estaba activo. Responde el propietario actualizado. Los desactivados se ven con `GET /propietarios?activo=false` |
| GET | `/propietarios/:id/mascotas` | personal o el mismo propietario |

```json
POST /api/propietarios
{
  "nombre": "Sofía", "apellido": "Díaz",
  "correo": "sofia@correo.com", "contrasena": "Clave12345",
  "tipo_documento": "CC", "numero_documento": "1091888888",
  "telefono": "3201112244", "direccion": "Calle 5 # 3-10"
}
```

## Mascotas (Ep3-Hu4)

| Método | Ruta | Quién |
|---|---|---|
| GET | `/mascotas?q=&especie=&id_propietario=&activo=&pagina=&limite=` | todos (el propietario solo ve las suyas) |
| POST | `/mascotas` | personal, o propietario (queda a su nombre) |
| GET | `/mascotas/:id` | todos (propietario: solo las suyas) |
| PUT | `/mascotas/:id` | todos (el propietario no puede cambiar el dueño) |
| DELETE | `/mascotas/:id` | personal — borrado lógico |

```json
POST /api/mascotas
{
  "id_propietario": 1, "nombre": "Max", "especie": "canino", "raza": "Labrador",
  "sexo": "macho", "fecha_nacimiento": "2021-03-15", "color": "Dorado",
  "peso_kg": 28.5, "esterilizado": true, "microchip": "985112003456789"
}
```

**Mascota repetida (`409`).** Un propietario no puede tener dos mascotas **activas** con el mismo nombre y la misma especie. La comparación ignora mayúsculas, tildes y espacios de más («Max», « MÁX » y «max» son lo mismo). Aplica al registrar (`POST`) y al editar (`PUT`) el nombre, la especie o el propietario. La respuesta trae `detalles: [{ campo: "nombre", mensaje }]`; si lo hace el propietario el mensaje dice «Ya tienes registrada una mascota…» y si lo hace el personal «Este propietario ya tiene…». El mismo nombre con otra especie, o en otro propietario, sí se permite, y una mascota desactivada no bloquea. El microchip repetido también responde `409`.

## Veterinarios (Ep4-Hu5)

Todo este recurso es exclusivo del **administrador** (los demás roles reciben 403).

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/veterinarios?q=&especialidad=&activo=&pagina=&limite=` | lista paginada |
| POST | `/veterinarios` | crea la cuenta (rol veterinario) y su perfil |
| GET | `/veterinarios/:id` | detalle |
| PUT | `/veterinarios/:id` | edita nombre, apellido, tarjeta, especialidad o teléfono (no correo ni contraseña) |
| DELETE | `/veterinarios/:id` | desactiva la cuenta (ya no puede iniciar sesión; su historial se conserva) |
| GET | `/veterinarios/:id/horarios` | horarios de atención |
| POST | `/veterinarios/:id/horarios` | agrega un horario |
| PUT | `/veterinarios/:id/horarios/:idHorario` | modifica un horario de ese veterinario |
| DELETE | `/veterinarios/:id/horarios/:idHorario` | elimina un horario |

```json
POST /api/veterinarios
{
  "nombre": "Sofía", "apellido": "Díaz", "correo": "sofia@vetcontrol.com",
  "contrasena": "Temporal123", "tarjeta_profesional": "MV-99999",
  "especialidad": "Dermatología", "telefono": "3001234567"
}

POST /api/veterinarios/1/horarios
{ "dia_semana": 1, "hora_inicio": "08:00", "hora_fin": "12:00" }
```

`dia_semana` va de 1 (lunes) a 7 (domingo) y `hora_fin` debe ser posterior a `hora_inicio`. La tarjeta profesional y el correo no se pueden repetir (409).

## Historias clínicas (Ep3-Hu8)

| Método | Ruta | Quién |
|---|---|---|
| GET | `/mascotas/:id/historia` | todos — historia completa + resumen |
| GET | `/historias/:id` | todos |
| PUT | `/historias/:id` | veterinario — antecedentes, alergias, enfermedades_cronicas |
| GET | `/historias/:id/consultas?desde=&hasta=&pagina=` | todos |
| POST | `/historias/:id/consultas` | veterinario |
| GET | `/consultas?q=&id_mascota=&desde=&hasta=&pagina=&limite=` | todos — módulo Consultas (Ep3-Hu13); el propietario solo ve las de sus mascotas |
| GET | `/consultas/:id` | todos — incluye mascota, propietario, tratamientos y `puede_editar` |
| PUT | `/consultas/:id` | el veterinario que la registró |
| POST | `/consultas/:id/tratamientos` | veterinario |
| GET | `/historias/:id/tratamientos?estado=activo` | todos |
| PUT | `/tratamientos/:id` | veterinario (p. ej. `{"estado": "finalizado"}`) |
| GET | `/tratamientos/:id/evoluciones` | todos — notas de seguimiento en orden cronológico (ver Ep5-Hu5) |
| POST | `/tratamientos/:id/evoluciones` | propietario dueño de la mascota, solo en tratamientos activos (ver Ep5-Hu5) |
| GET | `/historias/:id/vacunas` | todos (carné en orden cronológico) |
| POST | `/historias/:id/vacunas` | veterinario (ver Ep4-Hu1) |

"Todos" = cualquier usuario autenticado; el propietario solo accede a lo de sus mascotas.

Examen clínico completo (migración `004`): `actitud` ∈ `alerta | letargico | estuporoso | comatoso | otro` (con `actitud_otro`). `organos_sistemas` admite las claves `estado_general, hidratacion, tegumentario, ojos, oidos, nariz, digestivo, respiratorio, nervioso, musculoesqueletico, cardiovascular, genitourinario`, cada una con `N` (normal), `AN` (anormal) o `NE` (no examinado).

```json
POST /api/historias/3/consultas
{
  "id_cita": 2, "motivo": "Revisión de piel", "anamnesis": "Se rasca hace una semana",
  "peso_kg": 23.1, "temperatura_c": 38.9, "frecuencia_cardiaca": 100,
  "frecuencia_respiratoria": 24, "examen_fisico": "Eritema en abdomen",
  "diagnostico": "Dermatitis alérgica", "proximo_control": "2026-12-01",
  "pulso": 98, "tiempo_llenado_capilar": 2, "ganglios_linfaticos": "Normales",
  "mucosas": "Rosadas", "actitud": "alerta",
  "organos_sistemas": { "estado_general": "N", "digestivo": "AN", "ojos": "NE" }
}

POST /api/consultas/1/tratamientos
{ "medicamento": "Meloxicam", "dosis": "0.1 mg/kg", "frecuencia": "cada 24 horas",
  "via": "oral", "fecha_inicio": "2026-11-10", "fecha_fin": "2026-11-20" }

POST /api/tratamientos/1/evoluciones      (como propietario)
{ "descripcion": "Ya no cojea" }
```

## Seguimiento de tratamientos (Ep5-Hu5)

El propietario deja notas sobre cómo evoluciona su mascota durante un tratamiento, para que el veterinario las vea sin esperar a la siguiente consulta.

| Método | Ruta | Quién |
|---|---|---|
| GET | `/tratamientos/:id/evoluciones` | propietario de la mascota y personal veterinario — notas de la más antigua a la más reciente |
| POST | `/tratamientos/:id/evoluciones` | propietario de la mascota |

```json
POST /api/tratamientos/1/evoluciones
{ "descripcion": "Hoy comió mejor y ya no cojea" }
→ 201 { "id_evolucion": 2, "id_tratamiento": 1, "fecha": "2026-11-27T15:04:05.000Z",
        "descripcion": "Hoy comió mejor y ya no cojea", "estado_general": null,
        "dosis_aplicada": true, "autor_nombre": "Ana", "autor_apellido": "Torres", ... }
```

- `descripcion` es **obligatoria** (texto no vacío, máximo 2000 caracteres); `estado_general` (1 a 5) y `dosis_aplicada` (por defecto `true`) son opcionales.
- La **fecha y la hora** las guarda el servidor y el **autor** es el usuario de la sesión: no se pueden enviar desde el cliente.
- Solo se aceptan notas en tratamientos **activos** de las mascotas del propietario: un tratamiento finalizado o suspendido responde `409`; el de otro propietario, el veterinario y el administrador reciben `403`; uno inexistente, `404`.
- Las notas **no se pueden editar ni eliminar**: no existen rutas para hacerlo y, desde la migración `012`, un trigger de la base de datos lo impide. Tampoco se puede borrar un tratamiento que tenga notas (migración `011`, `ON DELETE RESTRICT`).
- **Bases que ya tienen datos (Supabase):** ejecutar `database/migraciones/011_ep5-hu5_seguimiento_tratamientos.sql` y después `012_ep5-hu5_notas_inmutables.sql`. No borran nada y se pueden ejecutar más de una vez.

## Vacunas (Ep4-Hu1)

| Método | Ruta | Quién |
|---|---|---|
| GET | `/vacunas/catalogo?especie=felino` | todos — vacunas disponibles (las de esa especie + las que aplican a todas) |
| GET | `/historias/:id/vacunas` | todos — carné en orden cronológico; el propietario solo el de sus mascotas |
| POST | `/historias/:id/vacunas` | veterinario — registra una vacuna |
| PUT | `/vacunas/:id` | veterinario — corrige un registro ingresado por error |

```json
POST /api/historias/2/vacunas
{
  "id_catalogo": 8, "laboratorio": "Zoetis", "lote": "FL-001",
  "fecha_aplicacion": "2026-11-10", "proxima_dosis": "2027-11-10",
  "observaciones": "Sin reacciones"
}

PUT /api/vacunas/4
{ "lote": "FL-002", "proxima_dosis": "2027-12-01" }
```

- La vacuna se elige del catálogo con `id_catalogo` (el nombre se toma del catálogo). Para una vacuna que no esté en el catálogo se envía `nombre` sin `id_catalogo`.
- La vacuna del catálogo debe servir para la especie de la mascota (si no, `400` en el campo `id_catalogo`).
- `proxima_dosis` debe ser posterior a `fecha_aplicacion`, y la aplicación no puede ser futura (`400` en el campo correspondiente). Al corregir se valida con las fechas finales (las nuevas + las ya guardadas).
- Cada vacuna del carné incluye `nombre_veterinario` y `dias_refuerzo` (sugerencia del catálogo para la próxima dosis).
- **Bases que ya tienen datos (Supabase):** ejecutar `database/migraciones/001_ep4-hu1_catalogo_vacunas.sql`. No borra nada y se puede ejecutar más de una vez.

## Citas (Ep3-Hu10)

Todas las rutas exigen el token JWT. Las fechas se envían en formato ISO 8601 con zona horaria (por ejemplo `2026-11-20T10:30:00-05:00`).

| Método | Ruta | Quién |
|---|---|---|
| POST | `/citas` | propietario (solo para sus mascotas), veterinario (solo en su agenda) o administrador |
| GET | `/citas?estado=&desde=&hasta=&id_mascota=&id_veterinario=&orden=asc|desc&pagina=&limite=` | todos — el propietario ve las suyas, el veterinario su agenda y el administrador todas |
| GET | `/citas/:id` | el propietario de la mascota, el veterinario de la cita o el administrador |
| PUT o PATCH | `/citas/:id/estado` | según el cambio (ver tabla de estados) |
| GET | `/citas/veterinarios` | todos — veterinarios activos para elegir al pedir la cita (Ep3-Hu14) |
| GET | `/citas/ocupados?id_veterinario=&fecha=AAAA-MM-DD` | todos — horarios ya tomados de ese veterinario ese día, sin datos de otras personas (Ep3-Hu14) |

```json
POST /api/citas
{ "id_mascota": 1, "id_veterinario": 1, "fecha_hora": "2026-11-20T10:30:00-05:00",
  "motivo": "Vacuna anual", "tipo_consulta": "vacunacion" }

PUT /api/citas/5/estado
{ "estado": "atendida", "observaciones": "Sin novedades" }
```

`tipo_consulta` es opcional (por defecto `consulta_general`; migración `006`): `consulta_general`, `vacunacion`, `control`, `desparasitacion`, `cirugia`, `urgencia` u `otro`.

**Duración:** la define el tipo de consulta, no quien pide la cita: consulta general 30 min, vacunación 15, control 30, desparasitación 15, cirugía 60, urgencia 30 y otro 30. El propietario no elige la duración: si envía `duracion_min` se ignora. El veterinario y el administrador sí pueden ajustarla al agendar con `duracion_min` (entre 10 y 240); si no la envían se usa la del tipo. La duración del tipo es la que se usa para detectar cruces de horario.

La cita que pide el propietario nace con estado `programada` (la «solicitada» de los criterios de la historia) y espera la confirmación del veterinario. La que agenda el veterinario (en su propia agenda) o el administrador nace ya `confirmada`.

Reglas de la creación:

- No se permiten fechas u horas pasadas (`400`).
- Un veterinario no puede tener dos citas activas (`programada`, `confirmada` o `reprogramada`) que se crucen en el tiempo: responde `409` con el mensaje «El veterinario ya tiene una cita en ese horario (ocupado de 10:00 a 10:30). Elija otra hora.». Una cita cancelada libera el horario.
- El propietario que agenda para la mascota de otra persona recibe `403`; mascota inexistente `404`; veterinario inexistente o desactivado `400`.

Estados (los del tipo `estado_cita` de la base de datos: `programada`, `confirmada`, `reprogramada`, `cancelada`, `atendida`, `no_asistio`). Equivalencias con los criterios: «solicitada» = `programada` y «completada» = `atendida`. El estado `confirmada` se agregó en Ep3-Hu14 (migración `005`).

Cambios de estado permitidos (cualquier otro responde `409`; si el estado es válido pero el rol no puede hacerlo, `403`):

| Estado actual | Nuevo estado | Quién |
|---|---|---|
| `programada` o `reprogramada` | `confirmada` | veterinario de la cita o administrador |
| `confirmada` | `atendida` (completada) | veterinario de la cita o administrador |
| `confirmada` | `no_asistio` | veterinario de la cita o administrador |
| `programada`, `confirmada` o `reprogramada` | `cancelada` | propietario de la mascota, veterinario de la cita o administrador |

Una cita solicitada (`programada`) no puede pasar directo a `atendida`: primero se confirma (Ep5-Hu6). `atendida`, `cancelada` y `no_asistio` son estados finales. Cada cambio genera un aviso en la campana (y por correo): si lo hace el personal, le llega al propietario («Cita confirmada», «Cita cancelada», «Cita completada»); si el propietario cancela, le llega al veterinario. En la interfaz, al completar una cita el veterinario puede registrar de una vez su consulta (`/consultas/nueva?mascota=ID&cita=ID`). Al registrar una consulta asociada a una cita (`POST /historias/:id/consultas` con `id_cita`), la cita pasa automáticamente a `atendida`.

## Consultas y tratamientos por mascota (Ep3-Hu9)

Además de las rutas por historia clínica de arriba:

| Método | Ruta | Quién |
|---|---|---|
| GET | `/mascotas/:id/consultas?desde=&hasta=&pagina=&limite=` | todos (el propietario solo las de sus mascotas) |
| GET | `/mascotas/:id/tratamientos?estado=activo|finalizado|suspendido` | todos (el propietario solo las de sus mascotas) |

Las consultas se listan de la más reciente a la más antigua e incluyen `nombre_veterinario` y `total_tratamientos`; los tratamientos incluyen `fecha_consulta` y `diagnostico`. Solo el veterinario crea o modifica consultas y tratamientos; el propietario únicamente consulta los de sus mascotas.

La colección de Postman para probar estas rutas está en `docs/VetControl-AI.postman_collection.json`.

## Historial médico cronológico (Ep4-Hu2)

| Método | Ruta | Quién |
|---|---|---|
| GET | `/mascotas/:id/historial?tipo=&desde=&hasta=&orden=&pagina=&limite=` | todos (el propietario solo el de sus mascotas) — solo lectura |

Reúne en una sola lista las consultas, los tratamientos y las vacunas de la mascota.

- `tipo`: `consulta`, `tratamiento` o `vacuna` (sin él, trae los tres).
- `desde` y `hasta`: fechas `AAAA-MM-DD`, ambas incluidas. Se comparan con el día de la consulta (hora de Colombia), el inicio del tratamiento o la aplicación de la vacuna. `desde` no puede ser posterior a `hasta` (400).
- `orden`: `desc` (por defecto, lo más reciente primero) o `asc`.
- Paginado como el resto de listados (`pagina`, `limite`; 20 por página por defecto).

Respuesta: `{ mascota: { id_mascota, nombre, especie }, resumen: { consulta, tratamiento, vacuna }, datos: [...], meta }`. `resumen` cuenta los registros del rango de fechas sin importar el `tipo`, para mostrar cuántos hay de cada uno. Cada elemento de `datos` trae `tipo`, `id`, `fecha`, `momento`, `titulo`, `detalle`, `estado` (solo tratamientos), `id_consulta` y `extra` con los datos propios de su tipo (veterinario, laboratorio, lote, próxima dosis, fecha de fin, etc.). Si la mascota no tiene registros (o ninguno cumple los filtros), `datos` llega vacío y la pantalla muestra el mensaje correspondiente. Una mascota de otro propietario responde 403. No hay rutas para crear, modificar ni borrar desde el historial.

## Seguimiento de la evolución de la mascota (Ep4-Hu3)

| Método | Ruta | Quién |
|---|---|---|
| GET | `/mascotas/:id/seguimiento` | todos (el propietario solo el de sus mascotas) |
| POST | `/mascotas/:id/seguimiento` | veterinario, administrador o el propietario de la mascota — `{ "peso_kg": 28.5, "fecha": "2026-11-20", "observaciones": "..." }` |

- `peso_kg` es obligatorio, numérico y mayor que cero (máximo 2000). `fecha` es opcional (`AAAA-MM-DD`, por defecto hoy) y no puede ser futura. `observaciones` es opcional (máximo 1000 caracteres). Si algo no cumple, responde 400 con `detalles` indicando el campo.
- El `GET` responde `{ mascota: { id_mascota, nombre, especie, peso_kg }, datos: [...] }` con los registros del más reciente al más antiguo. Cada uno trae `id_seguimiento`, `fecha`, `peso_kg`, `observaciones`, `id_usuario`, `registrado_por` y `rol_registrador` (`veterinario`, `propietario` o `administrador`), para saber quién lo registró. Una mascota sin registros devuelve `datos: []`.
- El `POST` responde 201 con el registro creado. El peso actual de la mascota (`mascotas.peso_kg`) pasa a ser el del registro con la fecha más reciente; un registro de una fecha anterior no lo cambia.
- Una mascota de otro propietario responde 403 y una inexistente, 404. Tabla `seguimiento_peso` (migración `010`).

## Pendientes de la mascota (Ep5-Hu4)

| Método | Ruta | Quién |
|---|---|---|
| GET | `/mascotas/:id/pendientes` | todos (el propietario solo los de sus mascotas) |

- Junta en una sola respuesta lo que tiene pendiente la mascota: **próximas citas** (programadas, confirmadas o reprogramadas que aún no ocurren), **vacunas por aplicar o vencidas** (la próxima dosis de la última aplicación de cada vacuna; si ya se aplicó el refuerzo, la dosis anterior deja de contar) y **tratamientos activos**. Las citas atendidas, canceladas o a las que no asistió, y los tratamientos finalizados o suspendidos, no aparecen.
- Respuesta: `{ mascota: { id_mascota, nombre, especie }, fecha_corte, total, vencidos, vacunas: { total, al_dia, porcentaje }, datos: [...] }`. Una mascota sin pendientes devuelve `datos: []` y `total: 0`; la pantalla muestra el mensaje correspondiente.
- Cada elemento de `datos` trae `tipo` (`cita`, `vacuna` o `tratamiento`), `id`, `titulo` (motivo de la cita, nombre de la vacuna o medicamento), `fecha` (`AAAA-MM-DD`) y `estado`: `proximo` (la fecha es hoy o futura) o `vencido` (la fecha ya pasó). Además, según el tipo: `fecha_hora`, `estado_cita`, `tipo_consulta` y `nombre_veterinario` (cita); `fecha_aplicacion` (vacuna); `dosis`, `frecuencia`, `via`, `fecha_inicio`, `fecha_fin` e `id_consulta` (tratamiento).
- La `fecha` de una cita es su día en hora de Colombia; la de una vacuna, su próxima dosis; la de un tratamiento, su fecha de fin (un tratamiento activo cuya fecha de fin ya pasó se marca `vencido`; sin fecha de fin está en curso y se ordena por su inicio).
- `datos` va ordenado por fecha, de la más antigua a la más cercana, así que los vencidos quedan primero. Con la misma fecha: citas, luego vacunas y luego tratamientos.
- `vacunas` es el resumen que usa el dashboard: `total` de vacunas distintas registradas, `al_dia` (sin refuerzo pendiente o con la próxima dosis todavía vigente) y `porcentaje` (`null` si no hay vacunas registradas). El porcentaje del inicio es la suma de `al_dia` entre la suma de `total` de todas las mascotas del propietario.
- Una mascota de otro propietario responde 403 y una inexistente, 404. No necesita migración: usa las tablas existentes (`citas`, `vacunas`, `tratamientos`).

## Asistente de IA (Ep6-Hu1, Ep6-Hu2 y Ep6-Hu5)

| Método | Ruta | Quién |
|---|---|---|
| POST | `/ia/resumir-historial` | todos (con token) — `{ "id_mascota": 1 }`; el propietario solo para sus mascotas. Resume antecedentes, diagnósticos recientes, tratamientos activos y vacunas usando solo los datos de esa mascota. Responde `{ respuesta, aviso, modelo, fecha, consultas_restantes }`; `aviso` es el texto que indica que lo generó una IA. Cuenta para el límite de consultas y queda en `interacciones_ia` (Ep6-Hu2) |
| POST | `/ia/consultar` | todos (con token). Con `id_mascota`, el propietario solo puede preguntar por las suyas |
| GET | `/ia/cupo` | todos (con token) — consultas que le quedan al usuario: `{ limite, ventana_minutos, usadas, restantes, minutos_para_nueva }`; `minutos_para_nueva` solo trae valor cuando `restantes` es 0 (Ep6-Hu5) |

```json
POST /api/ia/consultar
{ "pregunta": "¿Cada cuánto debo desparasitar a mi perro?", "id_mascota": 1 }

200 OK
{
  "id_interaccion": 12,
  "respuesta": "En general se recomienda…",
  "modelo": "openai/gpt-oss-120b",
  "fecha": "2026-11-14T20:15:03.120Z",
  "consultas_restantes": 19,
  "aviso": "Respuesta generada por inteligencia artificial. Es un apoyo y no reemplaza el criterio del veterinario."
}
```

- `aviso` (Ep6-Hu5) es el texto que la pantalla muestra bajo cada respuesta para indicar que la generó una IA.
- `id_mascota` es opcional. Si se envía, la IA recibe como contexto **solo** los datos de esa mascota (antecedentes, últimas consultas, tratamientos activos y vacunas).
- **Trato según el usuario:** además de las instrucciones base, la IA recibe el nombre de pila y el rol de quien consulta (propietario, veterinario o administrador) para saludarlo por su nombre y adaptar el tono: cercano y sencillo con el propietario, de colega con el veterinario y orientado al uso de la plataforma con el administrador. El nombre se lee de la cuenta en el servidor; no se envía desde el cliente.
- Cada consulta, exitosa o fallida, se guarda en la tabla `interacciones_ia` (usuario, mascota, pregunta, respuesta, modelo, fecha y error si lo hubo).
- **Límite por usuario:** `IA_LIMITE_CONSULTAS` consultas cada `IA_VENTANA_MINUTOS` minutos (por defecto 20 cada 60). Al pasarlo responde `429` indicando cuánto falta para volver a consultar. Cuentan todas las consultas, también el resumen de la historia y las que fallan; `GET /ia/cupo` permite mostrar cuántas quedan.
- **Errores del servicio** (el servidor nunca se detiene): `502` si el proveedor falla o no responde bien, `503` si está saturado o falta configurar la clave, `504` si tarda más de `IA_TIEMPO_MAXIMO_MS`.
- **Configuración:** la clave va en `IA_API_KEY` del `.env` (ver `backend/.env.example`), nunca en el código. Por defecto usa Groq, que es gratuito y sin tarjeta; cualquier proveedor compatible con OpenAI sirve cambiando `IA_URL_BASE` e `IA_MODELO`.
- **Bases que ya tienen datos (Supabase):** ejecutar `database/migraciones/002_ep6-hu1_interacciones_ia.sql`.

## Errores

Todas las respuestas de error usan `{"mensaje": "..."}`, igual que el login existente.

| Código | Cuándo |
|---|---|
| 400 | Datos inválidos — incluye `detalles: [{campo, mensaje}]` |
| 401 | Sin token, token inválido/expirado o cuenta desactivada |
| 403 | El rol no tiene permiso o el recurso no es del propietario |
| 404 | No existe |
| 409 | Dato único repetido (correo, documento, microchip) o conflicto de estado |

## Chat (Ep8-Hu1, Ep8-Hu2, Ep8-Hu3, Ep8-Hu4 y Ep8-Hu5)

| Método | Ruta | Quién |
|---|---|---|
| GET | `/conversaciones/veterinarios` | propietario — veterinarios activos a los que puede escribir |
| GET | `/conversaciones` | propietario o veterinario — sus conversaciones, de la más reciente a la más antigua (ver Ep8-Hu3) |
| POST | `/conversaciones` | propietario — `{ "id_veterinario": 1, "id_mascota": 1 }` (mascota opcional) |
| GET | `/conversaciones/:id/mensajes?antes=&limite=` | solo los dos participantes — historial por páginas (ver Ep8-Hu3) |
| PUT | `/conversaciones/:id/leidos` | solo los dos participantes — marca como leídos los mensajes recibidos (ver Ep8-Hu2) |

Los mensajes se envían por Socket.IO: `io({ auth: { token } })` y el evento `enviar_mensaje` `{ id_conversacion, contenido }`, que responde `{ mensaje }` o `{ error, estado }`. Los mensajes recibidos llegan por el evento `nuevo_mensaje` (ver Ep8-Hu2).

Recepción en tiempo real (Ep8-Hu2):

- Cada usuario que conecta el socket entra a su sala `usuario:<id>`. Al guardar un mensaje, el servidor emite el evento **`nuevo_mensaje`** (con el mensaje completo, igual al de `ack.mensaje`) al propietario y al veterinario de la conversación, en todas sus pestañas abiertas; nadie más lo recibe y un mensaje rechazado no se entrega. El remitente también lo recibe (en sus otras pestañas), así que el cliente debe ignorar los repetidos por `id_mensaje`.
- Si el destinatario no está conectado, el mensaje queda guardado y lo ve al volver: aparece en `ultimo_mensaje` y en el historial.
- `GET /conversaciones` agrega `no_leidos` a cada conversación: cuántos mensajes recibidos (los que envió la otra persona) todavía no se han marcado como leídos.
- `PUT /conversaciones/:id/leidos` marca como leídos los mensajes que recibió quien llama (no toca los suyos) y responde `{ "actualizados": N }`. Repetirlo responde `{ "actualizados": 0 }`. Otro usuario recibe `403` y una conversación inexistente, `404`.
- En el frontend, al abrir la conversación se marcan como leídos; si llega un mensaje con la conversación abierta se muestra al instante (sin mover la pantalla a quien está leyendo mensajes antiguos) y si está cerrada suma al contador. Al reconectarse el socket se recupera lo que llegó mientras no había conexión.
- No necesita migración: usa la columna `leido` de `mensajes`, que ya existe.

Historial de conversaciones (Ep8-Hu3):

- `GET /conversaciones` devuelve por conversación `id_conversacion`, `nombre_contacto` (la otra persona), `nombre_mascota` y `ultimo_mensaje` `{ contenido, id_remitente, fecha_envio }` (`null` si aún no hay mensajes). Se ordena por la fecha del último mensaje, de la más reciente a la más antigua; una conversación sin mensajes cuenta con su fecha de creación. Quien no tiene conversaciones recibe `[]`.
- `GET /conversaciones/:id/mensajes` ya **no** devuelve todos los mensajes sino una página: `{ "datos": [...], "hay_mas": true }`.
  - Sin parámetros entrega los 30 mensajes más recientes. `limite` (1 a 100, por defecto 30) cambia el tamaño de la página.
  - `antes=<id_mensaje>` entrega los mensajes anteriores a ese (el más antiguo que ya se tiene). El mensaje debe ser de la misma conversación; si no, responde `400`.
  - `datos` siempre sale en orden cronológico (del más antiguo al más reciente); `hay_mas` indica si quedan mensajes más antiguos por cargar.
  - Un parámetro inválido (`limite=0`, `antes=abc`, ...) responde `400`; quien no participa en la conversación recibe `403` y si no existe, `404`.
- No necesita migración: usa las tablas `conversaciones` y `mensajes`.

Restricciones según el rol (Ep8-Hu5):

- El chat es solo entre un propietario y un veterinario: el administrador recibe `403` en todas las rutas y no puede conectarse al socket; un veterinario no puede iniciar conversaciones ni escribirle a otro veterinario.
- Un propietario solo puede escribirle a veterinarios activos (y un veterinario solo a propietarios activos).
- Solo los participantes de una conversación pueden leer y enviar mensajes en ella.
- Los intentos no permitidos se rechazan con `403` (`estado: 403` en el socket) y el mensaje **no** se guarda.
- El servidor de Socket.IO vuelve a validar el usuario (cuenta activa) y su rol en cada evento, no solo al conectarse.

Estado de atención del veterinario (Ep8-Hu4):

- `GET /conversaciones` (propietario) y `GET /conversaciones/veterinarios` agregan a cada veterinario `estado_atencion`: `{ id_veterinario, en_linea, en_horario, proxima_atencion, horario }`.
  - `en_linea`: `true` mientras el veterinario tenga el chat abierto (en una o varias pestañas).
  - `en_horario`: `true` / `false` según su horario de atención (tabla `horarios_veterinario`) a la hora actual de Colombia; `null` si no tiene horario registrado. La hora de fin no cuenta (atiende hasta justo antes).
  - `proxima_atencion`: `{ dia_semana, hora_inicio, hoy }` cuando está fuera de horario (`null` si está en horario o no tiene horario).
  - `horario`: sus franjas semanales `{ dia_semana, hora_inicio, hora_fin }`.
  - El veterinario no recibe este campo en sus conversaciones.
- Tiempo real (Socket.IO), solo para propietarios, únicamente sobre veterinarios con los que tienen una conversación:
  - `estados_veterinarios` `[{ id_veterinario, en_linea }]` al conectarse.
  - `estado_veterinario` `{ id_veterinario, en_linea }` cuando un veterinario se conecta (su primera pestaña) o se desconecta (la última).
  - `horario_actualizado` `{ id_veterinario }` cuando el administrador crea, edita o borra un horario (`/veterinarios/:id/horarios`).
  - El evento `seguir_veterinario` `{ id_veterinario }` empieza a recibir ese estado tras iniciar una conversación nueva; responde `{ estado: { id_veterinario, en_linea } }` o `{ error, estado: 403 | 400 }`.
- Aviso fuera de horario: si un propietario envía un mensaje cuando el veterinario está fuera de su horario, el mensaje se guarda igual y la respuesta del evento `enviar_mensaje` trae además `aviso` (texto con el día y la hora en que vuelve a atender). Si está en horario, no tiene horario registrado o escribe el veterinario, no hay aviso.
- La presencia se guarda en la memoria del servidor (un solo proceso): si se reinicia, los veterinarios aparecen fuera de línea hasta que vuelvan a conectarse.

### Mejoras del chat: personalización y organización

Todas las rutas son para propietario o veterinario (el administrador recibe `403`).

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/conversaciones/preferencias` | `{ fondo, color_burbujas, agrupar_por_mascota, fondo_imagen }` del usuario. Sin haber elegido nada: `{ "fondo": "predeterminado", "color_burbujas": "azul", "agrupar_por_mascota": false, "fondo_imagen": null }` |
| PUT | `/conversaciones/preferencias` | Cambia una o varias opciones (las que no se envían se conservan) y devuelve las cuatro. Al menos un campo; `400` si hay un valor no permitido o un campo desconocido |
| PUT | `/conversaciones/:id/fijar` | `{ "fijada": true }` — fija o desfija la conversación; responde `{ id_conversacion, fijada, archivada }` |
| PUT | `/conversaciones/:id/archivar` | `{ "archivada": true }` — archiva o restaura la conversación; responde `{ id_conversacion, fijada, archivada }` |
| GET | `/conversaciones?q=` | La misma lista de siempre, filtrada con la lupa (ver abajo) |

- Valores permitidos: `fondo` = `predeterminado`, `claro`, `menta`, `cielo`, `lavanda`, `arena`, `noche`; `color_burbujas` = `azul`, `verde`, `morado`, `naranja`, `rosa`, `grafito`; `agrupar_por_mascota` = `true` / `false`. Se guardan en la cuenta (tabla `preferencias_chat`), así que acompañan al usuario en cualquier dispositivo.
- `fondo_imagen` es la imagen de fondo propia del chat: un data URL `data:image/(jpeg|png|webp);base64,…` de **máximo 400 KB** (el navegador la reduce antes de enviarla; `400` si no es una imagen o pesa más). `null` la quita; si el campo no se envía, la imagen no se toca. Cuando hay imagen, se dibuja sobre el color de `fondo`.
- Fijar y archivar son **individuales**: lo que hace el propietario no cambia lo que ve el veterinario, y viceversa (tabla `conversaciones_usuario`). Solo los dos participantes pueden hacerlo (`403` para otro usuario, `404` si la conversación no existe).
- `GET /conversaciones` agrega `fijada` y `archivada` a cada conversación y devuelve también las archivadas (la pantalla las separa en su pestaña). Orden: primero las fijadas y luego por la fecha del último mensaje.
- `q` (opcional, máximo 60 caracteres, `400` si se pasa) busca por el nombre del contacto, el nombre de la mascota o el texto de los mensajes, sin distinguir mayúsculas ni tildes. Los caracteres `%`, `_` y `\` se buscan como texto normal.
- Un mensaje nuevo (enviado por el evento `enviar_mensaje`) saca la conversación del archivo de **los dos** participantes, para que no se pierda en la bandeja de archivadas. Lo fijado no cambia.
- Las pestañas Todas / Sin leer / Archivadas y la agrupación por mascota las arma la pantalla con estos datos (`archivada`, `no_leidos` e `id_mascota`).
- Requiere las migraciones `database/migraciones/013_mejoras-chat_preferencias_y_organizacion.sql` y, para la imagen de fondo, `014_mejoras-chat_imagen_de_fondo.sql` (una base nueva ya las trae en `schema.sql`).

## Consulta en curso (borrador automático)

Permite al veterinario ir diligenciando la consulta **mientras atiende al paciente**: lo que escribe se guarda solo como borrador y puede retomarlo después, incluso desde otro equipo. El borrador **no es parte de la historia clínica** (no aparece en el historial ni lo ve el propietario) hasta que se finaliza la consulta. Todas las rutas son solo para veterinarios (`403` para los demás).

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/consultas/borradores?mascota=` | Borradores del veterinario (el más reciente primero); `mascota` filtra por paciente. Cada uno trae `id_borrador`, `id_mascota`, `nombre_mascota`, `nombre_propietario`, `id_cita`, `datos`, `fecha_inicio` y `fecha_actualizacion` |
| PUT | `/consultas/borradores` | `{ "id_mascota": 1, "id_cita": 5, "datos": { "valores": {…}, "tratamientos": […] } }` — crea o actualiza el borrador de esa mascota y devuelve `{ id_borrador, id_mascota, id_cita, fecha_inicio, fecha_actualizacion }`. Se llama sola mientras se escribe |
| DELETE | `/consultas/borradores/:id` | Descarta el borrador (`204`; `404` si no existe o es de otro veterinario) |

- Un veterinario tiene **un solo borrador por mascota** (guardar de nuevo lo actualiza y conserva `fecha_inicio`). Cada veterinario ve únicamente los suyos.
- `datos.valores` son los campos del formulario (texto o número, máx. 5000 caracteres cada uno; `organos_sistemas` es un objeto `{ ojos: "N", … }`) y `datos.tratamientos` una lista de máximo 20. No se validan como una consulta completa porque aún está a medias; el borrador completo no puede pasar de ~60 KB (`400`).
- `id_cita` (opcional) debe existir, ser de esa mascota y no estar cancelada; si un guardado posterior no la envía, se conserva. `404` si la mascota no existe.
- **Al finalizar**, `POST /historias/:id/consultas` crea la consulta real y elimina en la misma operación el borrador de ese veterinario para esa mascota. Si la consulta no se puede crear (datos inválidos), el borrador se conserva.
- En la pantalla: el botón **Iniciar consulta** de las citas abre el formulario con la cita asociada y deja la consulta «en curso»; la lista de **Consultas en curso** (arriba del módulo Consultas) permite continuarlas o descartarlas.
- Requiere la migración `database/migraciones/015_consulta-en-curso_borradores.sql` (una base nueva ya la trae en `schema.sql`).

## Notificaciones y recordatorios (Ep5-Hu1)

Todas las rutas exigen token; cada usuario solo ve y marca las suyas.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/notificaciones?solo_no_leidas=true&pagina=&limite=` | Bandeja del usuario (más recientes primero). Una notificación aparece cuando llega su hora; las canceladas no se muestran |
| GET | `/notificaciones/no-leidas` | `{ "no_leidas": 3 }` — número que muestra la campana |
| PATCH | `/notificaciones/:id/leida` | Marca una como leída (`404` si no es del usuario) |
| POST | `/notificaciones/marcar-leidas` | Marca todas como leídas |

Cuándo se generan:

- Cita **confirmada** → recordatorio al propietario 24 h antes (si falta menos, sale de inmediato). Si la cita se cancela o cambia de fecha, el recordatorio pendiente se cancela o se reprograma. No se crea dos veces el mismo recordatorio.
- Cita **solicitada** por un propietario → aviso al veterinario.
- Vacuna registrada con `proxima_dosis` (Ep5-Hu2) → recordatorio al propietario 7 días antes, a las 8:00 a. m. (hora de la clínica), con el nombre de la mascota, la vacuna y la fecha; si faltan menos de 7 días sale de inmediato. Si la fecha se corrige (`PUT /vacunas/:id`) el recordatorio se actualiza o, si se quita la fecha, se cancela. Cuando se registra una nueva aplicación de la misma vacuna para esa mascota (la dosis ya se aplicó), o la fecha ya pasó, no se recuerda más.
- Tratamiento **recetado** → aviso inmediato «Nuevo tratamiento» al propietario (con medicamento, dosis, frecuencia y, si empieza otro día, desde cuándo). Se envía al registrar el tratamiento, porque los recordatorios de dosis solo salen a partir de la siguiente hora de toma (hasta un día después si es diaria). Solo lo recibe el propietario; también sale por correo.
- Tratamiento **activo** (Ep5-Hu3) → recordatorio al propietario en cada dosis, con mascota, medicamento, dosis y hora. Las dosis se cuentan desde las 8:00 a. m. del día de inicio según la frecuencia escrita («cada 8 horas», «3 veces al día», «diaria», «cada 2 días», «semanal»; si no se entiende se recuerda una vez al día). Solo se avisa la dosis más reciente y nunca dos veces la misma. No se generan recordatorios si el tratamiento está finalizado o suspendido (`PUT /tratamientos/:id` cancela los pendientes), si aún no empieza o si `fecha_fin` ya pasó.
- Cada minuto el servidor envía por correo (Brevo) los recordatorios que ya llegaron a su hora. Variables del `.env`: `BREVO_API_KEY`, `CORREO_REMITENTE` y, opcional, `CORREO_NOMBRE`. Sin esas variables las notificaciones siguen apareciendo en la plataforma, pero no se envía correo.

## Calendario

Requiere token. Un solo endpoint de lectura que reúne en una lista los eventos pasados y próximos de la persona, según su rol: el **propietario** ve lo de sus mascotas, el **veterinario** su agenda y lo que atendió, y el **administrador** toda la clínica.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/calendario?desde=AAAA-MM-DD&hasta=AAAA-MM-DD` | Eventos del rango, ordenados por fecha y hora |

- Respuesta: `{ "desde", "hasta", "total", "datos": [ … ] }`. Cada evento trae `tipo`, `fecha`, `id_registro`, `id_mascota`, `nombre_mascota`, `titulo`, `detalle` y `todo_el_dia`; las citas añaden `estado` y `duracion_min`.
- Tipos de evento: `cita`, `consulta`, `control` (próximo control indicado en una consulta), `vacuna` (aplicada), `proxima_vacuna` (próxima dosis) y `tratamiento_fin` (fecha de fin de un tratamiento).
- Validación (`400`): ambas fechas son obligatorias, `hasta` no puede ser anterior a `desde` y el rango no puede superar **62 días** (la pantalla pide el mes visible con sus semanas completas).
- En la pantalla (`/calendario`): vista mensual con filtros por tipo, panel con el detalle del día elegido y un enlace desde cada evento a la cita, la consulta o la ficha correspondiente.

## Pantalla del asistente de IA (Ep6-Hu5)

La opción «Asistente IA» del menú (`/asistente`) abre una conversación con el asistente: se elige una mascota (o «Pregunta general»), se escribe la pregunta (3 a 2000 caracteres; Enter envía y Shift+Enter hace un salto de línea) o se toca una sugerencia. Mientras responde se muestra un indicador de «escribiendo», cada respuesta lleva el aviso de que la generó una IA, se muestran las consultas que le quedan al usuario y, si falla, la pregunta se conserva con un botón «Reintentar». El botón «Resumir historial» usa `/ia/resumir-historial`. El saludo («¡Hola, Ana! Soy NubiVet») usa el nombre de la sesión, y el texto de bienvenida, el subtítulo y las sugerencias cambian según el rol. Usa `/ia/consultar`, `/ia/resumir-historial` y `/ia/cupo`; la conversación vive solo en la pantalla (no se guarda entre sesiones) y cada pregunta se responde de forma independiente: el asistente no recuerda las preguntas anteriores.

## Centro de ayuda

El botón «¿Necesitas ayuda?» del menú lateral abre `/ayuda`, disponible para todos los roles con sesión. Es una página del frontend (no usa endpoints nuevos) con un buscador, accesos rápidos y preguntas frecuentes que cambian según el rol. El buscador no distingue mayúsculas ni tildes. El contenido vive en `frontend/src/utils/ayuda.js`.

Los datos de contacto de la clínica (`CONTACTO_CLINICA`: correo, teléfono y horario) están vacíos a propósito: cuando se completen en ese archivo, aparecen solos en el bloque «¿Sigues con dudas?». Mientras estén vacíos, la página solo ofrece el chat y el asistente.
