import { jest, describe, test, expect, beforeEach } from "@jest/globals";

/*
  FASE BIBLIOTECARIO 3 - TEST UNITARIO DE CREACIÓN MANUAL DE PRÉSTAMOS

  Este archivo prueba la lógica de librarianCreateLoan.js.

  No probamos HTML.
  No probamos modales reales.
  No llamamos al backend real.

  Aquí validamos:
  - normalización de usuarios,
  - normalización de libros,
  - normalización de ejemplares,
  - filtro de ejemplares disponibles,
  - fechas por defecto,
  - validación del formulario,
  - construcción del payload,
  - carga de usuarios desde /users,
  - carga de libros desde /libros,
  - carga de ejemplares desde /ejemplares/libro/:id,
  - creación de préstamo con POST /loans,
  - manejo de errores del backend,
  - manejo de errores de conexión.
*/

const apiFetchMock = jest.fn();

/*
  Mockeamos auth.js porque librarianCreateLoan.js usa apiFetch.

  Esto evita que el test llame al backend real.
*/
jest.unstable_mockModule("../../src/lib/auth.js", () => ({
  apiFetch: apiFetchMock,
}));

/*
  Importamos después del mock.

  Este orden es obligatorio cuando usamos ES Modules
  con jest.unstable_mockModule.
*/
const {
  LIBRARIAN_CREATE_LOAN_MESSAGES,
  toSafeText,
  toSafeId,
  toDateInputValue,
  addDays,
  getDefaultLoanDates,
  normalizeLoanUser,
  normalizeLoanBook,
  normalizeLoanCopy,
  getAvailableCopies,
  validateLibrarianId,
  validateBookId,
  validateCreateLoanForm,
  buildCreateLoanPayload,
  prepareCreateLoanPayload,
  loadLoanUsers,
  loadLoanBooks,
  loadAvailableBookCopies,
  createManualLoan,
} = await import("../../src/lib/librarianCreateLoan.js");

/*
  Simula una respuesta del backend.

  Ejemplo:
  createMockResponse([{ id: 1 }])
*/
function createMockResponse(body, ok = true, status = 200) {
  return {
    ok,
    status,
    json: jest.fn().mockResolvedValue(body),
  };
}

/*
  Usuario base para el formulario de préstamo.
*/
function buildUser(overrides = {}) {
  return {
    id: 7,
    nombre: "Ana",
    apellido: "Pérez",
    correo: "ana.perez@correo.com",
    matricula: "EST-001",
    rol: "estudiante",
    ...overrides,
  };
}

/*
  Libro base para el formulario de préstamo.
*/
function buildBook(overrides = {}) {
  return {
    id: 10,
    titulo: "Clean Code",
    autor: "Robert C. Martin",
    isbn: "9780132350884",
    ...overrides,
  };
}

/*
  Ejemplar base para el formulario de préstamo.

  Por defecto está disponible.
*/
function buildCopy(overrides = {}) {
  return {
    id: 20,
    libro_id: 10,
    codigo: "CC-001",
    estado: "disponible",
    ...overrides,
  };
}

/*
  Datos base del formulario para crear préstamo.
*/
function buildLoanFormData(overrides = {}) {
  return {
    usuario_id: 7,
    ejemplar_id: 20,
    bibliotecario_id: 2,
    fecha_inicio: "2026-06-08",
    fecha_vencimiento: "2026-06-22",
    observaciones: "Préstamo manual",
    ...overrides,
  };
}

beforeEach(() => {
  /*
    Limpiamos los mocks antes de cada prueba.

    Así evitamos que una prueba contamine a otra.
  */
  jest.clearAllMocks();
});

