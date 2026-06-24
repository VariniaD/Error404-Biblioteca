import { apiFetch } from "./auth.js";

/*
  FASE BIBLIOTECARIO 2: Gestión de reservas y solicitudes online

  Este archivo contiene la lógica reutilizable para:
  - cargar reservas,
  - separar reservas normales de solicitudes online,
  - filtrar reservas por estado,
  - cancelar reservas,
  - completar reservas,
  - aceptar solicitudes online,
  - rechazar solicitudes online.

  La vista bibliotecario/dashboard.astro no debería decidir todas estas reglas.
  La vista solo debería:
  - mostrar datos,
  - escuchar clics,
  - llamar funciones de este módulo.
*/

/*
  Estados permitidos para reservas según el flujo del sistema:

  pendiente   -> reserva creada y pendiente de gestión
  disponible  -> solicitud online lista para ser aceptada como préstamo
  completada  -> reserva finalizada o convertida en préstamo
  cancelada   -> reserva rechazada o cancelada
*/
export const LIBRARIAN_RESERVATION_STATES = [
  "pendiente",
  "disponible",
  "completada",
  "cancelada",
];

/*
  Mensajes centralizados del módulo.

  Esto evita repetir textos en varias partes del dashboard.
*/
export const LIBRARIAN_RESERVATION_MESSAGES = {
  reservationsLoaded: "Reservas cargadas correctamente.",
  reservationCanceled: "Reserva cancelada correctamente.",
  reservationCompleted: "Reserva completada correctamente.",
  requestAccepted: "Solicitud aceptada, préstamo creado correctamente.",
  requestRejected: "Solicitud rechazada correctamente.",
  validationError: "Revisa los datos de la reserva.",
  loadError: "No se pudieron cargar las reservas.",
  cancelError: "No se pudo cancelar la reserva.",
  completeError: "No se pudo completar la reserva.",
  acceptError: "No se pudo aceptar la solicitud.",
  rejectError: "No se pudo rechazar la solicitud.",
  createLoanError: "No se pudo crear el préstamo.",
  networkError: "No se pudo conectar con el servidor.",
};

/*
  Convierte cualquier valor a texto seguro.

  Ejemplos:
  null        -> ""
  undefined   -> ""
  " Libro "   -> "Libro"
*/
export function toSafeText(value, fallback = "") {
  if (value === null || value === undefined) return fallback;

  return String(value).trim();
}

/*
  Convierte cualquier valor a ID seguro.

  Solo acepta enteros positivos.
*/
export function toSafeId(value) {
  const numberValue = Number(value);

  if (!Number.isInteger(numberValue) || numberValue <= 0) {
    return null;
  }

  return numberValue;
}

/*
  Lee JSON de forma segura.

  Si el backend responde vacío o con algo inesperado,
  evitamos que response.json() rompa el frontend.
*/
async function readJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

/*
  Obtiene un mensaje de error entendible.

  El backend puede devolver:
  { error: "mensaje" }
  o
  { message: "mensaje" }

  Si no existe ninguno, usamos el mensaje fallback.
*/
function getErrorMessage(data, fallback) {
  return data?.error || data?.message || fallback;
}

