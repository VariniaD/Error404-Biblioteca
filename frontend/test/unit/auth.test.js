import { jest, describe, test, expect, beforeEach } from "@jest/globals";

import {
  SESSION_KEY,
  login,
  getSession,
  getToken,
  apiFetch,
  clearSession,
  isLoggedIn,
} from "../../src/lib/auth.js";

/*
  Este helper simula una respuesta HTTP del backend.

  En el proyecto real, fetch() devuelve un objeto Response.
  Para unit test, no llamamos al backend real.
  Creamos una respuesta falsa con:
  - ok: true o false
  - status: código HTTP
  - json(): función que devuelve el cuerpo de la respuesta
*/
function createMockResponse(body, ok = true, status = 200) {
  return {
    ok,
    status,
    json: jest.fn().mockResolvedValue(body),
  };
}

/*
  Este helper genera una respuesta de login correcta.
  Lo usamos para no repetir el mismo objeto en cada test.
*/
function buildLoginResponse(role = "administrador") {
  return {
    token: `token-${role}`,
    user: {
      id: 1,
      nombre: "Admin",
      apellido: "Sistema",
      correo: "admin@biblioteca.com",
      rol: role,
      matricula: "ADM-001",
    },
  };
}

/*
  beforeEach se ejecuta antes de cada prueba.

  Aquí limpiamos sessionStorage para que una prueba no contamine a otra.
  También limpiamos mocks y reemplazamos fetch por una función falsa.
*/
beforeEach(() => {
  sessionStorage.clear();
  jest.clearAllMocks();

  global.fetch = jest.fn();
});

describe("auth.js - login()", () => {
  test("debe llamar al endpoint de login enviando correo y contraseña", async () => {
    /*
      Simulamos que el backend responde correctamente.
      No usamos la base de datos real ni el backend real.
    */
    global.fetch.mockResolvedValue(
      createMockResponse(buildLoginResponse("administrador")),
    );

    await login("admin@biblioteca.com", "admin123");

    /*
      Verificamos que fetch fue llamado con:
      - URL correcta
      - método POST
      - header JSON
      - body con correo y password
    */
    expect(global.fetch).toHaveBeenCalledWith(
      "http://localhost:3000/api/auth/login",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          correo: "admin@biblioteca.com",
          password: "admin123",
        }),
      },
    );
  });

  test("debe guardar la sesión cuando el login es correcto", async () => {
    global.fetch.mockResolvedValue(
      createMockResponse(buildLoginResponse("administrador")),
    );

    const result = await login("admin@biblioteca.com", "admin123");

    /*
      Esperamos que la función login indique éxito.
    */
    expect(result.ok).toBe(true);

    /*
      Revisamos que haya guardado datos en sessionStorage.
    */
    const rawSession = sessionStorage.getItem(SESSION_KEY);
    expect(rawSession).not.toBeNull();

    const session = JSON.parse(rawSession);

    /*
      Validamos que la sesión tenga los datos importantes.
    */
    expect(session).toEqual({
      id: 1,
      name: "Admin Sistema",
      role: "administrador",
      dashboard: "/admin/dashboard",
      token: "token-administrador",
      correo: "admin@biblioteca.com",
      matricula: "ADM-001",
    });
  });

  test.each([
    ["administrador", "/admin/dashboard"],
    ["bibliotecario", "/bibliotecario/dashboard"],
    ["estudiante", "/estudiante/dashboard"],
  ])(
    "debe asignar el dashboard correcto para el rol %s",
    async (role, expectedDashboard) => {
      /*
        Este test se repite para administrador, bibliotecario y estudiante.
        Sirve para validar la lógica del mapa de roles.
      */
      global.fetch.mockResolvedValue(createMockResponse(buildLoginResponse(role)));

      const result = await login("usuario@test.com", "123456");

      expect(result.ok).toBe(true);
      expect(result.user.role).toBe(role);
      expect(result.user.dashboard).toBe(expectedDashboard);
    },
  );

  test("debe devolver error si el backend rechaza las credenciales", async () => {
    /*
      Simulamos una respuesta fallida del backend.
      Por ejemplo: correo o contraseña incorrectos.
    */
    global.fetch.mockResolvedValue(
      createMockResponse(
        {
          error: "Credenciales inválidas",
        },
        false,
        401,
      ),
    );

    const result = await login("mal@correo.com", "incorrecto");

    /*
      El resultado debe indicar error.
    */
    expect(result.ok).toBe(false);
    expect(result.message).toBe("Credenciales inválidas");

    /*
      No debe guardar sesión si el login falló.
    */
    expect(sessionStorage.getItem(SESSION_KEY)).toBeNull();
  });

  test("debe usar mensaje por defecto si el backend no envía error", async () => {
    /*
      Simulamos que el backend responde mal,
      pero no manda un campo error.
    */
    global.fetch.mockResolvedValue(createMockResponse({}, false, 401));

    const result = await login("test@test.com", "123456");

    expect(result.ok).toBe(false);
    expect(result.message).toBe("Credenciales inválidas.");
  });

  test("debe manejar error de conexión con el servidor", async () => {
    /*
      Aquí simulamos que fetch falla completamente.
      Ejemplo real: backend apagado o puerto incorrecto.
    */
    global.fetch.mockRejectedValue(new Error("Servidor apagado"));

    const result = await login("admin@biblioteca.com", "admin123");

    expect(result.ok).toBe(false);
    expect(result.message).toBe("No se pudo conectar con el servidor.");
    expect(sessionStorage.getItem(SESSION_KEY)).toBeNull();
  });
});

