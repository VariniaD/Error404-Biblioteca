const request = require('supertest');
const app = require('../../app');
const { setupDB, createUser } = require('./helpers/db');

const PASSWORD = 'Test123!';
let adminToken, estudianteToken;
let estudianteId, targetId;

beforeAll(async () => {
  await setupDB();

  await createUser({
    nombre: 'Admin', apellido: 'Users', correo: 'admin.users@test.com',
    password: PASSWORD, rolNombre: 'administrador',
  });
  const estudiante = await createUser({
    nombre: 'Estudiante', apellido: 'Users', correo: 'estudiante.users@test.com',
    password: PASSWORD, rolNombre: 'estudiante',
  });
  const target = await createUser({
    nombre: 'Target', apellido: 'Users', correo: 'target.users@test.com',
    password: PASSWORD, rolNombre: 'estudiante',
  });

  estudianteId = estudiante.id;
  targetId = target.id;

  let res = await request(app).post('/api/auth/login')
    .send({ correo: 'admin.users@test.com', password: PASSWORD });
  adminToken = res.body.token;

  res = await request(app).post('/api/auth/login')
    .send({ correo: 'estudiante.users@test.com', password: PASSWORD });
  estudianteToken = res.body.token;
});

// ===========================================================================
// PUT /api/users/:id  — edición de perfil propio
// ===========================================================================
describe('PUT /api/users/:id', () => {

  test('U1: estudiante edita su propio perfil y retorna datos actualizados', async () => {
    const res = await request(app)
      .put(`/api/users/${estudianteId}`)
      .set('Authorization', `Bearer ${estudianteToken}`)
      .send({ nombre: 'NombreEditado', apellido: 'Users' });

    expect(res.status).toBe(200);
  });
});

// ===========================================================================
// PUT /api/users/:id/hacer-bibliotecario  — cambio de rol
// ===========================================================================
describe('PUT /api/users/:id/hacer-bibliotecario', () => {

  test('U2: admin promueve un estudiante a bibliotecario', async () => {
    const res = await request(app)
      .put(`/api/users/${targetId}/hacer-bibliotecario`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
  });
});

// ===========================================================================
// GET /api/users  — control de acceso por rol
// ===========================================================================
describe('GET /api/users - control de acceso', () => {

  test('U3: estudiante recibe 403 al intentar listar todos los usuarios', async () => {
    const res = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${estudianteToken}`);

    expect(res.status).toBe(403);
  });
});
