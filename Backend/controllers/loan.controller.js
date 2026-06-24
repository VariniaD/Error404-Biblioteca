const loanService = require('../services/loan.service');
const ServiceError = require('../services/serviceError');

const getActor = (req) => req.user || null;

const listarPrestamos = async (req, res) => {
  try {
    return res.json(await loanService.listLoans());
  } catch (error) {
    console.error('LOAN LIST ERROR', error);
    return res.status(500).json({ error: 'No se pudieron obtener los préstamos' });
  }
};

const obtenerPrestamo = async (req, res) => {
  try {
    return res.json(await loanService.getLoanById(req.params.id));
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.status).json(error.payload);
    console.error('LOAN DETAIL ERROR', error);
    return res.status(500).json({ error: 'No se pudo obtener el préstamo' });
  }
};

const listarPrestamosPorUsuario = async (req, res) => {
  try {
    return res.json(await loanService.listLoansByUser(req.params.usuarioId));
  } catch (error) {
    console.error('LOAN USER LIST ERROR', error);
    return res.status(500).json({ error: 'No se pudieron obtener los préstamos del usuario' });
  }
};

const listarPrestamosVencidos = async (req, res) => {
  try {
    return res.json(await loanService.listOverdueLoans());
  } catch (error) {
    console.error('LOAN OVERDUE LIST ERROR', error);
    return res.status(500).json({ error: 'No se pudieron obtener los préstamos vencidos' });
  }
};

const listarMultasPorUsuario = async (req, res) => {
  try {
    return res.json(await loanService.listUserFines(req.params.usuarioId));
  } catch (error) {
    console.error('FINE LIST ERROR', error);
    return res.status(500).json({ error: 'No se pudieron obtener las multas del usuario' });
  }
};

const notificarVencimientosYRetrasos = async (req, res) => {
  try {
    const notificaciones = await loanService.processDueNotifications();
    return res.json({ message: 'Notificaciones de vencimiento/retraso procesadas', cantidad: notificaciones.length, notificaciones });
  } catch (error) {
    console.error('LOAN NOTIFICATION ERROR', error);
    return res.status(500).json({ error: 'No se pudieron crear las notificaciones' });
  }
};

const crearPrestamo = async (req, res) => {
  try {
    return res.status(201).json(await loanService.createLoan(getActor(req), req.body || {}));
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.status).json(error.payload);
    console.error('LOAN CREATE ERROR', error);
    return res.status(500).json({ error: 'No se pudo crear el préstamo' });
  }
};

const actualizarPrestamo = async (req, res) => {
  try {
    const { prestamo, multa } = await loanService.updateLoan(getActor(req), req.params.id, req.body || {});
    return res.json(multa ? { prestamo, multa } : prestamo);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.status).json(error.payload);
    console.error('LOAN UPDATE ERROR', error);
    return res.status(500).json({ error: 'No se pudo actualizar el préstamo' });
  }
};

const renovarPrestamo = async (req, res) => {
  try {
    return res.json(await loanService.renewLoan(getActor(req), req.params.id));
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.status).json(error.payload);
    console.error('LOAN RENEW ERROR', error);
    return res.status(500).json({ error: 'No se pudo renovar el préstamo' });
  }
};

const eliminarPrestamo = async (req, res) => {
  try {
    await loanService.deleteLoan(getActor(req), req.params.id);
    return res.json({ message: 'Préstamo eliminado correctamente' });
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.status).json(error.payload);
    console.error('LOAN DELETE ERROR', error);
    return res.status(500).json({ error: 'No se pudo eliminar el préstamo' });
  }
};

module.exports = { listarPrestamos, obtenerPrestamo, listarPrestamosPorUsuario, listarPrestamosVencidos, listarMultasPorUsuario, notificarVencimientosYRetrasos, crearPrestamo, actualizarPrestamo, renovarPrestamo, eliminarPrestamo };
