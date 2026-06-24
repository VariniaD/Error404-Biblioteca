import { jest, describe, test, expect, beforeEach } from "@jest/globals";

/*
  accessControl.js importa getSession desde auth.js.

  Para pruebas unitarias no queremos usar una sesión real.
  Por eso mockeamos getSession.

  Como el frontend usa "type": "module",
  usamos jest.unstable_mockModule.
*/
const getSessionMock = jest.fn();

jest.unstable_mockModule("../../src/lib/auth.js", () => ({
  getSession: getSessionMock,
}));

/*
  Importamos accessControl.js después de declarar el mock.

  Si lo importamos antes, usaría getSession real.
*/
const {
  ROLE_DASHBOARDS,
  ACCESS_MESSAGES,
  normalizePath,
  isSafeInternalPath,
  buildLoginRedirect,
  hasValidSession,
  getDashboardBySession,
  isRoleAllowed,
  evaluateRouteAccess,
  canAccessRoute,
  shouldShowMenuItem,
  getRoleAccessConfig,
} = await import("../../src/lib/accessControl.js");

/*
  Helper para crear sesiones de prueba.

  Simula una sesión real guardada después del login.
*/
function buildSession(role = "estudiante", overrides = {}) {
  return {
    id: 1,
    name: "Usuario Prueba",
    role,
    dashboard: ROLE_DASHBOARDS[role],
    token: `token-${role}`,
    ...overrides,
  };
}

/*
  beforeEach limpia el mock antes de cada test.

  Así cada prueba es independiente.
*/
beforeEach(() => {
  jest.clearAllMocks();
});

describe("accessControl.js - normalizePath()", () => {
  test("debe devolver / si la ruta está vacía", () => {
    expect(normalizePath("")).toBe("/");
    expect(normalizePath(null)).toBe("/");
    expect(normalizePath(undefined)).toBe("/");
  });

  test("debe conservar una ruta válida", () => {
    expect(normalizePath("/admin/dashboard")).toBe("/admin/dashboard");
  });
});

describe("accessControl.js - isSafeInternalPath()", () => {
  test("debe aceptar rutas internas seguras", () => {
    expect(isSafeInternalPath("/admin/dashboard")).toBe(true);
    expect(isSafeInternalPath("/catalogo/detalle?id=5")).toBe(true);
  });

  test("debe rechazar rutas externas o peligrosas", () => {
    expect(isSafeInternalPath("https://sitio-externo.com")).toBe(false);
    expect(isSafeInternalPath("//sitio-externo.com")).toBe(false);
    expect(isSafeInternalPath("")).toBe(false);
  });
});

describe("accessControl.js - buildLoginRedirect()", () => {
  test("debe construir login con next usando una ruta interna", () => {
    const result = buildLoginRedirect("/admin/dashboard");

    expect(result).toBe("/login?next=%2Fadmin%2Fdashboard");
  });

  test("debe usar / como next si la ruta no es segura", () => {
    const result = buildLoginRedirect("https://sitio-externo.com");

    expect(result).toBe("/login?next=%2F");
  });
});

describe("accessControl.js - hasValidSession()", () => {
  test("debe devolver false si no hay sesión", () => {
    expect(hasValidSession(null)).toBe(false);
    expect(hasValidSession(undefined)).toBe(false);
  });

  test("debe devolver false si la sesión no tiene role", () => {
    expect(
      hasValidSession({
        id: 1,
        name: "Usuario sin rol",
      }),
    ).toBe(false);
  });

  test("debe devolver true si la sesión tiene role", () => {
    expect(hasValidSession(buildSession("administrador"))).toBe(true);
  });
});

describe("accessControl.js - getDashboardBySession()", () => {
  test("debe devolver / si no hay sesión válida", () => {
    expect(getDashboardBySession(null)).toBe("/");
  });

  test("debe devolver session.dashboard si existe y es seguro", () => {
    const session = buildSession("administrador", {
      dashboard: "/admin/dashboard",
    });

    expect(getDashboardBySession(session)).toBe("/admin/dashboard");
  });

  test("debe calcular dashboard por rol si session.dashboard no existe", () => {
    const session = {
      id: 1,
      role: "bibliotecario",
    };

    expect(getDashboardBySession(session)).toBe("/bibliotecario/dashboard");
  });

  test("debe devolver / si el rol es desconocido", () => {
    const session = {
      id: 1,
      role: "desconocido",
    };

    expect(getDashboardBySession(session)).toBe("/");
  });

  test("debe ignorar dashboard externo no seguro", () => {
    const session = buildSession("estudiante", {
      dashboard: "https://sitio-externo.com",
    });

    expect(getDashboardBySession(session)).toBe("/estudiante/dashboard");
  });
});

describe("accessControl.js - isRoleAllowed()", () => {
  test("debe permitir acceso si allowedRoles está vacío", () => {
    expect(isRoleAllowed("estudiante", [])).toBe(true);
  });

  test("debe permitir acceso si el rol está en la lista", () => {
    expect(isRoleAllowed("administrador", ["administrador"])).toBe(true);
  });

  test("debe negar acceso si el rol no está en la lista", () => {
    expect(isRoleAllowed("estudiante", ["administrador"])).toBe(false);
  });

  test("debe permitir varios roles", () => {
    expect(
      isRoleAllowed("bibliotecario", ["administrador", "bibliotecario"]),
    ).toBe(true);
  });
});