describe("librarianCreateLoan.js - constantes", () => {
  test("debe tener mensajes principales del módulo", () => {
    expect(LIBRARIAN_CREATE_LOAN_MESSAGES.usersLoaded).toBe(
      "Usuarios cargados correctamente.",
    );

    expect(LIBRARIAN_CREATE_LOAN_MESSAGES.booksLoaded).toBe(
      "Libros cargados correctamente.",
    );

    expect(LIBRARIAN_CREATE_LOAN_MESSAGES.copiesLoaded).toBe(
      "Ejemplares cargados correctamente.",
    );

    expect(LIBRARIAN_CREATE_LOAN_MESSAGES.loanCreated).toBe(
      "Préstamo creado correctamente.",
    );

    expect(LIBRARIAN_CREATE_LOAN_MESSAGES.networkError).toBe(
      "No se pudo conectar con el servidor.",
    );
  });
});

describe("librarianCreateLoan.js - helpers básicos", () => {
  test("toSafeText debe limpiar texto", () => {
    expect(toSafeText("  Ana  ")).toBe("Ana");
    expect(toSafeText(null)).toBe("");
    expect(toSafeText(undefined)).toBe("");
    expect(toSafeText(undefined, "Sin dato")).toBe("Sin dato");
    expect(toSafeText(2026)).toBe("2026");
  });

  test("toSafeId debe aceptar solo enteros positivos", () => {
    expect(toSafeId(1)).toBe(1);
    expect(toSafeId("7")).toBe(7);

    expect(toSafeId(0)).toBeNull();
    expect(toSafeId(-1)).toBeNull();
    expect(toSafeId("abc")).toBeNull();
    expect(toSafeId(1.5)).toBeNull();
  });

  test("toDateInputValue debe devolver formato YYYY-MM-DD", () => {
    const result = toDateInputValue(new Date(2026, 5, 8));

    expect(result).toBe("2026-06-08");
  });

  test("toDateInputValue debe devolver vacío si la fecha es inválida", () => {
    expect(toDateInputValue("fecha-rara")).toBe("");
  });

  test("addDays debe sumar días correctamente", () => {
    const result = addDays(new Date(2026, 5, 8), 14);

    expect(toDateInputValue(result)).toBe("2026-06-22");
  });

  test("addDays debe manejar fecha inválida devolviendo una fecha válida", () => {
    const result = addDays("fecha-rara", 14);

    expect(result instanceof Date).toBe(true);
    expect(Number.isNaN(result.getTime())).toBe(false);
  });

  test("getDefaultLoanDates debe generar fecha inicio y vencimiento", () => {
    const result = getDefaultLoanDates({
      currentDate: new Date(2026, 5, 8),
      loanDays: 14,
    });

    expect(result).toEqual({
      fecha_inicio: "2026-06-08",
      fecha_vencimiento: "2026-06-22",
    });
  });
});

describe("librarianCreateLoan.js - normalización", () => {
  test("normalizeLoanUser debe normalizar usuario completo", () => {
    const result = normalizeLoanUser(buildUser());

    expect(result).toEqual({
      id: 7,
      nombre: "Ana",
      apellido: "Pérez",
      correo: "ana.perez@correo.com",
      matricula: "EST-001",
      rol: "estudiante",
    });
  });

  test("normalizeLoanUser debe manejar usuario incompleto", () => {
    const result = normalizeLoanUser({
      id: "8",
      nombre: null,
    });

    expect(result).toEqual({
      id: 8,
      nombre: "Usuario",
      apellido: "",
      correo: "",
      matricula: "",
      rol: "",
    });
  });

  test("normalizeLoanBook debe normalizar libro completo", () => {
    const result = normalizeLoanBook(buildBook());

    expect(result).toEqual({
      id: 10,
      titulo: "Clean Code",
      autor: "Robert C. Martin",
      isbn: "9780132350884",
    });
  });

  test("normalizeLoanBook debe manejar libro incompleto", () => {
    const result = normalizeLoanBook({
      id: "15",
      titulo: null,
    });

    expect(result).toEqual({
      id: 15,
      titulo: "Libro sin título",
      autor: "Autor no registrado",
      isbn: "",
    });
  });

  test("normalizeLoanCopy debe normalizar ejemplar completo", () => {
    const result = normalizeLoanCopy(buildCopy());

    expect(result).toEqual({
      id: 20,
      libro_id: 10,
      codigo: "CC-001",
      estado: "disponible",
    });
  });

  test("normalizeLoanCopy debe manejar ejemplar incompleto", () => {
    const result = normalizeLoanCopy({
      id: "21",
    });

    expect(result).toEqual({
      id: 21,
      libro_id: null,
      codigo: "",
      estado: "",
    });
  });
});

