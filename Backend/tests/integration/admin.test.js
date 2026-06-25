const request = require('supertest');
const app = require('../../app');
const { setupDB, createUser } = require('./helpers/db');

const PASSWORD = 'Test123!';
let adminToken, estudianteToken;

beforeAll(async () => {
  await setupDB();

  await createUser({
    nombre: 'Admin', apellido: 'Adm', correo: 'admin.adm@test.com',
    password: PASSWORD, rolNombre: 'administrador',
  });
  await createUser({
    nombre: 'Estudiante', apellido: 'Adm', correo: 'estudiante.adm@test.com',
    password: PASSWORD, rolNombre: 'estudiante',
  });

  let res = await request(app).post('/api/auth/login')
    .send({ correo: 'admin.adm@test.com', password: PASSWORD });
  adminToken = res.body.token;

  res = await request(app).post('/api/auth/login')
    .send({ correo: 'estudiante.adm@test.com', password: PASSWORD });
  estudianteToken = res.body.token;
});

// ===========================================================================
// GET /api/admin  — dashboard
// ===========================================================================
describe('GET /api/admin', () => {

  test('AD1: admin obtiene el resumen del dashboard con todos los conteos', async () => {
    const res = await request(app)
      .get('/api/admin')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      usuarios: expect.any(Number),
      libros: expect.any(Number),
      ejemplares: expect.any(Number),
      prestamosActivos: expect.any(Number),
      reservasPendientes: expect.any(Number),
      multasPendientes: expect.any(Number),
    });
  });

  test('AD3: estudiante recibe 403 al intentar acceder al dashboard de admin', async () => {
    const res = await request(app)
      .get('/api/admin')
      .set('Authorization', `Bearer ${estudianteToken}`);

    expect(res.status).toBe(403);
  });
});

// ===========================================================================
// GET /api/admin/usuarios-mas-prestamos
// ===========================================================================
describe('GET /api/admin/usuarios-mas-prestamos', () => {

  test('AD2: admin obtiene el ranking de usuarios con más préstamos', async () => {
    const res = await request(app)
      .get('/api/admin/usuarios-mas-prestamos')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });
});
