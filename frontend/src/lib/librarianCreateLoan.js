import { apiFetch } from "./auth.js";

/*
  FASE BIBLIOTECARIO 3: Crear préstamo manual

  Este archivo contiene la lógica reutilizable para el formulario
  "Nuevo Préstamo" del dashboard del bibliotecario.

  La vista bibliotecario/dashboard.astro no debería encargarse de:
  - cargar usuarios,
  - cargar libros,
  - cargar ejemplares disponibles,
  - validar el formulario,
  - construir el payload,
  - crear el préstamo.

  Todo eso queda centralizado aquí para que sea reutilizable y testeable.
*/

/*
  Mensajes centralizados del módulo.

  Esto evita repetir textos en la vista.
*/
export const LIBRARIAN_CREATE_LOAN_MESSAGES = {
  usersLoaded: "Usuarios cargados correctamente.",
  booksLoaded: "Libros cargados correctamente.",
  copiesLoaded: "Ejemplares cargados correctamente.",
  loanCreated: "Préstamo creado correctamente.",
  validationError: "Revisa los datos del préstamo.",
  usersLoadError: "No se pudieron cargar los usuarios.",
  booksLoadError: "No se pudieron cargar los libros.",
  copiesLoadError: "No se pudieron cargar los ejemplares.",
  createError: "No se pudo crear el préstamo.",
  networkError: "No se pudo conectar con el servidor.",
};

/*
  Convierte cualquier valor a texto seguro.

  Ejemplos:
  null        -> ""
  undefined   -> ""
  " Ana "     -> "Ana"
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
  Lee JSON de forma segura.

  Si el backend responde vacío o con algo inesperado,
  evitamos que response.json() rompa el frontend.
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

  Si no viene ninguno, usamos el mensaje fallback.
*/
function getErrorMessage(data, fallback) {
  return data?.error || data?.message || fallback;
}

