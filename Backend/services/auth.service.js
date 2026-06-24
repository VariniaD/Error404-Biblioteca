const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Usuario, Rol } = require('../models');
const ServiceError = require('./serviceError');
const userService = require('./user.service');

const jwtSecret = process.env.JWT_SECRET || 'secret_local_dev';
const jwtExpiresIn = process.env.JWT_EXPIRES_IN || '1h';

const login = async ({ correo, password }) => {
  if (!correo || !password) {
    throw new ServiceError(400, { error: 'Correo y password son requeridos' });
  }

  const usuario = await Usuario.findOne({
    where: { correo },
    include: [{ model: Rol, as: 'rol' }],
  });

  if (!usuario || !(await bcrypt.compare(password, usuario.password_hash))) {
    throw new ServiceError(401, { error: 'Credenciales inválidas' });
  }

  const payload = { id: usuario.id, correo: usuario.correo, rol_id: usuario.rol_id };
  const token = jwt.sign(payload, jwtSecret, { expiresIn: jwtExpiresIn });
  await usuario.update({ token });

  return {
    token,
    user: {
      id: usuario.id,
      nombre: usuario.nombre,
      apellido: usuario.apellido,
      correo: usuario.correo,
      matricula: usuario.matricula,
      rol_id: usuario.rol_id,
      rol: usuario.rol ? usuario.rol.nombre : null,
      max_prestamos: usuario.max_prestamos,
    },
  };
};

const register = async ({ nombre, apellido, correo, password }) => {
  if (!nombre || !apellido || !correo || !password) {
    throw new ServiceError(400, {
      error: 'nombre, apellido, correo y password son requeridos',
    });
  }

  return userService.createUser({
    nombre,
    apellido,
    correo,
    password,
    rol_id: 3,
    max_prestamos: 3,
  });
};

module.exports = { login, register };
