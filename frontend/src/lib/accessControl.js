import { getSession } from "./auth.js";

/*
  Mapa oficial de dashboards por rol.

  Esto permite centralizar a dónde debe ir cada usuario
  según su rol dentro del sistema.
*/
export const ROLE_DASHBOARDS = {
  administrador: "/admin/dashboard",
  bibliotecario: "/bibliotecario/dashboard",
  estudiante: "/estudiante/dashboard",
};

/*
  Mensajes centralizados para control de acceso.

  Sirven para mantener textos ordenados y reutilizables.
*/
export const ACCESS_MESSAGES = {
  loginRequired: "Debes iniciar sesión para acceder a esta sección.",
  roleDenied: "No tienes permisos para acceder a esta sección.",
  allowed: "Acceso permitido.",
};

/*
  Tipos usados por JSDoc.

  Aunque este archivo sea .js, VS Code y Astro pueden leer estos comentarios
  para entender mejor qué tipo de datos espera cada función.

  Esto evita errores como:
  Type 'string[]' is not assignable to type 'never[]'
*/

/**
 * @typedef {Object} AccessSession
 * @property {number|string} [id]
 * @property {string} role
 * @property {string} [dashboard]
 * @property {string} [token]
 */

/**
 * @typedef {Object} RouteAccessOptions
 * @property {AccessSession|null} [session]
 * @property {string[]} [allowedRoles]
 * @property {string} [currentPath]
 */

/**
 * @typedef {Object} SimpleAccessOptions
 * @property {AccessSession|null} [session]
 * @property {string[]} [allowedRoles]
 */

/*
  Normaliza una ruta.

  Ejemplos:
  ""          -> "/"
  null        -> "/"
  "/admin"   -> "/admin"
*/
export function normalizePath(path = "/") {
  const value = String(path || "").trim();

  return value || "/";
}

/*
  Verifica si una ruta interna es segura.

  Permitimos:
  /admin/dashboard
  /catalogo/detalle?id=5

  No permitimos:
  https://sitio-externo.com
  //sitio-externo.com

  Esto evita redirecciones peligrosas.
*/
export function isSafeInternalPath(path) {
  const value = String(path || "").trim();

  return value.startsWith("/") && !value.startsWith("//");
}

/*
  Construye la URL de login con parámetro next.

  Esto permite que, después de iniciar sesión,
  el usuario pueda volver a la página que intentó abrir.

  Ejemplo:
  buildLoginRedirect("/admin/dashboard")
  → /login?next=%2Fadmin%2Fdashboard
*/
export function buildLoginRedirect(currentPath = "/") {
  const safePath = isSafeInternalPath(currentPath)
    ? normalizePath(currentPath)
    : "/";

  return `/login?next=${encodeURIComponent(safePath)}`;
}

/*
  Verifica si existe una sesión válida.

  Para esta lógica exigimos:
  - que exista un objeto session
  - que tenga role

  No exigimos token aquí porque auth.js ya se encarga de token/apiFetch.
*/
export function hasValidSession(session) {
  return !!session && typeof session === "object" && !!session.role;
}

/*
  Devuelve el dashboard correspondiente a una sesión.

  Prioridad:
  1. session.dashboard si existe.
  2. dashboard según session.role.
  3. "/" si no se puede determinar.
*/
export function getDashboardBySession(session) {
  if (!hasValidSession(session)) {
    return "/";
  }

  if (session.dashboard && isSafeInternalPath(session.dashboard)) {
    return session.dashboard;
  }

  return ROLE_DASHBOARDS[session.role] || "/";
}

/**
 * Verifica si un rol está permitido.
 *
 * @param {string} role
 * @param {string[]} allowedRoles
 * @returns {boolean}
 */
export function isRoleAllowed(role, allowedRoles = []) {
  if (!Array.isArray(allowedRoles) || allowedRoles.length === 0) {
    return true;
  }

  return allowedRoles.includes(role);
}

/**
 * Evalúa si un usuario puede acceder a una ruta protegida.
 *
 * @param {RouteAccessOptions} options
 * @returns {{
 *   allowed: boolean,
 *   reason: string,
 *   message: string,
 *   redirectTo: string|null
 * }}
 */
export function evaluateRouteAccess({
  session = getSession(),
  allowedRoles = [],
  currentPath = "/",
} = {}) {
  if (!hasValidSession(session)) {
    return {
      allowed: false,
      reason: "not_authenticated",
      message: ACCESS_MESSAGES.loginRequired,
      redirectTo: buildLoginRedirect(currentPath),
    };
  }

  if (!isRoleAllowed(session.role, allowedRoles)) {
    return {
      allowed: false,
      reason: "role_denied",
      message: ACCESS_MESSAGES.roleDenied,
      redirectTo: getDashboardBySession(session),
    };
  }

  return {
    allowed: true,
    reason: "allowed",
    message: ACCESS_MESSAGES.allowed,
    redirectTo: null,
  };
}

/**
 * Retorna true/false según si el usuario puede acceder.
 *
 * @param {SimpleAccessOptions} options
 * @returns {boolean}
 */
export function canAccessRoute({
  session = getSession(),
  allowedRoles = [],
} = {}) {
  return evaluateRouteAccess({
    session,
    allowedRoles,
  }).allowed;
}

/**
 * Define si una opción del menú debe mostrarse según el rol.
 *
 * @param {SimpleAccessOptions} options
 * @returns {boolean}
 */
export function shouldShowMenuItem({
  session = getSession(),
  allowedRoles = [],
} = {}) {
  if (!hasValidSession(session)) {
    return false;
  }

  return isRoleAllowed(session.role, allowedRoles);
}
/*
  Devuelve una configuración común para cada tipo de rol.

  Sirve para centralizar permisos por área.
*/
export function getRoleAccessConfig(role) {
  const configs = {
    administrador: {
      dashboard: ROLE_DASHBOARDS.administrador,
      allowedSections: ["admin", "catalogo", "usuarios", "reportes"],
    },
    bibliotecario: {
      dashboard: ROLE_DASHBOARDS.bibliotecario,
      allowedSections: ["bibliotecario", "prestamos", "reservas"],
    },
    estudiante: {
      dashboard: ROLE_DASHBOARDS.estudiante,
      allowedSections: ["estudiante", "reservas", "prestamos", "historial"],
    },
  };

  return (
    configs[role] || {
      dashboard: "/",
      allowedSections: [],
    }
  );
}