describe("auth.js - getSession()", () => {
  test("debe devolver null si no hay sesión guardada", () => {
    const session = getSession();

    expect(session).toBeNull();
  });

  test("debe devolver la sesión si existe en sessionStorage", () => {
    const fakeSession = {
      id: 1,
      name: "Admin Sistema",
      role: "administrador",
      token: "token-admin",
    };

    sessionStorage.setItem(SESSION_KEY, JSON.stringify(fakeSession));

    const session = getSession();

    expect(session).toEqual(fakeSession);
  });

  test("debe devolver null si la sesión guardada no es JSON válido", () => {
    /*
      Este caso cubre corrupción de datos en sessionStorage.
      Por ejemplo, si alguien guardó texto que no es JSON.
    */
    sessionStorage.setItem(SESSION_KEY, "esto-no-es-json");

    const session = getSession();

    expect(session).toBeNull();
  });
});

describe("auth.js - getToken()", () => {
  test("debe devolver null si no hay sesión", () => {
    expect(getToken()).toBeNull();
  });

  test("debe devolver el token si hay sesión activa", () => {
    sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        id: 1,
        token: "token-prueba",
      }),
    );

    expect(getToken()).toBe("token-prueba");
  });
});

describe("auth.js - apiFetch()", () => {
  test("debe llamar al endpoint sin Authorization cuando no hay sesión", async () => {
    /*
      apiFetch es un wrapper de fetch.
      Si no hay token, solo debe mandar Content-Type.
    */
    global.fetch.mockResolvedValue(createMockResponse({ data: [] }));

    await apiFetch("/libros");

    expect(global.fetch).toHaveBeenCalledWith(
      "http://localhost:3000/api/libros",
      {
        headers: {
          "Content-Type": "application/json",
        },
      },
    );
  });

  test("debe agregar Authorization Bearer cuando existe token", async () => {
    /*
      Guardamos una sesión falsa con token.
      Luego apiFetch debería usar ese token automáticamente.
    */
    sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        id: 1,
        token: "token-admin",
      }),
    );

    global.fetch.mockResolvedValue(createMockResponse({ ok: true }));

    await apiFetch("/admin/stats", {
      method: "GET",
    });

    expect(global.fetch).toHaveBeenCalledWith(
      "http://localhost:3000/api/admin/stats",
      {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer token-admin",
        },
      },
    );
  });

  test("debe conservar headers personalizados", async () => {
    /*
      Este test valida que apiFetch no elimine headers adicionales.
      Es útil si en el futuro enviamos algún header extra.
    */
    sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        id: 1,
        token: "token-admin",
      }),
    );

    global.fetch.mockResolvedValue(createMockResponse({ ok: true }));

    await apiFetch("/libros", {
      method: "POST",
      headers: {
        "X-Test": "frontend-unit-test",
      },
      body: JSON.stringify({
        titulo: "Libro de prueba",
      }),
    });

    expect(global.fetch).toHaveBeenCalledWith(
      "http://localhost:3000/api/libros",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer token-admin",
          "X-Test": "frontend-unit-test",
        },
        body: JSON.stringify({
          titulo: "Libro de prueba",
        }),
      },
    );
  });
});

describe("auth.js - clearSession()", () => {
  test("debe eliminar la sesión guardada", () => {
    sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        id: 1,
        token: "token-admin",
      }),
    );

    clearSession();

    expect(sessionStorage.getItem(SESSION_KEY)).toBeNull();
  });
});

describe("auth.js - isLoggedIn()", () => {
  test("debe devolver false si no hay sesión", () => {
    expect(isLoggedIn()).toBe(false);
  });

  test("debe devolver true si existe una sesión válida", () => {
    sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        id: 1,
        token: "token-admin",
      }),
    );

    expect(isLoggedIn()).toBe(true);
  });

  test("debe devolver false si la sesión está corrupta", () => {
    sessionStorage.setItem(SESSION_KEY, "json-invalido");

    expect(isLoggedIn()).toBe(false);
  });
});