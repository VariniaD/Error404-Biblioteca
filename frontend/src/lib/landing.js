import {
  API_BASE,
  DEFAULT_BOOK_COVER,
  getBookImageUrl,
  sortLatestBooks,
} from "./catalog.js";

/*
  Mensajes centralizados para la página principal.

  Sirven para evitar textos sueltos en varios archivos.
  Si mañana cambiamos el mensaje de error, lo hacemos aquí.
*/
export const LANDING_MESSAGES = {
  empty: "No hay libros registrados todavía.",
  loadError: "No se pudieron cargar las nuevas adquisiciones.",
  networkError: "No se pudo conectar con el servidor.",
};

/*
  Cantidad de libros que queremos mostrar en la portada.

  En la sección de "Nuevas adquisiciones" mostramos solo 4 libros
  para mantener un diseño limpio.
*/
export const DEFAULT_ACQUISITIONS_LIMIT = 4;

/*
  Construye el enlace hacia el detalle real del libro.

  Ejemplo:
  id = 5
  → /catalogo/detalle?id=5

  Si el id no existe, devuelve /catalogo como respaldo.
*/
export function buildBookDetailHref(bookId) {
  const id = Number(bookId);

  if (!Number.isInteger(id) || id <= 0) {
    return "/catalogo";
  }

  return `/catalogo/detalle?id=${encodeURIComponent(id)}`;
}

/*
  Normaliza un libro para mostrarlo en la portada.

  El backend devuelve campos como:
  - id
  - titulo
  - autor
  - anio
  - imagen_url
  - createdAt

  Esta función los transforma a un objeto más cómodo para la vista:
  - titulo con valor por defecto
  - autor con valor por defecto
  - año con valor por defecto
  - imagenUrl ya construida correctamente
  - detailHref listo para navegar al detalle
*/
export function normalizeLandingBook(book = {}) {
  return {
    id: book.id,
    titulo: book.titulo || "Libro sin título",
    autor: book.autor || "Autor no registrado",
    anio: book.anio || "Año no registrado",
    imagenUrl: getBookImageUrl(book.imagen_url),
    detailHref: buildBookDetailHref(book.id),
    createdAt: book.createdAt || null,
  };
}

/*
  Prepara los libros que se mostrarán como nuevas adquisiciones.

  Pasos:
  1. Verifica que books sea un arreglo.
  2. Ordena por fecha de creación usando sortLatestBooks().
  3. Limita la cantidad de resultados.
  4. Normaliza cada libro para la vista.

  Importante:
  sortLatestBooks() viene desde catalog.js.
  Eso evita duplicar lógica de ordenamiento.
*/
export function prepareLatestAcquisitions(
  books = [],
  limit = DEFAULT_ACQUISITIONS_LIMIT,
) {
  if (!Array.isArray(books)) {
    return [];
  }

  return sortLatestBooks(books, limit).map((book) =>
    normalizeLandingBook(book),
  );
}

/*
  Carga las nuevas adquisiciones desde el backend.

  Endpoint usado:
  GET http://localhost:3000/api/libros

  No usamos apiFetch aquí porque esta sección puede renderizarse
  en la portada pública y no necesita token ni sesión.

  Recibe opcionalmente fetcher para facilitar pruebas unitarias.
  En producción usa globalThis.fetch.
*/
export async function loadLatestAcquisitionsFromApi({
  limit = DEFAULT_ACQUISITIONS_LIMIT,
  fetcher = globalThis.fetch,
} = {}) {
  try {
    const response = await fetcher(`${API_BASE}/libros`);

    if (!response.ok) {
      return {
        ok: false,
        books: [],
        message: LANDING_MESSAGES.loadError,
      };
    }

    const data = await response.json();

    return {
      ok: true,
      books: prepareLatestAcquisitions(data, limit),
      message: "",
    };
  } catch {
    return {
      ok: false,
      books: [],
      message: LANDING_MESSAGES.networkError,
    };
  }
}

/*
  Determina si la sección debe mostrar estado vacío.

  Esto ayuda a mantener la vista más simple.
*/
export function hasAcquisitions(books = []) {
  return Array.isArray(books) && books.length > 0;
}