import { jest, describe, test, expect, beforeEach } from "@jest/globals";

/*
  Como el frontend usa "type": "module",
  usamos jest.unstable_mockModule para mockear módulos ES.

  bookDetail.js importa desde auth.js:
  - apiFetch
  - getSession

  No queremos llamar al backend real ni leer una sesión real.
  Por eso creamos mocks controlados.
*/
const apiFetchMock = jest.fn();
const getSessionMock = jest.fn();

jest.unstable_mockModule("../../src/lib/auth.js", () => ({
  apiFetch: apiFetchMock,
  getSession: getSessionMock,
}));

/*
  Importamos bookDetail.js después de declarar el mock.

  Este orden es clave:
  Si importamos bookDetail.js antes del mock, usaría auth.js real.
*/
const {
  BOOK_DETAIL_MESSAGES,
  normalizeBookId,
  getAvailableCopies,
  countAvailableCopies,
  isBookAvailable,
  getBookCategoryName,
  buildBookDetailPath,
  buildLoginRedirectUrl,
  canRequestCopy,
  getEarliestEstimatedReturn,
  buildBookDetailViewModel,
  loadBookDetailFromApi,
  requestBookCopy,
} = await import("../../src/lib/bookDetail.js");

/*
  Helper para simular una respuesta HTTP.

  apiFetch normalmente devuelve un objeto Response.
  En test creamos una respuesta falsa con:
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
  Libro de prueba parecido al que devuelve tu backend.
*/
function buildBook(overrides = {}) {
  return {
    id: 1,
    titulo: "Astro Framework para Interfaces Modernas",
    autor: "Diego Salazar Medina",
    editorial: "Web Academy Press",
    isbn: "9789910000002",
    anio: 2025,
    categoria: {
      nombre: "Frontend",
    },
    descripcion: "Guía práctica para crear sitios rápidos utilizando Astro.",
    imagen_url: "https://placehold.co/600x800/e8e8ea/000666?text=Astro",
    ...overrides,
  };
}

/*
  Ejemplares de prueba.
*/
function buildCopies() {
  return [
    {
      id: 10,
      codigo: "FE-ASTRO-001",
      estado: "disponible",
      notas: "Ejemplar físico disponible",
    },
    {
      id: 11,
      codigo: "FE-ASTRO-002",
      estado: "prestado",
      notas: "Ejemplar actualmente prestado",
      fecha_devolucion_estimada: "2026-05-20T00:00:00.000Z",
    },
  ];
}

/*
  Sesión de estudiante.
*/
function buildStudentSession() {
  return {
    id: 7,
    name: "Ana García",
    role: "estudiante",
    token: "token-estudiante",
    dashboard: "/estudiante/dashboard",
  };
}

/*
  beforeEach limpia los mocks antes de cada prueba.

  Así cada test empieza limpio.
*/
beforeEach(() => {
  jest.clearAllMocks();
});

describe("bookDetail.js - normalizeBookId()", () => {
  test("debe convertir un id válido a número", () => {
    expect(normalizeBookId("5")).toBe(5);
    expect(normalizeBookId(10)).toBe(10);
  });

  test("debe devolver null si el id es inválido", () => {
    expect(normalizeBookId("")).toBeNull();
    expect(normalizeBookId("abc")).toBeNull();
    expect(normalizeBookId(0)).toBeNull();
    expect(normalizeBookId(-1)).toBeNull();
    expect(normalizeBookId(null)).toBeNull();
  });
});

describe("bookDetail.js - disponibilidad de ejemplares", () => {
  test("getAvailableCopies debe devolver solo ejemplares disponibles", () => {
    const copies = buildCopies();

    const result = getAvailableCopies(copies);

    expect(result).toEqual([
      {
        id: 10,
        codigo: "FE-ASTRO-001",
        estado: "disponible",
        notas: "Ejemplar físico disponible",
      },
    ]);
  });

  test("countAvailableCopies debe contar ejemplares disponibles", () => {
    expect(countAvailableCopies(buildCopies())).toBe(1);
  });

  test("isBookAvailable debe devolver true si hay al menos un ejemplar disponible", () => {
    expect(isBookAvailable(buildCopies())).toBe(true);
  });

  test("isBookAvailable debe devolver false si no hay ejemplares disponibles", () => {
    const copies = [
      {
        id: 1,
        estado: "prestado",
      },
      {
        id: 2,
        estado: "reservado",
      },
    ];

    expect(isBookAvailable(copies)).toBe(false);
  });
});

describe("bookDetail.js - datos auxiliares", () => {
  test("getBookCategoryName debe devolver la categoría si existe", () => {
    expect(getBookCategoryName(buildBook())).toBe("Frontend");
  });

  test("getBookCategoryName debe devolver Sin categoría si no existe", () => {
    expect(getBookCategoryName({})).toBe("Sin categoría");
  });

  test("buildBookDetailPath debe construir la ruta del detalle", () => {
    expect(buildBookDetailPath(5)).toBe("/catalogo/detalle?id=5");
  });

  test("buildLoginRedirectUrl debe construir login con next al detalle", () => {
    const result = buildLoginRedirectUrl(5);

    expect(result).toBe(
      "/login?intent=loan&next=%2Fcatalogo%2Fdetalle%3Fid%3D5",
    );
  });
});

