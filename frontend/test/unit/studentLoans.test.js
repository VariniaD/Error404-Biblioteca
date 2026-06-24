import { jest, describe, test, expect, beforeEach } from "@jest/globals";

/*
  FASE ESTUDIANTE 2 - TEST UNITARIO DE PRÉSTAMOS

  Este archivo prueba la lógica de studentLoans.js.

  No probamos HTML.
  No probamos botones.
  No llamamos al backend real.

  Aquí validamos:
  - limpieza de datos,
  - normalización de préstamos,
  - separación de préstamos activos,
  - separación de historial,
  - cálculo de vencimientos,
  - carga desde el backend usando mock.
*/

const apiFetchMock = jest.fn();

/*
  Mockeamos auth.js porque studentLoans.js usa apiFetch.

  Esto permite simular respuestas del backend sin levantar el servidor.
*/
jest.unstable_mockModule("../../src/lib/auth.js", () => ({
  apiFetch: apiFetchMock,
}));

/*
  Importamos studentLoans.js después del mock.

  Este orden es obligatorio cuando usamos ES Modules con Jest.
*/
const {
  STUDENT_LOAN_STATES,
  STUDENT_LOAN_MESSAGES,
  toSafeText,
  toSafeId,
  toSafeInteger,
  normalizeLoanBook,
  normalizeLoanCopy,
  normalizeStudentLoan,
  validateUserId,
  isActiveLoan,
  isHistoryLoan,
  getLoanStatusLabel,
  getDaysUntilDue,
  isLoanDueSoon,
  isLoanOverdueByDate,
  getActiveLoans,
  getHistoryLoans,
  buildHomeLoanItems,
  getRenewalsLabel,
  loadStudentLoans,
} = await import("../../src/lib/studentLoans.js");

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
  Libro base asociado al préstamo.
*/
function buildBook(overrides = {}) {
  return {
    id: 10,
    titulo: "Clean Code",
    autor: "Robert C. Martin",
    isbn: "9780132350884",
    imagen_url: "clean-code.jpg",
    ...overrides,
  };
}

/*
  Ejemplar base asociado al préstamo.

  El libro normalmente viene dentro de:
  prestamo.ejemplar.libro
*/
function buildCopy(overrides = {}) {
  return {
    id: 20,
    libro_id: 10,
    codigo: "9780132350884-1",
    estado: "prestado",
    libro: buildBook(),
    ...overrides,
  };
}

/*
  Préstamo base para reutilizar en pruebas.
*/
function buildLoan(overrides = {}) {
  return {
    id: 1,
    usuario_id: 7,
    ejemplar_id: 20,
    bibliotecario_id: 2,
    fecha_inicio: "2026-06-01T00:00:00.000Z",
    fecha_vencimiento: "2026-06-10T00:00:00.000Z",
    fecha_devolucion: null,
    estado: "activo",
    renovaciones: 0,
    observaciones: "Préstamo inicial",
    ejemplar: buildCopy(),
    createdAt: "2026-06-01T00:00:00.000Z",
    updatedAt: "2026-06-01T00:00:00.000Z",
    ...overrides,
  };
}

beforeEach(() => {
  /*
    Limpiamos mocks antes de cada prueba.

    Así evitamos que una prueba contamine a otra.
  */
  jest.clearAllMocks();
});

describe("studentLoans.js - constantes", () => {
  test("debe tener los estados permitidos de préstamo", () => {
    expect(STUDENT_LOAN_STATES).toEqual([
      "activo",
      "renovado",
      "devuelto",
      "vencido",
    ]);
  });

  test("debe tener mensajes principales del módulo", () => {
    expect(STUDENT_LOAN_MESSAGES.loansLoaded).toBe(
      "Préstamos cargados correctamente.",
    );

    expect(STUDENT_LOAN_MESSAGES.validationError).toBe(
      "Revisa los datos del préstamo.",
    );

    expect(STUDENT_LOAN_MESSAGES.networkError).toBe(
      "No se pudo conectar con el servidor.",
    );
  });
});

