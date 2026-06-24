import { jest, describe, test, expect, beforeEach } from "@jest/globals";

/*
  FASE BIBLIOTECARIO 2 - TEST UNITARIO DE RESERVAS Y SOLICITUDES

  Este archivo prueba la lógica de librarianReservations.js.

  No probamos HTML.
  No probamos botones reales.
  No llamamos al backend real.

  Aquí validamos:
  - normalización de reservas,
  - separación entre reservas normales y solicitudes online,
  - filtros por estado,
  - reglas para cancelar/completar reservas,
  - reglas para aceptar/rechazar solicitudes,
  - creación de payload para préstamo,
  - carga desde /reservations,
  - cancelación con PUT /reservations/:id,
  - aceptación con POST /loans + PUT /reservations/:id.
*/

const apiFetchMock = jest.fn();

/*
  Mockeamos auth.js porque librarianReservations.js usa apiFetch.

  Esto evita llamar al backend real durante las pruebas.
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
  LIBRARIAN_RESERVATION_STATES,
  LIBRARIAN_RESERVATION_MESSAGES,
  toSafeText,
  toSafeId,
  toDateInputValue,
  addDays,
  normalizeReservationUser,
  normalizeReservationBook,
  normalizeReservationCopy,
  normalizeLibrarianReservation,
  validateReservationId,
  validateLibrarianId,
  getReservationStatusLabel,
  getReservationStatusTone,
  isOnlineLoanRequest,
  isVisibleReservation,
  getVisibleReservations,
  getOnlineLoanRequests,
  canCancelReservation,
  canCompleteReservation,
  canAcceptLoanRequest,
  canRejectLoanRequest,
  filterLibrarianReservations,
  buildReservationRows,
  buildLoanRequestRows,
  buildLoanPayloadFromRequest,
  loadLibrarianReservations,
  cancelLibrarianReservation,
  completeLibrarianReservation,
  rejectLoanRequest,
  acceptLoanRequest,
} = await import("../../src/lib/librarianReservations.js");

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
  Usuario base asociado a una reserva.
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
  Libro base asociado a una reserva.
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
  Ejemplar base asociado a una solicitud online.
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
  Reserva base para reutilizar en pruebas.

  Por defecto está en estado pendiente.
*/
function buildReservation(overrides = {}) {
  return {
    id: 1,
    usuario_id: 7,
    libro_id: 10,
    ejemplar_id: 20,
    fecha_reserva: "2026-06-08T00:00:00.000Z",
    fecha_expiracion: "2026-06-10T00:00:00.000Z",
    estado: "pendiente",
    usuario: buildUser(),
    libro: buildBook(),
    ejemplar: buildCopy(),
    createdAt: "2026-06-08T00:00:00.000Z",
    updatedAt: "2026-06-08T00:00:00.000Z",
    ...overrides,
  };
}

/*
  Solicitud online base.

  En nuestro flujo actual, una solicitud online es una reserva
  con estado "disponible".
*/
function buildOnlineRequest(overrides = {}) {
  return buildReservation({
    estado: "disponible",
    ...overrides,
  });
}

beforeEach(() => {
  /*
    Limpiamos los mocks antes de cada prueba.

    Así evitamos que una prueba contamine a otra.
  */
  jest.clearAllMocks();
});

describe("librarianReservations.js - constantes", () => {
  test("debe tener los estados permitidos de reserva", () => {
    expect(LIBRARIAN_RESERVATION_STATES).toEqual([
      "pendiente",
      "disponible",
      "completada",
      "cancelada",
    ]);
  });

  test("debe tener mensajes principales del módulo", () => {
    expect(LIBRARIAN_RESERVATION_MESSAGES.reservationsLoaded).toBe(
      "Reservas cargadas correctamente.",
    );

    expect(LIBRARIAN_RESERVATION_MESSAGES.reservationCanceled).toBe(
      "Reserva cancelada correctamente.",
    );

    expect(LIBRARIAN_RESERVATION_MESSAGES.requestAccepted).toBe(
      "Solicitud aceptada, préstamo creado correctamente.",
    );

    expect(LIBRARIAN_RESERVATION_MESSAGES.networkError).toBe(
      "No se pudo conectar con el servidor.",
    );
  });
});

describe("librarianReservations.js - helpers básicos", () => {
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
});

