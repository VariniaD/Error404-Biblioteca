const { Op } = require('sequelize');
const fs = require('fs');
const path = require('path');
const Libro = require('../models/Libro');
const Categoria = require('../models/Categoria');
const Ejemplar = require('../models/Ejemplar');
const ServiceError = require('./serviceError');

const listBooks = async ({ titulo, autor, categoria_id, isbn, q, categoria }) => {
  const where = {};
  const orConditions = [];

  if (titulo) where.titulo = { [Op.like]: `%${titulo}%` };
  if (autor) where.autor = { [Op.like]: `%${autor}%` };
  if (categoria_id) where.categoria_id = categoria_id;
  if (isbn) where.isbn = { [Op.like]: `%${isbn}%` };

  if (q) {
    orConditions.push(
      { titulo: { [Op.like]: `%${q}%` } },
      { autor: { [Op.like]: `%${q}%` } },
      { isbn: { [Op.like]: `%${q}%` } },
      { descripcion: { [Op.like]: `%${q}%` } },
    );
  }

  if (orConditions.length) {
    where[Op.and] = [...(where[Op.and] || []), { [Op.or]: orConditions }];
  }

  const categoriaInclude = { model: Categoria, as: 'categoria', attributes: ['id', 'nombre'] };
  if (categoria) categoriaInclude.where = { nombre: { [Op.like]: `%${categoria}%` } };

  return Libro.findAll({
    where,
    include: [
      categoriaInclude,
      { model: Ejemplar, as: 'copias', attributes: ['id', 'codigo', 'estado'] },
    ],
    order: [['createdAt', 'DESC']],
  });
};

const getBookById = async (id) => {
  const libro = await Libro.findByPk(id, {
    include: [{ model: Categoria, as: 'categoria', attributes: ['id', 'nombre'] }],
  });
  if (!libro) throw new ServiceError(404, { error: 'Libro no encontrado' });
  return libro;
};

const createBook = async (data, file) => Libro.create({
  ...data,
  imagen_url: file ? file.filename : null,
});

const updateBook = async (id, data, file) => {
  const libro = await Libro.findByPk(id);
  if (!libro) throw new ServiceError(404, { error: 'Libro no encontrado' });

  const body = { ...data };
  if (file) {
    if (libro.imagen_url) {
      const rutaAnterior = path.join('Media/uploads', libro.imagen_url);
      if (fs.existsSync(rutaAnterior)) fs.unlinkSync(rutaAnterior);
    }

    const ext = path.extname(file.filename);
    const nuevoNombre = `${libro.isbn}${ext}`;
    const rutaActual = path.join('Media/uploads', file.filename);
    const rutaNueva = path.join('Media/uploads', nuevoNombre);
    fs.renameSync(rutaActual, rutaNueva);
    body.imagen_url = nuevoNombre;
  }

  await libro.update(body);
  return libro;
};

const deleteBook = async (id) => {
  const libro = await Libro.findByPk(id);
  if (!libro) throw new ServiceError(404, { error: 'Libro no encontrado' });

  if (libro.imagen_url) {
    const rutaImagen = path.join('Media/uploads', libro.imagen_url);
    if (fs.existsSync(rutaImagen)) fs.unlinkSync(rutaImagen);
  }

  await libro.destroy();
};

module.exports = { listBooks, getBookById, createBook, updateBook, deleteBook };
