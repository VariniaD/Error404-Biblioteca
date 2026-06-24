import { jest, describe, test, expect, beforeEach } from "@jest/globals";

/*
  Como el proyecto usa "type": "module",
  usamos jest.unstable_mockModule para mockear módulos ES.

  catalog.js importa apiFetch desde auth.js.

  En el test NO queremos llamar al backend real.
  Queremos simular respuestas controladas.

  Por eso mockeamos apiFetch.
*/
const apiFetchMock = jest.fn();

jest.unstable_mockModule("../../src/lib/auth.js", () => ({
  apiFetch: apiFetchMock,
}));

/*
  Importamos catalog.js después de crear el mock.

  Si importamos catalog.js antes del mock,
  usaría el apiFetch real y no el simulado.
*/
const {
  BACKEND_BASE,
  DEFAULT_BOOK_COVER,
  getBookImageUrl,
  matchesYear,
  getBookCategoryName,
  isBookAvailable,
  enrichBookWithCopies,
  buildCategoryCounts,
  sortPopularBooks,
  sortLatestBooks,
  getPopularBookIds,
  filterCatalogBooks,
  loadCatalogFromApi,
} = await import("../../src/lib/catalog.js");

/*
  Helper para simular una respuesta HTTP.

  apiFetch normalmente devuelve un objeto Response.
  En los tests creamos una versión falsa con:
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
  Datos base para las pruebas.

  Creamos libros parecidos a los reales:
  - titulo
  - autor
  - isbn
  - categoria
  - anio
  - status calculado
*/
function buildBooks() {
  return [
    {
      id: 1,
      titulo: "Fundamentos de HTML, CSS y JavaScript",
      autor: "Laura Méndez Rojas",
      isbn: "9789910000001",
      anio: 2024,
      categoria: { nombre: "Frontend" },
      createdAt: "2026-05-10T10:00:00.000Z",
      _status: "Disponible",
      _disponibles: 3,
    },
    {
      id: 2,
      titulo: "Backend con Node.js y Express",
      autor: "Rodrigo Quiroga Arce",
      isbn: "9789910000004",
      anio: 2023,
      categoria: { nombre: "Backend" },
      createdAt: "2026-05-09T10:00:00.000Z",
      _status: "Prestado",
      _disponibles: 0,
    },
    {
      id: 3,
      titulo: "MySQL y Sequelize para Proyectos Reales",
      autor: "Fernanda Molina Paz",
      isbn: "9789910000006",
      anio: 2025,
      categoria: { nombre: "Base de Datos" },
      createdAt: "2026-05-11T10:00:00.000Z",
      _status: "Disponible",
      _disponibles: 2,
    },
    {
      id: 4,
      titulo: "Arquitectura Full Stack con JavaScript",
      autor: "Luis Fernando Ríos Camacho",
      isbn: "9789910000007",
      anio: 2018,
      categoria: { nombre: "Desarrollo Full Stack" },
      createdAt: "2026-05-08T10:00:00.000Z",
      _status: "Disponible",
      _disponibles: 1,
    },
  ];
}

/*
  beforeEach limpia el mock antes de cada test.

  Así cada prueba empieza limpia y no arrastra llamadas anteriores.
*/
beforeEach(() => {
  jest.clearAllMocks();
});

