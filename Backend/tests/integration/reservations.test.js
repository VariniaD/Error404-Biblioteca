const request = require('supertest');
const app = require('../../app');
const { setupDB, createUser, createBook, createEjemplar } = require('./helpers/db');

const PASSWORD = 'Test123!';
let biblioToken, estudianteToken;
let estudiante;
let bookSinCopias, bookConCopia, ejemplarConCopia;
let reservaPendienteId;

beforeAll(async () => {
  await setupDB();

  await createUser({
    nombre: 'Biblio', apellido: 'Res', correo: 'biblio.res@test.com',
    password: PASSWORD, rolNombre: 'bibliotecario',
  });
  estudiante = await createUser({
    nombre: 'Estudiante', apellido: 'Res', correo: 'estudiante.res@test.com',
    password: PASSWORD, rolNombre: 'estudiante',
  });

  let res = await request(app).post('/api/auth/login')
    .send({ correo: 'biblio.res@test.com', password: PASSWORD });
  biblioToken = res.body.token;

  res = await request(app).post('/api/auth/login')
    .send({ correo: 'estudiante.res@test.com', password: PASSWORD });
  estudianteToken = res.body.token;

  // Libro A: ejemplar marcado manualmente como 'prestado' → sin copias disponibles
  bookSinCopias = await createBook({ titulo: 'Libro Sin Copias' });
  await createEjemplar(bookSinCopias.id, 'EJ-RES-001', 'prestado');

  // Libro B: ejemplar disponible para solicitar_prestamo
  bookConCopia = await createBook({ titulo: 'Libro Con Copia' });
  ejemplarConCopia = await createEjemplar(bookConCopia.id, 'EJ-RES-002', 'disponible');
});

// ===========================================================================
// R1 – Reserva pendiente (sin copias disponibles)
// ===========================================================================
describe('POST /api/reservations - sin copias disponibles', () => {

  test('R1: crea reserva con estado pendiente cuando no hay ejemplares disponibles', async () => {
    const res = await request(app)
      .post('/api/reservations')
      .set('Authorization', `Bearer ${estudianteToken}`)
      .send({ libro_id: bookSinCopias.id, usuario_id: estudiante.id });

    expect(res.status).toBe(201);
    expect(res.body.estado).toBe('pendiente');
    reservaPendienteId = res.body.id;
  });
});

// ===========================================================================
// R2 – solicitar_prestamo=true asigna ejemplar y cambia estado a disponible
// ===========================================================================
describe('POST /api/reservations - solicitar_prestamo=true', () => {

  test('R2: asigna ejemplar y retorna estado disponible', async () => {
    const res = await request(app)
      .post('/api/reservations')
      .set('Authorization', `Bearer ${estudianteToken}`)
      .send({ libro_id: bookConCopia.id, usuario_id: estudiante.id, solicitar_prestamo: true });

    expect(res.status).toBe(201);
    expect(res.body.estado).toBe('disponible');
    expect(res.body.ejemplar_id).toBe(ejemplarConCopia.id);
  });
});

// ===========================================================================
// R3 – Cancelar reserva pendiente
// ===========================================================================
describe('DELETE /api/reservations/:id', () => {

  test('R3: cancela la reserva pendiente y retorna 200', async () => {
    const res = await request(app)
      .delete(`/api/reservations/${reservaPendienteId}`)
      .set('Authorization', `Bearer ${biblioToken}`);

    expect(res.status).toBe(200);
  });
});

// ===========================================================================
// R4 – Reserva duplicada rechazada
// bookConCopia ya tiene una reserva 'disponible' activa del test R2
// ===========================================================================
describe('POST /api/reservations - reserva duplicada', () => {

  test('R4: rechaza segunda reserva activa del mismo usuario para el mismo libro', async () => {
    const res = await request(app)
      .post('/api/reservations')
      .set('Authorization', `Bearer ${estudianteToken}`)
      .send({ libro_id: bookConCopia.id, usuario_id: estudiante.id, solicitar_prestamo: false });

    expect(res.status).toBe(400);
  });
});
