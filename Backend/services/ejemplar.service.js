const { Op } = require('sequelize');
const Ejemplar = require('../models/Ejemplar');
const Libro = require('../models/Libro');
const Prestamo = require('../models/Prestamo');
const { createAudit } = require('../utils/audit');
const ServiceError = require('./serviceError');

const validStates = ['disponible', 'prestado', 'reservado', 'mantenimiento'];

const createCopy = async (actor, libro_id, notas = null) => {
  const libro = await Libro.findByPk(libro_id);
  if (!libro) throw new ServiceError(404, { error: 'Libro no encontrado' });

  const total = await Ejemplar.count({ where: { libro_id } });
  const codigo = `${libro.isbn}-${total + 1}`;
  const ejemplar = await Ejemplar.create({ libro_id, codigo, notas });

  await createAudit({
    actor,
    accion: 'crear_ejemplar',
    entidad: 'ejemplar',
    entidad_id: ejemplar.id,
    detalle: { ejemplar: ejemplar.toJSON() },
  });

  return ejemplar;
};

const updateCopy = async (actor, id, { estado, notas }) => {
  if (estado && !validStates.includes(estado)) {
    throw new ServiceError(400, { error: `Estado inválido. Usa: ${validStates.join(', ')}` });
  }

  if (!estado && notas === undefined) {
    throw new ServiceError(400, { error: 'Debes enviar al menos estado o notas' });
  }

  const ejemplar = await Ejemplar.findByPk(id);
  if (!ejemplar) throw new ServiceError(404, { error: 'Ejemplar no encontrado' });

  const antes = ejemplar.toJSON();
  const cambios = {};
  if (estado) cambios.estado = estado;
  if (notas !== undefined) cambios.notas = notas;
  await ejemplar.update(cambios);

  await createAudit({
    actor,
    accion: 'actualizar_ejemplar',
    entidad: 'ejemplar',
    entidad_id: ejemplar.id,
    detalle: { antes, despues: ejemplar.toJSON() },
  });

  return ejemplar;
};

const listCopiesByBook = async (libro_id) => {
  const ejemplares = await Ejemplar.findAll({ where: { libro_id }, order: [['id', 'ASC']] });
  const ejemplarIds = ejemplares.map((e) => e.id);
  const prestamosActivos = ejemplarIds.length
    ? await Prestamo.findAll({
      where: { ejemplar_id: { [Op.in]: ejemplarIds }, estado: ['activo', 'renovado'] },
      order: [['updatedAt', 'DESC']],
    })
    : [];

  const vencimientoPorEjemplar = new Map();
  prestamosActivos.forEach((p) => {
    if (!vencimientoPorEjemplar.has(p.ejemplar_id)) vencimientoPorEjemplar.set(p.ejemplar_id, p.fecha_vencimiento);
  });

  return ejemplares.map((e) => ({
    ...e.toJSON(),
    fecha_devolucion_estimada: vencimientoPorEjemplar.get(e.id) || null,
  }));
};

const deleteCopy = async (actor, id) => {
  const ejemplar = await Ejemplar.findByPk(id);
  if (!ejemplar) throw new ServiceError(404, { error: 'Ejemplar no encontrado' });
  const antes = ejemplar.toJSON();

  if (ejemplar.estado !== 'disponible') {
    throw new ServiceError(400, { error: 'Solo se pueden eliminar ejemplares disponibles' });
  }

  await ejemplar.destroy();
  await createAudit({ actor, accion: 'eliminar_ejemplar', entidad: 'ejemplar', entidad_id: antes.id, detalle: { antes } });
};

module.exports = { createCopy, updateCopy, listCopiesByBook, deleteCopy };
