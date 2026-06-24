import { jest, describe, test, expect, beforeEach } from "@jest/globals";

/*
  Usamos Jest mock con módulos ES.

  landing.js importa funciones desde catalog.js:
  - getBookImageUrl
  - sortLatestBooks
  - API_BASE
  - DEFAULT_BOOK_COVER

  Para este unit test, no queremos probar catalog.js otra vez.
  Eso ya está cubierto en catalog.test.js.

  Aquí queremos probar que landing.js use correctamente esas funciones.
*/
const getBookImageUrlMock = jest.fn();
const sortLatestBooksMock = jest.fn();

const MOCK_API_BASE = "http://localhost:3000/api";
const MOCK_DEFAULT_BOOK_COVER =
  "https://placehold.co/600x800/e8e8ea/000666?text=Biblioteca+XYZ";

/*
  Este mock reemplaza catalog.js durante la prueba.

  Así, cuando landing.js importe desde catalog.js,
  recibirá estas funciones simuladas.
*/
jest.unstable_mockModule("../../src/lib/catalog.js", () => ({
  API_BASE: MOCK_API_BASE,
  DEFAULT_BOOK_COVER: MOCK_DEFAULT_BOOK_COVER,
  getBookImageUrl: getBookImageUrlMock,
  sortLatestBooks: sortLatestBooksMock,
}));

/*
  Importamos landing.js después de declarar el mock.

  Este orden es obligatorio:
  si importamos landing.js antes, usaría catalog.js real.
*/
const {
  LANDING_MESSAGES,
  DEFAULT_ACQUISITIONS_LIMIT,
  buildBookDetailHref,
  normalizeLandingBook,
  prepareLatestAcquisitions,
  loadLatestAcquisitionsFromApi,
  hasAcquisitions,
} = await import("../../src/lib/landing.js");

/*
  Helper para crear libros de prueba.

  Simulan los datos que normalmente devuelve el backend.
*/
function buildBooks() {
  return [
    {
      id: 1,
      titulo: "Fundamentos de HTML, CSS y JavaScript",
      autor: "Laura Méndez Rojas",
      anio: 2024,
      imagen_url: "frontend.jpg",
      createdAt: "2026-05-10T10:00:00.000Z",
    },
    {
      id: 2,
      titulo: "Backend con Node.js y Express",
      autor: "Rodrigo Quiroga Arce",
      anio: 2023,
      imagen_url: "backend.jpg",
      createdAt: "2026-05-09T10:00:00.000Z",
    },
    {
      id: 3,
      titulo: "MySQL y Sequelize para Proyectos Reales",
      autor: "Fernanda Molina Paz",
      anio: 2025,
      imagen_url: "database.jpg",
      createdAt: "2026-05-11T10:00:00.000Z",
    },
  ];
}

/*
  Helper para simular una respuesta HTTP.

  fetch normalmente devuelve un objeto Response.
  Para el test fabricamos uno con:
  - ok
  - status
  - json()
*/
function createMockResponse(body, ok = true, status = 200) {
  return {
    ok,
    status,
    json: jest.fn().mockResolvedValue(body),
  };
}

/*
  beforeEach limpia los mocks antes de cada prueba.

  También definimos cómo deben comportarse por defecto.
*/
beforeEach(() => {
  jest.clearAllMocks();

  /*
    Simulamos que getBookImageUrl convierte el valor recibido
    en una URL de imagen controlada.

    Ejemplo:
    frontend.jpg
    → mock-image:frontend.jpg
  */
  getBookImageUrlMock.mockImplementation((value) =>
    value ? `mock-image:${value}` : MOCK_DEFAULT_BOOK_COVER,
  );

  /*
    Simulamos el comportamiento real de sortLatestBooks:
    ordena por createdAt descendente y limita resultados.
  */
  sortLatestBooksMock.mockImplementation((books = [], limit = 4) =>
    [...books]
      .sort((a, b) => {
        const dateA = new Date(a.createdAt || "").getTime();
        const dateB = new Date(b.createdAt || "").getTime();

        return dateB - dateA;
      })
      .slice(0, limit),
  );
});

describe("landing.js - buildBookDetailHref()", () => {
  test("debe construir el enlace hacia el detalle del libro", () => {
    expect(buildBookDetailHref(5)).toBe("/catalogo/detalle?id=5");
  });

  test("debe devolver /catalogo si el id no es válido", () => {
    expect(buildBookDetailHref(null)).toBe("/catalogo");
    expect(buildBookDetailHref("abc")).toBe("/catalogo");
    expect(buildBookDetailHref(0)).toBe("/catalogo");
  });
});

