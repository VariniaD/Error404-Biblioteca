import { jest, describe, test, expect, beforeEach } from "@jest/globals";

const authLoginMock = jest.fn();

jest.unstable_mockModule("../../src/lib/auth.js", () => ({
  login: authLoginMock,
}));

const {
  LOGIN_MESSAGES,
  MIN_LOGIN_PASSWORD_LENGTH,
  isValidLoginEmail,
  normalizeLoginForm,
  validateLoginForm,
  isSafeInternalPath,
  resolveLoginRedirect,
  submitLoginForm,
} = await import("../../src/lib/login.js");


function buildValidLoginForm(overrides = {}) {
  return {
    correo: "admin@biblioteca.com",
    password: "admin123",
    ...overrides,
  };
}


function buildAuthSuccessResponse(overrides = {}) {
  return {
    ok: true,
    message: "Inicio de sesión correcto.",
    user: {
      id: 1,
      name: "Admin Sistema",
      role: "administrador",
      dashboard: "/admin/dashboard",
      token: "token-admin",
      correo: "admin@biblioteca.com",
      matricula: "ADM-001",
    },
    ...overrides,
  };
}


beforeEach(() => {
  jest.clearAllMocks();
});

describe("login.js - normalizeLoginForm()", () => {
  test("debe limpiar espacios y convertir el correo a minúsculas", () => {
    const result = normalizeLoginForm({
      correo: "  ADMIN@BIBLIOTECA.COM  ",
      password: "admin123",
    });

    expect(result).toEqual({
      correo: "admin@biblioteca.com",
      password: "admin123",
    });
  });

  test("debe convertir valores vacíos o indefinidos a texto vacío", () => {
    const result = normalizeLoginForm({});

    expect(result).toEqual({
      correo: "",
      password: "",
    });
  });
});

describe("login.js - isValidLoginEmail()", () => {
  test.each([
    ["admin@biblioteca.com", true],
    ["estudiante@test.edu", true],
    ["correo-invalido", false],
    ["admin@", false],
    ["@biblioteca.com", false],
    ["", false],
  ])("debe evaluar el correo '%s' como %s", (email, expected) => {
    expect(isValidLoginEmail(email)).toBe(expected);
  });
});

describe("login.js - validateLoginForm()", () => {
  test("debe devolver errores si correo y contraseña están vacíos", () => {
    const result = validateLoginForm({});

    expect(result.isValid).toBe(false);

    expect(result.errors).toEqual({
      correo: LOGIN_MESSAGES.emailRequired,
      password: LOGIN_MESSAGES.passwordRequired,
    });
  });

  test("debe devolver error si el correo tiene formato inválido", () => {
    const result = validateLoginForm(
      buildValidLoginForm({
        correo: "admin-sin-arroba",
      }),
    );

    expect(result.isValid).toBe(false);
    expect(result.errors.correo).toBe(LOGIN_MESSAGES.invalidEmail);
  });

  test("debe devolver error si la contraseña tiene menos de 6 caracteres", () => {
    const result = validateLoginForm(
      buildValidLoginForm({
        password: "12345",
      }),
    );

    expect(result.isValid).toBe(false);
    expect(result.errors.password).toBe(
      `La contraseña debe tener al menos ${MIN_LOGIN_PASSWORD_LENGTH} caracteres.`,
    );
  });

  test("debe aprobar la validación cuando los datos son correctos", () => {
    const result = validateLoginForm(buildValidLoginForm());

    expect(result.isValid).toBe(true);
    expect(result.errors).toEqual({});

    expect(result.values).toEqual({
      correo: "admin@biblioteca.com",
      password: "admin123",
    });
  });
});

describe("login.js - isSafeInternalPath()", () => {
  test("debe aceptar rutas internas seguras", () => {
    expect(isSafeInternalPath("/catalogo")).toBe(true);
    expect(isSafeInternalPath("/catalogo/detalle?id=5")).toBe(true);
    expect(isSafeInternalPath("/estudiante/dashboard")).toBe(true);
  });

  test("debe rechazar rutas vacías o externas", () => {
    expect(isSafeInternalPath("")).toBe(false);
    expect(isSafeInternalPath(null)).toBe(false);
    expect(isSafeInternalPath("https://sitio-externo.com")).toBe(false);
    expect(isSafeInternalPath("//sitio-externo.com")).toBe(false);
  });
});

