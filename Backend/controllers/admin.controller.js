const PDFDocument = require('pdfkit');
const adminService = require('../services/admin.service');
const ServiceError = require('../services/serviceError');

const addPdfTableSection = (doc, title, columns, rows, maxRows = 30) => {
  const safe = (value, limit = 26) => {
    if (value === null || value === undefined) return '';
    const text = String(value);
    return text.length > limit ? `${text.slice(0, limit - 3)}...` : text;
  };

  if (doc.y > 700) doc.addPage();
  doc.moveDown();
  doc.fontSize(13).text(title, { underline: true });
  doc.moveDown(0.4);
  doc.font('Helvetica-Bold').fontSize(9).text(columns.join(' | '));
  doc.moveDown(0.2);
  doc.font('Helvetica').fontSize(9);

  rows.slice(0, maxRows).forEach((row) => {
    if (doc.y > 760) doc.addPage();
    doc.text(row.map((value) => safe(value)).join(' | '));
  });

  if (rows.length > maxRows) {
    doc.moveDown(0.3);
    doc.fontSize(8).fillColor('gray').text(`Mostrando ${maxRows} de ${rows.length} filas.`).fillColor('black');
  }
};

const obtenerResumenAdmin = async (req, res) => {
  try {
    return res.json(await adminService.getSummary());
  } catch (error) {
    console.error('ADMIN SUMMARY ERROR', error);
    return res.status(500).json({ error: 'No se pudo obtener el resumen administrativo' });
  }
};

const obtenerResumenAdminSummary = obtenerResumenAdmin;

const listarRoles = async (req, res) => {
  try {
    return res.json(await adminService.listRoles());
  } catch (error) {
    console.error('ADMIN ROLES ERROR', error);
    return res.status(500).json({ error: 'No se pudieron obtener los roles' });
  }
};

const crearRol = async (req, res) => {
  try {
    return res.status(201).json(await adminService.createRole(req.body || {}));
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.status).json(error.payload);
    console.error('ADMIN CREATE ROLE ERROR', error);
    return res.status(500).json({ error: 'No se pudo crear el rol' });
  }
};

const listarCategorias = async (req, res) => {
  try {
    return res.json(await adminService.listCategories());
  } catch (error) {
    console.error('ADMIN CATEGORIES ERROR', error);
    return res.status(500).json({ error: 'No se pudieron obtener las categorías' });
  }
};

const crearCategoria = async (req, res) => {
  try {
    return res.status(201).json(await adminService.createCategory(req.body || {}));
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.status).json(error.payload);
    console.error('ADMIN CREATE CATEGORY ERROR', error);
    return res.status(500).json({ error: 'No se pudo crear la categoría' });
  }
};

const obtenerUsuariosMasPrestamos = async (req, res) => {
  try {
    return res.json(await adminService.getTopUsersReport());
  } catch (error) {
    console.error('ADMIN TOP USERS ERROR', error);
    return res.status(500).json({ error: 'No se pudo obtener el ranking de usuarios con más préstamos' });
  }
};

const exportUsuariosMasPrestamos = async (req, res) => {
  try {
    const csv = await adminService.exportTopUsersCsv();
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="usuarios-mas-prestamos.csv"');
    return res.send(csv);
  } catch (error) {
    console.error('ADMIN EXPORT TOP USERS ERROR', error);
    return res.status(500).json({ error: 'No se pudo exportar el ranking de usuarios con más préstamos' });
  }
};

const exportUsuariosMasPrestamosPdf = async (req, res) => {
  try {
    const usuarios = await adminService.getTopUsersReport();
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="usuarios-mas-prestamos.pdf"');

    doc.fontSize(18).text('Usuarios con mayor número de préstamos', { align: 'center' });
    doc.moveDown();
    doc.fontSize(12);
    doc.text('ID', 40, doc.y, { continued: true, width: 50 });
    doc.text('Nombre', 90, doc.y, { continued: true, width: 120 });
    doc.text('Apellido', 210, doc.y, { continued: true, width: 120 });
    doc.text('Correo', 330, doc.y, { continued: true, width: 150 });
    doc.text('Matrícula', 480, doc.y, { continued: true, width: 80 });
    doc.text('Prestamos', 560, doc.y);
    doc.moveDown();

    usuarios.forEach((registro) => {
      doc.text(String(registro.usuario_id), 40, doc.y, { continued: true, width: 50 });
      doc.text(registro.nombre || '', 90, doc.y, { continued: true, width: 120 });
      doc.text(registro.apellido || '', 210, doc.y, { continued: true, width: 120 });
      doc.text(registro.correo || '', 330, doc.y, { continued: true, width: 150 });
      doc.text(registro.matricula || '', 480, doc.y, { continued: true, width: 80 });
      doc.text(String(registro.cant_prestamos), 560, doc.y);
      doc.moveDown();
    });

    doc.pipe(res);
    doc.end();
  } catch (error) {
    console.error('ADMIN EXPORT PDF TOP USERS ERROR', error);
    return res.status(500).json({ error: 'No se pudo exportar el ranking de usuarios con más préstamos en PDF' });
  }
};

