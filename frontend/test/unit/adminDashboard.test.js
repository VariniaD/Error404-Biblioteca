import { jest, describe, test, expect, beforeEach } from "@jest/globals";

/*
  adminDashboard.js importa apiFetch desde auth.js.

  Para unit test NO queremos llamar al backend real.
  Por eso mockeamos apiFetch.

  Como el frontend usa "type": "module",
  usamos jest.unstable_mockModule.
*/
const apiFetchMock = jest.fn();

jest.unstable_mockModule("../../src/lib/auth.js", () => ({
  apiFetch: apiFetchMock,
}));

/*
  Importamos adminDashboard.js después de declarar el mock.

  Este orden es obligatorio:
  si importamos antes, usaría el apiFetch real.
*/
const {
  ADMIN_DASHBOARD_MESSAGES,
  ADMIN_SUMMARY_DEFAULTS,
  ADMIN_STAT_CARD_CONFIG,
  toSafeCount,
  normalizeAdminSummary,
  buildAdminStatCards,
  loadAdminSummary,
  getAdminSummaryValue,
} = await import("../../src/lib/adminDashboard.js");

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
  Datos de resumen similares a los que debería devolver el backend.
*/
function buildSummary(overrides = {}) {
  return {
    usuarios: 3,
    libros: 8,
    ejemplares: 19,
    prestamosActivos: 2,
    reservasPendientes: 4,
    multasPendientes: 1,
    ...overrides,
  };
}

/*
  beforeEach limpia el mock antes de cada prueba.

  Así cada test empieza sin datos heredados del anterior.
*/
beforeEach(() => {
  jest.clearAllMocks();
});

describe("adminDashboard.js - constantes principales", () => {
  test("debe tener valores por defecto del resumen", () => {
    expect(ADMIN_SUMMARY_DEFAULTS).toEqual({
      usuarios: 0,
      libros: 0,
      ejemplares: 0,
      prestamosActivos: 0,
      reservasPendientes: 0,
      multasPendientes: 0,
    });
  });

  test("debe tener configuración de tarjetas del dashboard", () => {
    expect(ADMIN_STAT_CARD_CONFIG).toEqual([
      {
        key: "usuarios",
        label: "Usuarios",
        tone: "primary",
      },
      {
        key: "libros",
        label: "Libros",
        tone: "neutral",
      },
      {
        key: "ejemplares",
        label: "Ejemplares",
        tone: "neutral",
      },
      {
        key: "prestamosActivos",
        label: "Préstamos activos",
        tone: "primary",
      },
      {
        key: "reservasPendientes",
        label: "Reservas pendientes",
        tone: "neutral",
      },
      {
        key: "multasPendientes",
        label: "Multas pendientes",
        tone: "neutral",
      },
    ]);
  });
});

describe("adminDashboard.js - toSafeCount()", () => {
  test("debe convertir números y strings numéricos a enteros", () => {
    expect(toSafeCount(5)).toBe(5);
    expect(toSafeCount("8")).toBe(8);
    expect(toSafeCount(3.9)).toBe(3);
  });

  test("debe devolver 0 para valores inválidos", () => {
    expect(toSafeCount(null)).toBe(0);
    expect(toSafeCount(undefined)).toBe(0);
    expect(toSafeCount("abc")).toBe(0);
    expect(toSafeCount(Number.NaN)).toBe(0);
  });

  test("debe devolver 0 para valores negativos", () => {
    expect(toSafeCount(-1)).toBe(0);
    expect(toSafeCount("-5")).toBe(0);
  });
});

describe("adminDashboard.js - normalizeAdminSummary()", () => {
  test("debe normalizar correctamente un resumen válido", () => {
    const result = normalizeAdminSummary(buildSummary());

    expect(result).toEqual({
      usuarios: 3,
      libros: 8,
      ejemplares: 19,
      prestamosActivos: 2,
      reservasPendientes: 4,
      multasPendientes: 1,
    });
  });

  test("debe convertir null, undefined y valores inválidos a 0", () => {
    const result = normalizeAdminSummary({
      usuarios: null,
      libros: undefined,
      ejemplares: "abc",
      prestamosActivos: -3,
      reservasPendientes: "6",
      multasPendientes: 2.8,
    });

    expect(result).toEqual({
      usuarios: 0,
      libros: 0,
      ejemplares: 0,
      prestamosActivos: 0,
      reservasPendientes: 6,
      multasPendientes: 2,
    });
  });

  test("debe devolver estructura completa aunque no reciba datos", () => {
    const result = normalizeAdminSummary();

    expect(result).toEqual(ADMIN_SUMMARY_DEFAULTS);
  });
});

