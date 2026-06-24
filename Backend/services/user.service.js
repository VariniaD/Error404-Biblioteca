const bcrypt = require('bcryptjs');
const { Usuario, Rol, Prestamo, Reserva, Multa, Notificacion } = require('../models');
const generarMatricula = require('../utils/matricula');
const ServiceError = require('./serviceError');

const listUsers = async () => Usuario.findAll({ include: [{ model: Rol, as: 'rol' }] });

const getUserById = async (id) => {
  const usuario = await Usuario.findByPk(id, {
    include: [
      { model: Rol, as: 'rol' },
      { model: Prestamo, as: 'prestamos' },
      { model: Reserva, as: 'reservas' },
      { model: Multa, as: 'multas' },
      { model: Notificacion, as: 'notificaciones' },
    ],
  });

  if (!usuario) throw new ServiceError(404, { error: 'Usuario no encontrado' });
  return usuario;
};

const createUser = async ({ nombre, apellido, correo, password, rol_id, max_prestamos }) => {
  if (!nombre || !apellido || !correo || !password || !rol_id) {
    throw new ServiceError(400, {
      error: 'nombre, apellido, correo, password y rol_id son requeridos',
    });
  }

  const rol = await Rol.findByPk(rol_id);
  if (!rol) throw new ServiceError(404, { error: 'Rol no encontrado' });

  const matricula = generarMatricula(nombre, apellido, rol.nombre);
  const hashedPassword = await bcrypt.hash(password, 10);

  return Usuario.create({
    nombre,
    apellido,
    correo,
    password_hash: hashedPassword,
    matricula,
    rol_id,
    max_prestamos: max_prestamos ?? 3,
  });
};

const updateUser = async (id, { nombre, apellido, password }) => {
  const usuario = await Usuario.findByPk(id, {
    include: [{ model: Rol, as: 'rol' }],
  });
  if (!usuario) throw new ServiceError(404, { error: 'Usuario no encontrado' });

  const nuevoNombre = nombre ?? usuario.nombre;
  const nuevoApellido = apellido ?? usuario.apellido;
  const hashedPassword = password ? await bcrypt.hash(password, 10) : usuario.password_hash;
  const cambioMatricula = nombre || apellido;
  const nuevaMatricula = cambioMatricula
    ? generarMatricula(nuevoNombre, nuevoApellido, usuario.rol.nombre)
    : usuario.matricula;

  await usuario.update({
    nombre: nuevoNombre,
    apellido: nuevoApellido,
    password_hash: hashedPassword,
    matricula: nuevaMatricula,
  });

  return usuario;
};

const deleteUser = async (id) => {
  const usuario = await Usuario.findByPk(id);
  if (!usuario) throw new ServiceError(404, { error: 'Usuario no encontrado' });
  await usuario.destroy();
};

const promoteToAdmin = async (id) => {
  const usuario = await Usuario.findByPk(id);
  if (!usuario) throw new ServiceError(404, { error: 'Usuario no encontrado' });
  if (usuario.rol_id === 1) throw new ServiceError(400, { message: 'El usuario ya es administrador' });

  await usuario.update({ rol_id: 1, max_prestamos: 0 });
  return usuario;
};

const promoteToLibrarian = async (id) => {
  const usuario = await Usuario.findByPk(id);
  if (!usuario) throw new ServiceError(404, { error: 'Usuario no encontrado' });
  if (usuario.rol_id === 2) throw new ServiceError(400, { message: 'El usuario ya es bibliotecario' });

  const matricula = generarMatricula(usuario.nombre, usuario.apellido, 'bibliotecario');
  await usuario.update({ rol_id: 2, matricula, max_prestamos: 0 });
  return usuario;
};

module.exports = {
  listUsers,
  getUserById,
  createUser,
  updateUser,
  deleteUser,
  promoteToAdmin,
  promoteToLibrarian,
};