const exportUsuariosMasPrestamosExcel = async (req, res) => {
  try {
    const buffer = await adminService.exportTopUsersExcelBuffer();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="usuarios-mas-prestamos.xlsx"');
    return res.send(buffer);
  } catch (error) {
    console.error('ADMIN EXPORT EXCEL TOP USERS ERROR', error);
    return res.status(500).json({ error: 'No se pudo exportar el ranking de usuarios con más préstamos en Excel' });
  }
};

const obtenerLibrosMasPrestados = async (req, res) => {
  try {
    return res.json(await adminService.getTopBooksReport());
  } catch (error) {
    console.error('ADMIN TOP BOOKS ERROR', error);
    return res.status(500).json({ error: 'No se pudo obtener el ranking de libros con más préstamos' });
  }
};

const obtenerReportes = async (req, res) => {
  try {
    return res.json(await adminService.getAllReports());
  } catch (error) {
    console.error('ADMIN REPORTS ERROR', error);
    return res.status(500).json({ error: 'No se pudieron generar los reportes administrativos' });
  }
};

const exportReportesExcel = async (req, res) => {
  try {
    const buffer = await adminService.exportReportsExcelBuffer();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="reportes-biblioteca.xlsx"');
    return res.send(buffer);
  } catch (error) {
    console.error('ADMIN REPORTS EXPORT EXCEL ERROR', error);
    return res.status(500).json({ error: 'No se pudieron exportar los reportes en Excel' });
  }
};

const exportReportesPdf = async (req, res) => {
  try {
    const reportes = await adminService.getAllReports();
    const doc = new PDFDocument({ size: 'A4', margin: 36 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="reportes-biblioteca.pdf"');

    doc.fontSize(18).text('Reportes de Biblioteca', { align: 'center' });
    doc.moveDown(0.4);
    doc.fontSize(10).text(`Fecha de generación: ${new Date().toLocaleString('es-MX')}`, { align: 'center' });
    doc.moveDown();
    doc.fontSize(12).text('Resumen de préstamos por estado');
    doc.moveDown(0.3);
    doc.fontSize(10).text(`Activos: ${reportes.prestamos.resumen.activos}`);
    doc.text(`Vencidos: ${reportes.prestamos.resumen.vencidos}`);
    doc.text(`Devueltos: ${reportes.prestamos.resumen.devueltos}`);
    doc.text(`Total: ${reportes.prestamos.resumen.total}`);

    addPdfTableSection(doc, 'Usuarios más activos (más préstamos)', ['ID', 'Nombre', 'Correo', 'Matrícula', 'Préstamos'], reportes.usuarios.map((u) => [u.usuario_id, `${u.nombre || ''} ${u.apellido || ''}`.trim(), u.correo, u.matricula, u.cant_prestamos]), 35);
    addPdfTableSection(doc, 'Libros más prestados', ['ID', 'Título', 'Autor', 'Préstamos'], reportes.libros.map((l) => [l.libro_id, l.titulo, l.autor, l.cant_prestamos]), 35);
    addPdfTableSection(doc, 'Préstamos activos', ['ID', 'Usuario', 'Libro', 'Vencimiento', 'Estado'], reportes.prestamos.activos.map((p) => [p.prestamo_id, p.usuario, p.libro, p.fecha_vencimiento, p.estado]), 30);
    addPdfTableSection(doc, 'Préstamos vencidos', ['ID', 'Usuario', 'Libro', 'Vencimiento', 'Estado'], reportes.prestamos.vencidos.map((p) => [p.prestamo_id, p.usuario, p.libro, p.fecha_vencimiento, p.estado]), 30);
    addPdfTableSection(doc, 'Préstamos devueltos', ['ID', 'Usuario', 'Libro', 'Devolución', 'Estado'], reportes.prestamos.devueltos.map((p) => [p.prestamo_id, p.usuario, p.libro, p.fecha_devolucion || '-', p.estado]), 30);

    doc.pipe(res);
    doc.end();
  } catch (error) {
    console.error('ADMIN REPORTS EXPORT PDF ERROR', error);
    return res.status(500).json({ error: 'No se pudieron exportar los reportes en PDF' });
  }
};

const obtenerAuditoria = async (req, res) => {
  try {
    return res.json(await adminService.listAudit(req.query.usuario_id));
  } catch (error) {
    console.error('ADMIN AUDIT ERROR', error);
    return res.status(500).json({ error: 'No se pudo obtener la auditoría' });
  }
};

module.exports = {
  obtenerResumenAdmin,
  obtenerResumenAdminSummary,
  listarRoles,
  crearRol,
  listarCategorias,
  crearCategoria,
  obtenerReportes,
  obtenerUsuariosMasPrestamos,
  obtenerLibrosMasPrestados,
  exportUsuariosMasPrestamos,
  exportUsuariosMasPrestamosPdf,
  exportUsuariosMasPrestamosExcel,
  exportReportesPdf,
  exportReportesExcel,
  obtenerAuditoria,
};