describe("librarianReservations.js - normalización", () => {
  test("normalizeReservationUser debe normalizar usuario completo", () => {
    const result = normalizeReservationUser(buildUser());

    expect(result).toEqual({
      id: 7,
      nombre: "Ana",
      apellido: "Pérez",
      correo: "ana.perez@correo.com",
      matricula: "EST-001",
    });
  });

  test("normalizeReservationUser debe manejar usuario incompleto", () => {
    const result = normalizeReservationUser({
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

  test("normalizeReservationCopy debe normalizar ejemplar completo", () => {
    const result = normalizeReservationCopy(buildCopy());

    expect(result).toEqual({
      id: 20,
      libro_id: 10,
      codigo: "CC-001",
      estado: "disponible",
    });
  });

  test("normalizeReservationCopy debe manejar ejemplar incompleto", () => {
    const result = normalizeReservationCopy({
      id: "21",
    });

    expect(result).toEqual({
      id: 21,
      libro_id: null,
      codigo: "",
      estado: "",
    });
  });

  test("normalizeLibrarianReservation debe normalizar reserva completa", () => {
    const result = normalizeLibrarianReservation(buildReservation());

    expect(result).toMatchObject({
      id: 1,
      usuario_id: 7,
      libro_id: 10,
      ejemplar_id: 20,
      fecha_reserva: "2026-06-08T00:00:00.000Z",
      fecha_expiracion: "2026-06-10T00:00:00.000Z",
      estado: "pendiente",
    });

    expect(result.usuario.nombre).toBe("Ana");
    expect(result.libro.titulo).toBe("Clean Code");
    expect(result.ejemplar.codigo).toBe("CC-001");
  });

  test("normalizeLibrarianReservation debe corregir estado inválido a pendiente", () => {
    const result = normalizeLibrarianReservation(
      buildReservation({
        estado: "estado-raro",
      }),
    );

    expect(result.estado).toBe("pendiente");
  });

  test("normalizeLibrarianReservation debe manejar reserva incompleta", () => {
    const result = normalizeLibrarianReservation({
      id: "3",
      estado: "completada",
    });

    expect(result.id).toBe(3);
    expect(result.estado).toBe("completada");
    expect(result.usuario.nombre).toBe("Usuario");
    expect(result.libro.titulo).toBe("Libro sin título");
    expect(result.ejemplar.id).toBeNull();
  });
});

describe("librarianReservations.js - validaciones", () => {
  test("validateReservationId debe aceptar ID válido", () => {
    const result = validateReservationId("12");

    expect(result).toEqual({
      ok: true,
      reservationId: 12,
      message: "ID válido.",
    });
  });

  test("validateReservationId debe rechazar ID inválido", () => {
    const result = validateReservationId("abc");

    expect(result).toEqual({
      ok: false,
      reservationId: null,
      message: "ID de reserva inválido.",
    });
  });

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
});

describe("librarianReservations.js - etiquetas y tonos", () => {
  test("getReservationStatusLabel debe devolver etiquetas legibles", () => {
    expect(getReservationStatusLabel("pendiente")).toBe("Pendiente");
    expect(getReservationStatusLabel("disponible")).toBe("Disponible");
    expect(getReservationStatusLabel("completada")).toBe("Completada");
    expect(getReservationStatusLabel("cancelada")).toBe("Cancelada");
  });

  test("getReservationStatusLabel debe usar Pendiente por defecto", () => {
    expect(getReservationStatusLabel("otro")).toBe("Pendiente");
  });

  test("getReservationStatusTone debe devolver tonos visuales", () => {
    expect(getReservationStatusTone("pendiente")).toBe("yellow");
    expect(getReservationStatusTone("disponible")).toBe("blue");
    expect(getReservationStatusTone("completada")).toBe("gray");
    expect(getReservationStatusTone("cancelada")).toBe("red");
  });

  test("getReservationStatusTone debe usar gray por defecto", () => {
    expect(getReservationStatusTone("otro")).toBe("gray");
  });
});

describe("librarianReservations.js - reglas de reservas y solicitudes", () => {
  test("isOnlineLoanRequest debe detectar solicitud online", () => {
    expect(isOnlineLoanRequest(buildOnlineRequest())).toBe(true);
    expect(isOnlineLoanRequest(buildReservation({ estado: "pendiente" }))).toBe(
      false,
    );
  });

  test("isVisibleReservation debe excluir solicitudes online", () => {
    expect(isVisibleReservation(buildReservation({ estado: "pendiente" }))).toBe(
      true,
    );

    expect(isVisibleReservation(buildOnlineRequest())).toBe(false);
  });

  test("getVisibleReservations debe devolver reservas normales", () => {
    const reservations = [
      buildReservation({ id: 1, estado: "pendiente" }),
      buildReservation({ id: 2, estado: "disponible" }),
      buildReservation({ id: 3, estado: "cancelada" }),
    ];

    const result = getVisibleReservations(reservations);

    expect(result).toHaveLength(2);
    expect(result.map((reservation) => reservation.id)).toEqual([1, 3]);
  });

  test("getOnlineLoanRequests debe devolver solo solicitudes online", () => {
    const reservations = [
      buildReservation({ id: 1, estado: "pendiente" }),
      buildReservation({ id: 2, estado: "disponible" }),
      buildReservation({ id: 3, estado: "cancelada" }),
    ];

    const result = getOnlineLoanRequests(reservations);

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe(2);
  });

  test("canCancelReservation debe permitir cancelar solo pendientes", () => {
    expect(canCancelReservation(buildReservation({ estado: "pendiente" }))).toBe(
      true,
    );

    expect(canCancelReservation(buildReservation({ estado: "completada" }))).toBe(
      false,
    );

    expect(canCancelReservation(buildReservation({ estado: "cancelada" }))).toBe(
      false,
    );
  });

  test("canCompleteReservation debe permitir completar solo disponibles", () => {
    expect(
      canCompleteReservation(buildReservation({ estado: "disponible" })),
    ).toBe(true);

    expect(canCompleteReservation(buildReservation({ estado: "pendiente" }))).toBe(
      false,
    );
  });

  test("canAcceptLoanRequest debe permitir aceptar solicitud válida", () => {
    const result = canAcceptLoanRequest(
      buildOnlineRequest({
        usuario_id: 7,
        ejemplar_id: 20,
      }),
    );

    expect(result).toBe(true);
  });

test("canAcceptLoanRequest debe rechazar solicitud sin ejemplar", () => {
  /*
    Para simular una solicitud sin ejemplar, debemos quitar:
    - ejemplar_id
    - ejemplar.id

    Si solo ponemos ejemplar_id: null, el módulo puede recuperar
    el ID desde ejemplar.id, porque buildCopy() trae id: 20 por defecto.
  */
  const result = canAcceptLoanRequest(
    buildOnlineRequest({
      ejemplar_id: null,
      ejemplar: {
        id: null,
      },
    }),
  );

  expect(result).toBe(false);
});

  test("canAcceptLoanRequest debe rechazar reserva que no esté disponible", () => {
    const result = canAcceptLoanRequest(
      buildReservation({
        estado: "pendiente",
      }),
    );

    expect(result).toBe(false);
  });

  test("canRejectLoanRequest debe permitir rechazar solicitudes disponibles", () => {
    expect(canRejectLoanRequest(buildOnlineRequest())).toBe(true);
    expect(canRejectLoanRequest(buildReservation({ estado: "pendiente" }))).toBe(
      false,
    );
  });
});

describe("librarianReservations.js - filtros y filas", () => {
  test("filterLibrarianReservations debe devolver todo si estado es todos", () => {
    const reservations = [
      buildReservation({ id: 1, estado: "pendiente" }),
      buildReservation({ id: 2, estado: "cancelada" }),
    ];

    const result = filterLibrarianReservations(reservations, {
      estado: "todos",
    });

    expect(result).toHaveLength(2);
  });

  test("filterLibrarianReservations debe filtrar por estado", () => {
    const reservations = [
      buildReservation({ id: 1, estado: "pendiente" }),
      buildReservation({ id: 2, estado: "cancelada" }),
      buildReservation({ id: 3, estado: "pendiente" }),
    ];

    const result = filterLibrarianReservations(reservations, {
      estado: "pendiente",
    });

    expect(result).toHaveLength(2);
    expect(result.map((reservation) => reservation.id)).toEqual([1, 3]);
  });

  test("filterLibrarianReservations debe manejar valores que no sean arreglo", () => {
    const result = filterLibrarianReservations(null, {
      estado: "pendiente",
    });

    expect(result).toEqual([]);
  });

  test("buildReservationRows debe preparar filas para tabla de reservas", () => {
    const reservations = [
      buildReservation({
        id: 1,
        estado: "pendiente",
      }),
    ];

    const result = buildReservationRows(reservations);

    expect(result).toEqual([
      {
        id: 1,
        usuario: "Ana Pérez",
        correo: "ana.perez@correo.com",
        libro: "Clean Code",
        estado: "pendiente",
        estadoLabel: "Pendiente",
        estadoTone: "yellow",
        fechaReserva: "2026-06-08T00:00:00.000Z",
        fechaExpiracion: "2026-06-10T00:00:00.000Z",
        canCancel: true,
        canComplete: false,
      },
    ]);
  });

  test("buildLoanRequestRows debe preparar filas para solicitudes online", () => {
    const requests = [
      buildOnlineRequest({
        id: 2,
        estado: "disponible",
      }),
    ];

    const result = buildLoanRequestRows(requests);

    expect(result).toEqual([
      {
        id: 2,
        usuarioId: 7,
        ejemplarId: 20,
        usuario: "Ana Pérez",
        correo: "ana.perez@correo.com",
        libro: "Clean Code",
        ejemplar: "CC-001",
        fechaSolicitud: "2026-06-08T00:00:00.000Z",
        estado: "disponible",
        estadoLabel: "Pendiente",
        canAccept: true,
        canReject: true,
      },
    ]);
  });
});

describe("librarianReservations.js - buildLoanPayloadFromRequest()", () => {
  test("debe construir payload válido para crear préstamo", () => {
    const result = buildLoanPayloadFromRequest(
      buildOnlineRequest({
        usuario_id: 7,
        ejemplar_id: 20,
      }),
      2,
      {
        currentDate: new Date(2026, 5, 8),
        loanDays: 14,
      },
    );

    expect(result).toEqual({
      ok: true,
      message: "Payload válido.",
      errors: {},
      payload: {
        usuario_id: 7,
        ejemplar_id: 20,
        bibliotecario_id: 2,
        fecha_inicio: "2026-06-08",
        fecha_vencimiento: "2026-06-22",
      },
    });
  });

test("debe fallar si la solicitud no tiene ejemplar", () => {
  /*
    Quitamos tanto ejemplar_id como ejemplar.id para representar
    correctamente una solicitud incompleta.
  */
  const result = buildLoanPayloadFromRequest(
    buildOnlineRequest({
      ejemplar_id: null,
      ejemplar: {
        id: null,
      },
    }),
    2,
    {
      currentDate: new Date(2026, 5, 8),
    },
  );

  expect(result.ok).toBe(false);
  expect(result.payload).toBeNull();
  expect(result.errors.reservation).toBe("Solicitud inválida.");
});

  test("debe fallar si el ID de bibliotecario es inválido", () => {
    const result = buildLoanPayloadFromRequest(
      buildOnlineRequest(),
      null,
      {
        currentDate: new Date(2026, 5, 8),
      },
    );

    expect(result.ok).toBe(false);
    expect(result.payload).toBeNull();
    expect(result.errors.librarianId).toBe("ID de bibliotecario inválido.");
  });
});

describe("librarianReservations.js - loadLibrarianReservations()", () => {
  test("debe cargar reservas usando /reservations", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse([
        buildReservation({
          id: 1,
          estado: "pendiente",
        }),
      ]),
    );

    const result = await loadLibrarianReservations();

    expect(apiFetchMock).toHaveBeenCalledWith("/reservations");

    expect(result.ok).toBe(true);
    expect(result.message).toBe(
      LIBRARIAN_RESERVATION_MESSAGES.reservationsLoaded,
    );
    expect(result.reservations).toHaveLength(1);
    expect(result.reservations[0].estado).toBe("pendiente");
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

    const result = await loadLibrarianReservations();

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

    const result = await loadLibrarianReservations();

    expect(result.ok).toBe(true);
    expect(result.reservations).toEqual([]);
  });

  test("debe manejar error de conexión al cargar reservas", async () => {
    apiFetchMock.mockRejectedValue(new Error("Servidor apagado"));

    const result = await loadLibrarianReservations();

    expect(result.ok).toBe(false);
    expect(result.message).toBe(LIBRARIAN_RESERVATION_MESSAGES.networkError);
    expect(result.reservations).toEqual([]);
  });
});

describe("librarianReservations.js - cancelLibrarianReservation()", () => {
  test("debe cancelar reserva usando PUT /reservations/:id", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse({
        reserva: buildReservation({
          id: 1,
          estado: "cancelada",
        }),
      }),
    );

    const result = await cancelLibrarianReservation(1);

    expect(apiFetchMock).toHaveBeenCalledWith("/reservations/1", {
      method: "PUT",
      body: JSON.stringify({
        estado: "cancelada",
      }),
    });

    expect(result.ok).toBe(true);
    expect(result.message).toBe(
      LIBRARIAN_RESERVATION_MESSAGES.reservationCanceled,
    );
    expect(result.reservation.estado).toBe("cancelada");
  });

  test("no debe llamar al backend si el ID es inválido", async () => {
    const result = await cancelLibrarianReservation("abc");

    expect(result.ok).toBe(false);
    expect(result.message).toBe(LIBRARIAN_RESERVATION_MESSAGES.validationError);
    expect(result.errors.reservationId).toBe("ID de reserva inválido.");
    expect(result.reservation).toBeNull();

    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  test("debe manejar error del backend al cancelar reserva", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse(
        {
          error: "La reserva ya fue completada",
        },
        false,
        400,
      ),
    );

    const result = await cancelLibrarianReservation(1);

    expect(result.ok).toBe(false);
    expect(result.message).toBe("La reserva ya fue completada");
    expect(result.reservation).toBeNull();
  });

  test("debe manejar error de conexión al cancelar reserva", async () => {
    apiFetchMock.mockRejectedValue(new Error("Servidor apagado"));

    const result = await cancelLibrarianReservation(1);

    expect(result.ok).toBe(false);
    expect(result.message).toBe(LIBRARIAN_RESERVATION_MESSAGES.networkError);
    expect(result.reservation).toBeNull();
  });
});

