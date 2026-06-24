import { apiFetch } from "./auth.js";



/*
  FASE ESTUDIANTE 2: Gestión de préstamos

  Este archivo contiene la lógica reutilizable para los préstamos del estudiante.

  La vista dashboard.astro no debería cargar, filtrar y preparar préstamos
  directamente. La vista solo debería:
  - mostrar datos,
  - escuchar eventos,
  - llamar funciones.

  Este módulo se encarga de:
  - cargar préstamos desde el backend,
  - normalizar los datos,
  - separar préstamos activos,
  - separar historial,
  - identificar vencimientos próximos,
  - preparar tarjetas para el inicio del estudiante.
*/

/*
  Estados permitidos para préstamos según el backend:

  En Backend/models/Prestamo.js:
  estado: activo, renovado, devuelto, vencido
*/
export const STUDENT_LOAN_STATES = [
  "activo",
  "renovado",
  "devuelto",
  "vencido",
];

/*
  Mensajes centralizados del módulo.

  Esto evita repetir textos en varias funciones.
*/
export const STUDENT_LOAN_MESSAGES = {
  loansLoaded: "Préstamos cargados correctamente.",
  validationError: "Revisa los datos del préstamo.",
  loadError: "No se pudieron cargar tus préstamos.",
  networkError: "No se pudo conectar con el servidor.",
};

/*
  Convierte cualquier valor a texto seguro.

  Ejemplos:
  null       -> ""
  undefined  -> ""
  " Libro "  -> "Libro"
*/
export function toSafeText(value, fallback = "") {
  if (value === null || value === undefined) return fallback;

  return String(value).trim();
}

/*
  Convierte cualquier valor a ID válido.

  Solo acepta enteros positivos.
*/
export function toSafeId(value) {
  const numberValue = Number(value);

  if (!Number.isInteger(numberValue) || numberValue <= 0) {
    return null;
  }

  return numberValue;
}

/*
  Convierte un valor a número entero seguro.

  Lo usaremos para renovaciones.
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
  evitamos que el frontend se rompa.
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
*/
function getErrorMessage(data, fallback) {
  return data?.error || data?.message || fallback;
}

/*
  Normaliza el libro asociado al préstamo.

  En el backend el libro viene normalmente dentro de:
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
  Normaliza el ejemplar asociado al préstamo.

  El ejemplar representa la copia física del libro.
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

  Esto deja todos los préstamos con una estructura estable,
  aunque el backend devuelva algún campo vacío.
*/
export function normalizeStudentLoan(loan = {}) {
  const estado = toSafeText(loan.estado, "activo");

  const safeEstado = STUDENT_LOAN_STATES.includes(estado)
    ? estado
    : "activo";

  const ejemplar = normalizeLoanCopy(loan.ejemplar || {});

  return {
    id: toSafeId(loan.id),
    usuario_id: toSafeId(loan.usuario_id),
    ejemplar_id: toSafeId(loan.ejemplar_id ?? ejemplar.id),
    bibliotecario_id: toSafeId(loan.bibliotecario_id),
    fecha_inicio: loan.fecha_inicio || null,
    fecha_vencimiento: loan.fecha_vencimiento || null,
    fecha_devolucion: loan.fecha_devolucion || null,
    estado: safeEstado,
    renovaciones: toSafeInteger(loan.renovaciones, 0),
    observaciones: toSafeText(loan.observaciones),
    ejemplar,
    createdAt: loan.createdAt || null,
    updatedAt: loan.updatedAt || null,
  };
}

/*
  Valida el ID del estudiante.

  Para cargar préstamos necesitamos saber qué usuario está logueado.
*/
export function validateUserId(userId) {
  const safeUserId = toSafeId(userId);

  if (!safeUserId) {
    return {
      ok: false,
      userId: null,
      message: "ID de usuario inválido.",
    };
  }

  return {
    ok: true,
    userId: safeUserId,
    message: "ID válido.",
  };
}

/*
  Indica si un préstamo está activo.

  Activos:
  - activo
  - renovado

  Son los que aparecen en:
  - Inicio
  - Mis Préstamos
*/
export function isActiveLoan(loan = {}) {
  const normalized = normalizeStudentLoan(loan);

  return ["activo", "renovado"].includes(normalized.estado);
}

/*
  Indica si un préstamo pertenece al historial.

  Historial:
  - devuelto
  - vencido

  Son los que aparecen en la vista Historial.
*/
export function isHistoryLoan(loan = {}) {
  const normalized = normalizeStudentLoan(loan);

  return ["devuelto", "vencido"].includes(normalized.estado);
}

/*
  Devuelve una etiqueta entendible para mostrar en pantalla.

  En vez de mostrar solo "renovado",
  podemos mostrar "Renovado".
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
  Calcula cuántos días faltan para el vencimiento.

  Si la fecha no existe o es inválida, devuelve null.

  currentDate se puede pasar desde el test para tener resultados controlados.
*/