describe("adminDashboard.js - buildAdminStatCards()", () => {
  test("debe construir tarjetas listas para mostrar en el dashboard", () => {
    const result = buildAdminStatCards(buildSummary());

    expect(result).toEqual([
      {
        key: "usuarios",
        label: "Usuarios",
        tone: "primary",
        value: 3,
      },
      {
        key: "libros",
        label: "Libros",
        tone: "neutral",
        value: 8,
      },
      {
        key: "ejemplares",
        label: "Ejemplares",
        tone: "neutral",
        value: 19,
      },
      {
        key: "prestamosActivos",
        label: "Préstamos activos",
        tone: "primary",
        value: 2,
      },
      {
        key: "reservasPendientes",
        label: "Reservas pendientes",
        tone: "neutral",
        value: 4,
      },
      {
        key: "multasPendientes",
        label: "Multas pendientes",
        tone: "neutral",
        value: 1,
      },
    ]);
  });

  test("debe usar 0 si el resumen viene incompleto", () => {
    const result = buildAdminStatCards({
      usuarios: 1,
      libros: 5,
    });

    expect(result.map((card) => card.value)).toEqual([1, 5, 0, 0, 0, 0]);
  });
});

describe("adminDashboard.js - loadAdminSummary()", () => {
  test("debe llamar a /admin/summary usando apiFetch", async () => {
    apiFetchMock.mockResolvedValue(createMockResponse(buildSummary()));

    await loadAdminSummary();

    expect(apiFetchMock).toHaveBeenCalledWith("/admin/summary");
  });

  test("debe devolver resumen normalizado cuando el backend responde correctamente", async () => {
    apiFetchMock.mockResolvedValue(createMockResponse(buildSummary()));

    const result = await loadAdminSummary();

    expect(result.ok).toBe(true);
    expect(result.message).toBe(ADMIN_DASHBOARD_MESSAGES.success);

    expect(result.summary).toEqual({
      usuarios: 3,
      libros: 8,
      ejemplares: 19,
      prestamosActivos: 2,
      reservasPendientes: 4,
      multasPendientes: 1,
    });

    expect(result.cards).toHaveLength(6);
    expect(result.cards[0]).toEqual({
      key: "usuarios",
      label: "Usuarios",
      tone: "primary",
      value: 3,
    });
  });

  test("debe normalizar datos incorrectos enviados por el backend", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse({
        usuarios: "2",
        libros: null,
        ejemplares: "abc",
        prestamosActivos: 1,
        reservasPendientes: -5,
        multasPendientes: "4",
      }),
    );

    const result = await loadAdminSummary();

    expect(result.ok).toBe(true);
    expect(result.summary).toEqual({
      usuarios: 2,
      libros: 0,
      ejemplares: 0,
      prestamosActivos: 1,
      reservasPendientes: 0,
      multasPendientes: 4,
    });
  });

  test("debe devolver error controlado si el backend responde con error", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse(
        {
          error: "No autorizado",
        },
        false,
        401,
      ),
    );

    const result = await loadAdminSummary();

    expect(result.ok).toBe(false);
    expect(result.message).toBe("No autorizado");
    expect(result.summary).toEqual(ADMIN_SUMMARY_DEFAULTS);
    expect(result.cards.map((card) => card.value)).toEqual([0, 0, 0, 0, 0, 0]);
  });

  test("debe usar mensaje genérico si el backend falla sin enviar error", async () => {
    apiFetchMock.mockResolvedValue(createMockResponse({}, false, 500));

    const result = await loadAdminSummary();

    expect(result.ok).toBe(false);
    expect(result.message).toBe(ADMIN_DASHBOARD_MESSAGES.loadError);
  });

  test("debe manejar error de conexión si apiFetch falla", async () => {
    apiFetchMock.mockRejectedValue(new Error("Backend apagado"));

    const result = await loadAdminSummary();

    expect(result.ok).toBe(false);
    expect(result.message).toBe(ADMIN_DASHBOARD_MESSAGES.networkError);
    expect(result.summary).toEqual(ADMIN_SUMMARY_DEFAULTS);
  });
});

describe("adminDashboard.js - getAdminSummaryValue()", () => {
  test("debe obtener un valor específico del resumen", () => {
    const result = getAdminSummaryValue(buildSummary(), "libros");

    expect(result).toBe(8);
  });

  test("debe devolver 0 si la key no existe", () => {
    const result = getAdminSummaryValue(buildSummary(), "campoInexistente");

    expect(result).toBe(0);
  });

  test("debe normalizar antes de devolver el valor", () => {
    const result = getAdminSummaryValue(
      {
        libros: "12",
      },
      "libros",
    );

    expect(result).toBe(12);
  });
});