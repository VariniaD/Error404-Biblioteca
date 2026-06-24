const libroService = require('../services/libro.service');
const ServiceError = require('../services/serviceError');

const getLibros = async (req, res) => {
  try {
    return res.json(await libroService.listBooks(req.query || {}));
  } catch (err) {
    return res.status(500).json({ error: 'Error al obtener libros' });
  }
};

const getLibroPorId = async (req, res) => {
  try {
    return res.json(await libroService.getBookById(req.params.id));
  } catch (err) {
    if (err instanceof ServiceError) return res.status(err.status).json(err.payload);
    return res.status(500).json({ error: 'Error al obtener libro' });
  }
};

const crearLibro = async (req, res) => {
  try {
    return res.status(201).json(await libroService.createBook(req.body || {}, req.file));
  } catch (err) {
    return res.status(500).json({ error: 'Error al crear libro', details: err.message });
  }
};

const actualizarLibro = async (req, res) => {
  try {
    const libro = await libroService.updateBook(req.params.id, req.body || {}, req.file);
    return res.json({ message: 'Libro actualizado correctamente', libro });
  } catch (err) {
    if (err instanceof ServiceError) return res.status(err.status).json(err.payload);
    return res.status(500).json({ error: 'Error al actualizar libro', details: err.message });
  }
};

const eliminarLibro = async (req, res) => {
  try {
    await libroService.deleteBook(req.params.id);
    return res.json({ message: 'Libro eliminado correctamente' });
  } catch (err) {
    if (err instanceof ServiceError) return res.status(err.status).json(err.payload);
    return res.status(500).json({ error: 'Error al eliminar libro', details: err.message });
  }
};

module.exports = { getLibros, getLibroPorId, crearLibro, actualizarLibro, eliminarLibro };
