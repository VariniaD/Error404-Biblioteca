import { jest, describe, test, expect, beforeEach } from "@jest/globals";

/*
  Este test valida la Fase Admin 2.

  adminBooks.js usa:
  - apiFetch para peticiones JSON.
  - fetch directo para FormData cuando se crean o editan libros con imagen.

  Por eso mockeamos apiFetch, getToken y global.fetch.
*/
const apiFetchMock = jest.fn();
const getTokenMock = jest.fn();

jest.unstable_mockModule("../../src/lib/auth.js", () => ({
  apiFetch: apiFetchMock,
  getToken: getTokenMock,
}));

/*
  Importamos después de crear los mocks.
  Este orden es obligatorio con ES Modules y jest.unstable_mockModule.
*/
const {
  ADMIN_COPY_STATES,
  ADMIN_BOOK_MESSAGES,
  toSafeText,
  toSafeId,
  toOptionalInteger,
  normalizeCategory,
  normalizeBookCopy,
  normalizeAdminBook,
  filterAdminBooks,
  validateBookInput,
  buildBookFormData,
  validateCopyState,
  loadAdminBooks,
  createAdminBook,
  updateAdminBook,
  deleteAdminBook,
  loadBookCopies,
  createBookCopy,
  updateBookCopy,
  deleteBookCopy,
  loadBookCategories,
} = await import("../../src/lib/adminBooks.js");

/*
  Simula una respuesta del backend.
*/
function createMockResponse(body, ok = true, status = 200) {
  return {
    ok,
    status,
    json: jest.fn().mockResolvedValue(body),
  };
}

/*
  Libro base para las pruebas.
*/
function buildBook(overrides = {}) {
  return {
    id: 10,
    titulo: "Clean Code",
    autor: "Robert C. Martin",
    editorial: "Prentice Hall",
    isbn: "9780132350884",
    anio: 2008,
    categoria_id: 2,
    descripcion: "Buenas prácticas de programación.",
    imagen_url: "clean-code.jpg",
    ejemplares: 2,
    categoria: {
      id: 2,
      nombre: "Programación",
      descripcion: "Libros de desarrollo de software",
    },
    copias: [
      {
        id: 1,
        libro_id: 10,
        codigo: "9780132350884-1",
        estado: "disponible",
        notas: "Nuevo",
      },
    ],
    ...overrides,
  };
}

/*
  Ejemplar base para las pruebas.
*/
function buildCopy(overrides = {}) {
  return {
    id: 5,
    libro_id: 10,
    codigo: "9780132350884-1",
    estado: "disponible",
    notas: "Buen estado",
    fecha_devolucion_estimada: null,
    ...overrides,
  };
}

beforeEach(() => {
  jest.clearAllMocks();

  getTokenMock.mockReturnValue("token-admin");
  global.fetch = jest.fn();
});

describe("adminBooks.js - constantes", () => {
  test("debe tener los estados permitidos para ejemplares", () => {
    expect(ADMIN_COPY_STATES).toEqual([
      "disponible",
      "prestado",
      "reservado",
      "mantenimiento",
    ]);
  });

  test("debe tener mensajes principales del módulo", () => {
    expect(ADMIN_BOOK_MESSAGES.bookCreated).toBe("Libro creado correctamente.");
    expect(ADMIN_BOOK_MESSAGES.copyCreated).toBe("Ejemplar creado correctamente.");
    expect(ADMIN_BOOK_MESSAGES.networkError).toBe("No se pudo conectar con el servidor.");
  });
});

