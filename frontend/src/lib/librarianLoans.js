import { apiFetch } from "./auth.js";

/*
  FASE BIBLIOTECARIO 1: Gestión de préstamos y devoluciones

  Este archivo contiene la lógica reutilizable para el rol bibliotecario.

  La vista bibliotecario/dashboard.astro no debería tener toda la lógica
  de préstamos mezclada con el HTML.

  Este módulo se encarga de:
  - cargar préstamos del sistema,
  - normalizar datos,
  - filtrar préstamos,
  - identificar préstamos activos,
  - identificar préstamos vencidos,
  - validar si un préstamo puede devolverse,
  - validar si un préstamo puede renovarse,
  - registrar devolución,
  - renovar préstamo,
  - manejar errores del backend.
*/

/*
  Estados permitidos para préstamos según el backend:

  activo    -> préstamo en curso
  renovado  -> préstamo extendido
  devuelto  -> préstamo finalizado
  vencido   -> préstamo pasado de fecha
*/
export const LIBRARIAN_LOAN_STATES = [
  "activo",
  "renovado",
  "devuelto",
  "vencido",
];

/*
  Mensajes centralizados del módulo.

  Esto evita repetir mensajes en varias funciones.
*/
export const LIBRARIAN_LOAN_MESSAGES = {
  loansLoaded: "Préstamos cargados correctamente.",
  loanReturned: "Préstamo devuelto correctamente.",
  loanRenewed: "Préstamo renovado correctamente.",
  validationError: "Revisa los datos del préstamo.",
  loadError: "No se pudieron cargar los préstamos.",
  returnError: "No se pudo registrar la devolución.",
  renewError: "No se pudo renovar el préstamo.",
  networkError: "No se pudo conectar con el servidor.",
};

/*
  Convierte cualquier valor a texto seguro.

  Ejemplos:
  null        -> ""
  undefined   -> ""
  " Libro "   -> "Libro"
*/
export function toSafeText(value, fallback = "") {
  if (value === null || value === undefined) return fallback;

  return String(value).trim();
}

/*
  Convierte cualquier valor a ID seguro.

  Solo acepta números enteros positivos.
*/
export function toSafeId(value) {
  const numberValue = Number(value);

  if (!Number.isInteger(numberValue) || numberValue <= 0) {
    return null;
  }

  return numberValue;
}

/*
  Convierte cualquier valor a número entero seguro.

  Lo usamos especialmente para renovaciones.
*/
export function toSafeInteger(value, fallback = 0) {
  const numberValue = Number(value);

  if (!Number.isFinite(numberValue)) {
    return fallback;
  }

  return Math.trunc(numberValue);
}

/*
  Lee JSON de forma segura.

  Si el backend responde vacío o con algo inesperado,
  evitamos que el frontend se rompa por un response.json().
*/
async function readJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

/*
  Obtiene un mensaje de error entendible.

  El backend puede responder:
  { error: "mensaje" }
  o
  { message: "mensaje" }

  Si no viene ningún mensaje, usamos el fallback.
*/
function getErrorMessage(data, fallback) {
  return data?.error || data?.message || fallback;
}

