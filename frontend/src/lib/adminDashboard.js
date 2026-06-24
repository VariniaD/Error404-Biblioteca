import { apiFetch } from "./auth.js";

/*
  Módulo: adminDashboard.js

  Este archivo contiene la lógica del resumen general del panel administrador.

  Objetivo:
  - Cargar estadísticas desde el backend.
  - Normalizar los datos para evitar null, undefined o valores inválidos.
  - Preparar tarjetas listas para mostrarse en el dashboard.
*/

/*
  Mensajes centralizados del módulo.

  Ventaja:
  Si mañana queremos cambiar el mensaje de error,
  lo hacemos aquí y no en varias partes del proyecto.
*/
export const ADMIN_DASHBOARD_MESSAGES = {
  success: "Resumen cargado correctamente.",
  loadError: "No se pudo cargar el resumen del dashboard.",
  networkError: "No se pudo conectar con el servidor.",
};

/*
  Valores por defecto del resumen.

  Estos son los campos que el dashboard necesita mostrar.
  Si el backend no envía alguno, usamos 0.
*/
export const ADMIN_SUMMARY_DEFAULTS = {
  usuarios: 0,
  libros: 0,
  ejemplares: 0,
  prestamosActivos: 0,
  reservasPendientes: 0,
  multasPendientes: 0,
};

/*
  Configuración de las tarjetas del dashboard.

  Cada tarjeta tiene:
  - key: nombre del campo que viene del backend.
  - label: texto que se muestra al usuario.
  - tone: estilo visual sugerido para diferenciar tarjetas.
*/
export const ADMIN_STAT_CARD_CONFIG = [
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
];

/*
  Convierte cualquier valor recibido a número seguro.

  Casos:
  - "5"      -> 5
  - 5        -> 5
  - null     -> 0
  - undefined -> 0
  - "abc"    -> 0
  - -3       -> 0

  Para estadísticas del dashboard no queremos valores negativos.
*/
export function toSafeCount(value) {
  const numberValue = Number(value);

  if (!Number.isFinite(numberValue) || numberValue < 0) {
    return 0;
  }

  return Math.trunc(numberValue);
}

/*
  Normaliza el resumen que llega del backend.

  Esto evita que el dashboard muestre:
  - undefined
  - null
  - NaN
  - valores negativos

  Siempre devuelve la misma estructura.
*/
export function normalizeAdminSummary(summary = {}) {
  return {
    usuarios: toSafeCount(summary.usuarios),
    libros: toSafeCount(summary.libros),
    ejemplares: toSafeCount(summary.ejemplares),
    prestamosActivos: toSafeCount(summary.prestamosActivos),
    reservasPendientes: toSafeCount(summary.reservasPendientes),
    multasPendientes: toSafeCount(summary.multasPendientes),
  };
}

/*
  Construye las tarjetas del resumen.

  Recibe el resumen normalizado y devuelve un arreglo listo para pintar.

  Ejemplo:
  {
    usuarios: 1,
    libros: 8
  }

  Se convierte en:
  [
    { key: "usuarios", label: "Usuarios", value: 1, tone: "primary" },
    { key: "libros", label: "Libros", value: 8, tone: "neutral" }
  ]
*/
export function buildAdminStatCards(summary = {}) {
  const normalizedSummary = normalizeAdminSummary(summary);

  return ADMIN_STAT_CARD_CONFIG.map((card) => ({
    ...card,
    value: normalizedSummary[card.key],
  }));
}

/*
  Carga el resumen desde el backend.

  Endpoint esperado:
  GET /api/admin/summary

  Como usamos apiFetch, automáticamente se puede enviar el token
  del administrador si existe sesión.
*/
export async function loadAdminSummary() {
  try {
    const response = await apiFetch("/admin/summary");

    /*
      Intentamos leer el JSON.
      Si por alguna razón el backend no devuelve JSON válido,
      usamos un objeto vacío para no romper el frontend.
    */
    const data = await response.json().catch(() => ({}));

    /*
      Si el backend responde con error, devolvemos una respuesta controlada.
      No lanzamos error para que la pantalla pueda mostrar mensaje sin caerse.
    */
    if (!response.ok) {
      const fallbackSummary = normalizeAdminSummary(ADMIN_SUMMARY_DEFAULTS);

      return {
        ok: false,
        message: data.error || ADMIN_DASHBOARD_MESSAGES.loadError,
        summary: fallbackSummary,
        cards: buildAdminStatCards(fallbackSummary),
      };
    }

    /*
      Si todo está bien, normalizamos los datos y construimos tarjetas.
    */
    const summary = normalizeAdminSummary(data);

    return {
      ok: true,
      message: ADMIN_DASHBOARD_MESSAGES.success,
      summary,
      cards: buildAdminStatCards(summary),
    };
  } catch {
    /*
      Este caso ocurre cuando:
      - backend apagado
      - puerto incorrecto
      - error de red
    */
    const fallbackSummary = normalizeAdminSummary(ADMIN_SUMMARY_DEFAULTS);

    return {
      ok: false,
      message: ADMIN_DASHBOARD_MESSAGES.networkError,
      summary: fallbackSummary,
      cards: buildAdminStatCards(fallbackSummary),
    };
  }
}

/*
  Obtiene un valor específico del resumen.

  Es una utilidad pequeña, pero ayuda si una pantalla solo necesita un campo.
*/
export function getAdminSummaryValue(summary = {}, key = "") {
  const normalizedSummary = normalizeAdminSummary(summary);

  return normalizedSummary[key] ?? 0;
}