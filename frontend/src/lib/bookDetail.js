import { apiFetch, getSession } from "./auth.js";
import { getBookImageUrl } from "./catalog.js";

/*
  Mensajes centralizados para el módulo de detalle de libro.

  Ventaja:
  Si mañana queremos cambiar un mensaje, lo hacemos aquí
  y no tenemos textos regados por toda la aplicación.
*/
export const BOOK_DETAIL_MESSAGES = {
  missingId: "No se encontró el identificador del libro.",
  loadError: "Error al cargar el detalle del libro.",
  requestLogin: "Debes iniciar sesión para solicitar un ejemplar.",
  requestRoleDenied: "Solo los estudiantes pueden solicitar ejemplares.",
  requestValidation: "No se pudo identificar el libro o el ejemplar.",
  requestSuccess: "Solicitud enviada correctamente.",
  requestServerError: "No se pudo solicitar el ejemplar.",
  requestNetworkError: "No se pudo conectar con el servidor.",
};

/*
  Convierte el id recibido en un número válido.

  Ejemplos:
  "5"  -> 5
  5    -> 5
  ""   -> null
  "x"  -> null
  null -> null

  Esto evita llamar al backend con IDs inválidos.
*/
export function normalizeBookId(value) {
  const id = Number(value);

  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }

  return id;
}

/*
  Devuelve solo los ejemplares disponibles.

  En tu base, el estado del ejemplar puede ser:
  - disponible
  - prestado
  - reservado
  - mantenimiento
*/
export function getAvailableCopies(copies = []) {
  if (!Array.isArray(copies)) {
    return [];
  }

  return copies.filter((copy) => copy.estado === "disponible");
}

/*
  Cuenta cuántos ejemplares están disponibles.
*/
export function countAvailableCopies(copies = []) {
  return getAvailableCopies(copies).length;
}

/*
  Determina si el libro está disponible.

  Un libro está disponible si tiene al menos un ejemplar
  con estado "disponible".
*/
export function isBookAvailable(copies = []) {
  return countAvailableCopies(copies) > 0;
}

/*
  Devuelve el nombre de la categoría del libro.

  Si no tiene categoría, mostramos "Sin categoría".
*/
export function getBookCategoryName(book = {}) {
  return book.categoria?.nombre || "Sin categoría";
}

/*
  Construye la ruta pública del detalle del libro.

  Ejemplo:
  bookId = 5
  → /catalogo/detalle?id=5
*/
export function buildBookDetailPath(bookId) {
  return `/catalogo/detalle?id=${encodeURIComponent(bookId)}`;
}

/*
  Construye la URL para mandar al usuario al login
  y luego devolverlo al detalle del libro.

  Ejemplo:
  /login?intent=loan&next=%2Fcatalogo%2Fdetalle%3Fid%3D5
*/
export function buildLoginRedirectUrl(bookId, intent = "loan") {
  const next = buildBookDetailPath(bookId);

  return `/login?intent=${encodeURIComponent(intent)}&next=${encodeURIComponent(
    next,
  )}`;
}

/*
  Valida si un usuario puede solicitar un ejemplar.

  Reglas:
  - Debe haber sesión.
  - El rol debe ser estudiante.
  - El ejemplar debe estar disponible.
*/
export function canRequestCopy(session, copy = {}) {
  return !!session && session.role === "estudiante" && copy.estado === "disponible";
}

/*
  Busca la fecha estimada de devolución más cercana.

  Esto sirve cuando varios ejemplares están prestados y queremos mostrar
  cuál podría volver primero.

  Si no hay fechas válidas, devuelve null.
*/
export function getEarliestEstimatedReturn(copies = []) {
  if (!Array.isArray(copies)) {
    return null;
  }

  const dates = copies
    .filter((copy) => copy.fecha_devolucion_estimada)
    .map((copy) => new Date(copy.fecha_devolucion_estimada).getTime())
    .filter((time) => !Number.isNaN(time));

  if (!dates.length) {
    return null;
  }

  return new Date(Math.min(...dates));
}

