import { jest, describe, test, expect, beforeEach } from "@jest/globals";

/*
  FASE BIBLIOTECARIO 1 - TEST UNITARIO DE PRÉSTAMOS

  Este archivo prueba la lógica de librarianLoans.js.

  No probamos HTML.
  No probamos botones reales.
  No llamamos al backend real.

  Aquí validamos:
  - normalización de usuario, libro, ejemplar y préstamo,
  - reglas de devolución,
  - reglas de renovación,
  - filtros,
  - resumen de préstamos,
  - carga desde /loans,
  - devolución con PUT /loans/:id,
  - renovación con POST /loans/:id/renew.
*/

const apiFetchMock = jest.fn();

/*
  Mockeamos auth.js porque librarianLoans.js usa apiFetch.

  Esto evita llamar al backend real durante las pruebas.
*/
jest.unstable_mockModule("../../src/lib/auth.js", () => ({
    apiFetch: apiFetchMock,
}));

/*
  Importamos después del mock.

  Este orden es obligatorio con ES Modules y jest.unstable_mockModule.
*/
const {
    LIBRARIAN_LOAN_STATES,
    LIBRARIAN_LOAN_MESSAGES,
    toSafeText,
    toSafeId,
    toSafeInteger,
    getDaysUntilDue,
    normalizeLoanUser,
    normalizeLoanBook,
    normalizeLoanCopy,
    normalizeLibrarianLoan,
    validateLoanId,
    getLoanStatusLabel,
    getLoanStatusTone,
    isActiveLoan,
    isReturnedLoan,
    isOverdueLoan,
    isOverdueByDate,
    isDueSoon,
    canReturnLoan,
    canRenewLoan,
    getRenewalsLabel,
    filterLibrarianLoans,
    buildLibrarianLoanSummary,
    buildLibrarianLoanRows,
    loadLibrarianLoans,
    returnLibrarianLoan,
    renewLibrarianLoan,
} = await import("../../src/lib/librarianLoans.js");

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
  Usuario base asociado al préstamo.
*/
function buildUser(overrides = {}) {
    return {
        id: 7,
        nombre: "Ana",
        apellido: "Pérez",
        correo: "ana.perez@correo.com",
        matricula: "EST-001",
        ...overrides,
    };
}

