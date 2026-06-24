const catalogoService = require('../services/catalogo.service');

const getMasSolicitados = async (req, res) => {
  try {
    return res.json(await catalogoService.getMostRequestedBooks());
  } catch (err) {
    return res.status(500).json({ error: 'Error al obtener libros más solicitados', details: err.message });
  }
};

module.exports = { getMasSolicitados };
