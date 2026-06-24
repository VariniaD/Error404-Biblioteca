import { getSession } from "./auth.js";

/*
  Nombre oficial del sistema.

  Lo centralizamos aquí para evitar tener "Biblioteca XYZ"
  escrito manualmente en varios lugares.
*/
export const APP_BRAND_NAME = "Biblioteca XYZ";

/*
  Rutas principales públicas.

  Estas son las opciones que debe ver un visitante antes de iniciar sesión.
*/
export const PUBLIC_NAV_LINKS = [
  {
    label: "Inicio",
    href: "/",
  },
  {
    label: "Catálogo",
    href: "/catalogo",
  },
];

/*
  Mapa de dashboards por rol.

  Lo usamos como respaldo si la sesión tiene role,
  pero no trae dashboard.
*/
export const ROLE_DASHBOARDS = {
  administrador: "/admin/dashboard",
  bibliotecario: "/bibliotecario/dashboard",
  estudiante: "/estudiante/dashboard",
};

/*
  Normaliza una ruta.

  Ejemplo:
  ""        -> "/"
  "/login" -> "/login"

  Esto ayuda a comparar rutas sin rompernos por valores vacíos.
*/
export function normalizePath(path = "/") {
  const value = String(path || "").trim();

  return value || "/";
}

/*
  Determina si un link debe marcarse como activo.

  Reglas:
  - Inicio "/" solo está activo si la ruta actual es exactamente "/".
  - Catálogo está activo si la ruta actual empieza con "/catalogo".
    Esto permite que también esté activo en:
    /catalogo/detalle?id=5
*/
export function isActiveNavLink(currentPath = "/", href = "/") {
  const current = normalizePath(currentPath);
  const target = normalizePath(href);

  if (target === "/") {
    return current === "/";
  }

  return current === target || current.startsWith(`${target}/`);
}

/*
  Construye los links públicos con su estado activo.

  Ejemplo:
  getPublicNavLinks("/catalogo")
  devuelve:
  [
    { label: "Inicio", href: "/", active: false },
    { label: "Catálogo", href: "/catalogo", active: true }
  ]
*/
export function getPublicNavLinks(currentPath = "/") {
  return PUBLIC_NAV_LINKS.map((link) => ({
    ...link,
    active: isActiveNavLink(currentPath, link.href),
  }));
}

/*
  Revisa si existe una sesión válida.

  No exigimos token aquí porque algunas pantallas solo necesitan saber
  si hay usuario y dashboard.
*/
export function hasValidSession(session) {
  return !!session && typeof session === "object";
}

/*
  Obtiene el dashboard del usuario.

  Prioridad:
  1. session.dashboard si existe.
  2. dashboard según session.role.
  3. null si no puede determinarlo.
*/
export function getSessionDashboard(session) {
  if (!hasValidSession(session)) {
    return null;
  }

  if (session.dashboard) {
    return session.dashboard;
  }

  return ROLE_DASHBOARDS[session.role] || null;
}

/*
  Define a dónde debe apuntar el logo/marca del sistema.

  Sin sesión:
  - va a Inicio "/"

  Con sesión:
  - va al dashboard del usuario
*/
export function getBrandHref(session = getSession()) {
  return getSessionDashboard(session) || "/";
}

/*
  Define el comportamiento del botón principal de autenticación.

  Sin sesión:
  - texto: Iniciar sesión
  - href: /login

  Con sesión:
  - texto: Ir a mi panel
  - href: dashboard del usuario
*/
export function getAuthAction(session = getSession()) {
  const dashboard = getSessionDashboard(session);

  if (dashboard) {
    return {
      label: "Ir a mi panel",
      href: dashboard,
      type: "dashboard",
    };
  }

  return {
    label: "Iniciar sesión",
    href: "/login",
    type: "login",
  };
}

/*
  Define si se debe mostrar el botón "Crear cuenta".

  Sin sesión:
  - sí se muestra

  Con sesión:
  - no se muestra, porque ya no tendría sentido registrarse otra vez.
*/
export function shouldShowRegisterButton(session = getSession()) {
  return !getSessionDashboard(session);
}

/*
  Devuelve la acción del botón Crear cuenta.

  Si hay sesión, devuelve null para que la vista pueda ocultarlo.
*/
export function getRegisterAction(session = getSession()) {
  if (!shouldShowRegisterButton(session)) {
    return null;
  }

  return {
    label: "Crear cuenta",
    href: "/registro",
    type: "register",
  };
}

/*
  Define cómo debe comportarse el link de Inicio.

  Sin sesión:
  - label: Inicio
  - href: /

  Con sesión:
  - label: Mi panel
  - href: dashboard

  Esto es útil para topbars públicas donde queremos que el usuario logueado
  vuelva rápido a su panel.
*/
export function getHomeAction(session = getSession()) {
  const dashboard = getSessionDashboard(session);

  if (dashboard) {
    return {
      label: "Mi panel",
      href: dashboard,
    };
  }

  return {
    label: "Inicio",
    href: "/",
  };
}

/*
  Construye todo el estado de navegación pública.

  Esta función es útil para las vistas porque les da todo listo:
  - marca
  - href del logo
  - links públicos
  - botón de login/panel
  - botón de registro
*/
export function buildPublicNavigationState({
  session = getSession(),
  currentPath = "/",
} = {}) {
  return {
    brandName: APP_BRAND_NAME,
    brandHref: getBrandHref(session),
    homeAction: getHomeAction(session),
    links: getPublicNavLinks(currentPath),
    authAction: getAuthAction(session),
    registerAction: getRegisterAction(session),
  };
}