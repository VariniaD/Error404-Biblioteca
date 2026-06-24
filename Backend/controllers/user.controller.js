const userService = require('../services/user.service');
const ServiceError = require('../services/serviceError');

const listarUsuarios = async (req, res) => {
  try {
    return res.json(await userService.listUsers());
  } catch (error) {
    console.error('USER LIST ERROR', error);
    return res.status(500).json({ error: 'No se pudieron obtener los usuarios' });
  }
};

const obtenerUsuario = async (req, res) => {
  try {
    return res.json(await userService.getUserById(req.params.id));
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.status).json(error.payload);
    console.error('USER DETAIL ERROR', error);
    return res.status(500).json({ error: 'No se pudo obtener el usuario' });
  }
};

const crearUsuario = async (req, res) => {
  try {
    return res.status(201).json(await userService.createUser(req.body || {}));
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.status).json(error.payload);
    console.error('USER CREATE ERROR', error);
    return res.status(500).json({ error: 'No se pudo crear el usuario' });
  }
};

const actualizarUsuario = async (req, res) => {
  try {
    const usuario = await userService.updateUser(req.params.id, req.body || {});
    return res.json({ message: 'Usuario actualizado correctamente', usuario });
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.status).json(error.payload);
    console.error('USER UPDATE ERROR', error);
    return res.status(500).json({ error: 'No se pudo actualizar el usuario' });
  }
};

const eliminarUsuario = async (req, res) => {
  try {
    await userService.deleteUser(req.params.id);
    return res.json({ message: 'Usuario eliminado correctamente' });
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.status).json(error.payload);
    console.error('USER DELETE ERROR', error);
    return res.status(500).json({ error: 'No se pudo eliminar el usuario' });
  }
};

const hacerAdmin = async (req, res) => {
  try {
    const usuario = await userService.promoteToAdmin(req.params.id);
    return res.json({ message: 'Usuario actualizado a administrador', usuario });
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.status).json(error.payload);
    console.error('MAKE ADMIN ERROR', error);
    return res.status(500).json({ error: 'No se pudo actualizar el rol' });
  }
};

const hacerBibliotecario = async (req, res) => {
  try {
    const usuario = await userService.promoteToLibrarian(req.params.id);
    return res.json({ message: 'Usuario actualizado a bibliotecario', usuario });
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.status).json(error.payload);
    console.error('MAKE BIBLIOTECARIO ERROR', error);
    return res.status(500).json({ error: 'No se pudo actualizar el rol' });
  }
};

module.exports = { listarUsuarios, obtenerUsuario, crearUsuario, actualizarUsuario, eliminarUsuario, hacerAdmin, hacerBibliotecario };
