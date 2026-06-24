import { jest, describe, test, expect, beforeEach } from "@jest/globals";

/*
  FASE ESTUDIANTE 1 - TEST UNITARIO DE RESERVAS

  Este archivo prueba la lógica de studentReservations.js.

  No probamos HTML.
  No probamos botones reales.
  No llamamos al backend real.

  Probamos funciones puras y funciones que llaman al backend usando mocks.
*/

const apiFetchMock = jest.fn();

/*
  Mockeamos auth.js porque studentReservations.js usa apiFetch.

  La idea es simular respuestas del backend sin depender del servidor real.
*/
jest.unstable_mockModule("../../src/lib/auth.js", () => ({
  apiFetch: apiFetchMock,
}));

/*
  Importamos después del mock.

  Este orden es obligatorio cuando usamos jest.unstable_mockModule
  con ES Modules.
*/
const {
  STUDENT_RESERVATION_STATES,
  STUDENT_RESERVATION_MESSAGES,
  toSafeText,
  toSafeId,
  normalizeReservationBook,
  normalizeReservationCopy,
  normalizeStudentReservation,
  isActiveReservation,
  canCancelReservation,
  getReservationStatusLabel,
  getReservationTone,
  getActiveReservations,
  buildHomeReservationItems,
  validateUserId,
  validateReservationId,
  loadStudentReservations,
  cancelStudentReservation,
} = await import("../../src/lib/studentReservations.js");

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
  Libro base para usar dentro de una reserva.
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
  Ejemplar base para usar dentro de una reserva.
*/
function buildCopy(overrides = {}) {
  return {
    id: 20,
    codigo: "9780132350884-1",
    estado: "reservado",
    ...overrides,
  };
}

/*
  Reserva base para reutilizar en las pruebas.
*/
function buildReservation(overrides = {}) {
  return {
    id: 1,
    usuario_id: 7,
    libro_id: 10,
    ejemplar_id: 20,
    estado: "pendiente",
    fecha_reserva: "2026-06-07T00:00:00.000Z",
    fecha_expiracion: "2026-06-10T00:00:00.000Z",
    notificado: false,
    libro: buildBook(),
    ejemplar: buildCopy(),
    createdAt: "2026-06-07T00:00:00.000Z",
    updatedAt: "2026-06-07T00:00:00.000Z",
    ...overrides,
  };
}

beforeEach(() => {
  /*
    Limpiamos los mocks antes de cada test.

    Esto evita que una prueba herede llamadas de otra.
  */
  jest.clearAllMocks();
});

describe("studentReservations.js - constantes", () => {
  test("debe tener los estados permitidos de reserva", () => {
    expect(STUDENT_RESERVATION_STATES).toEqual([
      "pendiente",
      "disponible",
      "completada",
      "cancelada",
    ]);
  });

  test("debe tener mensajes principales del módulo", () => {
    expect(STUDENT_RESERVATION_MESSAGES.reservationsLoaded).toBe(
      "Reservas cargadas correctamente.",
    );

    expect(STUDENT_RESERVATION_MESSAGES.reservationCancelled).toBe(
      "Reserva cancelada correctamente.",
    );

    expect(STUDENT_RESERVATION_MESSAGES.networkError).toBe(
      "No se pudo conectar con el servidor.",
    );
  });
});