describe("adminBooks.js - helpers de limpieza y normalización", () => {
  test("toSafeText debe limpiar texto", () => {
    expect(toSafeText("  Hola  ")).toBe("Hola");
    expect(toSafeText(null)).toBe("");
    expect(toSafeText(undefined, "N/A")).toBe("N/A");
    expect(toSafeText(2026)).toBe("2026");
  });

  test("toSafeId debe aceptar solo IDs enteros positivos", () => {
    expect(toSafeId(5)).toBe(5);
    expect(toSafeId("7")).toBe(7);
    expect(toSafeId(0)).toBeNull();
    expect(toSafeId(-1)).toBeNull();
    expect(toSafeId("abc")).toBeNull();
  });

  test("toOptionalInteger debe convertir números opcionales", () => {
    expect(toOptionalInteger("2020")).toBe(2020);
    expect(toOptionalInteger(3.8)).toBe(3);
    expect(toOptionalInteger("")).toBeNull();
    expect(toOptionalInteger("abc")).toBeNull();
  });

  test("normalizeCategory debe normalizar una categoría", () => {
    const result = normalizeCategory({
      id: "3",
      nombre: " Ciencia ",
    });

    expect(result).toEqual({
      id: 3,
      nombre: "Ciencia",
      descripcion: "",
    });
  });

  test("normalizeBookCopy debe normalizar un ejemplar", () => {
    const result = normalizeBookCopy(buildCopy({ estado: "prestado" }));

    expect(result).toMatchObject({
      id: 5,
      libro_id: 10,
      codigo: "9780132350884-1",
      estado: "prestado",
      notas: "Buen estado",
    });
  });

  test("normalizeBookCopy debe corregir estado inválido a disponible", () => {
    const result = normalizeBookCopy(buildCopy({ estado: "perdido" }));

    expect(result.estado).toBe("disponible");
  });

  test("normalizeAdminBook debe normalizar libro, categoría y copias", () => {
    const result = normalizeAdminBook(buildBook());

    expect(result).toMatchObject({
      id: 10,
      titulo: "Clean Code",
      autor: "Robert C. Martin",
      categoria_id: 2,
      ejemplares: 2,
    });

    expect(result.categoria.nombre).toBe("Programación");
    expect(result.copias).toHaveLength(1);
    expect(result.copias[0].estado).toBe("disponible");
  });
});

describe("adminBooks.js - filtro de libros", () => {
  test("filterAdminBooks debe filtrar por título", () => {
    const books = [
      buildBook({ id: 1, titulo: "Clean Code" }),
      buildBook({ id: 2, titulo: "Base de Datos", autor: "Carlos" }),
    ];

    const result = filterAdminBooks(books, "clean");

    expect(result).toHaveLength(1);
    expect(result[0].titulo).toBe("Clean Code");
  });

  test("filterAdminBooks debe filtrar por categoría", () => {
    const books = [
      buildBook({
        id: 1,
        titulo: "Clean Code",
        categoria: { id: 1, nombre: "Programación" },
      }),
      buildBook({
        id: 2,
        titulo: "Historia Universal",
        categoria: { id: 2, nombre: "Humanidades" },
      }),
    ];

    const result = filterAdminBooks(books, "humanidades");

    expect(result).toHaveLength(1);
    expect(result[0].titulo).toBe("Historia Universal");
  });

  test("filterAdminBooks debe devolver todos si no hay búsqueda", () => {
    const books = [buildBook({ id: 1 }), buildBook({ id: 2 })];

    expect(filterAdminBooks(books, "")).toHaveLength(2);
  });
});

describe("adminBooks.js - validación de libros", () => {
  test("validateBookInput debe aceptar datos válidos para crear libro", () => {
    const result = validateBookInput(
      {
        titulo: "Clean Code",
        autor: "Robert C. Martin",
        anio: "2008",
        categoria_id: "2",
        ejemplares: "3",
      },
      { currentYear: 2026 },
    );

    expect(result.ok).toBe(true);
    expect(result.data).toMatchObject({
      titulo: "Clean Code",
      autor: "Robert C. Martin",
      anio: 2008,
      categoria_id: 2,
      ejemplares: 3,
    });
  });

  test("validateBookInput debe exigir título y autor", () => {
    const result = validateBookInput({
      titulo: "",
      autor: "",
    });

    expect(result.ok).toBe(false);
    expect(result.errors.titulo).toBe("El título es obligatorio.");
    expect(result.errors.autor).toBe("El autor es obligatorio.");
  });

  test("validateBookInput debe validar año fuera de rango", () => {
    const result = validateBookInput(
      {
        titulo: "Libro",
        autor: "Autor",
        anio: 999,
      },
      { currentYear: 2026 },
    );

    expect(result.ok).toBe(false);
    expect(result.errors.anio).toBe("El año debe estar entre 1000 y 2027.");
  });

  test("validateBookInput debe validar ejemplares iniciales al crear", () => {
    const result = validateBookInput({
      titulo: "Libro",
      autor: "Autor",
      ejemplares: 0,
    });

    expect(result.ok).toBe(false);
    expect(result.errors.ejemplares).toBe("Debe existir al menos 1 ejemplar inicial.");
  });

  test("validateBookInput no debe exigir ejemplares al editar", () => {
    const result = validateBookInput(
      {
        titulo: "Libro",
        autor: "Autor",
      },
      { isEdit: true },
    );

    expect(result.ok).toBe(true);
  });

  test("buildBookFormData debe construir FormData válido", () => {
    const result = buildBookFormData({
      titulo: "Clean Code",
      autor: "Robert C. Martin",
      anio: "2008",
      categoria_id: "2",
      ejemplares: "1",
    });

    expect(result.ok).toBe(true);
    expect(result.formData.get("titulo")).toBe("Clean Code");
    expect(result.formData.get("autor")).toBe("Robert C. Martin");
    expect(result.formData.get("anio")).toBe("2008");
    expect(result.formData.get("categoria_id")).toBe("2");
    expect(result.formData.get("ejemplares")).toBe("1");
  });
});