describe("bookDetail.js - canRequestCopy()", () => {
  test("debe permitir solicitud si el usuario es estudiante y el ejemplar está disponible", () => {
    const session = buildStudentSession();
    const copy = {
      id: 10,
      estado: "disponible",
    };

    expect(canRequestCopy(session, copy)).toBe(true);
  });

  test("debe negar solicitud si no hay sesión", () => {
    const copy = {
      id: 10,
      estado: "disponible",
    };

    expect(canRequestCopy(null, copy)).toBe(false);
  });

  test("debe negar solicitud si el usuario no es estudiante", () => {
    const session = {
      id: 1,
      role: "administrador",
    };

    const copy = {
      id: 10,
      estado: "disponible",
    };

    expect(canRequestCopy(session, copy)).toBe(false);
  });

  test("debe negar solicitud si el ejemplar no está disponible", () => {
    const session = buildStudentSession();
    const copy = {
      id: 10,
      estado: "prestado",
    };

    expect(canRequestCopy(session, copy)).toBe(false);
  });
});

describe("bookDetail.js - getEarliestEstimatedReturn()", () => {
  test("debe devolver la fecha estimada más cercana", () => {
    const copies = [
      {
        id: 1,
        estado: "prestado",
        fecha_devolucion_estimada: "2026-06-10T00:00:00.000Z",
      },
      {
        id: 2,
        estado: "prestado",
        fecha_devolucion_estimada: "2026-05-20T00:00:00.000Z",
      },
    ];

    const result = getEarliestEstimatedReturn(copies);

    expect(result.toISOString()).toBe("2026-05-20T00:00:00.000Z");
  });

  test("debe devolver null si no hay fechas válidas", () => {
    const copies = [
      {
        id: 1,
        estado: "prestado",
      },
    ];

    expect(getEarliestEstimatedReturn(copies)).toBeNull();
  });
});

describe("bookDetail.js - buildBookDetailViewModel()", () => {
  test("debe construir un objeto listo para mostrar en pantalla", () => {
    const book = buildBook();
    const copies = buildCopies();

    const result = buildBookDetailViewModel(book, copies);

    expect(result).toEqual({
      id: 1,
      titulo: "Astro Framework para Interfaces Modernas",
      autor: "Diego Salazar Medina",
      editorial: "Web Academy Press",
      isbn: "9789910000002",
      anio: 2025,
      descripcion: "Guía práctica para crear sitios rápidos utilizando Astro.",
      categoria: "Frontend",
      imagenUrl: "https://placehold.co/600x800/e8e8ea/000666?text=Astro",
      copies,
      totalCopies: 2,
      availableCopies: 1,
      isAvailable: true,
      availabilityText: "1 de 2",
      earliestEstimatedReturn: new Date("2026-05-20T00:00:00.000Z"),
    });
  });

  test("debe usar valores por defecto si faltan datos del libro", () => {
    const result = buildBookDetailViewModel({}, []);

    expect(result.titulo).toBe("Libro sin título");
    expect(result.autor).toBe("Autor no registrado");
    expect(result.editorial).toBe("No registrada");
    expect(result.isbn).toBe("No registrado");
    expect(result.anio).toBe("No registrado");
    expect(result.categoria).toBe("Sin categoría");
    expect(result.totalCopies).toBe(0);
    expect(result.availableCopies).toBe(0);
    expect(result.isAvailable).toBe(false);
  });
});

describe("bookDetail.js - loadBookDetailFromApi()", () => {
  test("debe cargar libro y ejemplares desde el backend mockeado", async () => {
    /*
      Simulamos que apiFetch responde diferente según la ruta.
      Así probamos el flujo sin usar backend real.
    */
    apiFetchMock.mockImplementation((url) => {
      if (url === "/libros/1") {
        return Promise.resolve(createMockResponse(buildBook()));
      }

      if (url === "/ejemplares/libro/1") {
        return Promise.resolve(createMockResponse(buildCopies()));
      }

      return Promise.resolve(createMockResponse({}));
    });

    const result = await loadBookDetailFromApi(1);

    expect(apiFetchMock).toHaveBeenCalledWith("/libros/1");
    expect(apiFetchMock).toHaveBeenCalledWith("/ejemplares/libro/1");

    expect(result.titulo).toBe("Astro Framework para Interfaces Modernas");
    expect(result.totalCopies).toBe(2);
    expect(result.availableCopies).toBe(1);
    expect(result.isAvailable).toBe(true);
  });

  test("debe lanzar error si el id del libro es inválido", async () => {
    await expect(loadBookDetailFromApi(null)).rejects.toThrow(
      BOOK_DETAIL_MESSAGES.missingId,
    );

    /*
      Si el id es inválido, no debe llamar al backend.
    */
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  test("debe lanzar error si el backend no encuentra el libro", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse(
        {
          error: "Libro no encontrado",
        },
        false,
        404,
      ),
    );

    await expect(loadBookDetailFromApi(999)).rejects.toThrow(
      BOOK_DETAIL_MESSAGES.loadError,
    );
  });

  test("debe devolver el libro aunque falle la carga de ejemplares", async () => {
    apiFetchMock.mockImplementation((url) => {
      if (url === "/libros/1") {
        return Promise.resolve(createMockResponse(buildBook()));
      }

      if (url === "/ejemplares/libro/1") {
        return Promise.reject(new Error("Error cargando ejemplares"));
      }

      return Promise.resolve(createMockResponse({}));
    });

    const result = await loadBookDetailFromApi(1);

    expect(result.titulo).toBe("Astro Framework para Interfaces Modernas");
    expect(result.copies).toEqual([]);
    expect(result.totalCopies).toBe(0);
    expect(result.availableCopies).toBe(0);
    expect(result.isAvailable).toBe(false);
  });
});