describe("studentReservations.js - helpers básicos", () => {
  test("toSafeText debe limpiar texto", () => {
    expect(toSafeText("  Reserva  ")).toBe("Reserva");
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
});

describe("studentReservations.js - normalización", () => {
  test("normalizeReservationBook debe normalizar libro completo", () => {
    const result = normalizeReservationBook(buildBook());

    expect(result).toEqual({
      id: 10,
      titulo: "Clean Code",
      autor: "Robert C. Martin",
      isbn: "9780132350884",
      imagen_url: "clean-code.jpg",
    });
  });

  test("normalizeReservationBook debe manejar libro incompleto", () => {
    const result = normalizeReservationBook({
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

  test("normalizeReservationCopy debe normalizar ejemplar", () => {
    const result = normalizeReservationCopy(buildCopy());

    expect(result).toEqual({
      id: 20,
      codigo: "9780132350884-1",
      estado: "reservado",
    });
  });

  test("normalizeReservationCopy debe manejar ejemplar incompleto", () => {
    const result = normalizeReservationCopy({
      id: "21",
    });

    expect(result).toEqual({
      id: 21,
      codigo: "",
      estado: "",
    });
  });

  test("normalizeStudentReservation debe normalizar reserva completa", () => {
    const result = normalizeStudentReservation(buildReservation());

    expect(result).toMatchObject({
      id: 1,
      usuario_id: 7,
      libro_id: 10,
      ejemplar_id: 20,
      estado: "pendiente",
      fecha_reserva: "2026-06-07T00:00:00.000Z",
      fecha_expiracion: "2026-06-10T00:00:00.000Z",
      notificado: false,
    });

    expect(result.libro.titulo).toBe("Clean Code");
    expect(result.ejemplar.codigo).toBe("9780132350884-1");
  });

  test("normalizeStudentReservation debe corregir estado inválido a pendiente", () => {
    const result = normalizeStudentReservation(
      buildReservation({
        estado: "estado-raro",
      }),
    );

    expect(result.estado).toBe("pendiente");
  });

  test("normalizeStudentReservation debe manejar reserva sin ejemplar", () => {
    const result = normalizeStudentReservation(
      buildReservation({
        ejemplar_id: null,
        ejemplar: null,
      }),
    );

    expect(result.ejemplar).toBeNull();
    expect(result.ejemplar_id).toBeNull();
  });
});

describe("studentReservations.js - reglas de negocio", () => {
  test("isActiveReservation debe devolver true para pendiente", () => {
    const result = isActiveReservation(
      buildReservation({
        estado: "pendiente",
      }),
    );

    expect(result).toBe(true);
  });

  test("isActiveReservation debe devolver true para disponible", () => {
    const result = isActiveReservation(
      buildReservation({
        estado: "disponible",
      }),
    );

    expect(result).toBe(true);
  });

  test("isActiveReservation debe devolver false para completada", () => {
    const result = isActiveReservation(
      buildReservation({
        estado: "completada",
      }),
    );

    expect(result).toBe(false);
  });

  test("isActiveReservation debe devolver false para cancelada", () => {
    const result = isActiveReservation(
      buildReservation({
        estado: "cancelada",
      }),
    );

    expect(result).toBe(false);
  });

  test("canCancelReservation debe permitir cancelar reservas pendientes", () => {
    const result = canCancelReservation(
      buildReservation({
        estado: "pendiente",
      }),
    );

    expect(result).toBe(true);
  });

  test("canCancelReservation debe permitir cancelar reservas disponibles", () => {
    const result = canCancelReservation(
      buildReservation({
        estado: "disponible",
      }),
    );

    expect(result).toBe(true);
  });

  test("canCancelReservation no debe permitir cancelar reservas completadas", () => {
    const result = canCancelReservation(
      buildReservation({
        estado: "completada",
      }),
    );

    expect(result).toBe(false);
  });
});

describe("studentReservations.js - etiquetas y tonos visuales", () => {
  test("getReservationStatusLabel debe devolver etiqueta legible", () => {
    expect(getReservationStatusLabel("pendiente")).toBe("En espera");
    expect(getReservationStatusLabel("disponible")).toBe(
      "Disponible para recoger",
    );
    expect(getReservationStatusLabel("completada")).toBe("Completada");
    expect(getReservationStatusLabel("cancelada")).toBe("Cancelada");
  });

  test("getReservationStatusLabel debe usar En espera por defecto", () => {
    expect(getReservationStatusLabel("otro")).toBe("En espera");
  });

  test("getReservationTone debe devolver tono visual correcto", () => {
    expect(getReservationTone("pendiente")).toBe("waiting");
    expect(getReservationTone("disponible")).toBe("ready");
    expect(getReservationTone("completada")).toBe("done");
    expect(getReservationTone("cancelada")).toBe("cancelled");
  });

  test("getReservationTone debe usar waiting por defecto", () => {
    expect(getReservationTone("otro")).toBe("waiting");
  });
});

describe("studentReservations.js - reservas activas e items para inicio", () => {
  test("getActiveReservations debe devolver solo reservas pendientes o disponibles", () => {
    const reservations = [
      buildReservation({ id: 1, estado: "pendiente" }),
      buildReservation({ id: 2, estado: "disponible" }),
      buildReservation({ id: 3, estado: "completada" }),
      buildReservation({ id: 4, estado: "cancelada" }),
    ];

    const result = getActiveReservations(reservations);

    expect(result).toHaveLength(2);
    expect(result.map((reservation) => reservation.id)).toEqual([1, 2]);
  });

  test("getActiveReservations debe manejar valores que no sean arreglo", () => {
    const result = getActiveReservations(null);

    expect(result).toEqual([]);
  });

  test("buildHomeReservationItems debe preparar datos para el dashboard", () => {
    const reservations = [
      buildReservation({
        id: 1,
        estado: "pendiente",
        libro: buildBook({
          titulo: "Clean Code",
          autor: "Robert C. Martin",
        }),
      }),
      buildReservation({
        id: 2,
        estado: "disponible",
        libro: buildBook({
          titulo: "Base de Datos",
          autor: "Silberschatz",
        }),
      }),
    ];

    const result = buildHomeReservationItems(reservations);

    expect(result).toEqual([
      {
        id: 1,
        title: "Clean Code",
        author: "Robert C. Martin",
        status: "En espera",
        tone: "waiting",
      },
      {
        id: 2,
        title: "Base de Datos",
        author: "Silberschatz",
        status: "Disponible para recoger",
        tone: "ready",
      },
    ]);
  });

  test("buildHomeReservationItems debe respetar el límite indicado", () => {
    const reservations = [
      buildReservation({ id: 1, estado: "pendiente" }),
      buildReservation({ id: 2, estado: "disponible" }),
      buildReservation({ id: 3, estado: "pendiente" }),
    ];

    const result = buildHomeReservationItems(reservations, 2);

    expect(result).toHaveLength(2);
    expect(result.map((item) => item.id)).toEqual([1, 2]);
  });
});

describe("studentReservations.js - validaciones", () => {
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

  test("validateReservationId debe aceptar reserva válida", () => {
    const result = validateReservationId("12");

    expect(result).toEqual({
      ok: true,
      reservationId: 12,
      message: "ID válido.",
    });
  });

  test("validateReservationId debe rechazar reserva inválida", () => {
    const result = validateReservationId(0);

    expect(result).toEqual({
      ok: false,
      reservationId: null,
      message: "ID de reserva inválido.",
    });
  });
});

describe("studentReservations.js - loadStudentReservations()", () => {
  test("debe cargar reservas usando /reservations/usuario/:id", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse([
        buildReservation({
          id: 1,
          estado: "pendiente",
        }),
      ]),
    );

    const result = await loadStudentReservations(7);

    expect(apiFetchMock).toHaveBeenCalledWith("/reservations/usuario/7");

    expect(result.ok).toBe(true);
    expect(result.message).toBe(
      STUDENT_RESERVATION_MESSAGES.reservationsLoaded,
    );
    expect(result.reservations).toHaveLength(1);
    expect(result.reservations[0].estado).toBe("pendiente");
  });

  test("no debe llamar al backend si el ID de usuario es inválido", async () => {
    const result = await loadStudentReservations("abc");

    expect(result.ok).toBe(false);
    expect(result.message).toBe(STUDENT_RESERVATION_MESSAGES.validationError);
    expect(result.errors.userId).toBe("ID de usuario inválido.");
    expect(result.reservations).toEqual([]);

    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  test("debe manejar error del backend al cargar reservas", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse(
        {
          error: "No autorizado",
        },
        false,
        401,
      ),
    );

    const result = await loadStudentReservations(7);

    expect(result.ok).toBe(false);
    expect(result.message).toBe("No autorizado");
    expect(result.reservations).toEqual([]);
  });

  test("debe manejar respuesta inesperada al cargar reservas", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse({
        message: "Esto no es un arreglo",
      }),
    );

    const result = await loadStudentReservations(7);

    expect(result.ok).toBe(true);
    expect(result.reservations).toEqual([]);
  });

  test("debe manejar error de conexión al cargar reservas", async () => {
    apiFetchMock.mockRejectedValue(new Error("Servidor apagado"));

    const result = await loadStudentReservations(7);

    expect(result.ok).toBe(false);
    expect(result.message).toBe(STUDENT_RESERVATION_MESSAGES.networkError);
    expect(result.reservations).toEqual([]);
  });
});

describe("studentReservations.js - cancelStudentReservation()", () => {
  test("debe cancelar reserva usando PUT /reservations/:id", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse(
        buildReservation({
          id: 1,
          estado: "cancelada",
        }),
      ),
    );

    const result = await cancelStudentReservation(1);

    expect(apiFetchMock).toHaveBeenCalledWith("/reservations/1", {
      method: "PUT",
      body: JSON.stringify({
        estado: "cancelada",
      }),
    });

    expect(result.ok).toBe(true);
    expect(result.message).toBe(
      STUDENT_RESERVATION_MESSAGES.reservationCancelled,
    );
    expect(result.reservation.estado).toBe("cancelada");
  });

  test("no debe llamar al backend si el ID de reserva es inválido", async () => {
    const result = await cancelStudentReservation(null);

    expect(result.ok).toBe(false);
    expect(result.message).toBe(STUDENT_RESERVATION_MESSAGES.validationError);
    expect(result.errors.reservationId).toBe("ID de reserva inválido.");
    expect(result.reservation).toBeNull();

    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  test("debe manejar error del backend al cancelar reserva", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse(
        {
          error: "La reserva no puede cancelarse",
        },
        false,
        400,
      ),
    );

    const result = await cancelStudentReservation(1);

    expect(result.ok).toBe(false);
    expect(result.message).toBe("La reserva no puede cancelarse");
    expect(result.reservation).toBeNull();
  });

  test("debe manejar error de conexión al cancelar reserva", async () => {
    apiFetchMock.mockRejectedValue(new Error("Servidor apagado"));

    const result = await cancelStudentReservation(1);

    expect(result.ok).toBe(false);
    expect(result.message).toBe(STUDENT_RESERVATION_MESSAGES.networkError);
    expect(result.reservation).toBeNull();
  });
});