describe("catalog.js - getBookImageUrl()", () => {
  test("debe devolver la misma URL cuando la imagen es externa https", () => {
    const url = "https://images.unsplash.com/photo-123";

    expect(getBookImageUrl(url)).toBe(url);
  });

  test("debe devolver la misma URL cuando la imagen es externa http", () => {
    const url = "http://example.com/libro.jpg";

    expect(getBookImageUrl(url)).toBe(url);
  });

  test("debe aceptar imágenes en formato data", () => {
    const dataImage = "data:image/png;base64,abc123";

    expect(getBookImageUrl(dataImage)).toBe(dataImage);
  });

  test("debe construir URL correcta cuando la imagen empieza con /uploads", () => {
    const result = getBookImageUrl("/uploads/libro.jpg");

    expect(result).toBe(`${BACKEND_BASE}/uploads/libro.jpg`);
  });

  test("debe construir URL correcta cuando solo llega el nombre del archivo", () => {
    const result = getBookImageUrl("libro.jpg");

    expect(result).toBe(`${BACKEND_BASE}/uploads/libro.jpg`);
  });

  test("debe devolver imagen por defecto si no hay imagen", () => {
    expect(getBookImageUrl(null)).toBe(DEFAULT_BOOK_COVER);
    expect(getBookImageUrl(undefined)).toBe(DEFAULT_BOOK_COVER);
    expect(getBookImageUrl("")).toBe(DEFAULT_BOOK_COVER);
  });
});

describe("catalog.js - matchesYear()", () => {
  test.each([
    [2025, "recent", true],
    [2024, "recent", true],
    [2023, "recent", false],
    [2020, "2020-2023", true],
    [2023, "2020-2023", true],
    [2024, "2020-2023", false],
    [2010, "2010-2019", true],
    [2019, "2010-2019", true],
    [2020, "2010-2019", false],
    [2009, "older", true],
    [2010, "older", false],
    [2026, "all", true],
  ])("año %s con rango %s debe devolver %s", (year, range, expected) => {
    expect(matchesYear(year, range)).toBe(expected);
  });
});

describe("catalog.js - getBookCategoryName()", () => {
  test("debe devolver el nombre de la categoría si existe", () => {
    const book = {
      categoria: {
        nombre: "Frontend",
      },
    };

    expect(getBookCategoryName(book)).toBe("Frontend");
  });

  test("debe devolver Sin categoría si el libro no tiene categoría", () => {
    expect(getBookCategoryName({})).toBe("Sin categoría");
  });
});

describe("catalog.js - isBookAvailable()", () => {
  test("debe devolver true si el libro tiene estado Disponible", () => {
    expect(isBookAvailable({ _status: "Disponible" })).toBe(true);
  });

  test("debe devolver false si el libro no está disponible", () => {
    expect(isBookAvailable({ _status: "Prestado" })).toBe(false);
    expect(isBookAvailable({ _status: "Sin ejemplares" })).toBe(false);
  });
});

describe("catalog.js - enrichBookWithCopies()", () => {
  test("debe calcular ejemplares disponibles y estado Disponible", () => {
    const book = {
      id: 1,
      titulo: "Libro de prueba",
    };

    const copies = [
      { id: 1, estado: "disponible" },
      { id: 2, estado: "prestado" },
      { id: 3, estado: "disponible" },
    ];

    const result = enrichBookWithCopies(book, copies);

    expect(result._ejemplares).toEqual(copies);
    expect(result._disponibles).toBe(2);
    expect(result._status).toBe("Disponible");
  });

  test("debe marcar como Prestado si tiene ejemplares pero ninguno disponible", () => {
    const result = enrichBookWithCopies(
      { id: 1, titulo: "Libro prestado" },
      [
        { id: 1, estado: "prestado" },
        { id: 2, estado: "reservado" },
      ],
    );

    expect(result._disponibles).toBe(0);
    expect(result._status).toBe("Prestado");
  });

  test("debe marcar como Sin ejemplares si no hay ejemplares", () => {
    const result = enrichBookWithCopies(
      { id: 1, titulo: "Libro sin ejemplares" },
      [],
    );

    expect(result._ejemplares).toEqual([]);
    expect(result._disponibles).toBe(0);
    expect(result._status).toBe("Sin ejemplares");
  });
});

describe("catalog.js - buildCategoryCounts()", () => {
  test("debe contar cuántos libros hay por categoría", () => {
    const books = buildBooks();

    const result = buildCategoryCounts(books);

    expect(result).toEqual({
      Frontend: 1,
      Backend: 1,
      "Base de Datos": 1,
      "Desarrollo Full Stack": 1,
    });
  });

  test("debe contar Sin categoría cuando el libro no tiene categoría", () => {
    const result = buildCategoryCounts([
      { id: 1, titulo: "Libro sin categoría" },
    ]);

    expect(result).toEqual({
      "Sin categoría": 1,
    });
  });
});

