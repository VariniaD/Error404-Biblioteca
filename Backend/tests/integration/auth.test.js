const request = require('supertest');
const app = require('../../app');
const { setupDB, createUser } = require('./helpers/db');

const PASSWORD = 'Test123!';
const ADMIN_CORREO = 'admin.auth@test.com';

beforeAll(async () => {
  await setupDB();
  await createUser({
    nombre: 'Admin', apellido: 'Auth', correo: ADMIN_CORREO,
    password: PASSWORD, rolNombre: 'administrador',
  });
});

// ===========================================================================
// POST /api/auth/login
// ===========================================================================
describe('POST /api/auth/login', () => {

  test('A1: retorna 200 y token con credenciales válidas', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ correo: ADMIN_CORREO, password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('token');
    expect(res.body.user).toMatchObject({ correo: ADMIN_CORREO, rol: 'administrador' });
  });

  test('A2: retorna 401 con contraseña incorrecta', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ correo: ADMIN_CORREO, password: 'incorrecta' });

    expect(res.status).toBe(401);
  });
});

// ===========================================================================
// POST /api/auth/register
// ===========================================================================
describe('POST /api/auth/register', () => {

  test('A3: registra un nuevo usuario, retorna 201 y genera matrícula', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        nombre: 'Nuevo',
        apellido: 'Registro',
        correo: 'nuevo.registro@test.com',
        password: 'Nuevo123!',
      });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ correo: 'nuevo.registro@test.com' });
    expect(res.body).toHaveProperty('matricula');
  });

  test('A4: retorna 400 si faltan campos requeridos', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ nombre: 'Solo nombre' });

    expect(res.status).toBe(400);
  });
});

// ===========================================================================
// Acceso a rutas protegidas sin token
// ===========================================================================
describe('Rutas protegidas sin token', () => {

  test('A5: retorna 401 al acceder al panel admin sin Authorization header', async () => {
    const res = await request(app).get('/api/admin');
    expect(res.status).toBe(401);
  });
});