/*
  Convierte una fecha a fecha local sin hora.

  ¿Por qué hacemos esto?
  Porque el backend puede devolver fechas en formato UTC:
  "2026-06-10T00:00:00.000Z"

  Si usamos new Date() directamente, por zona horaria puede moverse al día anterior.
  Para préstamos de biblioteca importa el día calendario, no la hora exacta.
*/
function toLocalDateOnly(value) {
  if (!value) return null;

  if (typeof value === "string") {
    const datePart = value.slice(0, 10);
    const [year, month, day] = datePart.split("-").map(Number);

    if (!year || !month || !day) return null;

    return new Date(year, month - 1, day);
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return null;

  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/*
  Calcula cuántos días faltan para el vencimiento.

  Ejemplos:
  vence en 2 días  -> 2
  vence hoy        -> 0
  venció hace 3    -> -3
*/
export function getDaysUntilDue(fechaVencimiento, currentDate = new Date()) {
  const dueDate = toLocalDateOnly(fechaVencimiento);
  const today = toLocalDateOnly(currentDate);

  if (!dueDate || !today) return null;

  const diffMs = dueDate.getTime() - today.getTime();

  return Math.round(diffMs / 86400000);
}

/*
  Normaliza el usuario asociado al préstamo.

  El backend suele devolver:
  prestamo.usuario.nombre
  prestamo.usuario.apellido
  prestamo.usuario.correo
*/
export function normalizeLoanUser(user = {}) {
  return {
    id: toSafeId(user.id),
    nombre: toSafeText(user.nombre, "Usuario"),
    apellido: toSafeText(user.apellido),
    correo: toSafeText(user.correo),
    matricula: toSafeText(user.matricula),
  };
}

/*
  Normaliza el libro asociado al préstamo.

  Normalmente viene dentro de:
  prestamo.ejemplar.libro
*/
export function normalizeLoanBook(book = {}) {
  return {
    id: toSafeId(book.id),
    titulo: toSafeText(book.titulo, "Libro sin título"),
    autor: toSafeText(book.autor, "Autor no registrado"),
    isbn: toSafeText(book.isbn),
    imagen_url: toSafeText(book.imagen_url),
  };
}

/*
  Normaliza el ejemplar físico asociado al préstamo.

  El ejemplar representa la copia específica del libro.
*/
export function normalizeLoanCopy(copy = {}) {
  const libro = normalizeLoanBook(copy.libro || {});

  return {
    id: toSafeId(copy.id),
    libro_id: toSafeId(copy.libro_id ?? libro.id),
    codigo: toSafeText(copy.codigo),
    estado: toSafeText(copy.estado),
    libro,
  };
}

/*
  Normaliza un préstamo completo.

  Esto nos permite trabajar con una estructura estable en la vista,
  aunque el backend devuelva algún campo incompleto.
*/
export function normalizeLibrarianLoan(loan = {}) {
  const estado = toSafeText(loan.estado, "activo");

  const safeEstado = LIBRARIAN_LOAN_STATES.includes(estado)
    ? estado
    : "activo";

  const usuario = normalizeLoanUser(loan.usuario || {});
  const ejemplar = normalizeLoanCopy(loan.ejemplar || {});

  return {
    id: toSafeId(loan.id),
    usuario_id: toSafeId(loan.usuario_id ?? usuario.id),
    ejemplar_id: toSafeId(loan.ejemplar_id ?? ejemplar.id),
    bibliotecario_id: toSafeId(loan.bibliotecario_id),
    fecha_inicio: loan.fecha_inicio || null,
    fecha_vencimiento: loan.fecha_vencimiento || null,
    fecha_devolucion: loan.fecha_devolucion || null,
    estado: safeEstado,
    renovaciones: toSafeInteger(loan.renovaciones, 0),
    observaciones: toSafeText(loan.observaciones),
    usuario,
    ejemplar,
    createdAt: loan.createdAt || null,
    updatedAt: loan.updatedAt || null,
  };
}

/*
  Valida el ID de un préstamo.

  Lo usamos antes de devolver o renovar.
*/
export function validateLoanId(loanId) {
  const safeLoanId = toSafeId(loanId);

  if (!safeLoanId) {
    return {
      ok: false,
      loanId: null,
      message: "ID de préstamo inválido.",
    };
  }

  return {
    ok: true,
    loanId: safeLoanId,
    message: "ID válido.",
  };
}

/*
  Devuelve una etiqueta entendible para la vista.

  En vez de mostrar solo "renovado", mostramos "Renovado".
*/
export function getLoanStatusLabel(estado) {
  const safeEstado = toSafeText(estado);

  const labels = {
    activo: "Activo",
    renovado: "Renovado",
    devuelto: "Devuelto",
    vencido: "Vencido",
  };

  return labels[safeEstado] || "Activo";
}

/*
  Devuelve una clase o tono visual sugerido para el estado.

  Esto luego puede ayudar en la vista para usar badges.
*/
export function getLoanStatusTone(estado) {
  const safeEstado = toSafeText(estado);

  const tones = {
    activo: "green",
    renovado: "blue",
    devuelto: "gray",
    vencido: "red",
  };

  return tones[safeEstado] || "gray";
}

/*
  Indica si un préstamo está activo operativamente.

  Activos:
  - activo
  - renovado
*/
export function isActiveLoan(loan = {}) {
  const normalized = normalizeLibrarianLoan(loan);

  return ["activo", "renovado"].includes(normalized.estado);
}

/*
  Indica si un préstamo ya fue devuelto.
*/
export function isReturnedLoan(loan = {}) {
  const normalized = normalizeLibrarianLoan(loan);

  return normalized.estado === "devuelto";
}

/*
  Indica si un préstamo está vencido por estado.
*/
export function isOverdueLoan(loan = {}) {
  const normalized = normalizeLibrarianLoan(loan);

  return normalized.estado === "vencido";
}

/*
  Indica si el préstamo está vencido por fecha.

  Esto sirve si el backend todavía no cambió el estado a "vencido",
  pero la fecha de vencimiento ya pasó.
*/
export function isOverdueByDate(loan = {}, currentDate = new Date()) {
  const normalized = normalizeLibrarianLoan(loan);

  if (!isActiveLoan(normalized)) return false;

  const days = getDaysUntilDue(normalized.fecha_vencimiento, currentDate);

  if (days === null) return false;

  return days < 0;
}

/*
  Indica si el préstamo está próximo a vencer.

  Regla:
  - estado activo o renovado
  - vence entre hoy y los próximos 3 días
*/
export function isDueSoon(loan = {}, options = {}) {
  const { currentDate = new Date(), thresholdDays = 3 } = options;

  const normalized = normalizeLibrarianLoan(loan);

  if (!isActiveLoan(normalized)) return false;

  const days = getDaysUntilDue(normalized.fecha_vencimiento, currentDate);

  if (days === null) return false;

  return days >= 0 && days <= thresholdDays;
}

/*
  Indica si el bibliotecario puede registrar devolución.

  Regla práctica:
  Se puede devolver un préstamo que esté:
  - activo
  - renovado
  - vencido

  No se puede devolver si ya está devuelto.
*/
export function canReturnLoan(loan = {}) {
  const normalized = normalizeLibrarianLoan(loan);

  return ["activo", "renovado", "vencido"].includes(normalized.estado);
}

/*
  Indica si el bibliotecario puede renovar un préstamo.

  Regla basada en el dashboard actual:
  - estado activo o renovado
  - renovaciones menor a 2
*/
export function canRenewLoan(loan = {}, maxRenewals = 2) {
  const normalized = normalizeLibrarianLoan(loan);

  if (!["activo", "renovado"].includes(normalized.estado)) return false;

  return normalized.renovaciones < maxRenewals;
}

/*
  Devuelve una etiqueta de renovaciones.

  Ejemplo:
  renovaciones = 1 -> "1/2"
*/
export function getRenewalsLabel(loan = {}, maxRenewals = 2) {
  const normalized = normalizeLibrarianLoan(loan);

  return `${normalized.renovaciones}/${maxRenewals}`;
}

/*
  Filtra préstamos por texto y estado.

  filters puede tener:
  {
    query: "ana clean code",
    estado: "activo"
  }

  Busca por:
  - nombre de usuario
  - apellido
  - correo
  - matrícula
  - título del libro
  - autor
  - código del ejemplar
  - estado
*/
export function filterLibrarianLoans(loans = [], filters = {}) {
  const safeLoans = Array.isArray(loans)
    ? loans.map(normalizeLibrarianLoan)
    : [];

  const query = toSafeText(filters.query).toLowerCase();
  const estado = toSafeText(filters.estado).toLowerCase();

  return safeLoans.filter((loan) => {
    const matchesEstado = !estado || loan.estado === estado;

    const searchableText = [
      loan.usuario.nombre,
      loan.usuario.apellido,
      loan.usuario.correo,
      loan.usuario.matricula,
      loan.ejemplar.libro.titulo,
      loan.ejemplar.libro.autor,
      loan.ejemplar.codigo,
      loan.estado,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    const matchesQuery = !query || searchableText.includes(query);

    return matchesEstado && matchesQuery;
  });
}

/*
  Agrupa métricas básicas para tarjetas del bibliotecario.

  Esto puede servir para mostrar resumen:
  - activos
  - renovados
  - vencidos
  - devueltos
*/
export function buildLibrarianLoanSummary(loans = []) {
  const safeLoans = Array.isArray(loans)
    ? loans.map(normalizeLibrarianLoan)
    : [];

  return {
    total: safeLoans.length,
    activos: safeLoans.filter((loan) => loan.estado === "activo").length,
    renovados: safeLoans.filter((loan) => loan.estado === "renovado").length,
    vencidos: safeLoans.filter((loan) => loan.estado === "vencido").length,
    devueltos: safeLoans.filter((loan) => loan.estado === "devuelto").length,
  };
}

/*
  Prepara filas para la tabla del bibliotecario.

  La vista puede usar esto para pintar una tabla sin volver a procesar reglas.
*/
export function buildLibrarianLoanRows(loans = [], options = {}) {
  const { currentDate = new Date(), maxRenewals = 2 } = options;

  const safeLoans = Array.isArray(loans)
    ? loans.map(normalizeLibrarianLoan)
    : [];

  return safeLoans.map((loan) => ({
    id: loan.id,
    usuario: `${loan.usuario.nombre} ${loan.usuario.apellido}`.trim(),
    correo: loan.usuario.correo,
    matricula: loan.usuario.matricula,
    libro: loan.ejemplar.libro.titulo,
    autor: loan.ejemplar.libro.autor,
    ejemplar: loan.ejemplar.codigo || loan.ejemplar_id,
    fechaInicio: loan.fecha_inicio,
    fechaVencimiento: loan.fecha_vencimiento,
    fechaDevolucion: loan.fecha_devolucion,
    estado: loan.estado,
    estadoLabel: getLoanStatusLabel(loan.estado),
    estadoTone: getLoanStatusTone(loan.estado),
    renovaciones: loan.renovaciones,
    renovacionesLabel: getRenewalsLabel(loan, maxRenewals),
    canReturn: canReturnLoan(loan),
    canRenew: canRenewLoan(loan, maxRenewals),
    dueSoon: isDueSoon(loan, { currentDate }),
    overdueByDate: isOverdueByDate(loan, currentDate),
  }));
}

/*
  Carga todos los préstamos para el bibliotecario.

  Endpoint real usado por el dashboard admin:
  GET /api/loans

  El bibliotecario necesita ver préstamos del sistema para operar
  devoluciones y renovaciones.
*/
export async function loadLibrarianLoans() {
  try {
    const response = await apiFetch("/loans");
    const data = await readJsonSafe(response);

    if (!response.ok) {
      return {
        ok: false,
        message: getErrorMessage(data, LIBRARIAN_LOAN_MESSAGES.loadError),
        errors: {},
        loans: [],
      };
    }

    const loans = Array.isArray(data)
      ? data.map(normalizeLibrarianLoan)
      : [];

    return {
      ok: true,
      message: LIBRARIAN_LOAN_MESSAGES.loansLoaded,
      errors: {},
      loans,
    };
  } catch {
    return {
      ok: false,
      message: LIBRARIAN_LOAN_MESSAGES.networkError,
      errors: {},
      loans: [],
    };
  }
}

/*
  Registra devolución de un préstamo.

  Endpoint real:
  PUT /api/loans/:id

  Enviamos:
  { estado: "devuelto" }

  El backend se encarga de marcar el préstamo como devuelto y liberar
  el ejemplar correspondiente, según su propia lógica.
*/
export async function returnLibrarianLoan(loanId) {
  const validation = validateLoanId(loanId);

  if (!validation.ok) {
    return {
      ok: false,
      message: LIBRARIAN_LOAN_MESSAGES.validationError,
      errors: {
        loanId: validation.message,
      },
      loan: null,
    };
  }

  try {
    const response = await apiFetch(`/loans/${validation.loanId}`, {
      method: "PUT",
      body: JSON.stringify({
        estado: "devuelto",
      }),
    });

    const data = await readJsonSafe(response);

    if (!response.ok) {
      return {
        ok: false,
        message: getErrorMessage(data, LIBRARIAN_LOAN_MESSAGES.returnError),
        errors: {},
        loan: null,
      };
    }

    return {
      ok: true,
      message: LIBRARIAN_LOAN_MESSAGES.loanReturned,
      errors: {},
      loan: normalizeLibrarianLoan(data.prestamo || data),
    };
  } catch {
    return {
      ok: false,
      message: LIBRARIAN_LOAN_MESSAGES.networkError,
      errors: {},
      loan: null,
    };
  }
}

/*
  Renueva un préstamo.

  Endpoint real:
  POST /api/loans/:id/renew

  Según lo revisado, este endpoint está pensado para administrador
  y bibliotecario, no para estudiante.
*/
export async function renewLibrarianLoan(loanId) {
  const validation = validateLoanId(loanId);

  if (!validation.ok) {
    return {
      ok: false,
      message: LIBRARIAN_LOAN_MESSAGES.validationError,
      errors: {
        loanId: validation.message,
      },
      loan: null,
    };
  }

  try {
    const response = await apiFetch(`/loans/${validation.loanId}/renew`, {
      method: "POST",
    });

    const data = await readJsonSafe(response);

    if (!response.ok) {
      return {
        ok: false,
        message: getErrorMessage(data, LIBRARIAN_LOAN_MESSAGES.renewError),
        errors: {},
        loan: null,
      };
    }

    return {
      ok: true,
      message: LIBRARIAN_LOAN_MESSAGES.loanRenewed,
      errors: {},
      loan: normalizeLibrarianLoan(data.prestamo || data),
    };
  } catch {
    return {
      ok: false,
      message: LIBRARIAN_LOAN_MESSAGES.networkError,
      errors: {},
      loan: null,
    };
  }
}