describe("catalog.js - sortPopularBooks()", () => {
  test("debe ordenar libros según el orden de popularBooksOrder", () => {
    const books = buildBooks();

    const result = sortPopularBooks(books, [3, 1, 4]);

    expect(result.map((book) => book.id)).toEqual([3, 1, 4, 2]);
  });

  test("debe mandar al final los libros que no están en popularBooksOrder", () => {
    const books = buildBooks();

    const result = sortPopularBooks(books, [2]);

    expect(result.map((book) => book.id)).toEqual([2, 1, 3, 4]);
  });
});

describe("catalog.js - sortLatestBooks()", () => {
  test("debe ordenar libros por createdAt descendente y limitar resultados", () => {
    const books = buildBooks();

    const result = sortLatestBooks(books, 2);

    /*
      El libro 3 tiene fecha más reciente.
      Luego viene el libro 1.
    */
    expect(result.map((book) => book.id)).toEqual([3, 1]);
  });
});

describe("catalog.js - getPopularBookIds()", () => {
  test("debe extraer IDs aunque el backend use diferentes nombres de campo", () => {
    const popularBooks = [
      { id: 1 },
      { libro_id: 2 },
      { book_id: 3 },
      { id: null },
    ];

    expect(getPopularBookIds(popularBooks)).toEqual([1, 2, 3]);
  });
});

describe("catalog.js - filterCatalogBooks()", () => {
  test("debe buscar libros por título", () => {
    const result = filterCatalogBooks(buildBooks(), {
      search: "html",
    });

    expect(result.map((book) => book.id)).toEqual([1]);
  });

  test("debe buscar libros por autor", () => {
    const result = filterCatalogBooks(buildBooks(), {
      search: "rodrigo",
    });

    expect(result.map((book) => book.id)).toEqual([2]);
  });

  test("debe buscar libros por ISBN", () => {
    const result = filterCatalogBooks(buildBooks(), {
      search: "9789910000006",
    });

    expect(result.map((book) => book.id)).toEqual([3]);
  });

  test("debe filtrar libros por categoría", () => {
    const result = filterCatalogBooks(buildBooks(), {
      currentCategory: "Frontend",
    });

    expect(result.map((book) => book.id)).toEqual([1]);
  });

  test("debe filtrar solo libros disponibles", () => {
    const result = filterCatalogBooks(buildBooks(), {
      availableOnly: true,
    });

    expect(result.map((book) => book.id)).toEqual([1, 3, 4]);
  });

  test("debe filtrar libros por año", () => {
    const result = filterCatalogBooks(buildBooks(), {
      yearRange: "recent",
    });

    expect(result.map((book) => book.id)).toEqual([1, 3]);
  });

  test("debe filtrar solo libros populares", () => {
    const result = filterCatalogBooks(buildBooks(), {
      popularOnly: true,
      popularBookIds: new Set([2, 3]),
    });

    expect(result.map((book) => book.id)).toEqual([2, 3]);
  });

  test("debe combinar búsqueda, categoría, disponibilidad y año", () => {
    const result = filterCatalogBooks(buildBooks(), {
      search: "mysql",
      currentCategory: "Base de Datos",
      availableOnly: true,
      yearRange: "recent",
    });

    expect(result.map((book) => book.id)).toEqual([3]);
  });
});