describe("librarianReservations.js - completeLibrarianReservation()", () => {
  test("debe completar reserva usando PUT /reservations/:id", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse({
        reserva: buildReservation({
          id: 1,
          estado: "completada",
        }),
      }),
    );

    const result = await completeLibrarianReservation(1);

    expect(apiFetchMock).toHaveBeenCalledWith("/reservations/1", {
      method: "PUT",
      body: JSON.stringify({
        estado: "completada",
      }),
    });

    expect(result.ok).toBe(true);
    expect(result.message).toBe(
      LIBRARIAN_RESERVATION_MESSAGES.reservationCompleted,
    );
    expect(result.reservation.estado).toBe("completada");
  });
});

describe("librarianReservations.js - rejectLoanRequest()", () => {
  test("debe rechazar solicitud usando PUT /reservations/:id", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse({
        reserva: buildReservation({
          id: 2,
          estado: "cancelada",
        }),
      }),
    );

    const result = await rejectLoanRequest(2);

    expect(apiFetchMock).toHaveBeenCalledWith("/reservations/2", {
      method: "PUT",
      body: JSON.stringify({
        estado: "cancelada",
      }),
    });

    expect(result.ok).toBe(true);
    expect(result.message).toBe(LIBRARIAN_RESERVATION_MESSAGES.requestRejected);
    expect(result.reservation.estado).toBe("cancelada");
  });
});