/*
  Convierte una fecha a formato YYYY-MM-DD usando fecha local.

  No usamos toISOString().split("T")[0] porque puede moverse un día
  dependiendo de la zona horaria.

  Este formato sirve para enviar fechas al backend.
*/
export function toDateInputValue(date = new Date()) {
  const safeDate = new Date(date);

  if (Number.isNaN(safeDate.getTime())) return "";

  const year = safeDate.getFullYear();
  const month = String(safeDate.getMonth() + 1).padStart(2, "0");
  const day = String(safeDate.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

/*
  Suma días a una fecha.

  Lo usamos para calcular la fecha de vencimiento del préstamo.
*/
export function addDays(date = new Date(), days = 0) {
  const safeDate = new Date(date);

  if (Number.isNaN(safeDate.getTime())) {
    return new Date();
  }

  const result = new Date(safeDate);
  result.setDate(result.getDate() + days);

  return result;
}

/*
  Normaliza el usuario asociado a una reserva.

  El backend suele devolver:
  reserva.usuario.nombre
  reserva.usuario.apellido
*/
export function normalizeReservationUser(user = {}) {
  return {
    id: toSafeId(user.id),
    nombre: toSafeText(user.nombre, "Usuario"),
    apellido: toSafeText(user.apellido),
    correo: toSafeText(user.correo),
    matricula: toSafeText(user.matricula),
  };
}

/*
  Normaliza el libro asociado a una reserva.
*/
export function normalizeReservationBook(book = {}) {
  return {
    id: toSafeId(book.id),
    titulo: toSafeText(book.titulo, "Libro sin título"),
    autor: toSafeText(book.autor, "Autor no registrado"),
    isbn: toSafeText(book.isbn),
    imagen_url: toSafeText(book.imagen_url),
  };
}

/*
  Normaliza el ejemplar asociado a la reserva.

  El ejemplar es importante cuando una solicitud online
  se convierte en préstamo.
*/
export function normalizeReservationCopy(copy = {}) {
  return {
    id: toSafeId(copy.id),
    libro_id: toSafeId(copy.libro_id),
    codigo: toSafeText(copy.codigo),
    estado: toSafeText(copy.estado),
  };
}

/*
  Normaliza una reserva completa.

  Esto nos permite trabajar siempre con una estructura estable,
  aunque el backend devuelva algún campo incompleto.
*/
export function normalizeLibrarianReservation(reservation = {}) {
  const estado = toSafeText(reservation.estado, "pendiente");

  const safeEstado = LIBRARIAN_RESERVATION_STATES.includes(estado)
    ? estado
    : "pendiente";

  const usuario = normalizeReservationUser(reservation.usuario || {});
  const libro = normalizeReservationBook(reservation.libro || {});
  const ejemplar = normalizeReservationCopy(reservation.ejemplar || {});

  return {
    id: toSafeId(reservation.id),
    usuario_id: toSafeId(reservation.usuario_id ?? usuario.id),
    libro_id: toSafeId(reservation.libro_id ?? libro.id),
    ejemplar_id: toSafeId(reservation.ejemplar_id ?? ejemplar.id),
    fecha_reserva: reservation.fecha_reserva || null,
    fecha_expiracion: reservation.fecha_expiracion || null,
    estado: safeEstado,
    usuario,
    libro,
    ejemplar,
    createdAt: reservation.createdAt || null,
    updatedAt: reservation.updatedAt || null,
  };
}

/*
  Valida el ID de una reserva.

  Lo usamos antes de cancelar, completar, aceptar o rechazar.
*/
export function validateReservationId(reservationId) {
  const safeReservationId = toSafeId(reservationId);

  if (!safeReservationId) {
    return {
      ok: false,
      reservationId: null,
      message: "ID de reserva inválido.",
    };
  }

  return {
    ok: true,
    reservationId: safeReservationId,
    message: "ID válido.",
  };
}

/*
  Valida el ID del bibliotecario.

  Para aceptar una solicitud y crear un préstamo,
  necesitamos registrar qué bibliotecario realizó la operación.
*/
export function validateLibrarianId(librarianId) {
  const safeLibrarianId = toSafeId(librarianId);

  if (!safeLibrarianId) {
    return {
      ok: false,
      librarianId: null,
      message: "ID de bibliotecario inválido.",
    };
  }

  return {
    ok: true,
    librarianId: safeLibrarianId,
    message: "ID válido.",
  };
}

/*
  Devuelve una etiqueta entendible para mostrar en pantalla.
*/
export function getReservationStatusLabel(estado) {
  const safeEstado = toSafeText(estado);

  const labels = {
    pendiente: "Pendiente",
    disponible: "Disponible",
    completada: "Completada",
    cancelada: "Cancelada",
  };

  return labels[safeEstado] || "Pendiente";
}

/*
  Devuelve un tono sugerido para badges.

  Luego el dashboard puede convertir esto a clases visuales.
*/
export function getReservationStatusTone(estado) {
  const safeEstado = toSafeText(estado);

  const tones = {
    pendiente: "yellow",
    disponible: "blue",
    completada: "gray",
    cancelada: "red",
  };

  return tones[safeEstado] || "gray";
}

/*
  Indica si una reserva representa una solicitud online.

  En el dashboard actual se está usando:
  estado === "disponible"
  para identificar solicitudes online.
*/
export function isOnlineLoanRequest(reservation = {}) {
  const normalized = normalizeLibrarianReservation(reservation);

  return normalized.estado === "disponible";
}

/*
  Indica si una reserva debe mostrarse en la tabla normal de reservas.

  Excluimos "disponible" porque ese estado se muestra en solicitudes online.
*/
export function isVisibleReservation(reservation = {}) {
  return !isOnlineLoanRequest(reservation);
}

/*
  Devuelve solo reservas normales.

  Se excluyen las solicitudes online.
*/
export function getVisibleReservations(reservations = []) {
  const safeReservations = Array.isArray(reservations)
    ? reservations.map(normalizeLibrarianReservation)
    : [];

  return safeReservations.filter(isVisibleReservation);
}

/*
  Devuelve solo solicitudes online.

  Se consideran solicitudes online las reservas con estado "disponible".
*/
export function getOnlineLoanRequests(reservations = []) {
  const safeReservations = Array.isArray(reservations)
    ? reservations.map(normalizeLibrarianReservation)
    : [];

  return safeReservations.filter(isOnlineLoanRequest);
}

/*
  Indica si una reserva puede cancelarse.

  Regla:
  - Solo se puede cancelar si está pendiente.
*/
export function canCancelReservation(reservation = {}) {
  const normalized = normalizeLibrarianReservation(reservation);

  return normalized.estado === "pendiente";
}

/*
  Indica si una reserva puede completarse.

  Regla:
  - Se puede completar si está disponible.
*/
export function canCompleteReservation(reservation = {}) {
  const normalized = normalizeLibrarianReservation(reservation);

  return normalized.estado === "disponible";
}

/*
  Indica si una solicitud online puede aceptarse.

  Regla:
  - debe estar disponible,
  - debe tener usuario,
  - debe tener ejemplar.
*/
export function canAcceptLoanRequest(reservation = {}) {
  const normalized = normalizeLibrarianReservation(reservation);

  return (
    normalized.estado === "disponible" &&
    Boolean(normalized.usuario_id) &&
    Boolean(normalized.ejemplar_id)
  );
}

/*
  Indica si una solicitud online puede rechazarse.

  Regla:
  - debe estar disponible.
*/
export function canRejectLoanRequest(reservation = {}) {
  const normalized = normalizeLibrarianReservation(reservation);

  return normalized.estado === "disponible";
}

/*
  Filtra reservas por estado.

  Si estado viene vacío o "todos", devuelve todas.
*/
export function filterLibrarianReservations(reservations = [], filters = {}) {
  const safeReservations = Array.isArray(reservations)
    ? reservations.map(normalizeLibrarianReservation)
    : [];

  const estado = toSafeText(filters.estado).toLowerCase();

  if (!estado || estado === "todos") {
    return safeReservations;
  }

  return safeReservations.filter((reservation) => reservation.estado === estado);
}

/*
  Prepara filas para la tabla de reservas.

  La vista puede usar estas filas sin volver a calcular permisos.
*/
export function buildReservationRows(reservations = []) {
  const safeReservations = Array.isArray(reservations)
    ? reservations.map(normalizeLibrarianReservation)
    : [];

  return safeReservations.map((reservation) => ({
    id: reservation.id,
    usuario: `${reservation.usuario.nombre} ${reservation.usuario.apellido}`.trim(),
    correo: reservation.usuario.correo,
    libro: reservation.libro.titulo,
    estado: reservation.estado,
    estadoLabel: getReservationStatusLabel(reservation.estado),
    estadoTone: getReservationStatusTone(reservation.estado),
    fechaReserva: reservation.fecha_reserva,
    fechaExpiracion: reservation.fecha_expiracion,
    canCancel: canCancelReservation(reservation),
    canComplete: canCompleteReservation(reservation),
  }));
}

/*
  Prepara filas para la tabla de solicitudes online.

  La solicitud online es una reserva con estado "disponible".
*/
export function buildLoanRequestRows(requests = []) {
  const safeRequests = Array.isArray(requests)
    ? requests.map(normalizeLibrarianReservation)
    : [];

  return safeRequests.map((request) => ({
    id: request.id,
    usuarioId: request.usuario_id,
    ejemplarId: request.ejemplar_id,
    usuario: `${request.usuario.nombre} ${request.usuario.apellido}`.trim(),
    correo: request.usuario.correo,
    libro: request.libro.titulo,
    ejemplar: request.ejemplar.codigo || request.ejemplar_id,
    fechaSolicitud: request.fecha_reserva,
    estado: request.estado,
    estadoLabel: "Pendiente",
    canAccept: canAcceptLoanRequest(request),
    canReject: canRejectLoanRequest(request),
  }));
}

/*
  Construye el payload para crear un préstamo desde una solicitud online.

  Por defecto:
  - fecha_inicio = hoy
  - fecha_vencimiento = hoy + 14 días
*/
export function buildLoanPayloadFromRequest(
  reservation = {},
  librarianId,
  options = {},
) {
  const {
    currentDate = new Date(),
    loanDays = 14,
  } = options;

  const normalized = normalizeLibrarianReservation(reservation);
  const librarianValidation = validateLibrarianId(librarianId);

  if (!canAcceptLoanRequest(normalized)) {
    return {
      ok: false,
      message: "La solicitud no tiene los datos necesarios para crear préstamo.",
      payload: null,
      errors: {
        reservation: "Solicitud inválida.",
      },
    };
  }

  if (!librarianValidation.ok) {
    return {
      ok: false,
      message: LIBRARIAN_RESERVATION_MESSAGES.validationError,
      payload: null,
      errors: {
        librarianId: librarianValidation.message,
      },
    };
  }

  const fechaInicio = toDateInputValue(currentDate);
  const fechaVencimiento = toDateInputValue(addDays(currentDate, loanDays));

  return {
    ok: true,
    message: "Payload válido.",
    errors: {},
    payload: {
      usuario_id: normalized.usuario_id,
      ejemplar_id: normalized.ejemplar_id,
      bibliotecario_id: librarianValidation.librarianId,
      fecha_inicio: fechaInicio,
      fecha_vencimiento: fechaVencimiento,
    },
  };
}

/*
  Carga todas las reservas del sistema.

  Endpoint real:
  GET /api/reservations

  Luego la vista puede separar:
  - reservas normales con getVisibleReservations()
  - solicitudes online con getOnlineLoanRequests()
*/
export async function loadLibrarianReservations() {
  try {
    const response = await apiFetch("/reservations");
    const data = await readJsonSafe(response);

    if (!response.ok) {
      return {
        ok: false,
        message: getErrorMessage(
          data,
          LIBRARIAN_RESERVATION_MESSAGES.loadError,
        ),
        errors: {},
        reservations: [],
      };
    }

    const reservations = Array.isArray(data)
      ? data.map(normalizeLibrarianReservation)
      : [];

    return {
      ok: true,
      message: LIBRARIAN_RESERVATION_MESSAGES.reservationsLoaded,
      errors: {},
      reservations,
    };
  } catch {
    return {
      ok: false,
      message: LIBRARIAN_RESERVATION_MESSAGES.networkError,
      errors: {},
      reservations: [],
    };
  }
}

/*
  Actualiza el estado de una reserva.

  Esta función interna evita repetir código en:
  - cancelar,
  - completar,
  - rechazar.
*/
async function updateReservationStatus(reservationId, estado, fallbackError) {
  const validation = validateReservationId(reservationId);

  if (!validation.ok) {
    return {
      ok: false,
      message: LIBRARIAN_RESERVATION_MESSAGES.validationError,
      errors: {
        reservationId: validation.message,
      },
      reservation: null,
    };
  }

  try {
    const response = await apiFetch(`/reservations/${validation.reservationId}`, {
      method: "PUT",
      body: JSON.stringify({
        estado,
      }),
    });

    const data = await readJsonSafe(response);

    if (!response.ok) {
      return {
        ok: false,
        message: getErrorMessage(data, fallbackError),
        errors: {},
        reservation: null,
      };
    }

    return {
      ok: true,
      message: "Estado actualizado correctamente.",
      errors: {},
      reservation: normalizeLibrarianReservation(data.reserva || data),
    };
  } catch {
    return {
      ok: false,
      message: LIBRARIAN_RESERVATION_MESSAGES.networkError,
      errors: {},
      reservation: null,
    };
  }
}

/*
  Cancela una reserva pendiente.

  Endpoint:
  PUT /api/reservations/:id

  Payload:
  { estado: "cancelada" }
*/
export async function cancelLibrarianReservation(reservationId) {
  const result = await updateReservationStatus(
    reservationId,
    "cancelada",
    LIBRARIAN_RESERVATION_MESSAGES.cancelError,
  );

  if (!result.ok) return result;

  return {
    ...result,
    message: LIBRARIAN_RESERVATION_MESSAGES.reservationCanceled,
  };
}

/*
  Completa una reserva.

  Endpoint:
  PUT /api/reservations/:id

  Payload:
  { estado: "completada" }
*/
export async function completeLibrarianReservation(reservationId) {
  const result = await updateReservationStatus(
    reservationId,
    "completada",
    LIBRARIAN_RESERVATION_MESSAGES.completeError,
  );

  if (!result.ok) return result;

  return {
    ...result,
    message: LIBRARIAN_RESERVATION_MESSAGES.reservationCompleted,
  };
}

/*
  Rechaza una solicitud online.

  En el flujo actual, rechazar equivale a cambiar la reserva a "cancelada".
*/
export async function rejectLoanRequest(reservationId) {
  const result = await updateReservationStatus(
    reservationId,
    "cancelada",
    LIBRARIAN_RESERVATION_MESSAGES.rejectError,
  );

  if (!result.ok) return result;

  return {
    ...result,
    message: LIBRARIAN_RESERVATION_MESSAGES.requestRejected,
  };
}

/*
  Acepta una solicitud online y la convierte en préstamo.

  Flujo:
  1. Valida que la solicitud tenga usuario y ejemplar.
  2. Crea préstamo con POST /loans.
  3. Marca la reserva como completada con PUT /reservations/:id.

  Nota importante:
  La operación idealmente debería ser una transacción en backend.
  Como el dashboard actual lo hace desde frontend, aquí centralizamos
  ese flujo para que no quede mezclado en la vista.
*/
export async function acceptLoanRequest(reservation, librarianId, options = {}) {
  const normalized = normalizeLibrarianReservation(reservation);

  const reservationValidation = validateReservationId(normalized.id);

  if (!reservationValidation.ok) {
    return {
      ok: false,
      message: LIBRARIAN_RESERVATION_MESSAGES.validationError,
      errors: {
        reservationId: reservationValidation.message,
      },
      loan: null,
      reservation: null,
    };
  }

  const payloadResult = buildLoanPayloadFromRequest(
    normalized,
    librarianId,
    options,
  );

  if (!payloadResult.ok) {
    return {
      ok: false,
      message: payloadResult.message,
      errors: payloadResult.errors,
      loan: null,
      reservation: null,
    };
  }

  try {
    /*
      Primero creamos el préstamo.
    */
    const loanResponse = await apiFetch("/loans", {
      method: "POST",
      body: JSON.stringify(payloadResult.payload),
    });

    const loanData = await readJsonSafe(loanResponse);

    if (!loanResponse.ok) {
      return {
        ok: false,
        message: getErrorMessage(
          loanData,
          LIBRARIAN_RESERVATION_MESSAGES.createLoanError,
        ),
        errors: {},
        loan: null,
        reservation: null,
      };
    }

    /*
      Luego marcamos la solicitud como completada.
    */
    const reservationResponse = await apiFetch(
      `/reservations/${reservationValidation.reservationId}`,
      {
        method: "PUT",
        body: JSON.stringify({
          estado: "completada",
        }),
      },
    );

    const reservationData = await readJsonSafe(reservationResponse);

    if (!reservationResponse.ok) {
      return {
        ok: false,
        message: getErrorMessage(
          reservationData,
          LIBRARIAN_RESERVATION_MESSAGES.completeError,
        ),
        errors: {},
        loan: loanData.prestamo || loanData,
        reservation: null,
      };
    }

    return {
      ok: true,
      message: LIBRARIAN_RESERVATION_MESSAGES.requestAccepted,
      errors: {},
      loan: loanData.prestamo || loanData,
      reservation: normalizeLibrarianReservation(
        reservationData.reserva || reservationData,
      ),
    };
  } catch {
    return {
      ok: false,
      message: LIBRARIAN_RESERVATION_MESSAGES.networkError,
      errors: {},
      loan: null,
      reservation: null,
    };
  }
}