describe("login.js - resolveLoginRedirect()", () => {
  test("debe usar next si es una ruta interna segura", () => {
    const user = {
      dashboard: "/admin/dashboard",
    };

    const result = resolveLoginRedirect(user, "/catalogo/detalle?id=10");

    expect(result).toBe("/catalogo/detalle?id=10");
  });

  test("debe usar el dashboard si next está vacío", () => {
    const user = {
      dashboard: "/admin/dashboard",
    };

    const result = resolveLoginRedirect(user, "");

    expect(result).toBe("/admin/dashboard");
  });

  test("debe usar el dashboard si next es una URL externa", () => {
    const user = {
      dashboard: "/admin/dashboard",
    };

    const result = resolveLoginRedirect(user, "https://sitio-externo.com");

    expect(result).toBe("/admin/dashboard");
  });

  test("debe enviar a inicio si no existe next ni dashboard", () => {
    const result = resolveLoginRedirect({}, "");

    expect(result).toBe("/");
  });
});

describe("login.js - submitLoginForm()", () => {
  test("no debe llamar a authLogin si el formulario tiene errores de validación", async () => {
    const result = await submitLoginForm({
      correo: "",
      password: "",
    });

    expect(result.ok).toBe(false);
    expect(result.type).toBe("validation");
    expect(result.message).toBe(LOGIN_MESSAGES.validation);

  
    expect(authLoginMock).not.toHaveBeenCalled();
  });

  test("debe llamar a authLogin con correo y contraseña normalizados", async () => {
    authLoginMock.mockResolvedValue(buildAuthSuccessResponse());

    const result = await submitLoginForm({
      correo: "  ADMIN@BIBLIOTECA.COM  ",
      password: "admin123",
    });

    expect(result.ok).toBe(true);

   
    expect(authLoginMock).toHaveBeenCalledWith(
      "admin@biblioteca.com",
      "admin123",
    );
  });

  test("debe devolver éxito y redirigir al dashboard del usuario", async () => {
    authLoginMock.mockResolvedValue(
      buildAuthSuccessResponse({
        user: {
          id: 1,
          name: "Admin Sistema",
          role: "administrador",
          dashboard: "/admin/dashboard",
          token: "token-admin",
          correo: "admin@biblioteca.com",
        },
      }),
    );

    const result = await submitLoginForm(buildValidLoginForm());

    expect(result).toEqual({
      ok: true,
      type: "success",
      message: "Inicio de sesión correcto.",
      user: {
        id: 1,
        name: "Admin Sistema",
        role: "administrador",
        dashboard: "/admin/dashboard",
        token: "token-admin",
        correo: "admin@biblioteca.com",
      },
      errors: {},
      redirectTo: "/admin/dashboard",
    });
  });

  test("debe respetar next cuando viene de una página protegida o detalle de libro", async () => {
    authLoginMock.mockResolvedValue(buildAuthSuccessResponse());

    const result = await submitLoginForm(
      buildValidLoginForm(),
      "/catalogo/detalle?id=5",
    );

    expect(result.ok).toBe(true);
    expect(result.redirectTo).toBe("/catalogo/detalle?id=5");
  });

  test("debe ignorar next si es una URL externa y redirigir al dashboard", async () => {
    authLoginMock.mockResolvedValue(buildAuthSuccessResponse());

    const result = await submitLoginForm(
      buildValidLoginForm(),
      "https://sitio-externo.com",
    );

    expect(result.ok).toBe(true);
    expect(result.redirectTo).toBe("/admin/dashboard");
  });

  test("debe devolver error si authLogin rechaza credenciales", async () => {
    authLoginMock.mockResolvedValue({
      ok: false,
      message: "Credenciales inválidas",
    });

    const result = await submitLoginForm(buildValidLoginForm());

    expect(result.ok).toBe(false);
    expect(result.type).toBe("auth");
    expect(result.message).toBe("Credenciales inválidas");
    expect(result.redirectTo).toBeNull();
  });

  test("debe devolver mensaje genérico si authLogin falla sin mensaje", async () => {
    authLoginMock.mockResolvedValue({
      ok: false,
    });

    const result = await submitLoginForm(buildValidLoginForm());

    expect(result.ok).toBe(false);
    expect(result.type).toBe("auth");
    expect(result.message).toBe(LOGIN_MESSAGES.loginError);
  });

  test.each([
    ["administrador", "/admin/dashboard"],
    ["bibliotecario", "/bibliotecario/dashboard"],
    ["estudiante", "/estudiante/dashboard"],
  ])(
    "debe redirigir correctamente según el rol %s",
    async (role, dashboard) => {
   
      authLoginMock.mockResolvedValue(
        buildAuthSuccessResponse({
          user: {
            id: 1,
            name: "Usuario Prueba",
            role,
            dashboard,
            token: `token-${role}`,
            correo: `${role}@biblioteca.com`,
          },
        }),
      );

      const result = await submitLoginForm(
        buildValidLoginForm({
          correo: `${role}@biblioteca.com`,
        }),
      );

      expect(result.ok).toBe(true);
      expect(result.user.role).toBe(role);
      expect(result.redirectTo).toBe(dashboard);
    },
  );
});