/*
  Libro base asociado al ejemplar.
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
*/
function buildCopy(overrides = {}) {
    return {
        id: 20,
        libro_id: 10,
        codigo: "CC-001",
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
        usuario: buildUser(),
        ejemplar: buildCopy(),
        createdAt: "2026-06-01T00:00:00.000Z",
        updatedAt: "2026-06-01T00:00:00.000Z",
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

describe("librarianLoans.js - constantes", () => {
    test("debe tener los estados permitidos de préstamo", () => {
        expect(LIBRARIAN_LOAN_STATES).toEqual([
            "activo",
            "renovado",
            "devuelto",
            "vencido",
        ]);
    });

    test("debe tener mensajes principales del módulo", () => {
        expect(LIBRARIAN_LOAN_MESSAGES.loansLoaded).toBe(
            "Préstamos cargados correctamente.",
        );

        expect(LIBRARIAN_LOAN_MESSAGES.loanReturned).toBe(
            "Préstamo devuelto correctamente.",
        );

        expect(LIBRARIAN_LOAN_MESSAGES.loanRenewed).toBe(
            "Préstamo renovado correctamente.",
        );

        expect(LIBRARIAN_LOAN_MESSAGES.networkError).toBe(
            "No se pudo conectar con el servidor.",
        );
    });
});

describe("librarianLoans.js - helpers básicos", () => {
    test("toSafeText debe limpiar texto", () => {
        expect(toSafeText("  Libro  ")).toBe("Libro");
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

describe("librarianLoans.js - fechas", () => {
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
});

describe("librarianLoans.js - normalización", () => {
    test("normalizeLoanUser debe normalizar usuario completo", () => {
        const result = normalizeLoanUser(buildUser());

        expect(result).toEqual({
            id: 7,
            nombre: "Ana",
            apellido: "Pérez",
            correo: "ana.perez@correo.com",
            matricula: "EST-001",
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
        });
    });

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
            codigo: "CC-001",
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

    test("normalizeLibrarianLoan debe normalizar préstamo completo", () => {
        const result = normalizeLibrarianLoan(buildLoan());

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

        expect(result.usuario.nombre).toBe("Ana");
        expect(result.ejemplar.codigo).toBe("CC-001");
        expect(result.ejemplar.libro.titulo).toBe("Clean Code");
    });

    test("normalizeLibrarianLoan debe corregir estado inválido a activo", () => {
        const result = normalizeLibrarianLoan(
            buildLoan({
                estado: "estado-raro",
            }),
        );

        expect(result.estado).toBe("activo");
    });

    test("normalizeLibrarianLoan debe manejar préstamo incompleto", () => {
        const result = normalizeLibrarianLoan({
            id: "3",
            usuario_id: "7",
            estado: "renovado",
        });

        expect(result.id).toBe(3);
        expect(result.usuario_id).toBe(7);
        expect(result.estado).toBe("renovado");
        expect(result.usuario.nombre).toBe("Usuario");
        expect(result.ejemplar.id).toBeNull();
        expect(result.ejemplar.libro.titulo).toBe("Libro sin título");
    });
});

describe("librarianLoans.js - validaciones", () => {
    test("validateLoanId debe aceptar ID válido", () => {
        const result = validateLoanId("12");

        expect(result).toEqual({
            ok: true,
            loanId: 12,
            message: "ID válido.",
        });
    });

    test("validateLoanId debe rechazar ID inválido", () => {
        const result = validateLoanId("abc");

        expect(result).toEqual({
            ok: false,
            loanId: null,
            message: "ID de préstamo inválido.",
        });
    });
});

describe("librarianLoans.js - etiquetas y tonos", () => {
    test("getLoanStatusLabel debe devolver etiquetas legibles", () => {
        expect(getLoanStatusLabel("activo")).toBe("Activo");
        expect(getLoanStatusLabel("renovado")).toBe("Renovado");
        expect(getLoanStatusLabel("devuelto")).toBe("Devuelto");
        expect(getLoanStatusLabel("vencido")).toBe("Vencido");
    });

    test("getLoanStatusLabel debe usar Activo por defecto", () => {
        expect(getLoanStatusLabel("otro")).toBe("Activo");
    });

    test("getLoanStatusTone debe devolver tonos visuales", () => {
        expect(getLoanStatusTone("activo")).toBe("green");
        expect(getLoanStatusTone("renovado")).toBe("blue");
        expect(getLoanStatusTone("devuelto")).toBe("gray");
        expect(getLoanStatusTone("vencido")).toBe("red");
    });

    test("getLoanStatusTone debe usar gray por defecto", () => {
        expect(getLoanStatusTone("otro")).toBe("gray");
    });
});

describe("librarianLoans.js - reglas de negocio", () => {
    test("isActiveLoan debe devolver true para activo", () => {
        expect(isActiveLoan(buildLoan({ estado: "activo" }))).toBe(true);
    });

    test("isActiveLoan debe devolver true para renovado", () => {
        expect(isActiveLoan(buildLoan({ estado: "renovado" }))).toBe(true);
    });

    test("isActiveLoan debe devolver false para devuelto", () => {
        expect(isActiveLoan(buildLoan({ estado: "devuelto" }))).toBe(false);
    });

    test("isReturnedLoan debe detectar préstamo devuelto", () => {
        expect(isReturnedLoan(buildLoan({ estado: "devuelto" }))).toBe(true);
        expect(isReturnedLoan(buildLoan({ estado: "activo" }))).toBe(false);
    });

    test("isOverdueLoan debe detectar préstamo vencido por estado", () => {
        expect(isOverdueLoan(buildLoan({ estado: "vencido" }))).toBe(true);
        expect(isOverdueLoan(buildLoan({ estado: "activo" }))).toBe(false);
    });

    test("isOverdueByDate debe detectar préstamo vencido por fecha", () => {
        const result = isOverdueByDate(
            buildLoan({
                estado: "activo",
                fecha_vencimiento: "2026-06-05T00:00:00.000Z",
            }),
            new Date("2026-06-08T12:00:00"),
        );

        expect(result).toBe(true);
    });

    test("isOverdueByDate debe devolver false si aún no venció", () => {
        const result = isOverdueByDate(
            buildLoan({
                estado: "activo",
                fecha_vencimiento: "2026-06-10T00:00:00.000Z",
            }),
            new Date("2026-06-08T12:00:00"),
        );

        expect(result).toBe(false);
    });

    test("isDueSoon debe detectar préstamo próximo a vencer", () => {
        const result = isDueSoon(
            buildLoan({
                estado: "activo",
                fecha_vencimiento: "2026-06-10T00:00:00.000Z",
            }),
            {
                currentDate: new Date("2026-06-08T12:00:00"),
                thresholdDays: 3,
            },
        );

        expect(result).toBe(true);
    });

    test("isDueSoon debe devolver false si vence fuera del umbral", () => {
        const result = isDueSoon(
            buildLoan({
                estado: "activo",
                fecha_vencimiento: "2026-06-15T00:00:00.000Z",
            }),
            {
                currentDate: new Date("2026-06-08T12:00:00"),
                thresholdDays: 3,
            },
        );

        expect(result).toBe(false);
    });

    test("canReturnLoan debe permitir devolver activo, renovado y vencido", () => {
        expect(canReturnLoan(buildLoan({ estado: "activo" }))).toBe(true);
        expect(canReturnLoan(buildLoan({ estado: "renovado" }))).toBe(true);
        expect(canReturnLoan(buildLoan({ estado: "vencido" }))).toBe(true);
    });

    test("canReturnLoan no debe permitir devolver préstamo ya devuelto", () => {
        expect(canReturnLoan(buildLoan({ estado: "devuelto" }))).toBe(false);
    });

    test("canRenewLoan debe permitir renovar activo con menos de 2 renovaciones", () => {
        expect(
            canRenewLoan(
                buildLoan({
                    estado: "activo",
                    renovaciones: 1,
                }),
            ),
        ).toBe(true);
    });

    test("canRenewLoan debe permitir renovar renovado con menos de 2 renovaciones", () => {
        expect(
            canRenewLoan(
                buildLoan({
                    estado: "renovado",
                    renovaciones: 1,
                }),
            ),
        ).toBe(true);
    });

    test("canRenewLoan no debe permitir renovar si ya llegó al máximo", () => {
        expect(
            canRenewLoan(
                buildLoan({
                    estado: "activo",
                    renovaciones: 2,
                }),
            ),
        ).toBe(false);
    });

    test("canRenewLoan no debe permitir renovar préstamo devuelto o vencido", () => {
        expect(canRenewLoan(buildLoan({ estado: "devuelto" }))).toBe(false);
        expect(canRenewLoan(buildLoan({ estado: "vencido" }))).toBe(false);
    });

    test("getRenewalsLabel debe devolver formato renovaciones/max", () => {
        const result = getRenewalsLabel(
            buildLoan({
                renovaciones: 1,
            }),
        );

        expect(result).toBe("1/2");
    });

    test("getRenewalsLabel debe aceptar máximo personalizado", () => {
        const result = getRenewalsLabel(
            buildLoan({
                renovaciones: 2,
            }),
            3,
        );

        expect(result).toBe("2/3");
    });
});

describe("librarianLoans.js - filtros", () => {
    test("filterLibrarianLoans debe filtrar por nombre de usuario", () => {
        const loans = [
            buildLoan({
                id: 1,
                usuario: buildUser({
                    nombre: "Ana",
                    apellido: "Pérez",
                    correo: "ana.perez@correo.com",
                    matricula: "EST-001",
                }),
            }),
            buildLoan({
                id: 2,
                usuario: buildUser({
                    nombre: "Luis",
                    apellido: "Gómez",
                    correo: "luis.gomez@correo.com",
                    matricula: "EST-002",
                }),
            }),
        ];

        const result = filterLibrarianLoans(loans, {
            query: "ana",
        });

        expect(result).toHaveLength(1);
        expect(result[0].usuario.nombre).toBe("Ana");
    });

    test("filterLibrarianLoans debe filtrar por libro", () => {
        const loans = [
            buildLoan({
                id: 1,
                ejemplar: buildCopy({
                    libro: buildBook({ titulo: "Clean Code" }),
                }),
            }),
            buildLoan({
                id: 2,
                ejemplar: buildCopy({
                    libro: buildBook({ titulo: "Base de Datos" }),
                }),
            }),
        ];

        const result = filterLibrarianLoans(loans, {
            query: "base",
        });

        expect(result).toHaveLength(1);
        expect(result[0].ejemplar.libro.titulo).toBe("Base de Datos");
    });

    test("filterLibrarianLoans debe filtrar por estado", () => {
        const loans = [
            buildLoan({ id: 1, estado: "activo" }),
            buildLoan({ id: 2, estado: "devuelto" }),
        ];

        const result = filterLibrarianLoans(loans, {
            estado: "devuelto",
        });

        expect(result).toHaveLength(1);
        expect(result[0].estado).toBe("devuelto");
    });

    test("filterLibrarianLoans debe combinar búsqueda y estado", () => {
  const loans = [
    buildLoan({
      id: 1,
      estado: "activo",
      usuario: buildUser({
        nombre: "Ana",
        apellido: "Pérez",
        correo: "ana.perez@correo.com",
        matricula: "EST-001",
      }),
    }),
    buildLoan({
      id: 2,
      estado: "devuelto",
      usuario: buildUser({
        nombre: "Ana",
        apellido: "Pérez",
        correo: "ana.perez@correo.com",
        matricula: "EST-001",
      }),
    }),
    buildLoan({
      id: 3,
      estado: "activo",
      usuario: buildUser({
        nombre: "Luis",
        apellido: "Gómez",
        correo: "luis.gomez@correo.com",
        matricula: "EST-002",
      }),
    }),
  ];

  const result = filterLibrarianLoans(loans, {
    query: "ana",
    estado: "activo",
  });

  expect(result).toHaveLength(1);
  expect(result[0].id).toBe(1);
});

    test("filterLibrarianLoans debe manejar valores que no sean arreglo", () => {
        const result = filterLibrarianLoans(null, {
            query: "ana",
        });

        expect(result).toEqual([]);
    });
});

describe("librarianLoans.js - resumen y filas", () => {
    test("buildLibrarianLoanSummary debe construir resumen de estados", () => {
        const loans = [
            buildLoan({ id: 1, estado: "activo" }),
            buildLoan({ id: 2, estado: "renovado" }),
            buildLoan({ id: 3, estado: "vencido" }),
            buildLoan({ id: 4, estado: "devuelto" }),
            buildLoan({ id: 5, estado: "activo" }),
        ];

        const result = buildLibrarianLoanSummary(loans);

        expect(result).toEqual({
            total: 5,
            activos: 2,
            renovados: 1,
            vencidos: 1,
            devueltos: 1,
        });
    });

    test("buildLibrarianLoanSummary debe manejar valores que no sean arreglo", () => {
        const result = buildLibrarianLoanSummary(undefined);

        expect(result).toEqual({
            total: 0,
            activos: 0,
            renovados: 0,
            vencidos: 0,
            devueltos: 0,
        });
    });

    test("buildLibrarianLoanRows debe preparar filas para tabla", () => {
        const loans = [
            buildLoan({
                id: 1,
                estado: "activo",
                renovaciones: 1,
                fecha_vencimiento: "2026-06-10T00:00:00.000Z",
            }),
        ];

        const result = buildLibrarianLoanRows(loans, {
            currentDate: new Date("2026-06-08T12:00:00"),
        });

        expect(result).toEqual([
            {
                id: 1,
                usuario: "Ana Pérez",
                correo: "ana.perez@correo.com",
                matricula: "EST-001",
                libro: "Clean Code",
                autor: "Robert C. Martin",
                ejemplar: "CC-001",
                fechaInicio: "2026-06-01T00:00:00.000Z",
                fechaVencimiento: "2026-06-10T00:00:00.000Z",
                fechaDevolucion: null,
                estado: "activo",
                estadoLabel: "Activo",
                estadoTone: "green",
                renovaciones: 1,
                renovacionesLabel: "1/2",
                canReturn: true,
                canRenew: true,
                dueSoon: true,
                overdueByDate: false,
            },
        ]);
    });
});

describe("librarianLoans.js - loadLibrarianLoans()", () => {
    test("debe cargar préstamos usando /loans", async () => {
        apiFetchMock.mockResolvedValue(
            createMockResponse([
                buildLoan({
                    id: 1,
                    estado: "activo",
                }),
            ]),
        );

        const result = await loadLibrarianLoans();

        expect(apiFetchMock).toHaveBeenCalledWith("/loans");

        expect(result.ok).toBe(true);
        expect(result.message).toBe(LIBRARIAN_LOAN_MESSAGES.loansLoaded);
        expect(result.loans).toHaveLength(1);
        expect(result.loans[0].estado).toBe("activo");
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

        const result = await loadLibrarianLoans();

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

        const result = await loadLibrarianLoans();

        expect(result.ok).toBe(true);
        expect(result.loans).toEqual([]);
    });

    test("debe manejar error de conexión al cargar préstamos", async () => {
        apiFetchMock.mockRejectedValue(new Error("Servidor apagado"));

        const result = await loadLibrarianLoans();

        expect(result.ok).toBe(false);
        expect(result.message).toBe(LIBRARIAN_LOAN_MESSAGES.networkError);
        expect(result.loans).toEqual([]);
    });
});

describe("librarianLoans.js - returnLibrarianLoan()", () => {
    test("debe registrar devolución usando PUT /loans/:id", async () => {
        apiFetchMock.mockResolvedValue(
            createMockResponse({
                prestamo: buildLoan({
                    id: 1,
                    estado: "devuelto",
                    fecha_devolucion: "2026-06-08T00:00:00.000Z",
                }),
            }),
        );

        const result = await returnLibrarianLoan(1);

        expect(apiFetchMock).toHaveBeenCalledWith("/loans/1", {
            method: "PUT",
            body: JSON.stringify({
                estado: "devuelto",
            }),
        });

        expect(result.ok).toBe(true);
        expect(result.message).toBe(LIBRARIAN_LOAN_MESSAGES.loanReturned);
        expect(result.loan.estado).toBe("devuelto");
    });

    test("no debe llamar al backend si el ID es inválido", async () => {
        const result = await returnLibrarianLoan("abc");

        expect(result.ok).toBe(false);
        expect(result.message).toBe(LIBRARIAN_LOAN_MESSAGES.validationError);
        expect(result.errors.loanId).toBe("ID de préstamo inválido.");
        expect(result.loan).toBeNull();

        expect(apiFetchMock).not.toHaveBeenCalled();
    });

    test("debe manejar error del backend al devolver préstamo", async () => {
        apiFetchMock.mockResolvedValue(
            createMockResponse(
                {
                    error: "El préstamo ya fue devuelto",
                },
                false,
                400,
            ),
        );

        const result = await returnLibrarianLoan(1);

        expect(result.ok).toBe(false);
        expect(result.message).toBe("El préstamo ya fue devuelto");
        expect(result.loan).toBeNull();
    });

    test("debe manejar error de conexión al devolver préstamo", async () => {
        apiFetchMock.mockRejectedValue(new Error("Servidor apagado"));

        const result = await returnLibrarianLoan(1);

        expect(result.ok).toBe(false);
        expect(result.message).toBe(LIBRARIAN_LOAN_MESSAGES.networkError);
        expect(result.loan).toBeNull();
    });
});

describe("librarianLoans.js - renewLibrarianLoan()", () => {
    test("debe renovar préstamo usando POST /loans/:id/renew", async () => {
        apiFetchMock.mockResolvedValue(
            createMockResponse({
                prestamo: buildLoan({
                    id: 1,
                    estado: "renovado",
                    renovaciones: 1,
                }),
            }),
        );

        const result = await renewLibrarianLoan(1);

        expect(apiFetchMock).toHaveBeenCalledWith("/loans/1/renew", {
            method: "POST",
        });

        expect(result.ok).toBe(true);
        expect(result.message).toBe(LIBRARIAN_LOAN_MESSAGES.loanRenewed);
        expect(result.loan.estado).toBe("renovado");
        expect(result.loan.renovaciones).toBe(1);
    });

    test("no debe llamar al backend si el ID es inválido", async () => {
        const result = await renewLibrarianLoan(null);

        expect(result.ok).toBe(false);
        expect(result.message).toBe(LIBRARIAN_LOAN_MESSAGES.validationError);
        expect(result.errors.loanId).toBe("ID de préstamo inválido.");
        expect(result.loan).toBeNull();

        expect(apiFetchMock).not.toHaveBeenCalled();
    });

    test("debe manejar error del backend al renovar préstamo", async () => {
        apiFetchMock.mockResolvedValue(
            createMockResponse(
                {
                    error: "El préstamo ya alcanzó el máximo de renovaciones",
                },
                false,
                400,
            ),
        );

        const result = await renewLibrarianLoan(1);

        expect(result.ok).toBe(false);
        expect(result.message).toBe(
            "El préstamo ya alcanzó el máximo de renovaciones",
        );
        expect(result.loan).toBeNull();
    });

    test("debe manejar error de conexión al renovar préstamo", async () => {
        apiFetchMock.mockRejectedValue(new Error("Servidor apagado"));

        const result = await renewLibrarianLoan(1);

        expect(result.ok).toBe(false);
        expect(result.message).toBe(LIBRARIAN_LOAN_MESSAGES.networkError);
        expect(result.loan).toBeNull();
    });
});