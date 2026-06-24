import { jest, describe, test, expect, beforeEach } from "@jest/globals";

/*
  navigation.js importa getSession desde auth.js.

  No queremos depender de una sesión real del navegador.
  Por eso mockeamos getSession.

  Como el proyecto usa "type": "module",
  usamos jest.unstable_mockModule.
*/
const getSessionMock = jest.fn();

jest.unstable_mockModule("../../src/lib/auth.js", () => ({
  getSession: getSessionMock,
}));

/*
  Importamos navigation.js después de declarar el mock.

  Si lo importamos antes, usaría el getSession real de auth.js.
*/
const {
  APP_BRAND_NAME,
  PUBLIC_NAV_LINKS,
  ROLE_DASHBOARDS,
  normalizePath,
  isActiveNavLink,
  getPublicNavLinks,
  hasValidSession,
  getSessionDashboard,
  getBrandHref,
  getAuthAction,
  shouldShowRegisterButton,
  getRegisterAction,
  getHomeAction,
  buildPublicNavigationState,
} = await import("../../src/lib/navigation.js");

/*
  Sesiones de prueba para simular distintos roles.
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
  beforeEach limpia el mock antes de cada prueba.

  Así cada test empieza desde cero.
*/
beforeEach(() => {
  jest.clearAllMocks();
});

describe("navigation.js - constantes principales", () => {
  test("debe tener el nombre oficial del sistema", () => {
    expect(APP_BRAND_NAME).toBe("Biblioteca XYZ");
  });

  test("debe tener los links públicos principales", () => {
    expect(PUBLIC_NAV_LINKS).toEqual([
      {
        label: "Inicio",
        href: "/",
      },
      {
        label: "Catálogo",
        href: "/catalogo",
      },
    ]);
  });
});

describe("navigation.js - normalizePath()", () => {
  test("debe devolver / si la ruta está vacía", () => {
    expect(normalizePath("")).toBe("/");
    expect(normalizePath(null)).toBe("/");
    expect(normalizePath(undefined)).toBe("/");
  });

  test("debe conservar rutas válidas", () => {
    expect(normalizePath("/catalogo")).toBe("/catalogo");
    expect(normalizePath("/login")).toBe("/login");
  });
});

describe("navigation.js - isActiveNavLink()", () => {
  test("Inicio debe estar activo solo en la ruta /", () => {
    expect(isActiveNavLink("/", "/")).toBe(true);
    expect(isActiveNavLink("/catalogo", "/")).toBe(false);
  });

  test("Catálogo debe estar activo en /catalogo", () => {
    expect(isActiveNavLink("/catalogo", "/catalogo")).toBe(true);
  });

  test("Catálogo debe estar activo también en el detalle del catálogo", () => {
    expect(isActiveNavLink("/catalogo/detalle", "/catalogo")).toBe(true);
  });

  test("Catálogo no debe estar activo en login", () => {
    expect(isActiveNavLink("/login", "/catalogo")).toBe(false);
  });
});

describe("navigation.js - getPublicNavLinks()", () => {
  test("debe marcar Inicio como activo cuando currentPath es /", () => {
    const result = getPublicNavLinks("/");

    expect(result).toEqual([
      {
        label: "Inicio",
        href: "/",
        active: true,
      },
      {
        label: "Catálogo",
        href: "/catalogo",
        active: false,
      },
    ]);
  });

  test("debe marcar Catálogo como activo cuando currentPath es /catalogo", () => {
    const result = getPublicNavLinks("/catalogo");

    expect(result).toEqual([
      {
        label: "Inicio",
        href: "/",
        active: false,
      },
      {
        label: "Catálogo",
        href: "/catalogo",
        active: true,
      },
    ]);
  });
});

describe("navigation.js - hasValidSession()", () => {
  test("debe devolver false si no hay sesión", () => {
    expect(hasValidSession(null)).toBe(false);
    expect(hasValidSession(undefined)).toBe(false);
  });

  test("debe devolver true si existe un objeto de sesión", () => {
    expect(hasValidSession(buildSession())).toBe(true);
  });
});

describe("navigation.js - getSessionDashboard()", () => {
  test("debe devolver null si no hay sesión", () => {
    expect(getSessionDashboard(null)).toBeNull();
  });

  test("debe devolver session.dashboard si existe", () => {
    const session = buildSession("administrador", {
      dashboard: "/admin/dashboard",
    });

    expect(getSessionDashboard(session)).toBe("/admin/dashboard");
  });

  test("debe calcular dashboard por rol si no viene en sesión", () => {
    const session = {
      id: 2,
      role: "bibliotecario",
    };

    expect(getSessionDashboard(session)).toBe("/bibliotecario/dashboard");
  });

  test("debe devolver null si el rol no existe", () => {
    const session = {
      id: 3,
      role: "rol-desconocido",
    };

    expect(getSessionDashboard(session)).toBeNull();
  });
});

