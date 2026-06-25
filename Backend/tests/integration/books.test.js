const request = require('supertest');
const app = require('../../app');
const { setupDB, createUser } = require('./helpers/db');

const PASSWORD = 'Test123!';
let biblioToken;
let libroId;

beforeAll(async () => {
  await setupDB();

  await createUser({
    nombre: 'Biblio', apellido: 'Books', correo: 'biblio.books@test.com',
    password: PASSWORD, rolNombre: 'bibliotecario',
  });

  const res = await request(app).post('/api/auth/login')
    .send({ correo: 'biblio.books@test.com', password: PASSWORD });
  biblioToken = res.body.token;
});

// ===========================================================================
// GET /api/libros
// ===========================================================================
describe('GET /api/libros', () => {

  test('B1: catálogo público accesible sin autenticación', async () => {
    const res = await request(app).get('/api/libros');

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });
});

// ===========================================================================
// POST /api/libros
// ===========================================================================
describe('POST /api/libros', () => {

  test('B2: bibliotecario crea un libro y retorna 201', async () => {
    const res = await request(app)
      .post('/api/libros')
      .set('Authorization', `Bearer ${biblioToken}`)
      .send({
        titulo: 'El Quijote',
        autor: 'Miguel de Cervantes',
        editorial: 'Planeta',
        anio: 1605,
        isbn: '978-0-123-45678-9',
      });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ titulo: 'El Quijote', autor: 'Miguel de Cervantes' });
    libroId = res.body.id;
  });
});

// ===========================================================================
// POST /api/ejemplares/:libro_id
// ===========================================================================
describe('POST /api/ejemplares/:libro_id', () => {

  test('B3: agrega un ejemplar al libro y retorna 201 con estado disponible', async () => {
    const res = await request(app)
      .post(`/api/ejemplares/${libroId}`)
      .set('Authorization', `Bearer ${biblioToken}`)
      .send({ codigo: 'EJ-BOOKS-001' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ libro_id: String(libroId), estado: 'disponible' });
  });
});

// ===========================================================================
// GET /api/libros/:id
// ===========================================================================
describe('GET /api/libros/:id', () => {

  test('B4: retorna el libro con sus datos completos', async () => {
    const res = await request(app).get(`/api/libros/${libroId}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: libroId, titulo: 'El Quijote' });
  });
});
