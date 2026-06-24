const authService = require('../services/auth.service');
const ServiceError = require('../services/serviceError');

const login = async (req, res) => {
  try {
    const result = await authService.login(req.body || {});
    return res.json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.status).json(error.payload);
    console.error('LOGIN ERROR', error);
    return res.status(500).json({ error: 'No se pudo iniciar sesión' });
  }
};

const register = async (req, res) => {
  try {
    return res.status(201).json(await authService.register(req.body || {}));
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.status).json(error.payload);
    console.error('REGISTER ERROR', error);
    return res.status(500).json({ error: 'No se pudo registrar el usuario' });
  }
};

module.exports = { login, register };