describe("accessControl.js - evaluateRouteAccess()", () => {
  test("debe redirigir a login si no hay sesión", () => {
    getSessionMock.mockReturnValue(null);

    const result = evaluateRouteAccess({
      allowedRoles: ["administrador"],
      currentPath: "/admin/dashboard",
    });

    expect(result).toEqual({
      allowed: false,
      reason: "not_authenticated",
      message: ACCESS_MESSAGES.loginRequired,
      redirectTo: "/login?next=%2Fadmin%2Fdashboard",
    });
  });

  test("debe permitir acceso si el rol es correcto", () => {
    getSessionMock.mockReturnValue(buildSession("administrador"));

    const result = evaluateRouteAccess({
      allowedRoles: ["administrador"],
      currentPath: "/admin/dashboard",
    });

    expect(result).toEqual({
      allowed: true,
      reason: "allowed",
      message: ACCESS_MESSAGES.allowed,
      redirectTo: null,
    });
  });

  test("debe negar acceso si el rol no corresponde", () => {
    getSessionMock.mockReturnValue(buildSession("estudiante"));

    const result = evaluateRouteAccess({
      allowedRoles: ["administrador"],
      currentPath: "/admin/dashboard",
    });

    expect(result).toEqual({
      allowed: false,
      reason: "role_denied",
      message: ACCESS_MESSAGES.roleDenied,
      redirectTo: "/estudiante/dashboard",
    });
  });

  test("debe permitir acceso si la ruta acepta varios roles", () => {
    getSessionMock.mockReturnValue(buildSession("bibliotecario"));

    const result = evaluateRouteAccess({
      allowedRoles: ["administrador", "bibliotecario"],
      currentPath: "/bibliotecario/dashboard",
    });

    expect(result.allowed).toBe(true);
  });

  test("debe aceptar una sesión enviada manualmente sin usar getSession", () => {
    const session = buildSession("administrador");

    const result = evaluateRouteAccess({
      session,
      allowedRoles: ["administrador"],
      currentPath: "/admin/dashboard",
    });

    expect(result.allowed).toBe(true);

    /*
      Como pasamos session manualmente, getSession no debe llamarse.
    */
    expect(getSessionMock).not.toHaveBeenCalled();
  });
});

describe("accessControl.js - canAccessRoute()", () => {
  test("debe devolver true si el rol puede acceder", () => {
    getSessionMock.mockReturnValue(buildSession("estudiante"));

    const result = canAccessRoute({
      allowedRoles: ["estudiante"],
    });

    expect(result).toBe(true);
  });

  test("debe devolver false si el usuario no tiene sesión", () => {
    getSessionMock.mockReturnValue(null);

    const result = canAccessRoute({
      allowedRoles: ["estudiante"],
    });

    expect(result).toBe(false);
  });

  test("debe devolver false si el rol no puede acceder", () => {
    getSessionMock.mockReturnValue(buildSession("estudiante"));

    const result = canAccessRoute({
      allowedRoles: ["administrador"],
    });

    expect(result).toBe(false);
  });
});

describe("accessControl.js - shouldShowMenuItem()", () => {
  test("debe mostrar item si el rol está permitido", () => {
    getSessionMock.mockReturnValue(buildSession("administrador"));

    const result = shouldShowMenuItem({
      allowedRoles: ["administrador"],
    });

    expect(result).toBe(true);
  });

  test("debe ocultar item si no hay sesión", () => {
    getSessionMock.mockReturnValue(null);

    const result = shouldShowMenuItem({
      allowedRoles: ["administrador"],
    });

    expect(result).toBe(false);
  });

  test("debe ocultar item si el rol no está permitido", () => {
    getSessionMock.mockReturnValue(buildSession("estudiante"));

    const result = shouldShowMenuItem({
      allowedRoles: ["administrador"],
    });

    expect(result).toBe(false);
  });
});

describe("accessControl.js - getRoleAccessConfig()", () => {
  test("debe devolver configuración de administrador", () => {
    expect(getRoleAccessConfig("administrador")).toEqual({
      dashboard: "/admin/dashboard",
      allowedSections: ["admin", "catalogo", "usuarios", "reportes"],
    });
  });

  test("debe devolver configuración de bibliotecario", () => {
    expect(getRoleAccessConfig("bibliotecario")).toEqual({
      dashboard: "/bibliotecario/dashboard",
      allowedSections: ["bibliotecario", "prestamos", "reservas"],
    });
  });

  test("debe devolver configuración de estudiante", () => {
    expect(getRoleAccessConfig("estudiante")).toEqual({
      dashboard: "/estudiante/dashboard",
      allowedSections: ["estudiante", "reservas", "prestamos", "historial"],
    });
  });

  test("debe devolver configuración por defecto para rol desconocido", () => {
    expect(getRoleAccessConfig("desconocido")).toEqual({
      dashboard: "/",
      allowedSections: [],
    });
  });
});