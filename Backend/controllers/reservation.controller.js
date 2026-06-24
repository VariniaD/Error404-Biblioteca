const reservationService = require('../services/reservation.service');
const ServiceError = require('../services/serviceError');

const getActor = (req) => req.user || null;

const listarReservas = async (req, res) => {
  try {
    return res.json(await reservationService.listReservations());
  } catch (error) {
    console.error('RESERVATION LIST ERROR', error);
    return res.status(500).json({ error: 'No se pudieron obtener las reservas' });
  }
};

const listarReservasPendientes = async (req, res) => {
  try {
    return res.json(await reservationService.listPendingReservations());
  } catch (error) {
    console.error('RESERVATION PENDING LIST ERROR', error);
    return res.status(500).json({ error: 'No se pudieron obtener las reservas pendientes' });
  }
};

const listarReservasPorUsuario = async (req, res) => {
  try {
    return res.json(await reservationService.listReservationsByUser(req.params.usuarioId));
  } catch (error) {
    console.error('RESERVATION USER LIST ERROR', error);
    return res.status(500).json({ error: 'No se pudieron obtener las reservas del usuario' });
  }
};

const obtenerReserva = async (req, res) => {
  try {
    return res.json(await reservationService.getReservationById(req.params.id));
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.status).json(error.payload);
    console.error('RESERVATION DETAIL ERROR', error);
    return res.status(500).json({ error: 'No se pudo obtener la reserva' });
  }
};

const crearReserva = async (req, res) => {
  try {
    return res.status(201).json(await reservationService.createReservation(getActor(req), req.body || {}));
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.status).json(error.payload);
    console.error('RESERVATION CREATE ERROR', error);
    return res.status(500).json({ error: 'No se pudo crear la reserva' });
  }
};

const actualizarReserva = async (req, res) => {
  try {
    return res.json(await reservationService.updateReservation(getActor(req), req.params.id, req.body || {}));
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.status).json(error.payload);
    console.error('RESERVATION UPDATE ERROR', error);
    return res.status(500).json({ error: 'No se pudo actualizar la reserva' });
  }
};

const eliminarReserva = async (req, res) => {
  try {
    await reservationService.deleteReservation(getActor(req), req.params.id);
    return res.json({ message: 'Reserva eliminada correctamente' });
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.status).json(error.payload);
    console.error('RESERVATION DELETE ERROR', error);
    return res.status(500).json({ error: 'No se pudo eliminar la reserva' });
  }
};

module.exports = { listarReservas, listarReservasPendientes, listarReservasPorUsuario, obtenerReserva, crearReserva, actualizarReserva, eliminarReserva };