describe("librarianCreateLoan.js - ejemplares disponibles", () => {
  test("getAvailableCopies debe devolver solo ejemplares disponibles", () => {
    const copies = [
      buildCopy({
        id: 1,
        estado: "disponible",
      }),
      buildCopy({
        id: 2,
        estado: "prestado",
      }),
      buildCopy({
        id: 3,
        estado: "mantenimiento",
      }),
      buildCopy({
        id: 4,
        estado: "disponible",
      }),
    ];

    const result = getAvailableCopies(copies);

    expect(result).toHaveLength(2);
    expect(result.map((copy) => copy.id)).toEqual([1, 4]);
  });

  test("getAvailableCopies debe manejar valores que no sean arreglo", () => {
    const result = getAvailableCopies(null);

    expect(result).toEqual([]);
  });
});

describe("librarianCreateLoan.js - validaciones", () => {
  test("validateLibrarianId debe aceptar ID válido", () => {
    const result = validateLibrarianId("2");

    expect(result).toEqual({
      ok: true,
      librarianId: 2,
      message: "ID válido.",
    });
  });

  test("validateLibrarianId debe rechazar ID inválido", () => {
    const result = validateLibrarianId(null);

    expect(result).toEqual({
      ok: false,
      librarianId: null,
      message: "ID de bibliotecario inválido.",
    });
  });

  test("validateBookId debe aceptar ID válido", () => {
    const result = validateBookId("10");

    expect(result).toEqual({
      ok: true,
      bookId: 10,
      message: "ID válido.",
    });
  });

  test("validateBookId debe rechazar ID inválido", () => {
    const result = validateBookId("abc");

    expect(result).toEqual({
      ok: false,
      bookId: null,
      message: "ID de libro inválido.",
    });
  });

  test("validateCreateLoanForm debe aceptar formulario válido", () => {
    const result = validateCreateLoanForm(buildLoanFormData());

    expect(result).toEqual({
      ok: true,
      errors: {},
    });
  });

  test("validateCreateLoanForm debe rechazar usuario vacío", () => {
    const result = validateCreateLoanForm(
      buildLoanFormData({
        usuario_id: "",
      }),
    );

    expect(result.ok).toBe(false);
    expect(result.errors.usuario_id).toBe("Selecciona un usuario.");
  });

  test("validateCreateLoanForm debe rechazar ejemplar vacío", () => {
    const result = validateCreateLoanForm(
      buildLoanFormData({
        ejemplar_id: null,
      }),
    );

    expect(result.ok).toBe(false);
    expect(result.errors.ejemplar_id).toBe(
      "Selecciona un ejemplar disponible.",
    );
  });

  test("validateCreateLoanForm debe rechazar bibliotecario vacío", () => {
    const result = validateCreateLoanForm(
      buildLoanFormData({
        bibliotecario_id: undefined,
      }),
    );

    expect(result.ok).toBe(false);
    expect(result.errors.bibliotecario_id).toBe(
      "No se identificó al bibliotecario.",
    );
  });

  test("validateCreateLoanForm debe rechazar fechas inválidas", () => {
    const result = validateCreateLoanForm(
      buildLoanFormData({
        fecha_inicio: "fecha-rara",
        fecha_vencimiento: "otra-fecha-rara",
      }),
    );

    expect(result.ok).toBe(false);
    expect(result.errors.fecha_inicio).toBe(
      "La fecha de inicio no es válida.",
    );
    expect(result.errors.fecha_vencimiento).toBe(
      "La fecha de vencimiento no es válida.",
    );
  });
});