/*
  Convierte una fecha a formato YYYY-MM-DD usando fecha local.

  No usamos toISOString().split("T")[0] para evitar cambios de día
  por zona horaria.
*/
export function toDateInputValue(date = new Date()) {
  const safeDate = new Date(date);

  if (Number.isNaN(safeDate.getTime())) return "";

  const year = safeDate.getFullYear();
  const month = String(safeDate.getMonth() + 1).padStart(2, "0");
  const day = String(safeDate.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

/*
  Suma días a una fecha.

  Lo usamos para calcular la fecha de vencimiento por defecto.
*/
export function addDays(date = new Date(), days = 0) {
  const safeDate = new Date(date);

  if (Number.isNaN(safeDate.getTime())) {
    return new Date();
  }

  const result = new Date(safeDate);
  result.setDate(result.getDate() + days);

  return result;
}

/*
  Construye las fechas por defecto del formulario.

  Por regla práctica:
  - fecha_inicio = hoy
  - fecha_vencimiento = hoy + 14 días
*/
export function getDefaultLoanDates(options = {}) {
  const { currentDate = new Date(), loanDays = 14 } = options;

  return {
    fecha_inicio: toDateInputValue(currentDate),
    fecha_vencimiento: toDateInputValue(addDays(currentDate, loanDays)),
  };
}

/*
  Normaliza un usuario.

  El formulario necesita mostrar:
  - nombre
  - apellido
  - matrícula
  - correo
*/
export function normalizeLoanUser(user = {}) {
  return {
    id: toSafeId(user.id),
    nombre: toSafeText(user.nombre, "Usuario"),
    apellido: toSafeText(user.apellido),
    correo: toSafeText(user.correo),
    matricula: toSafeText(user.matricula),
    rol: toSafeText(user.rol),
  };
}

/*
  Normaliza un libro.

  El formulario necesita mostrar:
  - título
  - ISBN
  - autor
*/
export function normalizeLoanBook(book = {}) {
  return {
    id: toSafeId(book.id),
    titulo: toSafeText(book.titulo, "Libro sin título"),
    autor: toSafeText(book.autor, "Autor no registrado"),
    isbn: toSafeText(book.isbn),
  };
}

/*
  Normaliza un ejemplar físico.

  El préstamo necesita un ejemplar específico,
  no solo el libro general.
*/
export function normalizeLoanCopy(copy = {}) {
  return {
    id: toSafeId(copy.id),
    libro_id: toSafeId(copy.libro_id),
    codigo: toSafeText(copy.codigo),
    estado: toSafeText(copy.estado),
  };
}

/*
  Devuelve solo ejemplares disponibles.

  Para crear un préstamo manual, el bibliotecario solo debe seleccionar
  ejemplares con estado "disponible".
*/
export function getAvailableCopies(copies = []) {
  const safeCopies = Array.isArray(copies)
    ? copies.map(normalizeLoanCopy)
    : [];

  return safeCopies.filter((copy) => copy.estado === "disponible");
}

/*
  Valida el ID del bibliotecario.

  El préstamo debe guardar qué bibliotecario lo registró.
*/
export function validateLibrarianId(librarianId) {
  const safeLibrarianId = toSafeId(librarianId);

  if (!safeLibrarianId) {
    return {
      ok: false,
      librarianId: null,
      message: "ID de bibliotecario inválido.",
    };
  }

  return {
    ok: true,
    librarianId: safeLibrarianId,
    message: "ID válido.",
  };
}

/*
  Valida el ID del libro.

  Se usa al cargar ejemplares disponibles de un libro.
*/
export function validateBookId(bookId) {
  const safeBookId = toSafeId(bookId);

  if (!safeBookId) {
    return {
      ok: false,
      bookId: null,
      message: "ID de libro inválido.",
    };
  }

  return {
    ok: true,
    bookId: safeBookId,
    message: "ID válido.",
  };
}

/*
  Valida los datos principales del formulario.

  Campos obligatorios:
  - usuario_id
  - ejemplar_id
  - bibliotecario_id

  Fechas:
  - fecha_inicio y fecha_vencimiento pueden venir del formulario.
  - Si no vienen, se pueden generar por defecto antes de construir el payload.
*/
export function validateCreateLoanForm(data = {}) {
  const errors = {};

  const usuarioId = toSafeId(data.usuario_id);
  const ejemplarId = toSafeId(data.ejemplar_id);
  const bibliotecarioId = toSafeId(data.bibliotecario_id);

  if (!usuarioId) {
    errors.usuario_id = "Selecciona un usuario.";
  }

  if (!ejemplarId) {
    errors.ejemplar_id = "Selecciona un ejemplar disponible.";
  }

  if (!bibliotecarioId) {
    errors.bibliotecario_id = "No se identificó al bibliotecario.";
  }

  /*
    Validación básica de fechas.

    No obligamos a que el usuario las escriba manualmente porque el sistema
    puede asignarlas por defecto.
  */
  if (data.fecha_inicio && Number.isNaN(new Date(data.fecha_inicio).getTime())) {
    errors.fecha_inicio = "La fecha de inicio no es válida.";
  }

  if (
    data.fecha_vencimiento &&
    Number.isNaN(new Date(data.fecha_vencimiento).getTime())
  ) {
    errors.fecha_vencimiento = "La fecha de vencimiento no es válida.";
  }

  return {
    ok: Object.keys(errors).length === 0,
    errors,
  };
}

/*
  Construye el payload final para crear préstamo.

  Aquí convertimos IDs a número y aseguramos fechas.

  Si el formulario no manda fechas, usamos:
  - fecha_inicio = hoy
  - fecha_vencimiento = hoy + 14 días
*/
export function buildCreateLoanPayload(data = {}, options = {}) {
  const {
    currentDate = new Date(),
    loanDays = 14,
  } = options;

  const defaultDates = getDefaultLoanDates({
    currentDate,
    loanDays,
  });

  const payload = {
    usuario_id: toSafeId(data.usuario_id),
    ejemplar_id: toSafeId(data.ejemplar_id),
    bibliotecario_id: toSafeId(data.bibliotecario_id),
    fecha_inicio: toSafeText(data.fecha_inicio) || defaultDates.fecha_inicio,
    fecha_vencimiento:
      toSafeText(data.fecha_vencimiento) || defaultDates.fecha_vencimiento,
  };

  const observaciones = toSafeText(data.observaciones);

  /*
    Solo enviamos observaciones si realmente existe texto.
  */
  if (observaciones) {
    payload.observaciones = observaciones;
  }

  return payload;
}

/*
  Valida y construye el payload en una sola función.

  Esto es útil para la vista:
  - primero valida,
  - si todo está bien, devuelve el payload listo para enviar.
*/
export function prepareCreateLoanPayload(data = {}, options = {}) {
  const payload = buildCreateLoanPayload(data, options);
  const validation = validateCreateLoanForm(payload);

  if (!validation.ok) {
    return {
      ok: false,
      message: LIBRARIAN_CREATE_LOAN_MESSAGES.validationError,
      errors: validation.errors,
      payload: null,
    };
  }

  return {
    ok: true,
    message: "Payload válido.",
    errors: {},
    payload,
  };
}

/*
  Carga usuarios para el formulario de préstamo.

  Endpoint usado actualmente:
  GET /api/users
*/
export async function loadLoanUsers() {
  try {
    const response = await apiFetch("/users");
    const data = await readJsonSafe(response);

    if (!response.ok) {
      return {
        ok: false,
        message: getErrorMessage(
          data,
          LIBRARIAN_CREATE_LOAN_MESSAGES.usersLoadError,
        ),
        errors: {},
        users: [],
      };
    }

    const users = Array.isArray(data)
      ? data.map(normalizeLoanUser)
      : [];

    return {
      ok: true,
      message: LIBRARIAN_CREATE_LOAN_MESSAGES.usersLoaded,
      errors: {},
      users,
    };
  } catch {
    return {
      ok: false,
      message: LIBRARIAN_CREATE_LOAN_MESSAGES.networkError,
      errors: {},
      users: [],
    };
  }
}

/*
  Carga libros para el formulario de préstamo.

  Endpoint usado actualmente:
  GET /api/libros
*/
export async function loadLoanBooks() {
  try {
    const response = await apiFetch("/libros");
    const data = await readJsonSafe(response);

    if (!response.ok) {
      return {
        ok: false,
        message: getErrorMessage(
          data,
          LIBRARIAN_CREATE_LOAN_MESSAGES.booksLoadError,
        ),
        errors: {},
        books: [],
      };
    }

    const books = Array.isArray(data)
      ? data.map(normalizeLoanBook)
      : [];

    return {
      ok: true,
      message: LIBRARIAN_CREATE_LOAN_MESSAGES.booksLoaded,
      errors: {},
      books,
    };
  } catch {
    return {
      ok: false,
      message: LIBRARIAN_CREATE_LOAN_MESSAGES.networkError,
      errors: {},
      books: [],
    };
  }
}

/*
  Carga ejemplares disponibles de un libro.

  Endpoint usado actualmente:
  GET /api/ejemplares/libro/:libroId

  Luego filtramos solo:
  estado === "disponible"
*/
export async function loadAvailableBookCopies(bookId) {
  const validation = validateBookId(bookId);

  if (!validation.ok) {
    return {
      ok: false,
      message: LIBRARIAN_CREATE_LOAN_MESSAGES.validationError,
      errors: {
        bookId: validation.message,
      },
      copies: [],
    };
  }

  try {
    const response = await apiFetch(`/ejemplares/libro/${validation.bookId}`);
    const data = await readJsonSafe(response);

    if (!response.ok) {
      return {
        ok: false,
        message: getErrorMessage(
          data,
          LIBRARIAN_CREATE_LOAN_MESSAGES.copiesLoadError,
        ),
        errors: {},
        copies: [],
      };
    }

    const copies = getAvailableCopies(data);

    return {
      ok: true,
      message: LIBRARIAN_CREATE_LOAN_MESSAGES.copiesLoaded,
      errors: {},
      copies,
    };
  } catch {
    return {
      ok: false,
      message: LIBRARIAN_CREATE_LOAN_MESSAGES.networkError,
      errors: {},
      copies: [],
    };
  }
}

/*
  Crea un préstamo manual.

  Endpoint usado actualmente:
  POST /api/loans

  Recibe datos del formulario:
  {
    usuario_id,
    ejemplar_id,
    bibliotecario_id,
    fecha_inicio,
    fecha_vencimiento,
    observaciones
  }
*/
export async function createManualLoan(data = {}, options = {}) {
  const prepared = prepareCreateLoanPayload(data, options);

  if (!prepared.ok) {
    return {
      ok: false,
      message: prepared.message,
      errors: prepared.errors,
      loan: null,
    };
  }

  try {
    const response = await apiFetch("/loans", {
      method: "POST",
      body: JSON.stringify(prepared.payload),
    });

    const responseData = await readJsonSafe(response);

    if (!response.ok) {
      return {
        ok: false,
        message: getErrorMessage(
          responseData,
          LIBRARIAN_CREATE_LOAN_MESSAGES.createError,
        ),
        errors: {},
        loan: null,
      };
    }

    return {
      ok: true,
      message: LIBRARIAN_CREATE_LOAN_MESSAGES.loanCreated,
      errors: {},
      loan: responseData.prestamo || responseData,
    };
  } catch {
    return {
      ok: false,
      message: LIBRARIAN_CREATE_LOAN_MESSAGES.networkError,
      errors: {},
      loan: null,
    };
  }
}