import { apiFetch } from "./auth.js";

/*
  FASE ESTUDIANTE 1: Gestión de reservas

  Este archivo contiene la lógica reutilizable para las reservas del estudiante.

  La idea es que estudiante/dashboard.astro no tenga toda la lógica mezclada.
  La vista solo debe:
  - mostrar datos,
  - escuchar botones,
  - llamar funciones.

  Este archivo se encarga de:
  - cargar reservas desde el backend,
  - normalizar datos,
  - identificar reservas activas,
  - preparar datos para la vista de inicio,
  - cancelar reservas,
  - manejar errores.
*/

/*
  Estados posibles de una reserva.

  Según el backend actual, las reservas pueden manejar estados como:
  - pendiente
  - disponible
  - completada
  - cancelada
*/
export const STUDENT_RESERVATION_STATES = [
  "pendiente",
  "disponible",
  "completada",
  "cancelada",
];

/*
  Mensajes centralizados del módulo.

  Esto ayuda a no repetir textos en varias funciones.
*/
export const STUDENT_RESERVATION_MESSAGES = {
  reservationsLoaded: "Reservas cargadas correctamente.",
  reservationCancelled: "Reserva cancelada correctamente.",
  validationError: "Revisa los datos de la reserva.",
  loadError: "No se pudieron cargar tus reservas.",
  cancelError: "No se pudo cancelar la reserva.",
  networkError: "No se pudo conectar con el servidor.",
};

/*
  Convierte cualquier valor a texto seguro.

  Ejemplos:
  null        -> ""
  undefined   -> ""
  " Libro "   -> "Libro"

  Esto evita errores cuando el backend devuelve campos vacíos.
*/
export function toSafeText(value, fallback = "") {
  if (value === null || value === undefined) return fallback;

  return String(value).trim();
}

/*
  Convierte cualquier valor a ID válido.

  Solo acepta números enteros positivos.
  Si el valor es inválido, devuelve null.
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

  Algunas respuestas del backend podrían venir vacías o con formato inesperado.
  Con esta función evitamos que el frontend se rompa por un .json().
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

  El backend puede responder:
  { error: "mensaje" }
  o
  { message: "mensaje" }

  Si no viene nada, usamos un mensaje por defecto.
*/
function getErrorMessage(data, fallback) {
  return data?.error || data?.message || fallback;
}

/*
  Normaliza un libro dentro de una reserva.

  El backend suele devolver:
  reserva.libro.titulo
  reserva.libro.autor

  Pero normalizamos para que la vista no falle si algo llega incompleto.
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
  Normaliza un ejemplar dentro de una reserva.

  No todas las reservas tienen ejemplar asignado.
  Por ejemplo:
  - pendiente: puede no tener ejemplar.
  - disponible: normalmente ya tiene ejemplar reservado.
*/
export function normalizeReservationCopy(copy = {}) {
  return {
    id: toSafeId(copy.id),
    codigo: toSafeText(copy.codigo),
    estado: toSafeText(copy.estado),
  };
}

/*
  Normaliza una reserva.

  Esto deja la reserva con una estructura estable para toda la vista.
*/
export function normalizeStudentReservation(reservation = {}) {
  const estado = toSafeText(reservation.estado, "pendiente");
  const safeEstado = STUDENT_RESERVATION_STATES.includes(estado)
    ? estado
    : "pendiente";

  const libro = normalizeReservationBook(reservation.libro || {});
  const ejemplar = reservation.ejemplar
    ? normalizeReservationCopy(reservation.ejemplar)
    : null;

  return {
    id: toSafeId(reservation.id),
    usuario_id: toSafeId(reservation.usuario_id),
    libro_id: toSafeId(reservation.libro_id ?? libro.id),
    ejemplar_id: toSafeId(reservation.ejemplar_id ?? ejemplar?.id),
    estado: safeEstado,
    fecha_reserva: reservation.fecha_reserva || null,
    fecha_expiracion: reservation.fecha_expiracion || null,
    notificado: Boolean(reservation.notificado),
    libro,
    ejemplar,
    createdAt: reservation.createdAt || null,
    updatedAt: reservation.updatedAt || null,
  };
}

/*
  Indica si una reserva sigue activa para el estudiante.

  Para el dashboard del estudiante consideramos activas:
  - pendiente: está esperando disponibilidad.
  - disponible: ya puede recoger o pasar a préstamo.
*/
export function isActiveReservation(reservation = {}) {
  const normalized = normalizeStudentReservation(reservation);

  return ["pendiente", "disponible"].includes(normalized.estado);
}

/*
  Indica si el estudiante puede cancelar una reserva.

  Regla de negocio:
  El estudiante puede cancelar reservas activas.
*/
export function canCancelReservation(reservation = {}) {
  const normalized = normalizeStudentReservation(reservation);

  return ["pendiente", "disponible"].includes(normalized.estado);
}

