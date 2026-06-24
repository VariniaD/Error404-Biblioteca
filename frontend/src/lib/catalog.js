import { apiFetch } from "./auth.js";

/*
  URL base del backend.

  La usamos para construir correctamente rutas de imágenes locales.
  Ejemplo:
  /uploads/libro.jpg
  → http://localhost:3000/uploads/libro.jpg
*/
export const API_BASE = "http://localhost:3000/api";
export const BACKEND_BASE = API_BASE.replace("/api", "");

/*
  Imagen por defecto.

  Se usa cuando:
  - el libro no tiene imagen
  - la imagen viene vacía
  - la URL falla en el navegador
*/
export const DEFAULT_BOOK_COVER =
  "https://placehold.co/600x800/e8e8ea/000666?text=Biblioteca+XYZ";

/*
  Construye la URL correcta de una imagen de libro.

  Casos que cubre:
  1. URL externa:
     https://images.unsplash.com/...
     → se devuelve igual.

  2. Imagen local ya con /uploads:
     /uploads/libro.jpg
     → http://localhost:3000/uploads/libro.jpg

  3. Solo nombre de archivo:
     libro.jpg
     → http://localhost:3000/uploads/libro.jpg

  4. Imagen vacía:
     null, undefined, ""
     → imagen por defecto.
*/
export function getBookImageUrl(value) {
  const image = String(value || "").trim();

  if (!image) {
    return DEFAULT_BOOK_COVER;
  }

  if (
    image.startsWith("http://") ||
    image.startsWith("https://") ||
    image.startsWith("data:")
  ) {
    return image;
  }

  if (image.startsWith("/uploads/")) {
    return `${BACKEND_BASE}${image}`;
  }

  return `${BACKEND_BASE}/uploads/${image}`;
}

/*
  Evalúa si un año pertenece a un rango seleccionado en el filtro.

  Rango "all":
  acepta todos.

  Rango "recent":
  acepta 2024 o más.

  Rango "2020-2023":
  acepta desde 2020 hasta 2023.

  Rango "2010-2019":
  acepta desde 2010 hasta 2019.

  Rango "older":
  acepta años anteriores a 2010.
*/
export function matchesYear(year, range) {
  const numericYear = Number(year) || 0;

  if (range === "all") return true;
  if (range === "recent") return numericYear >= 2024;
  if (range === "2020-2023") return numericYear >= 2020 && numericYear <= 2023;
  if (range === "2010-2019") return numericYear >= 2010 && numericYear <= 2019;
  if (range === "older") return numericYear < 2010;

  return true;
}

/*
  Devuelve el nombre de la categoría del libro.

  Si el libro no tiene categoría, devuelve "Sin categoría".
*/
export function getBookCategoryName(book = {}) {
  return book.categoria?.nombre || "Sin categoría";
}

/*
  Determina si un libro está disponible.

  En el catálogo usamos _status, que se calcula según los ejemplares.
*/
export function isBookAvailable(book = {}) {
  return book._status === "Disponible";
}

/*
  Enriquece un libro con sus ejemplares.

  Recibe:
  - book: datos del libro
  - copies: ejemplares del libro

  Agrega:
  - _ejemplares: lista de ejemplares
  - _disponibles: cantidad de ejemplares disponibles
  - _status: Disponible, Prestado o Sin ejemplares
*/
export function enrichBookWithCopies(book = {}, copies = []) {
  const safeCopies = Array.isArray(copies) ? copies : [];

  const availableCopies = safeCopies.filter(
    (copy) => copy.estado === "disponible",
  ).length;

  let status = "Sin ejemplares";

  if (safeCopies.length > 0) {
    status = availableCopies > 0 ? "Disponible" : "Prestado";
  }

  return {
    ...book,
    _ejemplares: safeCopies,
    _disponibles: availableCopies,
    _status: status,
  };
}

/*
  Construye el resumen de categorías.

  Ejemplo:
  [
    { categoria: { nombre: "Frontend" } },
    { categoria: { nombre: "Frontend" } },
    { categoria: { nombre: "Backend" } }
  ]

  Resultado:
  {
    Frontend: 2,
    Backend: 1
  }
*/
export function buildCategoryCounts(books = []) {
  return books.reduce((acc, book) => {
    const categoryName = getBookCategoryName(book);
    acc[categoryName] = (acc[categoryName] || 0) + 1;
    return acc;
  }, {});
}

