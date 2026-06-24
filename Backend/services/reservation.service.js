const { Reserva, Usuario, Libro, Ejemplar, Prestamo } = require('../models');
const { createAudit } = require('../utils/audit');
const ServiceError = require('./serviceError');

const reservationInclude = [
  { model: Usuario, as: 'usuario' },
  { model: Libro, as: 'libro' },
  { model: Ejemplar, as: 'ejemplar' },
];

const listReservations = async () => Reserva.findAll({ include: reservationInclude });
const listPendingReservations = async () => Reserva.findAll({ where: { estado: 'pendiente' }, include: [{ model: Usuario, as: 'usuario' }, { model: Libro, as: 'libro' }] });
const listReservationsByUser = async (usuarioId) => Reserva.findAll({ where: { usuario_id: usuarioId }, include: [{ model: Libro, as: 'libro' }, { model: Ejemplar, as: 'ejemplar' }] });

const getReservationById = async (id) => {
  const reserva = await Reserva.findByPk(id, { include: reservationInclude });
  if (!reserva) throw new ServiceError(404, { error: 'Reserva no encontrada' });
  return reserva;
};

const createReservation = async (actor, body) => {
  const { libro_id, usuario_id, fecha_reserva, fecha_expiracion, estado, ejemplar_id, notificado, solicitar_prestamo } = body;
  if (!libro_id || !usuario_id) throw new ServiceError(400, { error: 'libro_id y usuario_id son requeridos' });

  const libro = await Libro.findByPk(libro_id);
  if (!libro) throw new ServiceError(404, { error: 'Libro no encontrado' });
  const usuario = await Usuario.findByPk(usuario_id);
  if (!usuario) throw new ServiceError(404, { error: 'Usuario no encontrado' });

  const activeLoans = await Prestamo.count({ where: { usuario_id, estado: ['activo', 'renovado'] } });
  if (activeLoans >= usuario.max_prestamos) {
    throw new ServiceError(400, { error: 'El usuario alcanzó el máximo de préstamos activos' });
  }

  const ejemplaresDisponibles = await Ejemplar.count({ where: { libro_id, estado: 'disponible' } });
  if (ejemplaresDisponibles > 0 && !solicitar_prestamo) {
    throw new ServiceError(400, { error: 'El libro tiene ejemplares disponibles; no es necesario reservarlo' });
  }

  const ejemplaresTotales = await Ejemplar.count({ where: { libro_id } });
  if (ejemplaresTotales === 0) throw new ServiceError(400, { error: 'No hay ejemplares registrados para este libro' });

  const reservaExistente = await Reserva.count({ where: { libro_id, usuario_id, estado: ['pendiente', 'disponible'] } });
  if (reservaExistente > 0) {
    throw new ServiceError(400, { error: 'Ya existe una reserva activa para este libro por este usuario' });
  }

  const datosReserva = {
    libro_id,
    usuario_id,
    fecha_reserva: fecha_reserva || new Date(),
    fecha_expiracion,
    estado: estado || 'pendiente',
    ejemplar_id,
    notificado: notificado ?? false,
  };

  if (ejemplaresDisponibles > 0 && solicitar_prestamo) {
    let ejemplarDisponible = null;
    if (ejemplar_id) {
      ejemplarDisponible = await Ejemplar.findOne({ where: { id: ejemplar_id, libro_id } });
      if (!ejemplarDisponible) throw new ServiceError(400, { error: 'El ejemplar seleccionado no pertenece al libro' });
      if (ejemplarDisponible.estado !== 'disponible') throw new ServiceError(400, { error: 'El ejemplar seleccionado ya no está disponible' });
    } else {
      ejemplarDisponible = await Ejemplar.findOne({ where: { libro_id, estado: 'disponible' }, order: [['id', 'ASC']] });
    }

    if (!ejemplarDisponible) {
      throw new ServiceError(400, { error: 'No se encontró un ejemplar disponible para generar la solicitud' });
    }

    const expiracion = new Date();
    expiracion.setDate(expiracion.getDate() + 2);
    datosReserva.estado = 'disponible';
    datosReserva.ejemplar_id = ejemplarDisponible.id;
    datosReserva.fecha_expiracion = fecha_expiracion || expiracion;
    datosReserva.notificado = true;

    const ejemplarAntes = ejemplarDisponible.toJSON();
    await ejemplarDisponible.update({ estado: 'reservado' });
    await createAudit({ actor, accion: 'reservar_ejemplar_desde_solicitud', entidad: 'ejemplar', entidad_id: ejemplarDisponible.id, detalle: { antes: ejemplarAntes, despues: ejemplarDisponible.toJSON() } });
  }

  const reserva = await Reserva.create(datosReserva);
  await createAudit({ actor, accion: solicitar_prestamo ? 'solicitar_prestamo_online' : 'crear_reserva', entidad: 'reserva', entidad_id: reserva.id, detalle: { reserva: reserva.toJSON() } });
  return reserva;
};