/*
  Construye un objeto listo para que la pantalla lo use.

  Esto evita que detalle.astro tenga demasiada lógica.
  La página solo debería pintar datos, no calcular todo.
*/
export function buildBookDetailViewModel(book = {}, copies = []) {
  const safeCopies = Array.isArray(copies) ? copies : [];
  const availableCopies = countAvailableCopies(safeCopies);
  const totalCopies = safeCopies.length;
  const available = availableCopies > 0;

  return {
    id: book.id,
    titulo: book.titulo || "Libro sin título",
    autor: book.autor || "Autor no registrado",
    editorial: book.editorial || "No registrada",
    isbn: book.isbn || "No registrado",
    anio: book.anio || "No registrado",
    descripcion:
      book.descripcion ||
      "Este libro todavía no tiene una descripción registrada.",
    categoria: getBookCategoryName(book),
    imagenUrl: getBookImageUrl(book.imagen_url),
    copies: safeCopies,
    totalCopies,
    availableCopies,
    isAvailable: available,
    availabilityText: `${availableCopies} de ${totalCopies}`,
    earliestEstimatedReturn: getEarliestEstimatedReturn(safeCopies),
  };
}

/*
  Carga el detalle del libro desde el backend.

  Llama a:
  - /libros/:id
  - /ejemplares/libro/:id

  Importante:
  Si falla el libro, sí lanzamos error.
  Si fallan los ejemplares, devolvemos el libro con lista vacía.
*/
export async function loadBookDetailFromApi(bookId) {
  const id = normalizeBookId(bookId);

  if (!id) {
    throw new Error(BOOK_DETAIL_MESSAGES.missingId);
  }

  const bookResponse = await apiFetch(`/libros/${id}`);

  if (!bookResponse.ok) {
    throw new Error(BOOK_DETAIL_MESSAGES.loadError);
  }

  const book = await bookResponse.json();

  let copies = [];

  try {
    const copiesResponse = await apiFetch(`/ejemplares/libro/${id}`);

    if (copiesResponse.ok) {
      const copiesData = await copiesResponse.json();
      copies = Array.isArray(copiesData) ? copiesData : [];
    }
  } catch {
    copies = [];
  }

  return buildBookDetailViewModel(book, copies);
}

/*
  Solicita un ejemplar disponible.

  Reglas:
  1. Si no hay sesión, devuelve una URL para ir al login.
  2. Si el usuario no es estudiante, no permite solicitar.
  3. Si faltan IDs, devuelve error de validación.
  4. Si todo está correcto, llama a /reservations.
*/
/*
  Solicita un ejemplar disponible.

  Reglas:
  1. Si no hay sesión, devuelve una URL para ir al login.
  2. Si el usuario no es estudiante, no permite solicitar.
  3. Si faltan IDs, devuelve error de validación.
  4. Si todo está correcto, llama a /reservations.
*/
export async function requestBookCopy({
  libroId,
  ejemplarId,
  session = getSession(),
} = {}) {
  const normalizedLibroId = normalizeBookId(libroId);
  const normalizedEjemplarId = normalizeBookId(ejemplarId);

  if (!session) {
    return {
      ok: false,
      type: "auth",
      message: BOOK_DETAIL_MESSAGES.requestLogin,
      redirectTo: normalizedLibroId
        ? buildLoginRedirectUrl(normalizedLibroId)
        : "/login",
    };
  }

  if (session.role !== "estudiante") {
    return {
      ok: false,
      type: "role",
      message: BOOK_DETAIL_MESSAGES.requestRoleDenied,
      redirectTo: null,
    };
  }

  if (!normalizedLibroId || !normalizedEjemplarId) {
    return {
      ok: false,
      type: "validation",
      message: BOOK_DETAIL_MESSAGES.requestValidation,
      redirectTo: null,
    };
  }

  try {
    const response = await apiFetch("/reservations", {
      method: "POST",
      body: JSON.stringify({
        libro_id: normalizedLibroId,
        ejemplar_id: normalizedEjemplarId,
        usuario_id: session.id,
        solicitar_prestamo: true,
      }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return {
        ok: false,
        type: "server",
        message: data.error || BOOK_DETAIL_MESSAGES.requestServerError,
        redirectTo: null,
      };
    }

    return {
      ok: true,
      type: "success",
      message: data.message || BOOK_DETAIL_MESSAGES.requestSuccess,
      reservation: data.reservation || null,
      redirectTo: null,
    };
  } catch {
    return {
      ok: false,
      type: "network",
      message: BOOK_DETAIL_MESSAGES.requestNetworkError,
      redirectTo: null,
    };
  }
}