describe("librarianCreateLoan.js - payload", () => {
  test("buildCreateLoanPayload debe construir payload con datos del formulario", () => {
    const result = buildCreateLoanPayload(buildLoanFormData());

    expect(result).toEqual({
      usuario_id: 7,
      ejemplar_id: 20,
      bibliotecario_id: 2,
      fecha_inicio: "2026-06-08",
      fecha_vencimiento: "2026-06-22",
      observaciones: "Préstamo manual",
    });
  });

  test("buildCreateLoanPayload debe usar fechas por defecto si no vienen en el formulario", () => {
    const result = buildCreateLoanPayload(
      {
        usuario_id: 7,
        ejemplar_id: 20,
        bibliotecario_id: 2,
      },
      {
        currentDate: new Date(2026, 5, 8),
        loanDays: 14,
      },
    );

    expect(result).toEqual({
      usuario_id: 7,
      ejemplar_id: 20,
      bibliotecario_id: 2,
      fecha_inicio: "2026-06-08",
      fecha_vencimiento: "2026-06-22",
    });
  });

  test("buildCreateLoanPayload no debe enviar observaciones vacías", () => {
    const result = buildCreateLoanPayload(
      buildLoanFormData({
        observaciones: "   ",
      }),
    );

    expect(result.observaciones).toBeUndefined();
  });

  test("prepareCreateLoanPayload debe devolver payload válido", () => {
    const result = prepareCreateLoanPayload(buildLoanFormData());

    expect(result.ok).toBe(true);
    expect(result.message).toBe("Payload válido.");
    expect(result.errors).toEqual({});
    expect(result.payload).toEqual({
      usuario_id: 7,
      ejemplar_id: 20,
      bibliotecario_id: 2,
      fecha_inicio: "2026-06-08",
      fecha_vencimiento: "2026-06-22",
      observaciones: "Préstamo manual",
    });
  });

  test("prepareCreateLoanPayload debe devolver errores si el formulario es inválido", () => {
    const result = prepareCreateLoanPayload({
      usuario_id: "",
      ejemplar_id: "",
      bibliotecario_id: "",
    });

    expect(result.ok).toBe(false);
    expect(result.message).toBe(
      LIBRARIAN_CREATE_LOAN_MESSAGES.validationError,
    );
    expect(result.payload).toBeNull();
    expect(result.errors.usuario_id).toBe("Selecciona un usuario.");
    expect(result.errors.ejemplar_id).toBe(
      "Selecciona un ejemplar disponible.",
    );
    expect(result.errors.bibliotecario_id).toBe(
      "No se identificó al bibliotecario.",
    );
  });
});

describe("librarianCreateLoan.js - loadLoanUsers()", () => {
  test("debe cargar usuarios usando /users", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse([
        buildUser({
          id: 7,
        }),
      ]),
    );

    const result = await loadLoanUsers();

    expect(apiFetchMock).toHaveBeenCalledWith("/users");

    expect(result.ok).toBe(true);
    expect(result.message).toBe(LIBRARIAN_CREATE_LOAN_MESSAGES.usersLoaded);
    expect(result.users).toHaveLength(1);
    expect(result.users[0].nombre).toBe("Ana");
  });

  test("debe manejar error del backend al cargar usuarios", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse(
        {
          error: "No autorizado",
        },
        false,
        401,
      ),
    );

    const result = await loadLoanUsers();

    expect(result.ok).toBe(false);
    expect(result.message).toBe("No autorizado");
    expect(result.users).toEqual([]);
  });

  test("debe manejar respuesta inesperada al cargar usuarios", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse({
        message: "Esto no es un arreglo",
      }),
    );

    const result = await loadLoanUsers();

    expect(result.ok).toBe(true);
    expect(result.users).toEqual([]);
  });

  test("debe manejar error de conexión al cargar usuarios", async () => {
    apiFetchMock.mockRejectedValue(new Error("Servidor apagado"));

    const result = await loadLoanUsers();

    expect(result.ok).toBe(false);
    expect(result.message).toBe(LIBRARIAN_CREATE_LOAN_MESSAGES.networkError);
    expect(result.users).toEqual([]);
  });
});