describe("catalog.js - loadCatalogFromApi()", () => {
  test("debe cargar libros, ejemplares y libros populares desde apiFetch", async () => {
    /*
      Simulamos respuestas del backend según la ruta que recibe apiFetch.

      Esto evita conectarse al backend real.
      Es el punto clave del uso de Jest mock en este módulo.
    */
    apiFetchMock.mockImplementation((url) => {
      if (url === "/libros") {
        return Promise.resolve(
          createMockResponse([
            {
              id: 1,
              titulo: "Fundamentos de HTML, CSS y JavaScript",
              categoria: { nombre: "Frontend" },
            },
            {
              id: 2,
              titulo: "Backend con Node.js y Express",
              categoria: { nombre: "Backend" },
            },
          ]),
        );
      }

      if (url === "/catalogo/mas-solicitados") {
        return Promise.resolve(
          createMockResponse([
            {
              id: 2,
            },
          ]),
        );
      }

      if (url === "/ejemplares/libro/1") {
        return Promise.resolve(
          createMockResponse([
            { id: 1, estado: "disponible" },
            { id: 2, estado: "prestado" },
          ]),
        );
      }

      if (url === "/ejemplares/libro/2") {
        return Promise.resolve(
          createMockResponse([
            { id: 3, estado: "prestado" },
          ]),
        );
      }

      return Promise.resolve(createMockResponse([]));
    });

    const result = await loadCatalogFromApi();

    expect(apiFetchMock).toHaveBeenCalledWith("/libros");
    expect(apiFetchMock).toHaveBeenCalledWith("/catalogo/mas-solicitados");
    expect(apiFetchMock).toHaveBeenCalledWith("/ejemplares/libro/1");
    expect(apiFetchMock).toHaveBeenCalledWith("/ejemplares/libro/2");

    expect(result.popularBooksOrder).toEqual([2]);
    expect([...result.popularBookIds]).toEqual([2]);

    expect(result.books).toEqual([
      {
        id: 1,
        titulo: "Fundamentos de HTML, CSS y JavaScript",
        categoria: { nombre: "Frontend" },
        _ejemplares: [
          { id: 1, estado: "disponible" },
          { id: 2, estado: "prestado" },
        ],
        _disponibles: 1,
        _status: "Disponible",
      },
      {
        id: 2,
        titulo: "Backend con Node.js y Express",
        categoria: { nombre: "Backend" },
        _ejemplares: [
          { id: 3, estado: "prestado" },
        ],
        _disponibles: 0,
        _status: "Prestado",
      },
    ]);
  });

  test("debe lanzar error si no se puede cargar /libros", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse(
        {
          error: "Error del servidor",
        },
        false,
        500,
      ),
    );

    await expect(loadCatalogFromApi()).rejects.toThrow(
      "No se pudo cargar el catálogo.",
    );
  });

  test("debe continuar aunque falle el endpoint de populares", async () => {
    apiFetchMock.mockImplementation((url) => {
      if (url === "/libros") {
        return Promise.resolve(
          createMockResponse([
            {
              id: 1,
              titulo: "Libro de prueba",
            },
          ]),
        );
      }

      if (url === "/catalogo/mas-solicitados") {
        return Promise.reject(new Error("Endpoint caído"));
      }

      if (url === "/ejemplares/libro/1") {
        return Promise.resolve(createMockResponse([]));
      }

      return Promise.resolve(createMockResponse([]));
    });

    const result = await loadCatalogFromApi();

    expect(result.popularBooksOrder).toEqual([]);
    expect([...result.popularBookIds]).toEqual([]);
    expect(result.books[0]._status).toBe("Sin ejemplares");
  });

  test("debe continuar aunque falle la carga de ejemplares de un libro", async () => {
    apiFetchMock.mockImplementation((url) => {
      if (url === "/libros") {
        return Promise.resolve(
          createMockResponse([
            {
              id: 1,
              titulo: "Libro con error en ejemplares",
            },
          ]),
        );
      }

      if (url === "/catalogo/mas-solicitados") {
        return Promise.resolve(createMockResponse([]));
      }

      if (url === "/ejemplares/libro/1") {
        return Promise.reject(new Error("Error cargando ejemplares"));
      }

      return Promise.resolve(createMockResponse([]));
    });

    const result = await loadCatalogFromApi();

    expect(result.books[0]._ejemplares).toEqual([]);
    expect(result.books[0]._disponibles).toBe(0);
    expect(result.books[0]._status).toBe("Sin ejemplares");
  });
});