describe("landing.js - normalizeLandingBook()", () => {
  test("debe normalizar un libro para mostrarlo en la portada", () => {
    const book = {
      id: 10,
      titulo: "Astro Framework para Interfaces Modernas",
      autor: "Diego Salazar Medina",
      anio: 2025,
      imagen_url: "astro.jpg",
      createdAt: "2026-05-12T10:00:00.000Z",
    };

    const result = normalizeLandingBook(book);

    expect(result).toEqual({
      id: 10,
      titulo: "Astro Framework para Interfaces Modernas",
      autor: "Diego Salazar Medina",
      anio: 2025,
      imagenUrl: "mock-image:astro.jpg",
      detailHref: "/catalogo/detalle?id=10",
      createdAt: "2026-05-12T10:00:00.000Z",
    });

    /*
      Validamos que landing.js esté usando getBookImageUrl()
      desde catalog.js.
    */
    expect(getBookImageUrlMock).toHaveBeenCalledWith("astro.jpg");
  });

  test("debe usar valores por defecto si faltan datos", () => {
    const result = normalizeLandingBook({});

    expect(result.titulo).toBe("Libro sin título");
    expect(result.autor).toBe("Autor no registrado");
    expect(result.anio).toBe("Año no registrado");
    expect(result.imagenUrl).toBe(MOCK_DEFAULT_BOOK_COVER);
    expect(result.detailHref).toBe("/catalogo");
  });
});

describe("landing.js - prepareLatestAcquisitions()", () => {
  test("debe ordenar libros por fecha y limitar resultados", () => {
    const books = buildBooks();

    const result = prepareLatestAcquisitions(books, 2);

    /*
      Por fecha createdAt:
      libro 3 es el más nuevo,
      luego libro 1.
    */
    expect(result.map((book) => book.id)).toEqual([3, 1]);

    /*
      Validamos que se haya usado sortLatestBooks(),
      que viene desde catalog.js.
    */
    expect(sortLatestBooksMock).toHaveBeenCalledWith(books, 2);
  });

  test("debe usar el límite por defecto de nuevas adquisiciones", () => {
    const books = buildBooks();

    prepareLatestAcquisitions(books);

    expect(sortLatestBooksMock).toHaveBeenCalledWith(
      books,
      DEFAULT_ACQUISITIONS_LIMIT,
    );
  });

  test("debe devolver arreglo vacío si books no es un arreglo", () => {
    expect(prepareLatestAcquisitions(null)).toEqual([]);
    expect(prepareLatestAcquisitions(undefined)).toEqual([]);
    expect(prepareLatestAcquisitions({})).toEqual([]);
  });
});

describe("landing.js - loadLatestAcquisitionsFromApi()", () => {
  test("debe cargar libros desde /libros y prepararlos para la portada", async () => {
    const fetcherMock = jest
      .fn()
      .mockResolvedValue(createMockResponse(buildBooks()));

    const result = await loadLatestAcquisitionsFromApi({
      limit: 2,
      fetcher: fetcherMock,
    });

    /*
      Validamos que se llame al endpoint correcto.
    */
    expect(fetcherMock).toHaveBeenCalledWith(`${MOCK_API_BASE}/libros`);

    expect(result.ok).toBe(true);
    expect(result.message).toBe("");

    /*
      El resultado debe venir ordenado y normalizado.
    */
    expect(result.books.map((book) => book.id)).toEqual([3, 1]);
    expect(result.books[0]).toMatchObject({
      id: 3,
      titulo: "MySQL y Sequelize para Proyectos Reales",
      imagenUrl: "mock-image:database.jpg",
      detailHref: "/catalogo/detalle?id=3",
    });
  });

  test("debe devolver error si el backend responde con error", async () => {
    const fetcherMock = jest.fn().mockResolvedValue(
      createMockResponse(
        {
          error: "Error del servidor",
        },
        false,
        500,
      ),
    );

    const result = await loadLatestAcquisitionsFromApi({
      fetcher: fetcherMock,
    });

    expect(result).toEqual({
      ok: false,
      books: [],
      message: LANDING_MESSAGES.loadError,
    });
  });

  test("debe manejar error de conexión si fetch falla", async () => {
    const fetcherMock = jest
      .fn()
      .mockRejectedValue(new Error("Backend apagado"));

    const result = await loadLatestAcquisitionsFromApi({
      fetcher: fetcherMock,
    });

    expect(result).toEqual({
      ok: false,
      books: [],
      message: LANDING_MESSAGES.networkError,
    });
  });

  test("debe devolver lista vacía si el backend devuelve un arreglo vacío", async () => {
    const fetcherMock = jest.fn().mockResolvedValue(createMockResponse([]));

    const result = await loadLatestAcquisitionsFromApi({
      fetcher: fetcherMock,
    });

    expect(result.ok).toBe(true);
    expect(result.books).toEqual([]);
  });
});

describe("landing.js - hasAcquisitions()", () => {
  test("debe devolver true si existen libros", () => {
    expect(hasAcquisitions([{ id: 1 }])).toBe(true);
  });

  test("debe devolver false si no hay libros", () => {
    expect(hasAcquisitions([])).toBe(false);
    expect(hasAcquisitions(null)).toBe(false);
    expect(hasAcquisitions(undefined)).toBe(false);
  });
});