const { QueryTypes } = require('sequelize');
const XLSX = require('xlsx');
const { Usuario, Libro, Ejemplar, Prestamo, Reserva, Multa, Rol, Categoria, Auditoria, sequelize } = require('../models');
const ServiceError = require('./serviceError');

const todayString = () => new Date().toISOString().split('T')[0];

const formatLoanRow = (prestamo) => ({
  prestamo_id: prestamo.id,
  usuario: `${prestamo.usuario?.nombre || ''} ${prestamo.usuario?.apellido || ''}`.trim(),
  correo: prestamo.usuario?.correo || '',
  matricula: prestamo.usuario?.matricula || '',
  libro: prestamo.ejemplar?.libro?.titulo || '',
  ejemplar_codigo: prestamo.ejemplar?.codigo || '',
  fecha_inicio: prestamo.fecha_inicio,
  fecha_vencimiento: prestamo.fecha_vencimiento,
  fecha_devolucion: prestamo.fecha_devolucion,
  estado: prestamo.estado,
});

const getSummary = async () => {
  const [usuarios, libros, ejemplares, prestamosActivos, reservasPendientes, multasPendientes] = await Promise.all([
    Usuario.count(),
    Libro.count(),
    Ejemplar.count(),
    Prestamo.count({ where: { estado: ['activo', 'renovado'] } }),
    Reserva.count({ where: { estado: 'pendiente' } }),
    Multa.count({ where: { estado: 'pendiente' } }),
  ]);

  return { usuarios, libros, ejemplares, prestamosActivos, reservasPendientes, multasPendientes };
};

const listRoles = async () => Rol.findAll();
const createRole = async ({ nombre, descripcion }) => {
  if (!nombre) throw new ServiceError(400, { error: 'El nombre del rol es requerido' });
  return Rol.create({ nombre, descripcion });
};
const listCategories = async () => Categoria.findAll();
const createCategory = async ({ nombre, descripcion }) => {
  if (!nombre) throw new ServiceError(400, { error: 'El nombre de la categoría es requerido' });
  return Categoria.create({ nombre, descripcion });
};

const getTopUsersReport = async () => {
  const usuarios = await Prestamo.findAll({
    attributes: ['usuario_id', [sequelize.fn('COUNT', sequelize.col('Prestamo.id')), 'cant_prestamos']],
    include: [{ model: Usuario, as: 'usuario', attributes: ['id', 'nombre', 'apellido', 'correo', 'matricula'] }],
    group: ['usuario_id', 'usuario.id'],
    order: [[sequelize.literal('cant_prestamos'), 'DESC']],
  });

  return usuarios.map((registro) => ({
    usuario_id: registro.usuario_id,
    nombre: registro.usuario?.nombre,
    apellido: registro.usuario?.apellido,
    correo: registro.usuario?.correo,
    matricula: registro.usuario?.matricula,
    cant_prestamos: parseInt(registro.get('cant_prestamos'), 10),
  }));
};

const getTopBooksReport = async () => {
  const libros = await sequelize.query(`
        SELECT
            l.id AS libro_id,
            l.titulo,
            l.autor,
            COUNT(p.id) AS cant_prestamos
        FROM prestamos p
        INNER JOIN ejemplares e ON e.id = p.ejemplar_id
        INNER JOIN libros l ON l.id = e.libro_id
        GROUP BY l.id, l.titulo, l.autor
        ORDER BY cant_prestamos DESC
        `, { type: QueryTypes.SELECT });

  return libros.map((libro) => ({
    libro_id: libro.libro_id,
    titulo: libro.titulo,
    autor: libro.autor,
    cant_prestamos: parseInt(libro.cant_prestamos, 10),
  }));
};

const getLoansByStatusReport = async () => {
  const prestamos = await Prestamo.findAll({
    include: [
      { model: Ejemplar, as: 'ejemplar', include: [{ model: Libro, as: 'libro', attributes: ['id', 'titulo'] }], attributes: ['id', 'codigo'] },
      { model: Usuario, as: 'usuario', attributes: ['id', 'nombre', 'apellido', 'correo', 'matricula'] },
    ],
    order: [['fecha_vencimiento', 'ASC']],
  });

  const activos = [];
  const vencidos = [];
  const devueltos = [];
  const hoy = todayString();

  prestamos.forEach((prestamo) => {
    const row = formatLoanRow(prestamo);
    const fechaVencimiento = String(prestamo.fecha_vencimiento || '');
    if (prestamo.estado === 'devuelto') return devueltos.push(row);
    if (prestamo.estado === 'vencido' || (fechaVencimiento && fechaVencimiento < hoy)) return vencidos.push(row);
    activos.push(row);
  });

  return { resumen: { activos: activos.length, vencidos: vencidos.length, devueltos: devueltos.length, total: prestamos.length }, activos, vencidos, devueltos };
};

const getAllReports = async () => {
  const [prestamos, usuarios, libros] = await Promise.all([getLoansByStatusReport(), getTopUsersReport(), getTopBooksReport()]);
  return { prestamos, usuarios, libros };
};

const exportTopUsersCsv = async () => {
  const usuarios = await getTopUsersReport();
  const rows = [['Usuario ID', 'Nombre', 'Apellido', 'Correo', 'Matrícula', 'Préstamos']];
  usuarios.forEach((registro) => rows.push([registro.usuario_id, registro.nombre || '', registro.apellido || '', registro.correo || '', registro.matricula || '', registro.cant_prestamos]));
  return rows.map((row) => row.map((field) => `"${String(field).replace(/"/g, '""')}"`).join(',')).join('\r\n');
};

const exportReportsExcelBuffer = async () => {
  const reportes = await getAllReports();
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet([
    { estado: 'activos', cantidad: reportes.prestamos.resumen.activos },
    { estado: 'vencidos', cantidad: reportes.prestamos.resumen.vencidos },
    { estado: 'devueltos', cantidad: reportes.prestamos.resumen.devueltos },
    { estado: 'total', cantidad: reportes.prestamos.resumen.total },
  ]), 'ResumenPrestamos');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(reportes.usuarios.map((u) => ({ usuario_id: u.usuario_id, nombre: u.nombre, apellido: u.apellido, correo: u.correo, matricula: u.matricula, total_prestamos: u.cant_prestamos }))), 'UsuariosActivos');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(reportes.libros.map((l) => ({ libro_id: l.libro_id, titulo: l.titulo, autor: l.autor, total_prestamos: l.cant_prestamos }))), 'LibrosMasPrestados');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(reportes.prestamos.activos), 'PrestamosActivos');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(reportes.prestamos.vencidos), 'PrestamosVencidos');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(reportes.prestamos.devueltos), 'PrestamosDevueltos');
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
};

const exportTopUsersExcelBuffer = async () => {
  const usuarios = await getTopUsersReport();
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.json_to_sheet(usuarios.map((u) => ({ usuario_id: u.usuario_id, nombre: u.nombre, apellido: u.apellido, correo: u.correo, matricula: u.matricula, total_prestamos: u.cant_prestamos })));
  XLSX.utils.book_append_sheet(workbook, sheet, 'UsuariosActivos');
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
};

const listAudit = async (usuario_id) => {
  const filtros = {};
  if (usuario_id) filtros.usuario_id = usuario_id;
  return Auditoria.findAll({ where: filtros });
};

module.exports = {
  getSummary,
  listRoles,
  createRole,
  listCategories,
  createCategory,
  getTopUsersReport,
  getTopBooksReport,
  getAllReports,
  exportTopUsersCsv,
  exportReportsExcelBuffer,
  exportTopUsersExcelBuffer,
  listAudit,
};