/*
  Devuelve una etiqueta entendible para mostrar en pantalla.

  En vez de mostrar solo "pendiente" o "disponible",
  mostramos texto más amigable para el estudiante.
*/
export function getReservationStatusLabel(estado) {
  const safeEstado = toSafeText(estado);

  const labels = {
    pendiente: "En espera",
    disponible: "Disponible para recoger",
    completada: "Completada",
    cancelada: "Cancelada",
  };

  return labels[safeEstado] || "En espera";
}

/*
  Devuelve el tono visual de la reserva.

  Esto sirve para la tarjeta de inicio:
  - ready: disponible para recoger
  - waiting: pendiente
  - done: completada
  - cancelled: cancelada
*/
export function getReservationTone(estado) {
  const safeEstado = toSafeText(estado);

  const tones = {
    pendiente: "waiting",
    disponible: "ready",
    completada: "done",
    cancelada: "cancelled",
  };

  return tones[safeEstado] || "waiting";
}

/*
  Filtra reservas activas.

  Esta función será útil para el inicio del dashboard,
  donde solo queremos mostrar reservas pendientes o disponibles.
*/
export function getActiveReservations(reservations = []) {
  const safeReservations = Array.isArray(reservations) ? reservations : [];

  return safeReservations
    .map(normalizeStudentReservation)
    .filter(isActiveReservation);
}

/*
  Prepara reservas para la sección pequeña del inicio.

  En el home no necesitamos todos los datos.
  Solo necesitamos:
  - título,
  - autor,
  - estado legible,
  - tono visual.
*/
export function buildHomeReservationItems(reservations = [], limit = 3) {
  const activeReservations = getActiveReservations(reservations);

  return activeReservations.slice(0, limit).map((reservation) => ({
    id: reservation.id,
    title: reservation.libro.titulo,
    author: reservation.libro.autor,
    status: getReservationStatusLabel(reservation.estado),
    tone: getReservationTone(reservation.estado),
  }));
}

/*
  Valida el ID de usuario.

  Para cargar reservas necesitamos saber qué estudiante está logueado.
*/
export function validateUserId(userId) {
  const safeUserId = toSafeId(userId);

  if (!safeUserId) {
    return {
      ok: false,
      userId: null,
      message: "ID de usuario inválido.",
    };
  }

  return {
    ok: true,
    userId: safeUserId,
    message: "ID válido.",
  };
}

/*
  Valida el ID de reserva.

  Para cancelar una reserva necesitamos un ID válido.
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
  Carga reservas del estudiante.

  Endpoint real:
  GET /api/reservations/usuario/:usuarioId

  Devuelve:
  {
    ok,
    message,
    reservations
  }
*/
export async function loadStudentReservations(userId) {
  const validation = validateUserId(userId);

  if (!validation.ok) {
    return {
      ok: false,
      message: STUDENT_RESERVATION_MESSAGES.validationError,
      errors: {
        userId: validation.message,
      },
      reservations: [],
    };
  }

  try {
    const response = await apiFetch(
      `/reservations/usuario/${validation.userId}`,
    );

    const data = await readJsonSafe(response);

    if (!response.ok) {
      return {
        ok: false,
        message: getErrorMessage(data, STUDENT_RESERVATION_MESSAGES.loadError),
        errors: {},
        reservations: [],
      };
    }

    const reservations = Array.isArray(data)
      ? data.map(normalizeStudentReservation)
      : [];

    return {
      ok: true,
      message: STUDENT_RESERVATION_MESSAGES.reservationsLoaded,
      errors: {},
      reservations,
    };
  } catch {
    return {
      ok: false,
      message: STUDENT_RESERVATION_MESSAGES.networkError,
      errors: {},
      reservations: [],
    };
  }
}

/*
  Cancela una reserva del estudiante.

  Endpoint real:
  PUT /api/reservations/:id

  El backend permite que el estudiante actualice su reserva solo a:
  estado = "cancelada"

  Por eso enviamos únicamente:
  { estado: "cancelada" }
*/
export async function cancelStudentReservation(reservationId) {
  const validation = validateReservationId(reservationId);

  if (!validation.ok) {
    return {
      ok: false,
      message: STUDENT_RESERVATION_MESSAGES.validationError,
      errors: {
        reservationId: validation.message,
      },
      reservation: null,
    };
  }

  try {
    const response = await apiFetch(
      `/reservations/${validation.reservationId}`,
      {
        method: "PUT",
        body: JSON.stringify({
          estado: "cancelada",
        }),
      },
    );

    const data = await readJsonSafe(response);

    if (!response.ok) {
      return {
        ok: false,
        message: getErrorMessage(data, STUDENT_RESERVATION_MESSAGES.cancelError),
        errors: {},
        reservation: null,
      };
    }

    return {
      ok: true,
      message: STUDENT_RESERVATION_MESSAGES.reservationCancelled,
      errors: {},
      reservation: normalizeStudentReservation(data),
    };
  } catch {
    return {
      ok: false,
      message: STUDENT_RESERVATION_MESSAGES.networkError,
      errors: {},
      reservation: null,
    };
  }
}