describe("librarianCreateLoan.js - loadLoanBooks()", () => {
  test("debe cargar libros usando /libros", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse([
        buildBook({
          id: 10,
        }),
      ]),
    );

    const result = await loadLoanBooks();

    expect(apiFetchMock).toHaveBeenCalledWith("/libros");

    expect(result.ok).toBe(true);
    expect(result.message).toBe(LIBRARIAN_CREATE_LOAN_MESSAGES.booksLoaded);
    expect(result.books).toHaveLength(1);
    expect(result.books[0].titulo).toBe("Clean Code");
  });

  test("debe manejar error del backend al cargar libros", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse(
        {
          error: "No autorizado",
        },
        false,
        401,
      ),
    );

    const result = await loadLoanBooks();

    expect(result.ok).toBe(false);
    expect(result.message).toBe("No autorizado");
    expect(result.books).toEqual([]);
  });

  test("debe manejar respuesta inesperada al cargar libros", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse({
        message: "Esto no es un arreglo",
      }),
    );

    const result = await loadLoanBooks();

    expect(result.ok).toBe(true);
    expect(result.books).toEqual([]);
  });

  test("debe manejar error de conexión al cargar libros", async () => {
    apiFetchMock.mockRejectedValue(new Error("Servidor apagado"));

    const result = await loadLoanBooks();

    expect(result.ok).toBe(false);
    expect(result.message).toBe(LIBRARIAN_CREATE_LOAN_MESSAGES.networkError);
    expect(result.books).toEqual([]);
  });
});

describe("librarianCreateLoan.js - loadAvailableBookCopies()", () => {
  test("debe cargar ejemplares disponibles usando /ejemplares/libro/:id", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse([
        buildCopy({
          id: 1,
          estado: "disponible",
        }),
        buildCopy({
          id: 2,
          estado: "prestado",
        }),
        buildCopy({
          id: 3,
          estado: "disponible",
        }),
      ]),
    );

    const result = await loadAvailableBookCopies(10);

    expect(apiFetchMock).toHaveBeenCalledWith("/ejemplares/libro/10");

    expect(result.ok).toBe(true);
    expect(result.message).toBe(LIBRARIAN_CREATE_LOAN_MESSAGES.copiesLoaded);
    expect(result.copies).toHaveLength(2);
    expect(result.copies.map((copy) => copy.id)).toEqual([1, 3]);
  });

  test("no debe llamar al backend si el ID de libro es inválido", async () => {
    const result = await loadAvailableBookCopies("abc");

    expect(result.ok).toBe(false);
    expect(result.message).toBe(
      LIBRARIAN_CREATE_LOAN_MESSAGES.validationError,
    );
    expect(result.errors.bookId).toBe("ID de libro inválido.");
    expect(result.copies).toEqual([]);

    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  test("debe manejar error del backend al cargar ejemplares", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse(
        {
          error: "Libro no encontrado",
        },
        false,
        404,
      ),
    );

    const result = await loadAvailableBookCopies(10);

    expect(result.ok).toBe(false);
    expect(result.message).toBe("Libro no encontrado");
    expect(result.copies).toEqual([]);
  });

  test("debe manejar respuesta inesperada al cargar ejemplares", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse({
        message: "Esto no es un arreglo",
      }),
    );

    const result = await loadAvailableBookCopies(10);

    expect(result.ok).toBe(true);
    expect(result.copies).toEqual([]);
  });

  test("debe manejar error de conexión al cargar ejemplares", async () => {
    apiFetchMock.mockRejectedValue(new Error("Servidor apagado"));

    const result = await loadAvailableBookCopies(10);

    expect(result.ok).toBe(false);
    expect(result.message).toBe(LIBRARIAN_CREATE_LOAN_MESSAGES.networkError);
    expect(result.copies).toEqual([]);
  });
});

