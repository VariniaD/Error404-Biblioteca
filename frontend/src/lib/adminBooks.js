import { apiFetch, getToken } from "./auth.js";

/*
  FASE ADMIN 2: Gestión de libros y ejemplares

  Este archivo contiene SOLO lógica reutilizable.
  No contiene HTML ni manipulación directa del DOM.

  ¿Por qué lo hacemos así?
  Porque luego dashboard.astro solo se encarga de mostrar datos,
  mientras este archivo se encarga de:
  - llamar al backend,
  - validar datos,
  - normalizar respuestas,
  - manejar errores.
*/

const API_BASE = "http://localhost:3000/api";

/*
  Estados permitidos para los ejemplares físicos.

  Estos valores deben coincidir con el backend:
  disponible, prestado, reservado, mantenimiento.
*/
export const ADMIN_COPY_STATES = [
  "disponible",
  "prestado",
  "reservado",
  "mantenimiento",
];

/*
  Mensajes centralizados.

  Ventaja:
  Si mañana quieres cambiar un mensaje, lo cambias aquí y no en 15 funciones.
*/
export const ADMIN_BOOK_MESSAGES = {
  booksLoaded: "Libros cargados correctamente.",
  bookCreated: "Libro creado correctamente.",
  bookUpdated: "Libro actualizado correctamente.",
  bookDeleted: "Libro eliminado correctamente.",
  copiesLoaded: "Ejemplares cargados correctamente.",
  copyCreated: "Ejemplar creado correctamente.",
  copyUpdated: "Ejemplar actualizado correctamente.",
  copyDeleted: "Ejemplar eliminado correctamente.",
  categoriesLoaded: "Categorías cargadas correctamente.",
  validationError: "Revisa los datos del formulario.",
  loadError: "No se pudo cargar la información.",
  saveError: "No se pudo guardar la información.",
  deleteError: "No se pudo eliminar el registro.",
  networkError: "No se pudo conectar con el servidor.",
};

/*
  Convierte cualquier valor a texto seguro.

  Ejemplo:
  null       -> ""
  undefined  -> ""
  " Libro "  -> "Libro"
*/
export function toSafeText(value, fallback = "") {
  if (value === null || value === undefined) return fallback;
  return String(value).trim();
}

/*
  Convierte un valor a ID válido.

  Si el valor no es un número entero positivo, devuelve null.
*/
export function toSafeId(value) {
  const numberValue = Number(value);

  if (!Number.isInteger(numberValue) || numberValue <= 0) {
    return null;
  }

  return numberValue;
}

/*
  Convierte un valor a número entero opcional.

  Lo usamos para año y cantidad de ejemplares.
  Si viene vacío o inválido, devuelve null.
*/
export function toOptionalInteger(value) {
  if (value === null || value === undefined || value === "") return null;

  const numberValue = Number(value);

  if (!Number.isFinite(numberValue)) return null;

  return Math.trunc(numberValue);
}

/*
  Lee la respuesta JSON del backend de forma segura.

  Si el backend devuelve vacío o un JSON inválido, no rompemos el flujo.
*/
async function readJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

/*
  Obtiene un mensaje de error legible.

  El backend normalmente devuelve:
  { error: "mensaje" }
  o
  { message: "mensaje" }
*/
function getErrorMessage(data, fallback) {
  return data?.error || data?.message || fallback;
}

/*
  Normaliza una categoría.

  Esto garantiza que la vista reciba siempre los mismos campos.
*/
export function normalizeCategory(category = {}) {
  return {
    id: toSafeId(category.id),
    nombre: toSafeText(category.nombre, "Sin categoría"),
    descripcion: toSafeText(category.descripcion),
  };
}

/*
  Normaliza un ejemplar físico.

  Un ejemplar representa una copia física de un libro.
*/
export function normalizeBookCopy(copy = {}) {
  const estado = toSafeText(copy.estado, "disponible");

  return {
    id: toSafeId(copy.id),
    libro_id: toSafeId(copy.libro_id),
    codigo: toSafeText(copy.codigo),
    estado: ADMIN_COPY_STATES.includes(estado) ? estado : "disponible",
    notas: toSafeText(copy.notas),
    fecha_devolucion_estimada: copy.fecha_devolucion_estimada || null,
    createdAt: copy.createdAt || null,
    updatedAt: copy.updatedAt || null,
  };
}