describe("adminBooks.js - validación de ejemplares", () => {
  test("validateCopyState debe aceptar estados permitidos", () => {
    expect(validateCopyState("disponible").ok).toBe(true);
    expect(validateCopyState("prestado").ok).toBe(true);
  });

  test("validateCopyState debe rechazar estados inválidos", () => {
    const result = validateCopyState("perdido");

    expect(result.ok).toBe(false);
    expect(result.message).toContain("Estado inválido");
  });
});

describe("adminBooks.js - loadAdminBooks()", () => {
  test("debe cargar libros desde /libros", async () => {
    apiFetchMock.mockResolvedValue(createMockResponse([buildBook()]));

    const result = await loadAdminBooks();

    expect(apiFetchMock).toHaveBeenCalledWith("/libros");
    expect(result.ok).toBe(true);
    expect(result.books).toHaveLength(1);
    expect(result.books[0].titulo).toBe("Clean Code");
  });

  test("debe enviar query cuando existe búsqueda", async () => {
    apiFetchMock.mockResolvedValue(createMockResponse([]));

    await loadAdminBooks({ query: "base datos" });

    expect(apiFetchMock).toHaveBeenCalledWith("/libros?q=base%20datos");
  });

  test("debe manejar error del backend", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse({ error: "No autorizado" }, false, 401),
    );

    const result = await loadAdminBooks();

    expect(result.ok).toBe(false);
    expect(result.message).toBe("No autorizado");
    expect(result.books).toEqual([]);
  });

  test("debe manejar error de conexión", async () => {
    apiFetchMock.mockRejectedValue(new Error("Backend apagado"));

    const result = await loadAdminBooks();

    expect(result.ok).toBe(false);
    expect(result.message).toBe(ADMIN_BOOK_MESSAGES.networkError);
  });
});

describe("adminBooks.js - createAdminBook()", () => {
  test("debe crear libro usando fetch directo con FormData", async () => {
    global.fetch.mockResolvedValue(createMockResponse(buildBook(), true, 201));

    const result = await createAdminBook({
      titulo: "Clean Code",
      autor: "Robert C. Martin",
      anio: "2008",
      ejemplares: "1",
    });

    expect(result.ok).toBe(true);
    expect(result.message).toBe(ADMIN_BOOK_MESSAGES.bookCreated);
    expect(result.book.titulo).toBe("Clean Code");

    expect(global.fetch).toHaveBeenCalledWith(
      "http://localhost:3000/api/libros",
      expect.objectContaining({
        method: "POST",
        headers: { Authorization: "Bearer token-admin" },
        body: expect.any(FormData),
      }),
    );
  });

  test("no debe llamar al backend si el formulario es inválido", async () => {
    const result = await createAdminBook({
      titulo: "",
      autor: "",
    });

    expect(result.ok).toBe(false);
    expect(result.message).toBe(ADMIN_BOOK_MESSAGES.validationError);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test("debe manejar error del backend al crear", async () => {
    global.fetch.mockResolvedValue(
      createMockResponse({ error: "ISBN duplicado" }, false, 400),
    );

    const result = await createAdminBook({
      titulo: "Libro",
      autor: "Autor",
    });

    expect(result.ok).toBe(false);
    expect(result.message).toBe("ISBN duplicado");
  });
});

describe("adminBooks.js - updateAdminBook()", () => {
  test("debe actualizar libro usando PUT y FormData", async () => {
    global.fetch.mockResolvedValue(
      createMockResponse({
        libro: buildBook({ titulo: "Clean Code actualizado" }),
      }),
    );

    const result = await updateAdminBook(10, {
      titulo: "Clean Code actualizado",
      autor: "Robert C. Martin",
    });

    expect(result.ok).toBe(true);
    expect(result.book.titulo).toBe("Clean Code actualizado");

    expect(global.fetch).toHaveBeenCalledWith(
      "http://localhost:3000/api/libros/10",
      expect.objectContaining({
        method: "PUT",
        headers: { Authorization: "Bearer token-admin" },
        body: expect.any(FormData),
      }),
    );
  });

  test("debe rechazar ID inválido", async () => {
    const result = await updateAdminBook("abc", {
      titulo: "Libro",
      autor: "Autor",
    });

    expect(result.ok).toBe(false);
    expect(result.errors.id).toBe("ID de libro inválido.");
    expect(global.fetch).not.toHaveBeenCalled();
  });
});

describe("adminBooks.js - deleteAdminBook()", () => {
  test("debe eliminar libro usando DELETE", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse({ message: "Libro eliminado correctamente" }),
    );

    const result = await deleteAdminBook(10);

    expect(apiFetchMock).toHaveBeenCalledWith("/libros/10", {
      method: "DELETE",
    });

    expect(result.ok).toBe(true);
    expect(result.message).toBe("Libro eliminado correctamente");
  });

  test("debe rechazar ID inválido", async () => {
    const result = await deleteAdminBook(0);

    expect(result.ok).toBe(false);
    expect(apiFetchMock).not.toHaveBeenCalled();
  });
});

