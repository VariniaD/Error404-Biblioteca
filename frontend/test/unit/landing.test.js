import { jest, describe, test, expect, beforeEach } from "@jest/globals";

const getBookImageUrlMock = jest.fn();
const sortLatestBooksMock = jest.fn();

const MOCK_API_BASE = "http://localhost:3000/api";
const MOCK_DEFAULT_BOOK_COVER =
  "https://placehold.co/600x800/e8e8ea/000666?text=Biblioteca+XYZ";


jest.unstable_mockModule("../../src/lib/catalog.js", () => ({
  API_BASE: MOCK_API_BASE,
  DEFAULT_BOOK_COVER: MOCK_DEFAULT_BOOK_COVER,
  getBookImageUrl: getBookImageUrlMock,
  sortLatestBooks: sortLatestBooksMock,
}));

const {
  LANDING_MESSAGES,
  DEFAULT_ACQUISITIONS_LIMIT,
  buildBookDetailHref,
  normalizeLandingBook,
  prepareLatestAcquisitions,
  loadLatestAcquisitionsFromApi,
  hasAcquisitions,
} = await import("../../src/lib/landing.js");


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

function createMockResponse(body, ok = true, status = 200) {
  return {
    ok,
    status,
    json: jest.fn().mockResolvedValue(body),
  };
}

beforeEach(() => {
  jest.clearAllMocks();

  
  getBookImageUrlMock.mockImplementation((value) =>
    value ? `mock-image:${value}` : MOCK_DEFAULT_BOOK_COVER,
  );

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

   
    expect(result.map((book) => book.id)).toEqual([3, 1]);

   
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

    
    expect(fetcherMock).toHaveBeenCalledWith(`${MOCK_API_BASE}/libros`);

    expect(result.ok).toBe(true);
    expect(result.message).toBe("");

   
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