/*
  Normaliza un libro.

  Así evitamos que la tabla del administrador falle si algún campo viene null.
*/
export function normalizeAdminBook(book = {}) {
  const copies = Array.isArray(book.copias)
    ? book.copias.map(normalizeBookCopy)
    : [];

  const categoria = book.categoria ? normalizeCategory(book.categoria) : null;

  return {
    id: toSafeId(book.id),
    titulo: toSafeText(book.titulo),
    autor: toSafeText(book.autor),
    editorial: toSafeText(book.editorial),
    isbn: toSafeText(book.isbn),
    anio: toOptionalInteger(book.anio),
    categoria_id: toSafeId(book.categoria_id ?? categoria?.id),
    categoria,
    descripcion: toSafeText(book.descripcion),
    imagen_url: toSafeText(book.imagen_url),
    ejemplares: toOptionalInteger(book.ejemplares) ?? copies.length,
    copias: copies,
    createdAt: book.createdAt || null,
    updatedAt: book.updatedAt || null,
  };
}

/*
  Filtra libros en memoria.

  Busca por:
  - título
  - autor
  - editorial
  - ISBN
  - categoría
*/
export function filterAdminBooks(books = [], query = "") {
  const search = toSafeText(query).toLowerCase();

  const normalizedBooks = books.map(normalizeAdminBook);

  if (!search) return normalizedBooks;

  return normalizedBooks.filter((book) => {
    const searchableText = [
      book.titulo,
      book.autor,
      book.editorial,
      book.isbn,
      book.categoria?.nombre,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return searchableText.includes(search);
  });
}

/*
  Valida los datos de un libro antes de enviarlos al backend.

  Reglas:
  - título obligatorio
  - autor obligatorio
  - año opcional, pero si se envía debe estar en rango lógico
  - ejemplares iniciales obligatorios solo al crear
*/
export function validateBookInput(input = {}, options = {}) {
  const { isEdit = false, currentYear = new Date().getFullYear() } = options;

  const data = {
    titulo: toSafeText(input.titulo),
    autor: toSafeText(input.autor),
    editorial: toSafeText(input.editorial),
    isbn: toSafeText(input.isbn),
    anio: toOptionalInteger(input.anio),
    categoria_id: toSafeId(input.categoria_id),
    descripcion: toSafeText(input.descripcion),
    ejemplares: toOptionalInteger(input.ejemplares),
    imagen: input.imagen || null,
  };

  const errors = {};

  if (!data.titulo) {
    errors.titulo = "El título es obligatorio.";
  }

  if (!data.autor) {
    errors.autor = "El autor es obligatorio.";
  }

  if (data.anio !== null && (data.anio < 1000 || data.anio > currentYear + 1)) {
    errors.anio = `El año debe estar entre 1000 y ${currentYear + 1}.`;
  }

  if (!isEdit) {
    if (data.ejemplares === null) {
      data.ejemplares = 1;
    }

    if (data.ejemplares < 1) {
      errors.ejemplares = "Debe existir al menos 1 ejemplar inicial.";
    }
  }

  return {
    ok: Object.keys(errors).length === 0,
    errors,
    data,
  };
}

/*
  Construye FormData para crear o editar libros.

  Usamos FormData porque el backend acepta imagen con multer.

  Importante:
  Cuando usamos FormData NO debemos poner manualmente:
  "Content-Type": "multipart/form-data"

  El navegador lo genera automáticamente con su boundary.
*/
export function buildBookFormData(input = {}, options = {}) {
  const validation = validateBookInput(input, options);
  const formData = new FormData();

  Object.entries(validation.data).forEach(([key, value]) => {
    if (value === null || value === undefined || value === "") return;

    formData.append(key, value);
  });

  return {
    ...validation,
    formData,
  };
}

/*
  Fetch especial para FormData.

  No usamos apiFetch aquí porque apiFetch agrega:
  "Content-Type": "application/json"

  Eso rompería el envío de imágenes.
*/
async function apiFormFetch(endpoint, options = {}) {
  const token = getToken();

  const headers = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  return fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });
}

/*
  Carga libros desde el backend.

  Endpoint real:
  GET /api/libros
*/
export async function loadAdminBooks(params = {}) {
  const query = toSafeText(params.query);
  const endpoint = query ? `/libros?q=${encodeURIComponent(query)}` : "/libros";

  try {
    const response = await apiFetch(endpoint);
    const data = await readJsonSafe(response);

    if (!response.ok) {
      return {
        ok: false,
        message: getErrorMessage(data, ADMIN_BOOK_MESSAGES.loadError),
        books: [],
      };
    }

    const books = Array.isArray(data) ? data.map(normalizeAdminBook) : [];

    return {
      ok: true,
      message: ADMIN_BOOK_MESSAGES.booksLoaded,
      books,
    };
  } catch {
    return {
      ok: false,
      message: ADMIN_BOOK_MESSAGES.networkError,
      books: [],
    };
  }
}