describe("librarianReservations.js - acceptLoanRequest()", () => {
  test("debe aceptar solicitud creando préstamo y completando reserva", async () => {
    /*
      Primera llamada:
      POST /loans

      Segunda llamada:
      PUT /reservations/:id
    */
    apiFetchMock
      .mockResolvedValueOnce(
        createMockResponse({
          prestamo: {
            id: 100,
            usuario_id: 7,
            ejemplar_id: 20,
            estado: "activo",
          },
        }),
      )
      .mockResolvedValueOnce(
        createMockResponse({
          reserva: buildReservation({
            id: 2,
            estado: "completada",
          }),
        }),
      );

    const result = await acceptLoanRequest(
      buildOnlineRequest({
        id: 2,
        usuario_id: 7,
        ejemplar_id: 20,
      }),
      2,
      {
        currentDate: new Date(2026, 5, 8),
        loanDays: 14,
      },
    );

    expect(apiFetchMock).toHaveBeenNthCalledWith(1, "/loans", {
      method: "POST",
      body: JSON.stringify({
        usuario_id: 7,
        ejemplar_id: 20,
        bibliotecario_id: 2,
        fecha_inicio: "2026-06-08",
        fecha_vencimiento: "2026-06-22",
      }),
    });

    expect(apiFetchMock).toHaveBeenNthCalledWith(2, "/reservations/2", {
      method: "PUT",
      body: JSON.stringify({
        estado: "completada",
      }),
    });

    expect(result.ok).toBe(true);
    expect(result.message).toBe(LIBRARIAN_RESERVATION_MESSAGES.requestAccepted);
    expect(result.loan.estado).toBe("activo");
    expect(result.reservation.estado).toBe("completada");
  });

  test("no debe llamar al backend si la reserva no tiene ID válido", async () => {
    const result = await acceptLoanRequest(
      buildOnlineRequest({
        id: null,
      }),
      2,
    );

    expect(result.ok).toBe(false);
    expect(result.message).toBe(LIBRARIAN_RESERVATION_MESSAGES.validationError);
    expect(result.errors.reservationId).toBe("ID de reserva inválido.");
    expect(result.loan).toBeNull();
    expect(result.reservation).toBeNull();

    expect(apiFetchMock).not.toHaveBeenCalled();
  });

test("no debe llamar al backend si la solicitud no tiene ejemplar", async () => {
  /*
    Simulamos una solicitud realmente inválida:
    sin ejemplar_id y sin ejemplar.id.
  */
  const result = await acceptLoanRequest(
    buildOnlineRequest({
      id: 2,
      ejemplar_id: null,
      ejemplar: {
        id: null,
      },
    }),
    2,
  );

  expect(result.ok).toBe(false);
  expect(result.errors.reservation).toBe("Solicitud inválida.");
  expect(result.loan).toBeNull();
  expect(result.reservation).toBeNull();

  expect(apiFetchMock).not.toHaveBeenCalled();
});

  test("debe manejar error del backend al crear préstamo", async () => {
    apiFetchMock.mockResolvedValueOnce(
      createMockResponse(
        {
          error: "El ejemplar no está disponible",
        },
        false,
        400,
      ),
    );

    const result = await acceptLoanRequest(
      buildOnlineRequest({
        id: 2,
        usuario_id: 7,
        ejemplar_id: 20,
      }),
      2,
      {
        currentDate: new Date(2026, 5, 8),
      },
    );

    expect(result.ok).toBe(false);
    expect(result.message).toBe("El ejemplar no está disponible");
    expect(result.loan).toBeNull();
    expect(result.reservation).toBeNull();

    expect(apiFetchMock).toHaveBeenCalledTimes(1);
  });

  test("debe manejar error al completar reserva después de crear préstamo", async () => {
    apiFetchMock
      .mockResolvedValueOnce(
        createMockResponse({
          prestamo: {
            id: 100,
            estado: "activo",
          },
        }),
      )
      .mockResolvedValueOnce(
        createMockResponse(
          {
            error: "No se pudo completar la reserva",
          },
          false,
          400,
        ),
      );

    const result = await acceptLoanRequest(
      buildOnlineRequest({
        id: 2,
        usuario_id: 7,
        ejemplar_id: 20,
      }),
      2,
      {
        currentDate: new Date(2026, 5, 8),
      },
    );

    expect(result.ok).toBe(false);
    expect(result.message).toBe("No se pudo completar la reserva");
    expect(result.loan.estado).toBe("activo");
    expect(result.reservation).toBeNull();

    expect(apiFetchMock).toHaveBeenCalledTimes(2);
  });

  test("debe manejar error de conexión al aceptar solicitud", async () => {
    apiFetchMock.mockRejectedValue(new Error("Servidor apagado"));

    const result = await acceptLoanRequest(
      buildOnlineRequest({
        id: 2,
        usuario_id: 7,
        ejemplar_id: 20,
      }),
      2,
    );

    expect(result.ok).toBe(false);
    expect(result.message).toBe(LIBRARIAN_RESERVATION_MESSAGES.networkError);
    expect(result.loan).toBeNull();
    expect(result.reservation).toBeNull();
  });
});