describe("librarianCreateLoan.js - createManualLoan()", () => {
  test("debe crear préstamo usando POST /loans", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse({
        prestamo: {
          id: 100,
          usuario_id: 7,
          ejemplar_id: 20,
          bibliotecario_id: 2,
          estado: "activo",
        },
      }),
    );

    const result = await createManualLoan(buildLoanFormData());

    expect(apiFetchMock).toHaveBeenCalledWith("/loans", {
      method: "POST",
      body: JSON.stringify({
        usuario_id: 7,
        ejemplar_id: 20,
        bibliotecario_id: 2,
        fecha_inicio: "2026-06-08",
        fecha_vencimiento: "2026-06-22",
        observaciones: "Préstamo manual",
      }),
    });

    expect(result.ok).toBe(true);
    expect(result.message).toBe(LIBRARIAN_CREATE_LOAN_MESSAGES.loanCreated);
    expect(result.loan.estado).toBe("activo");
  });

  test("no debe llamar al backend si el formulario es inválido", async () => {
    const result = await createManualLoan({
      usuario_id: "",
      ejemplar_id: "",
      bibliotecario_id: "",
    });

    expect(result.ok).toBe(false);
    expect(result.message).toBe(
      LIBRARIAN_CREATE_LOAN_MESSAGES.validationError,
    );
    expect(result.loan).toBeNull();
    expect(result.errors.usuario_id).toBe("Selecciona un usuario.");
    expect(result.errors.ejemplar_id).toBe(
      "Selecciona un ejemplar disponible.",
    );
    expect(result.errors.bibliotecario_id).toBe(
      "No se identificó al bibliotecario.",
    );

    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  test("debe usar fechas por defecto al crear préstamo si no vienen fechas", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse({
        prestamo: {
          id: 101,
          estado: "activo",
        },
      }),
    );

    const result = await createManualLoan(
      {
        usuario_id: 7,
        ejemplar_id: 20,
        bibliotecario_id: 2,
      },
      {
        currentDate: new Date(2026, 5, 8),
        loanDays: 14,
      },
    );

    expect(apiFetchMock).toHaveBeenCalledWith("/loans", {
      method: "POST",
      body: JSON.stringify({
        usuario_id: 7,
        ejemplar_id: 20,
        bibliotecario_id: 2,
        fecha_inicio: "2026-06-08",
        fecha_vencimiento: "2026-06-22",
      }),
    });

    expect(result.ok).toBe(true);
    expect(result.loan.estado).toBe("activo");
  });

  test("debe manejar error del backend al crear préstamo", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse(
        {
          error: "El ejemplar no está disponible",
        },
        false,
        400,
      ),
    );

    const result = await createManualLoan(buildLoanFormData());

    expect(result.ok).toBe(false);
    expect(result.message).toBe("El ejemplar no está disponible");
    expect(result.loan).toBeNull();
  });

  test("debe manejar respuesta sin prestamo envolvente", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse({
        id: 100,
        estado: "activo",
      }),
    );

    const result = await createManualLoan(buildLoanFormData());

    expect(result.ok).toBe(true);
    expect(result.loan).toEqual({
      id: 100,
      estado: "activo",
    });
  });

  test("debe manejar error de conexión al crear préstamo", async () => {
    apiFetchMock.mockRejectedValue(new Error("Servidor apagado"));

    const result = await createManualLoan(buildLoanFormData());

    expect(result.ok).toBe(false);
    expect(result.message).toBe(LIBRARIAN_CREATE_LOAN_MESSAGES.networkError);
    expect(result.loan).toBeNull();
  });
});