describe("adminBooks.js - loadBookCopies()", () => {
  test("debe cargar ejemplares usando la ruta correcta", async () => {
    apiFetchMock.mockResolvedValue(createMockResponse([buildCopy()]));

    const result = await loadBookCopies(10);

    expect(apiFetchMock).toHaveBeenCalledWith("/ejemplares/libro/10");
    expect(result.ok).toBe(true);
    expect(result.copies).toHaveLength(1);
  });
});

describe("adminBooks.js - createBookCopy()", () => {
  test("debe crear ejemplar usando POST /ejemplares/:libro_id", async () => {
    apiFetchMock.mockResolvedValue(createMockResponse(buildCopy(), true, 201));

    const result = await createBookCopy(10, {
      notas: "Nuevo ejemplar",
    });

    expect(apiFetchMock).toHaveBeenCalledWith("/ejemplares/10", {
      method: "POST",
      body: JSON.stringify({
        notas: "Nuevo ejemplar",
      }),
    });

    expect(result.ok).toBe(true);
    expect(result.copy.codigo).toBe("9780132350884-1");
  });

  test("debe rechazar libro_id inválido", async () => {
    const result = await createBookCopy(null, {
      notas: "x",
    });

    expect(result.ok).toBe(false);
    expect(result.errors.libro_id).toBe("ID de libro inválido.");
    expect(apiFetchMock).not.toHaveBeenCalled();
  });
});

describe("adminBooks.js - updateBookCopy()", () => {
  test("debe actualizar estado de ejemplar", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse({
        ejemplar: buildCopy({ estado: "mantenimiento" }),
      }),
    );

    const result = await updateBookCopy(5, {
      estado: "mantenimiento",
      notas: "Reparar etiqueta",
    });

    expect(apiFetchMock).toHaveBeenCalledWith("/ejemplares/5/estado", {
      method: "PUT",
      body: JSON.stringify({
        estado: "mantenimiento",
        notas: "Reparar etiqueta",
      }),
    });

    expect(result.ok).toBe(true);
    expect(result.copy.estado).toBe("mantenimiento");
  });

  test("debe rechazar estado inválido", async () => {
    const result = await updateBookCopy(5, {
      estado: "perdido",
    });

    expect(result.ok).toBe(false);
    expect(result.errors.estado).toContain("Estado inválido");
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  test("debe exigir al menos estado o notas", async () => {
    const result = await updateBookCopy(5, {});

    expect(result.ok).toBe(false);
    expect(result.errors.general).toBe("Debes enviar al menos estado o notas.");
  });
});

describe("adminBooks.js - deleteBookCopy()", () => {
  test("debe eliminar ejemplar usando DELETE", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse({ message: "Ejemplar eliminado correctamente" }),
    );

    const result = await deleteBookCopy(5);

    expect(apiFetchMock).toHaveBeenCalledWith("/ejemplares/5", {
      method: "DELETE",
    });

    expect(result.ok).toBe(true);
    expect(result.message).toBe("Ejemplar eliminado correctamente");
  });
});

describe("adminBooks.js - loadBookCategories()", () => {
  test("debe cargar categorías para el formulario de libros", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse([
        {
          id: 1,
          nombre: "Programación",
          descripcion: "Software",
        },
      ]),
    );

    const result = await loadBookCategories();

    expect(apiFetchMock).toHaveBeenCalledWith("/admin/categories");
    expect(result.ok).toBe(true);
    expect(result.categories).toEqual([
      {
        id: 1,
        nombre: "Programación",
        descripcion: "Software",
      },
    ]);
  });
});