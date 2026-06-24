const { sequelize } = require('../models');
const Libro = require('../models/Libro');
const Categoria = require('../models/Categoria');
const Ejemplar = require('../models/Ejemplar');

const getMostRequestedBooks = async () => Libro.findAll({
  include: [
    { model: Categoria, as: 'categoria', attributes: ['id', 'nombre'] },
    { model: Ejemplar, as: 'copias', attributes: ['id', 'codigo', 'estado'] },
  ],
  order: [
    [sequelize.literal(`(
          SELECT COUNT(*) FROM ejemplares 
          WHERE ejemplares.libro_id = Libro.id 
          AND ejemplares.estado IN ('prestado', 'reservado')
        )`), 'DESC'],
  ],
});

module.exports = { getMostRequestedBooks };
