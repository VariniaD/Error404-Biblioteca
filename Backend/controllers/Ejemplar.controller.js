const ejemplarService = require('../services/ejemplar.service');
const ServiceError = require('../services/serviceError');

const getActor = (req) => req.user || null;

const crearEjemplar = async (req, res) => {
  try {
    return res.status(201).json(await ejemplarService.createCopy(getActor(req), req.params.libro_id, req.body?.notas ?? null));
  } catch (err) {
    if (err instanceof ServiceError) return res.status(err.status).json(err.payload);
    return res.status(500).json({ error: 'Error al crear ejemplar', details: err.message });
  }
};

const cambiarEstado = async (req, res) => {
  try {
    const ejemplar = await ejemplarService.updateCopy(getActor(req), req.params.id, req.body || {});
    return res.json({ message: 'Ejemplar actualizado', ejemplar });
  } catch (err) {
    if (err instanceof ServiceError) return res.status(err.status).json(err.payload);
    return res.status(500).json({ error: 'Error al actualizar ejemplar', details: err.message });
  }
};

const getEjemplaresPorLibro = async (req, res) => {
  try {
    return res.json(await ejemplarService.listCopiesByBook(req.params.libro_id));
  } catch (err) {
    return res.status(500).json({ error: 'Error al obtener ejemplares' });
  }
};

const eliminarEjemplar = async (req, res) => {
  try {
    await ejemplarService.deleteCopy(getActor(req), req.params.id);
    return res.json({ message: 'Ejemplar eliminado correctamente' });
  } catch (err) {
    if (err instanceof ServiceError) return res.status(err.status).json(err.payload);
    return res.status(500).json({ error: 'Error al eliminar ejemplar', details: err.message });
  }
};

module.exports = { crearEjemplar, cambiarEstado, getEjemplaresPorLibro, eliminarEjemplar };