/*
  Crea un libro.

  Endpoint real:
  POST /api/libros

  Usa FormData porque puede incluir imagen.
*/
export async function createAdminBook(input = {}) {
  const validation = buildBookFormData(input, { isEdit: false });

  if (!validation.ok) {
    return {
      ok: false,
      message: ADMIN_BOOK_MESSAGES.validationError,
      errors: validation.errors,
      book: null,
    };
  }

  try {
    const response = await apiFormFetch("/libros", {
      method: "POST",
      body: validation.formData,
    });

    const data = await readJsonSafe(response);

    if (!response.ok) {
      return {
        ok: false,
        message: getErrorMessage(data, ADMIN_BOOK_MESSAGES.saveError),
        errors: {},
        book: null,
      };
    }

    return {
      ok: true,
      message: ADMIN_BOOK_MESSAGES.bookCreated,
      errors: {},
      book: normalizeAdminBook(data.libro || data),
    };
  } catch {
    return {
      ok: false,
      message: ADMIN_BOOK_MESSAGES.networkError,
      errors: {},
      book: null,
    };
  }
}

/*
  Actualiza un libro existente.

  Endpoint real:
  PUT /api/libros/:id
*/
export async function updateAdminBook(id, input = {}) {
  const bookId = toSafeId(id);

  if (!bookId) {
    return {
      ok: false,
      message: ADMIN_BOOK_MESSAGES.validationError,
      errors: { id: "ID de libro inválido." },
      book: null,
    };
  }

  const validation = buildBookFormData(input, { isEdit: true });

  if (!validation.ok) {
    return {
      ok: false,
      message: ADMIN_BOOK_MESSAGES.validationError,
      errors: validation.errors,
      book: null,
    };
  }

  try {
    const response = await apiFormFetch(`/libros/${bookId}`, {
      method: "PUT",
      body: validation.formData,
    });

    const data = await readJsonSafe(response);

    if (!response.ok) {
      return {
        ok: false,
        message: getErrorMessage(data, ADMIN_BOOK_MESSAGES.saveError),
        errors: {},
        book: null,
      };
    }

    return {
      ok: true,
      message: ADMIN_BOOK_MESSAGES.bookUpdated,
      errors: {},
      book: normalizeAdminBook(data.libro || data),
    };
  } catch {
    return {
      ok: false,
      message: ADMIN_BOOK_MESSAGES.networkError,
      errors: {},
      book: null,
    };
  }
}

/*
  Elimina un libro.

  Endpoint real:
  DELETE /api/libros/:id
*/
export async function deleteAdminBook(id) {
  const bookId = toSafeId(id);

  if (!bookId) {
    return {
      ok: false,
      message: ADMIN_BOOK_MESSAGES.validationError,
    };
  }

  try {
    const response = await apiFetch(`/libros/${bookId}`, {
      method: "DELETE",
    });

    const data = await readJsonSafe(response);

    if (!response.ok) {
      return {
        ok: false,
        message: getErrorMessage(data, ADMIN_BOOK_MESSAGES.deleteError),
      };
    }

    return {
      ok: true,
      message: data.message || ADMIN_BOOK_MESSAGES.bookDeleted,
    };
  } catch {
    return {
      ok: false,
      message: ADMIN_BOOK_MESSAGES.networkError,
    };
  }
}

/*
  Carga ejemplares físicos de un libro.

  Endpoint real:
  GET /api/ejemplares/libro/:libro_id
*/
export async function loadBookCopies(libroId) {
  const safeLibroId = toSafeId(libroId);

  if (!safeLibroId) {
    return {
      ok: false,
      message: ADMIN_BOOK_MESSAGES.validationError,
      copies: [],
    };
  }

  try {
    const response = await apiFetch(`/ejemplares/libro/${safeLibroId}`);
    const data = await readJsonSafe(response);

    if (!response.ok) {
      return {
        ok: false,
        message: getErrorMessage(data, ADMIN_BOOK_MESSAGES.loadError),
        copies: [],
      };
    }

    const copies = Array.isArray(data) ? data.map(normalizeBookCopy) : [];

    return {
      ok: true,
      message: ADMIN_BOOK_MESSAGES.copiesLoaded,
      copies,
    };
  } catch {
    return {
      ok: false,
      message: ADMIN_BOOK_MESSAGES.networkError,
      copies: [],
    };
  }
}

/*
  Valida el estado de un ejemplar.

  Evita mandar al backend estados inexistentes.
*/
export function validateCopyState(estado) {
  const safeEstado = toSafeText(estado);

  return {
    ok: ADMIN_COPY_STATES.includes(safeEstado),
    estado: safeEstado,
    message: ADMIN_COPY_STATES.includes(safeEstado)
      ? "Estado válido."
      : `Estado inválido. Usa: ${ADMIN_COPY_STATES.join(", ")}.`,
  };
}