/*
  Ordena libros según el orden que llega del endpoint de libros más solicitados.

  popularBooksOrder:
  [5, 2, 8]

  Eso significa:
  primero libro 5,
  luego libro 2,
  luego libro 8.

  Los libros que no estén en ese arreglo se mandan al final.
*/
export function sortPopularBooks(books = [], popularBooksOrder = []) {
  return [...books].sort((a, b) => {
    const indexA = popularBooksOrder.indexOf(Number(a.id));
    const indexB = popularBooksOrder.indexOf(Number(b.id));

    return (indexA === -1 ? 9999 : indexA) - (indexB === -1 ? 9999 : indexB);
  });
}

/*
  Ordena libros por fecha de creación descendente.

  Sirve para la sección:
  "Nuevas adquisiciones"

  El más nuevo aparece primero.
*/
export function sortLatestBooks(books = [], limit = 4) {
  return [...books]
    .sort((a, b) => {
      const dateA = new Date(a.createdAt || "").getTime();
      const dateB = new Date(b.createdAt || "").getTime();

      return dateB - dateA;
    })
    .slice(0, limit);
}

/*
  Extrae los IDs de libros más solicitados.

  El backend puede devolver:
  - id
  - libro_id
  - book_id

  Esta función soporta esos tres nombres para evitar errores.
*/
export function getPopularBookIds(popularBooks = []) {
  return popularBooks
    .map((book) => Number(book.id ?? book.libro_id ?? book.book_id))
    .filter(Boolean);
}

/*
  Filtra libros del catálogo según:
  - búsqueda
  - categoría
  - disponibilidad
  - año
  - más solicitados
*/
export function filterCatalogBooks(
  books = [],
  {
    search = "",
    currentCategory = "all",
    availableOnly = false,
    yearRange = "all",
    popularOnly = false,
    popularBookIds = new Set(),
  } = {},
) {
  const normalizedSearch = String(search || "").trim().toLowerCase();

  return books.filter((book) => {
    const title = String(book.titulo || "").toLowerCase();
    const author = String(book.autor || "").toLowerCase();
    const isbn = String(book.isbn || "").toLowerCase();
    const category = getBookCategoryName(book);
    const year = Number(book.anio) || 0;

    const matchSearch =
      !normalizedSearch ||
      title.includes(normalizedSearch) ||
      author.includes(normalizedSearch) ||
      isbn.includes(normalizedSearch);

    const matchCategory =
      currentCategory === "all" || category === currentCategory;

    const matchAvailability = !availableOnly || isBookAvailable(book);

    const matchYear = matchesYear(year, yearRange);

    const matchPopular =
      !popularOnly || popularBookIds.has(Number(book.id));

    return (
      matchSearch &&
      matchCategory &&
      matchAvailability &&
      matchYear &&
      matchPopular
    );
  });
}

/*
  Carga el catálogo desde el backend.

  Usa apiFetch, que viene desde auth.js.

  Esto nos permite testearlo con Jest mock:
  - no llamamos al backend real
  - simulamos las respuestas
  - validamos cómo se comporta la lógica
*/
export async function loadCatalogFromApi() {
  const booksResponse = await apiFetch("/libros");

  if (!booksResponse.ok) {
    throw new Error("No se pudo cargar el catálogo.");
  }

  const books = await booksResponse.json();

  let popularBooks = [];

  try {
    const popularResponse = await apiFetch("/catalogo/mas-solicitados");

    if (popularResponse.ok) {
      popularBooks = await popularResponse.json();
    }
  } catch {
    popularBooks = [];
  }

  const popularBooksOrder = getPopularBookIds(
    Array.isArray(popularBooks) ? popularBooks : [],
  );

  const popularBookIds = new Set(popularBooksOrder);

  const enrichedBooks = await Promise.all(
    books.map(async (book) => {
      try {
        const copiesResponse = await apiFetch(`/ejemplares/libro/${book.id}`);

        if (!copiesResponse.ok) {
          return enrichBookWithCopies(book, []);
        }

        const copies = await copiesResponse.json();

        return enrichBookWithCopies(book, copies);
      } catch {
        return enrichBookWithCopies(book, []);
      }
    }),
  );

  return {
    books: enrichedBooks,
    popularBookIds,
    popularBooksOrder,
  };
}