/*
  Convierte una fecha a fecha local sin hora.

  ¿Por qué hacemos esto?
  Porque el backend puede devolver fechas en formato UTC, por ejemplo:
  "2026-06-10T00:00:00.000Z"

  Si usamos new Date() directamente, por la zona horaria puede convertirse
  al día anterior en Bolivia. Para evitar ese problema, tomamos solo la parte
  YYYY-MM-DD y construimos una fecha local segura.
*/
function toLocalDateOnly(value) {
  if (!value) return null;

  /*
    Si llega como string ISO, tomamos solo la parte de fecha.
    Ejemplo:
    "2026-06-10T00:00:00.000Z" -> "2026-06-10"
  */
  if (typeof value === "string") {
    const datePart = value.slice(0, 10);
    const [year, month, day] = datePart.split("-").map(Number);

    if (!year || !month || !day) return null;

    return new Date(year, month - 1, day);
  }

  /*
    Si llega como objeto Date, también quitamos la hora.
  */
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return null;

  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/*
  Calcula cuántos días faltan para el vencimiento.

  Si la fecha no existe o es inválida, devuelve null.

  currentDate se puede pasar desde el test para tener resultados controlados.
*/
export function getDaysUntilDue(fechaVencimiento, currentDate = new Date()) {
  const dueDate = toLocalDateOnly(fechaVencimiento);
  const today = toLocalDateOnly(currentDate);

  if (!dueDate || !today) return null;

  const diffMs = dueDate.getTime() - today.getTime();

  return Math.round(diffMs / 86400000);
}

/*
  Indica si un préstamo está próximo a vencer.

  Regla:
  - activo o renovado
  - vence entre hoy y los próximos 3 días
*/
export function isLoanDueSoon(loan = {}, options = {}) {
  const { currentDate = new Date(), thresholdDays = 3 } = options;

  const normalized = normalizeStudentLoan(loan);

  if (!isActiveLoan(normalized)) return false;

  const days = getDaysUntilDue(normalized.fecha_vencimiento, currentDate);

  if (days === null) return false;

  return days >= 0 && days <= thresholdDays;
}

/*
  Indica si un préstamo está vencido por fecha.

  Esto es útil si el backend aún no actualizó el estado a "vencido",
  pero la fecha ya pasó.
*/
export function isLoanOverdueByDate(loan = {}, currentDate = new Date()) {
  const normalized = normalizeStudentLoan(loan);

  if (!isActiveLoan(normalized)) return false;

  const days = getDaysUntilDue(normalized.fecha_vencimiento, currentDate);

  if (days === null) return false;

  return days < 0;
}

/*
  Filtra préstamos activos.
*/
export function getActiveLoans(loans = []) {
  const safeLoans = Array.isArray(loans) ? loans : [];

  return safeLoans.map(normalizeStudentLoan).filter(isActiveLoan);
}

/*
  Filtra préstamos para historial.
*/
export function getHistoryLoans(loans = []) {
  const safeLoans = Array.isArray(loans) ? loans : [];

  return safeLoans.map(normalizeStudentLoan).filter(isHistoryLoan);
}

/*
  Prepara los préstamos para el inicio del estudiante.

  En el inicio no necesitamos todos los campos.
  Solo necesitamos:
  - título
  - autor
  - fecha de vencimiento
  - estado
  - si está próximo a vencer.
*/
export function buildHomeLoanItems(loans = [], options = {}) {
  const {
    limit = 3,
    currentDate = new Date(),
    thresholdDays = 3,
  } = options;

  return getActiveLoans(loans)
    .slice(0, limit)
    .map((loan) => {
      const dueSoon = isLoanDueSoon(loan, {
        currentDate,
        thresholdDays,
      });

      return {
        id: loan.id,
        title: loan.ejemplar.libro.titulo,
        author: loan.ejemplar.libro.autor,
        copyCode: loan.ejemplar.codigo,
        dueDate: loan.fecha_vencimiento,
        status: loan.estado,
        statusLabel: getLoanStatusLabel(loan.estado),
        renewals: loan.renovaciones,
        maxRenewals: 2,
        dueSoon,
      };
    });
}

/*
  Construye una etiqueta de renovaciones.

  Ejemplo:
  renovaciones = 1 -> "1/2"
*/
export function getRenewalsLabel(loan = {}, maxRenewals = 2) {
  const normalized = normalizeStudentLoan(loan);

  return `${normalized.renovaciones}/${maxRenewals}`;
}

/*
  Carga préstamos del estudiante desde el backend.

  Endpoint real:
  GET /api/loans/usuario/:usuarioId

  Devuelve:
  {
    ok,
    message,
    loans
  }
*/
export async function loadStudentLoans(userId) {
  const validation = validateUserId(userId);

  if (!validation.ok) {
    return {
      ok: false,
      message: STUDENT_LOAN_MESSAGES.validationError,
      errors: {
        userId: validation.message,
      },
      loans: [],
    };
  }

  try {
    const response = await apiFetch(`/loans/usuario/${validation.userId}`);
    const data = await readJsonSafe(response);

    if (!response.ok) {
      return {
        ok: false,
        message: getErrorMessage(data, STUDENT_LOAN_MESSAGES.loadError),
        errors: {},
        loans: [],
      };
    }

    const loans = Array.isArray(data)
      ? data.map(normalizeStudentLoan)
      : [];

    return {
      ok: true,
      message: STUDENT_LOAN_MESSAGES.loansLoaded,
      errors: {},
      loans,
    };
  } catch {
    return {
      ok: false,
      message: STUDENT_LOAN_MESSAGES.networkError,
      errors: {},
      loans: [],
    };
  }
}