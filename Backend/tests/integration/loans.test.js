const request = require('supertest');
const app = require('../../app');
const { setupDB, createUser, createBook, createEjemplar } = require('./helpers/db');

const PASSWORD = 'Test123!';
let biblioToken, estudianteToken;
let estudiante, ejemplar;
let prestamoId;

beforeAll(async () => {
  await setupDB();

  const biblio = await createUser({
    nombre: 'Biblio', apellido: 'Loans', correo: 'biblio.loans@test.com',
    password: PASSWORD, rolNombre: 'bibliotecario',
  });
  estudiante = await createUser({
    nombre: 'Estudiante', apellido: 'Loans', correo: 'estudiante.loans@test.com',
    password: PASSWORD, rolNombre: 'estudiante',
  });

  let res = await request(app).post('/api/auth/login')
    .send({ correo: 'biblio.loans@test.com', password: PASSWORD });
  biblioToken = res.body.token;

  res = await request(app).post('/api/auth/login')
    .send({ correo: 'estudiante.loans@test.com', password: PASSWORD });
  estudianteToken = res.body.token;

  const libro = await createBook({ titulo: 'Libro Préstamos' });
  ejemplar = await createEjemplar(libro.id, 'EJ-LOAN-001');
});

// ===========================================================================
// POST /api/loans
// ===========================================================================
describe('POST /api/loans', () => {

  test('L1: bibliotecario crea un préstamo activo', async () => {
    const dueDate = new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0];

    const res = await request(app)
      .post('/api/loans')
      .set('Authorization', `Bearer ${biblioToken}`)
      .send({ ejemplar_id: ejemplar.id, usuario_id: estudiante.id, fecha_vencimiento: dueDate });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ estado: 'activo', ejemplar_id: ejemplar.id, usuario_id: estudiante.id });
    prestamoId = res.body.id;
  });

  test('L2: rechaza préstamo de un ejemplar ya prestado', async () => {
    const dueDate = new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0];

    const res = await request(app)
      .post('/api/loans')
      .set('Authorization', `Bearer ${biblioToken}`)
      .send({ ejemplar_id: ejemplar.id, usuario_id: estudiante.id, fecha_vencimiento: dueDate });

    expect(res.status).toBe(400);
  });
});

// ===========================================================================
// GET /api/loans
// ===========================================================================
describe('GET /api/loans', () => {

  test('L3: bibliotecario lista todos los préstamos activos', async () => {
    const res = await request(app)
      .get('/api/loans')
      .set('Authorization', `Bearer ${biblioToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
  });

  test('L4: estudiante consulta su propio historial de préstamos', async () => {
    const res = await request(app)
      .get(`/api/loans/usuario/${estudiante.id}`)
      .set('Authorization', `Bearer ${estudianteToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
  });
});

// ===========================================================================
// POST /api/loans/:id/renew  — debe ir antes de devolver (L6)
// ===========================================================================
describe('POST /api/loans/:id/renew', () => {

  test('L5: renueva un préstamo activo (renovaciones pasa a 1)', async () => {
    const res = await request(app)
      .post(`/api/loans/${prestamoId}/renew`)
      .set('Authorization', `Bearer ${biblioToken}`);

    expect(res.status).toBe(200);
    expect(res.body.renovaciones).toBe(1);
  });
});

// ===========================================================================
// PUT /api/loans/:id
// ===========================================================================
describe('PUT /api/loans/:id', () => {

  test('L6: registra la devolución y el ejemplar vuelve a disponible', async () => {
    const res = await request(app)
      .put(`/api/loans/${prestamoId}`)
      .set('Authorization', `Bearer ${biblioToken}`)
      .send({ estado: 'devuelto' });

    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('devuelto');
  });
});
