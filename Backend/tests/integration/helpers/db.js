const {
  sequelize, Rol, Usuario, Libro, Ejemplar,
} = require('../../../models');
const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');

const ensureTestDatabase = async () => {
  const databaseName = process.env.DB_NAME;

  if (!databaseName) return;

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
  });

  try {
    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${databaseName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
  } finally {
    await connection.end();
  }
};

// Recrea todas las tablas y siembra los roles fijos del sistema
const setupDB = async () => {
  await ensureTestDatabase();
  await sequelize.sync({ force: true });
  await Rol.bulkCreate([
    { nombre: 'administrador' },
    { nombre: 'bibliotecario' },
    { nombre: 'estudiante' },
  ]);
};

// Crea un usuario directamente en BD (sin pasar por el servicio)
const createUser = async ({
  nombre = 'Test',
  apellido = 'User',
  correo,
  password = 'Test123!',
  rolNombre = 'estudiante',
  max_prestamos = 3,
}) => {
  const rol = await Rol.findOne({ where: { nombre: rolNombre } });
  const password_hash = await bcrypt.hash(password, 10);
  return Usuario.create({ nombre, apellido, correo, password_hash, rol_id: rol.id, max_prestamos });
};

// Crea un libro con valores mínimos
const createBook = async ({ titulo = 'Libro Test', autor = 'Autor Test' } = {}) => {
  return Libro.create({ titulo, autor, ejemplares: 0 });
};

// Crea un ejemplar para un libro con estado dado
const createEjemplar = async (libro_id, codigo, estado = 'disponible') => {
  return Ejemplar.create({ libro_id, codigo, estado });
};

module.exports = { setupDB, createUser, createBook, createEjemplar };