describe("navigation.js - getBrandHref()", () => {
  test("sin sesión debe apuntar a Inicio", () => {
    getSessionMock.mockReturnValue(null);

    expect(getBrandHref()).toBe("/");
  });

  test("con sesión debe apuntar al dashboard", () => {
    getSessionMock.mockReturnValue(buildSession("estudiante"));

    expect(getBrandHref()).toBe("/estudiante/dashboard");
  });

  test("debe aceptar sesión enviada manualmente sin usar getSession", () => {
    const session = buildSession("administrador");

    expect(getBrandHref(session)).toBe("/admin/dashboard");

    /*
      Como enviamos session manualmente, getSession no debería llamarse.
    */
    expect(getSessionMock).not.toHaveBeenCalled();
  });
});

describe("navigation.js - getAuthAction()", () => {
  test("sin sesión debe mostrar Iniciar sesión", () => {
    getSessionMock.mockReturnValue(null);

    expect(getAuthAction()).toEqual({
      label: "Iniciar sesión",
      href: "/login",
      type: "login",
    });
  });

  test("con sesión debe mostrar Ir a mi panel", () => {
    getSessionMock.mockReturnValue(buildSession("bibliotecario"));

    expect(getAuthAction()).toEqual({
      label: "Ir a mi panel",
      href: "/bibliotecario/dashboard",
      type: "dashboard",
    });
  });
});

describe("navigation.js - shouldShowRegisterButton()", () => {
  test("sin sesión debe mostrar botón Crear cuenta", () => {
    getSessionMock.mockReturnValue(null);

    expect(shouldShowRegisterButton()).toBe(true);
  });

  test("con sesión debe ocultar botón Crear cuenta", () => {
    getSessionMock.mockReturnValue(buildSession("estudiante"));

    expect(shouldShowRegisterButton()).toBe(false);
  });
});

describe("navigation.js - getRegisterAction()", () => {
  test("sin sesión debe devolver acción Crear cuenta", () => {
    getSessionMock.mockReturnValue(null);

    expect(getRegisterAction()).toEqual({
      label: "Crear cuenta",
      href: "/registro",
      type: "register",
    });
  });

  test("con sesión debe devolver null", () => {
    getSessionMock.mockReturnValue(buildSession("administrador"));

    expect(getRegisterAction()).toBeNull();
  });
});

describe("navigation.js - getHomeAction()", () => {
  test("sin sesión debe devolver Inicio", () => {
    getSessionMock.mockReturnValue(null);

    expect(getHomeAction()).toEqual({
      label: "Inicio",
      href: "/",
    });
  });

  test("con sesión debe devolver Mi panel", () => {
    getSessionMock.mockReturnValue(buildSession("estudiante"));

    expect(getHomeAction()).toEqual({
      label: "Mi panel",
      href: "/estudiante/dashboard",
    });
  });
});

describe("navigation.js - buildPublicNavigationState()", () => {
  test("debe construir navegación pública para usuario sin sesión", () => {
    getSessionMock.mockReturnValue(null);

    const result = buildPublicNavigationState({
      currentPath: "/catalogo",
    });

    expect(result.brandName).toBe("Biblioteca XYZ");
    expect(result.brandHref).toBe("/");

    expect(result.homeAction).toEqual({
      label: "Inicio",
      href: "/",
    });

    expect(result.authAction).toEqual({
      label: "Iniciar sesión",
      href: "/login",
      type: "login",
    });

    expect(result.registerAction).toEqual({
      label: "Crear cuenta",
      href: "/registro",
      type: "register",
    });

    expect(result.links).toEqual([
      {
        label: "Inicio",
        href: "/",
        active: false,
      },
      {
        label: "Catálogo",
        href: "/catalogo",
        active: true,
      },
    ]);
  });

  test("debe construir navegación pública para usuario con sesión", () => {
    const session = buildSession("administrador");

    const result = buildPublicNavigationState({
      session,
      currentPath: "/",
    });

    expect(result.brandHref).toBe("/admin/dashboard");

    expect(result.homeAction).toEqual({
      label: "Mi panel",
      href: "/admin/dashboard",
    });

    expect(result.authAction).toEqual({
      label: "Ir a mi panel",
      href: "/admin/dashboard",
      type: "dashboard",
    });

    /*
      Con sesión activa ya no debe mostrarse Crear cuenta.
    */
    expect(result.registerAction).toBeNull();
  });
});