/*
  Crea un ejemplar físico para un libro.

  Endpoint real:
  POST /api/ejemplares/:libro_id

  Ojo:
  No es POST /api/ejemplares.
*/
export async function createBookCopy(libroId, input = {}) {
  const safeLibroId = toSafeId(libroId);

  if (!safeLibroId) {
    return {
      ok: false,
      message: ADMIN_BOOK_MESSAGES.validationError,
      errors: { libro_id: "ID de libro inválido." },
      copy: null,
    };
  }

  try {
    const response = await apiFetch(`/ejemplares/${safeLibroId}`, {
      method: "POST",
      body: JSON.stringify({
        notas: toSafeText(input.notas),
      }),
    });

    const data = await readJsonSafe(response);

    if (!response.ok) {
      return {
        ok: false,
        message: getErrorMessage(data, ADMIN_BOOK_MESSAGES.saveError),
        errors: {},
        copy: null,
      };
    }

    return {
      ok: true,
      message: ADMIN_BOOK_MESSAGES.copyCreated,
      errors: {},
      copy: normalizeBookCopy(data.ejemplar || data),
    };
  } catch {
    return {
      ok: false,
      message: ADMIN_BOOK_MESSAGES.networkError,
      errors: {},
      copy: null,
    };
  }
}

/*
  Actualiza el estado o las notas de un ejemplar.

  Endpoint real:
  PUT /api/ejemplares/:id/estado
*/
export async function updateBookCopy(id, input = {}) {
  const copyId = toSafeId(id);

  if (!copyId) {
    return {
      ok: false,
      message: ADMIN_BOOK_MESSAGES.validationError,
      errors: { id: "ID de ejemplar inválido." },
      copy: null,
    };
  }

  const payload = {};

  if (input.estado !== undefined) {
    const stateValidation = validateCopyState(input.estado);

    if (!stateValidation.ok) {
      return {
        ok: false,
        message: ADMIN_BOOK_MESSAGES.validationError,
        errors: { estado: stateValidation.message },
        copy: null,
      };
    }

    payload.estado = stateValidation.estado;
  }

  if (input.notas !== undefined) {
    payload.notas = toSafeText(input.notas);
  }

  if (!Object.keys(payload).length) {
    return {
      ok: false,
      message: ADMIN_BOOK_MESSAGES.validationError,
      errors: { general: "Debes enviar al menos estado o notas." },
      copy: null,
    };
  }

  try {
    const response = await apiFetch(`/ejemplares/${copyId}/estado`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });

    const data = await readJsonSafe(response);

    if (!response.ok) {
      return {
        ok: false,
        message: getErrorMessage(data, ADMIN_BOOK_MESSAGES.saveError),
        errors: {},
        copy: null,
      };
    }

    return {
      ok: true,
      message: ADMIN_BOOK_MESSAGES.copyUpdated,
      errors: {},
      copy: normalizeBookCopy(data.ejemplar || data),
    };
  } catch {
    return {
      ok: false,
      message: ADMIN_BOOK_MESSAGES.networkError,
      errors: {},
      copy: null,
    };
  }
}

/*
  Elimina un ejemplar.

  Endpoint real:
  DELETE /api/ejemplares/:id

  El backend solo permite eliminar ejemplares disponibles.
*/
export async function deleteBookCopy(id) {
  const copyId = toSafeId(id);

  if (!copyId) {
    return {
      ok: false,
      message: ADMIN_BOOK_MESSAGES.validationError,
    };
  }

  try {
    const response = await apiFetch(`/ejemplares/${copyId}`, {
      method: "DELETE",
    });

    const data = await readJsonSafe(response);

    if (!response.ok) {
      return {
        ok: false,
        message: getErrorMessage(data, ADMIN_BOOK_MESSAGES.deleteError),
      };
    }

    return {
      ok: true,
      message: data.message || ADMIN_BOOK_MESSAGES.copyDeleted,
    };
  } catch {
    return {
      ok: false,
      message: ADMIN_BOOK_MESSAGES.networkError,
    };
  }
}

/*
  Carga categorías para el formulario de libros.

  Aunque categorías será Fase Admin 3,
  aquí necesitamos leerlas para llenar el select de categoría del libro.

  Endpoint real:
  GET /api/admin/categories
*/
export async function loadBookCategories() {
  try {
    const response = await apiFetch("/admin/categories");
    const data = await readJsonSafe(response);

    if (!response.ok) {
      return {
        ok: false,
        message: getErrorMessage(data, ADMIN_BOOK_MESSAGES.loadError),
        categories: [],
      };
    }

    const categories = Array.isArray(data) ? data.map(normalizeCategory) : [];

    return {
      ok: true,
      message: ADMIN_BOOK_MESSAGES.categoriesLoaded,
      categories,
    };
  } catch {
    return {
      ok: false,
      message: ADMIN_BOOK_MESSAGES.networkError,
      categories: [],
    };
  }
}