describe("bookDetail.js - requestBookCopy()", () => {
  test("debe pedir login si no hay sesión", async () => {
    getSessionMock.mockReturnValue(null);

    const result = await requestBookCopy({
      libroId: 1,
      ejemplarId: 10,
    });

    expect(result).toEqual({
      ok: false,
      type: "auth",
      message: BOOK_DETAIL_MESSAGES.requestLogin,
      redirectTo: "/login?intent=loan&next=%2Fcatalogo%2Fdetalle%3Fid%3D1",
    });

    /*
      Si no hay sesión, no debe intentar crear reserva.
    */
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  test("debe rechazar solicitud si el usuario no es estudiante", async () => {
    getSessionMock.mockReturnValue({
      id: 1,
      role: "administrador",
    });

    const result = await requestBookCopy({
      libroId: 1,
      ejemplarId: 10,
    });

    expect(result.ok).toBe(false);
    expect(result.type).toBe("role");
    expect(result.message).toBe(BOOK_DETAIL_MESSAGES.requestRoleDenied);
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  test("debe rechazar solicitud si faltan ids válidos", async () => {
    getSessionMock.mockReturnValue(buildStudentSession());

    const result = await requestBookCopy({
      libroId: "",
      ejemplarId: 10,
    });

    expect(result.ok).toBe(false);
    expect(result.type).toBe("validation");
    expect(result.message).toBe(BOOK_DETAIL_MESSAGES.requestValidation);
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  test("debe llamar a /reservations cuando el estudiante solicita un ejemplar", async () => {
    getSessionMock.mockReturnValue(buildStudentSession());

    apiFetchMock.mockResolvedValue(
      createMockResponse({
        message: "Solicitud enviada correctamente.",
        reservation: {
          id: 50,
        },
      }),
    );

    const result = await requestBookCopy({
      libroId: 1,
      ejemplarId: 10,
    });

    expect(apiFetchMock).toHaveBeenCalledWith("/reservations", {
      method: "POST",
      body: JSON.stringify({
        libro_id: 1,
        ejemplar_id: 10,
        usuario_id: 7,
        solicitar_prestamo: true,
      }),
    });

    expect(result).toEqual({
      ok: true,
      type: "success",
      message: "Solicitud enviada correctamente.",
      reservation: {
        id: 50,
      },
      redirectTo: null,
    });
  });

  test("debe devolver error del backend si la solicitud falla", async () => {
    getSessionMock.mockReturnValue(buildStudentSession());

    apiFetchMock.mockResolvedValue(
      createMockResponse(
        {
          error: "El ejemplar ya no está disponible",
        },
        false,
        409,
      ),
    );

    const result = await requestBookCopy({
      libroId: 1,
      ejemplarId: 10,
    });

    expect(result.ok).toBe(false);
    expect(result.type).toBe("server");
    expect(result.message).toBe("El ejemplar ya no está disponible");
  });

  test("debe manejar error de conexión al solicitar ejemplar", async () => {
    getSessionMock.mockReturnValue(buildStudentSession());

    apiFetchMock.mockRejectedValue(new Error("Backend apagado"));

    const result = await requestBookCopy({
      libroId: 1,
      ejemplarId: 10,
    });

    expect(result.ok).toBe(false);
    expect(result.type).toBe("network");
    expect(result.message).toBe(BOOK_DETAIL_MESSAGES.requestNetworkError);
  });

  test("debe permitir pasar una sesión directamente sin usar getSession", async () => {
    /*
      Este caso es útil porque a veces la pantalla ya tiene la sesión cargada
      y no necesita llamar nuevamente a getSession().
    */
    apiFetchMock.mockResolvedValue(
      createMockResponse({
        message: "Solicitud enviada correctamente.",
      }),
    );

    const result = await requestBookCopy({
      libroId: 1,
      ejemplarId: 10,
      session: buildStudentSession(),
    });

    expect(result.ok).toBe(true);

    /*
      Como pasamos session manualmente, getSession no debería llamarse.
    */
    expect(getSessionMock).not.toHaveBeenCalled();
  });
});