const updateReservation = async (actor, id, body) => {
  const reserva = await Reserva.findByPk(id);
  if (!reserva) throw new ServiceError(404, { error: 'Reserva no encontrada' });

  const reservaAntes = reserva.toJSON();
  const role = actor?.rol?.nombre;
  if (role === 'estudiante') {
    if (reserva.usuario_id !== actor.id) throw new ServiceError(403, { error: 'No puedes modificar reservas de otro usuario' });
    if (body.estado !== 'cancelada') throw new ServiceError(403, { error: 'Solo puedes cancelar tu reserva' });
  }

  const { fecha_expiracion, estado, ejemplar_id, notificado } = body;
  const datosActualizar = {};
  if (fecha_expiracion !== undefined) datosActualizar.fecha_expiracion = fecha_expiracion;
  if (estado !== undefined) datosActualizar.estado = estado;
  if (ejemplar_id !== undefined) datosActualizar.ejemplar_id = ejemplar_id;
  if (notificado !== undefined) datosActualizar.notificado = notificado;
  await reserva.update(datosActualizar);

  if (estado === 'disponible' && ejemplar_id) {
    const ejemplar = await Ejemplar.findByPk(ejemplar_id);
    if (ejemplar) {
      const ejemplarAntes = ejemplar.toJSON();
      await ejemplar.update({ estado: 'reservado' });
      await createAudit({ actor, accion: 'reservar_ejemplar', entidad: 'ejemplar', entidad_id: ejemplar.id, detalle: { antes: ejemplarAntes, despues: ejemplar.toJSON() } });
    }
  }

  if (estado === 'completada') {
    if (!reserva.ejemplar_id) throw new ServiceError(400, { error: 'La reserva no tiene ejemplar asignado para completar el préstamo' });
    const ejemplar = await Ejemplar.findByPk(reserva.ejemplar_id);
    if (!ejemplar) throw new ServiceError(404, { error: 'Ejemplar no encontrado para completar la reserva' });
    const usuario = await Usuario.findByPk(reserva.usuario_id);
    if (!usuario) throw new ServiceError(404, { error: 'Usuario no encontrado para completar la reserva' });

    const activeLoans = await Prestamo.count({ where: { usuario_id: reserva.usuario_id, estado: ['activo', 'renovado'] } });
    if (activeLoans >= usuario.max_prestamos) throw new ServiceError(400, { error: 'El usuario alcanzó el máximo de préstamos activos' });

    const existePrestamoActivo = await Prestamo.count({ where: { ejemplar_id: reserva.ejemplar_id, estado: ['activo', 'renovado'] } });
    if (existePrestamoActivo > 0) throw new ServiceError(400, { error: 'El ejemplar ya tiene un préstamo activo' });

    const ejemplarAntes = ejemplar.toJSON();
    await ejemplar.update({ estado: 'prestado' });
    const fechaInicio = new Date();
    const fechaVencimiento = new Date();
    fechaVencimiento.setDate(fechaVencimiento.getDate() + 14);

    const nuevoPrestamo = await Prestamo.create({
      usuario_id: reserva.usuario_id,
      ejemplar_id: reserva.ejemplar_id,
      bibliotecario_id: actor?.rol?.nombre === 'bibliotecario' || actor?.rol?.nombre === 'administrador' ? actor.id : null,
      fecha_inicio: fechaInicio.toISOString().split('T')[0],
      fecha_vencimiento: fechaVencimiento.toISOString().split('T')[0],
      estado: 'activo',
      renovaciones: 0,
    });

    await createAudit({ actor, accion: 'completar_reserva', entidad: 'reserva', entidad_id: reserva.id, detalle: { antes: reservaAntes, despues: reserva.toJSON() } });
    await createAudit({ actor, accion: 'crear_prestamo_desde_reserva', entidad: 'prestamo', entidad_id: nuevoPrestamo.id, detalle: { prestamo: nuevoPrestamo.toJSON() } });
    await createAudit({ actor, accion: 'actualizar_ejemplar', entidad: 'ejemplar', entidad_id: ejemplar.id, detalle: { antes: ejemplarAntes, despues: ejemplar.toJSON() } });
  }

  if (estado === 'cancelada' && reserva.ejemplar_id) {
    const ejemplar = await Ejemplar.findByPk(reserva.ejemplar_id);
    if (ejemplar && ejemplar.estado === 'reservado') {
      const ejemplarAntes = ejemplar.toJSON();
      await ejemplar.update({ estado: 'disponible' });
      await createAudit({ actor, accion: 'liberar_ejemplar_reserva_cancelada', entidad: 'ejemplar', entidad_id: ejemplar.id, detalle: { antes: ejemplarAntes, despues: ejemplar.toJSON() } });
    }
  }

  await createAudit({ actor, accion: 'actualizar_reserva', entidad: 'reserva', entidad_id: reserva.id, detalle: { antes: reservaAntes, despues: reserva.toJSON() } });
  return reserva;
};

const deleteReservation = async (actor, id) => {
  const reserva = await Reserva.findByPk(id);
  if (!reserva) throw new ServiceError(404, { error: 'Reserva no encontrada' });
  const reservaAntes = reserva.toJSON();

  if (reserva.ejemplar_id) {
    const ejemplar = await Ejemplar.findByPk(reserva.ejemplar_id);
    if (ejemplar && ejemplar.estado === 'reservado') {
      const ejemplarAntes = ejemplar.toJSON();
      await ejemplar.update({ estado: 'disponible' });
      await createAudit({ actor, accion: 'liberar_ejemplar_reserva_eliminada', entidad: 'ejemplar', entidad_id: ejemplar.id, detalle: { antes: ejemplarAntes, despues: ejemplar.toJSON() } });
    }
  }

  await reserva.destroy();
  await createAudit({ actor, accion: 'eliminar_reserva', entidad: 'reserva', entidad_id: reservaAntes.id, detalle: { antes: reservaAntes } });
};

module.exports = {
  listReservations,
  listPendingReservations,
  listReservationsByUser,
  getReservationById,
  createReservation,
  updateReservation,
  deleteReservation,
};