describe("studentLoans.js - helpers básicos", () => {
  test("toSafeText debe limpiar texto", () => {
    expect(toSafeText("  Préstamo  ")).toBe("Préstamo");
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

  test("toSafeInteger debe convertir números enteros seguros", () => {
    expect(toSafeInteger("2")).toBe(2);
    expect(toSafeInteger(3.8)).toBe(3);
    expect(toSafeInteger("abc")).toBe(0);
    expect(toSafeInteger("abc", 5)).toBe(5);
  });
});

describe("studentLoans.js - normalización", () => {
  test("normalizeLoanBook debe normalizar libro completo", () => {
    const result = normalizeLoanBook(buildBook());

    expect(result).toEqual({
      id: 10,
      titulo: "Clean Code",
      autor: "Robert C. Martin",
      isbn: "9780132350884",
      imagen_url: "clean-code.jpg",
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
      imagen_url: "",
    });
  });

  test("normalizeLoanCopy debe normalizar ejemplar con libro", () => {
    const result = normalizeLoanCopy(buildCopy());

    expect(result).toMatchObject({
      id: 20,
      libro_id: 10,
      codigo: "9780132350884-1",
      estado: "prestado",
    });

    expect(result.libro.titulo).toBe("Clean Code");
  });

  test("normalizeLoanCopy debe manejar ejemplar incompleto", () => {
    const result = normalizeLoanCopy({
      id: "21",
    });

    expect(result.id).toBe(21);
    expect(result.libro_id).toBeNull();
    expect(result.codigo).toBe("");
    expect(result.estado).toBe("");
    expect(result.libro.titulo).toBe("Libro sin título");
  });

  test("normalizeStudentLoan debe normalizar préstamo completo", () => {
    const result = normalizeStudentLoan(buildLoan());

    expect(result).toMatchObject({
      id: 1,
      usuario_id: 7,
      ejemplar_id: 20,
      bibliotecario_id: 2,
      fecha_inicio: "2026-06-01T00:00:00.000Z",
      fecha_vencimiento: "2026-06-10T00:00:00.000Z",
      fecha_devolucion: null,
      estado: "activo",
      renovaciones: 0,
      observaciones: "Préstamo inicial",
    });

    expect(result.ejemplar.codigo).toBe("9780132350884-1");
    expect(result.ejemplar.libro.titulo).toBe("Clean Code");
  });

  test("normalizeStudentLoan debe corregir estado inválido a activo", () => {
    const result = normalizeStudentLoan(
      buildLoan({
        estado: "estado-raro",
      }),
    );

    expect(result.estado).toBe("activo");
  });

  test("normalizeStudentLoan debe manejar préstamo sin ejemplar completo", () => {
    const result = normalizeStudentLoan({
      id: "3",
      usuario_id: "7",
      estado: "renovado",
    });

    expect(result.id).toBe(3);
    expect(result.usuario_id).toBe(7);
    expect(result.estado).toBe("renovado");
    expect(result.ejemplar.id).toBeNull();
    expect(result.ejemplar.libro.titulo).toBe("Libro sin título");
  });
});

describe("studentLoans.js - validaciones", () => {
  test("validateUserId debe aceptar usuario válido", () => {
    const result = validateUserId("7");

    expect(result).toEqual({
      ok: true,
      userId: 7,
      message: "ID válido.",
    });
  });

  test("validateUserId debe rechazar usuario inválido", () => {
    const result = validateUserId("abc");

    expect(result).toEqual({
      ok: false,
      userId: null,
      message: "ID de usuario inválido.",
    });
  });
});

describe("studentLoans.js - reglas de negocio", () => {
  test("isActiveLoan debe devolver true para préstamo activo", () => {
    const result = isActiveLoan(
      buildLoan({
        estado: "activo",
      }),
    );

    expect(result).toBe(true);
  });

  test("isActiveLoan debe devolver true para préstamo renovado", () => {
    const result = isActiveLoan(
      buildLoan({
        estado: "renovado",
      }),
    );

    expect(result).toBe(true);
  });

  test("isActiveLoan debe devolver false para préstamo devuelto", () => {
    const result = isActiveLoan(
      buildLoan({
        estado: "devuelto",
      }),
    );

    expect(result).toBe(false);
  });

  test("isActiveLoan debe devolver false para préstamo vencido", () => {
    const result = isActiveLoan(
      buildLoan({
        estado: "vencido",
      }),
    );

    expect(result).toBe(false);
  });

  test("isHistoryLoan debe devolver true para devuelto", () => {
    const result = isHistoryLoan(
      buildLoan({
        estado: "devuelto",
      }),
    );

    expect(result).toBe(true);
  });

  test("isHistoryLoan debe devolver true para vencido", () => {
    const result = isHistoryLoan(
      buildLoan({
        estado: "vencido",
      }),
    );

    expect(result).toBe(true);
  });

  test("isHistoryLoan debe devolver false para activo", () => {
    const result = isHistoryLoan(
      buildLoan({
        estado: "activo",
      }),
    );

    expect(result).toBe(false);
  });
});

describe("studentLoans.js - etiquetas y renovaciones", () => {
  test("getLoanStatusLabel debe devolver etiqueta legible", () => {
    expect(getLoanStatusLabel("activo")).toBe("Activo");
    expect(getLoanStatusLabel("renovado")).toBe("Renovado");
    expect(getLoanStatusLabel("devuelto")).toBe("Devuelto");
    expect(getLoanStatusLabel("vencido")).toBe("Vencido");
  });

  test("getLoanStatusLabel debe usar Activo por defecto", () => {
    expect(getLoanStatusLabel("otro")).toBe("Activo");
  });

  test("getRenewalsLabel debe devolver formato renovaciones/max", () => {
    const result = getRenewalsLabel(
      buildLoan({
        renovaciones: 1,
      }),
    );

    expect(result).toBe("1/2");
  });

  test("getRenewalsLabel debe respetar máximo personalizado", () => {
    const result = getRenewalsLabel(
      buildLoan({
        renovaciones: 2,
      }),
      3,
    );

    expect(result).toBe("2/3");
  });
});

describe("studentLoans.js - fechas y vencimientos", () => {
  test("getDaysUntilDue debe calcular días hasta vencimiento", () => {
    const result = getDaysUntilDue(
      "2026-06-10T00:00:00.000Z",
      new Date("2026-06-08T12:00:00"),
    );

    expect(result).toBe(2);
  });

  test("getDaysUntilDue debe devolver 0 si vence hoy", () => {
    const result = getDaysUntilDue(
      "2026-06-08T00:00:00.000Z",
      new Date("2026-06-08T12:00:00"),
    );

    expect(result).toBe(0);
  });

  test("getDaysUntilDue debe devolver negativo si ya venció", () => {
    const result = getDaysUntilDue(
      "2026-06-05T00:00:00.000Z",
      new Date("2026-06-08T12:00:00"),
    );

    expect(result).toBe(-3);
  });

  test("getDaysUntilDue debe devolver null con fecha inválida", () => {
    expect(getDaysUntilDue(null)).toBeNull();
    expect(getDaysUntilDue("fecha-rara")).toBeNull();
  });

  test("isLoanDueSoon debe detectar préstamo próximo a vencer", () => {
    const loan = buildLoan({
      estado: "activo",
      fecha_vencimiento: "2026-06-10T00:00:00.000Z",
    });

    const result = isLoanDueSoon(loan, {
      currentDate: new Date("2026-06-08T12:00:00"),
      thresholdDays: 3,
    });

    expect(result).toBe(true);
  });

  test("isLoanDueSoon debe devolver false si vence después del umbral", () => {
    const loan = buildLoan({
      estado: "activo",
      fecha_vencimiento: "2026-06-15T00:00:00.000Z",
    });

    const result = isLoanDueSoon(loan, {
      currentDate: new Date("2026-06-08T12:00:00"),
      thresholdDays: 3,
    });

    expect(result).toBe(false);
  });

  test("isLoanDueSoon debe devolver false si el préstamo ya fue devuelto", () => {
    const loan = buildLoan({
      estado: "devuelto",
      fecha_vencimiento: "2026-06-10T00:00:00.000Z",
    });

    const result = isLoanDueSoon(loan, {
      currentDate: new Date("2026-06-08T12:00:00"),
      thresholdDays: 3,
    });

    expect(result).toBe(false);
  });

  test("isLoanOverdueByDate debe detectar préstamo vencido por fecha", () => {
    const loan = buildLoan({
      estado: "activo",
      fecha_vencimiento: "2026-06-05T00:00:00.000Z",
    });

    const result = isLoanOverdueByDate(
      loan,
      new Date("2026-06-08T12:00:00"),
    );

    expect(result).toBe(true);
  });

  test("isLoanOverdueByDate debe devolver false si aún no venció", () => {
    const loan = buildLoan({
      estado: "activo",
      fecha_vencimiento: "2026-06-10T00:00:00.000Z",
    });

    const result = isLoanOverdueByDate(
      loan,
      new Date("2026-06-08T12:00:00"),
    );

    expect(result).toBe(false);
  });
});

describe("studentLoans.js - filtros de préstamos", () => {
  test("getActiveLoans debe devolver solo activos y renovados", () => {
    const loans = [
      buildLoan({ id: 1, estado: "activo" }),
      buildLoan({ id: 2, estado: "renovado" }),
      buildLoan({ id: 3, estado: "devuelto" }),
      buildLoan({ id: 4, estado: "vencido" }),
    ];

    const result = getActiveLoans(loans);

    expect(result).toHaveLength(2);
    expect(result.map((loan) => loan.id)).toEqual([1, 2]);
  });

  test("getActiveLoans debe manejar valores que no sean arreglo", () => {
    const result = getActiveLoans(null);

    expect(result).toEqual([]);
  });

  test("getHistoryLoans debe devolver solo devueltos y vencidos", () => {
    const loans = [
      buildLoan({ id: 1, estado: "activo" }),
      buildLoan({ id: 2, estado: "renovado" }),
      buildLoan({ id: 3, estado: "devuelto" }),
      buildLoan({ id: 4, estado: "vencido" }),
    ];

    const result = getHistoryLoans(loans);

    expect(result).toHaveLength(2);
    expect(result.map((loan) => loan.id)).toEqual([3, 4]);
  });

  test("getHistoryLoans debe manejar valores que no sean arreglo", () => {
    const result = getHistoryLoans(undefined);

    expect(result).toEqual([]);
  });
});

describe("studentLoans.js - items para inicio", () => {
  test("buildHomeLoanItems debe preparar préstamos para el dashboard", () => {
    const loans = [
      buildLoan({
        id: 1,
        estado: "activo",
        fecha_vencimiento: "2026-06-10T00:00:00.000Z",
        renovaciones: 0,
        ejemplar: buildCopy({
          codigo: "CC-1",
          libro: buildBook({
            titulo: "Clean Code",
            autor: "Robert C. Martin",
          }),
        }),
      }),
    ];

    const result = buildHomeLoanItems(loans, {
      currentDate: new Date("2026-06-08T12:00:00"),
      thresholdDays: 3,
    });

    expect(result).toEqual([
      {
        id: 1,
        title: "Clean Code",
        author: "Robert C. Martin",
        copyCode: "CC-1",
        dueDate: "2026-06-10T00:00:00.000Z",
        status: "activo",
        statusLabel: "Activo",
        renewals: 0,
        maxRenewals: 2,
        dueSoon: true,
      },
    ]);
  });

  test("buildHomeLoanItems debe respetar el límite indicado", () => {
    const loans = [
      buildLoan({ id: 1, estado: "activo" }),
      buildLoan({ id: 2, estado: "renovado" }),
      buildLoan({ id: 3, estado: "activo" }),
    ];

    const result = buildHomeLoanItems(loans, {
      limit: 2,
      currentDate: new Date("2026-06-08T12:00:00"),
    });

    expect(result).toHaveLength(2);
    expect(result.map((loan) => loan.id)).toEqual([1, 2]);
  });

  test("buildHomeLoanItems debe ignorar préstamos devueltos y vencidos", () => {
    const loans = [
      buildLoan({ id: 1, estado: "devuelto" }),
      buildLoan({ id: 2, estado: "vencido" }),
    ];

    const result = buildHomeLoanItems(loans, {
      currentDate: new Date("2026-06-08T12:00:00"),
    });

    expect(result).toEqual([]);
  });
});

describe("studentLoans.js - loadStudentLoans()", () => {
  test("debe cargar préstamos usando /loans/usuario/:id", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse([
        buildLoan({
          id: 1,
          estado: "activo",
        }),
      ]),
    );

    const result = await loadStudentLoans(7);

    expect(apiFetchMock).toHaveBeenCalledWith("/loans/usuario/7");

    expect(result.ok).toBe(true);
    expect(result.message).toBe(STUDENT_LOAN_MESSAGES.loansLoaded);
    expect(result.loans).toHaveLength(1);
    expect(result.loans[0].estado).toBe("activo");
  });

  test("no debe llamar al backend si el ID de usuario es inválido", async () => {
    const result = await loadStudentLoans("abc");

    expect(result.ok).toBe(false);
    expect(result.message).toBe(STUDENT_LOAN_MESSAGES.validationError);
    expect(result.errors.userId).toBe("ID de usuario inválido.");
    expect(result.loans).toEqual([]);

    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  test("debe manejar error del backend al cargar préstamos", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse(
        {
          error: "No autorizado",
        },
        false,
        401,
      ),
    );

    const result = await loadStudentLoans(7);

    expect(result.ok).toBe(false);
    expect(result.message).toBe("No autorizado");
    expect(result.loans).toEqual([]);
  });

  test("debe manejar respuesta inesperada al cargar préstamos", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse({
        message: "Esto no es un arreglo",
      }),
    );

    const result = await loadStudentLoans(7);

    expect(result.ok).toBe(true);
    expect(result.loans).toEqual([]);
  });

  test("debe manejar error de conexión al cargar préstamos", async () => {
    apiFetchMock.mockRejectedValue(new Error("Servidor apagado"));

    const result = await loadStudentLoans(7);

    expect(result.ok).toBe(false);
    expect(result.message).toBe(STUDENT_LOAN_MESSAGES.networkError);
    expect(result.loans).toEqual([]);
  });
});