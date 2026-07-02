import { jest, describe, test, expect, beforeEach } from "@jest/globals";

const apiFetchMock = jest.fn();

jest.unstable_mockModule("../../src/lib/auth.js", () => ({
  apiFetch: apiFetchMock,
}));


const {
  REGISTER_MESSAGES,
  MIN_PASSWORD_LENGTH,
  normalizeRegisterForm,
  isValidEmail,
  validateRegisterForm,
  registerUser,
} = await import("../../src/lib/register.js");


function createMockResponse(body, ok = true, status = 200) {
  return {
    ok,
    status,
    json: jest.fn().mockResolvedValue(body),
  };
}


function buildValidRegisterForm(overrides = {}) {
  return {
    nombre: "Ana",
    apellido: "García",
    correo: "ana.garcia@test.com",
    password: "123456",
    confirmPassword: "123456",
    ...overrides,
  };
}


beforeEach(() => {
  jest.clearAllMocks();
});

describe("register.js - normalizeRegisterForm()", () => {
  test("debe limpiar espacios en nombre, apellido y correo", () => {
    const result = normalizeRegisterForm({
      nombre: "  Ana  ",
      apellido: "  García  ",
      correo: "  ANA.GARCIA@TEST.COM  ",
      password: "123456",
      confirmPassword: "123456",
    });

    expect(result).toEqual({
      nombre: "Ana",
      apellido: "García",
      correo: "ana.garcia@test.com",
      password: "123456",
      confirmPassword: "123456",
    });
  });

  test("debe convertir valores vacíos o indefinidos a texto vacío", () => {
    const result = normalizeRegisterForm({});

    expect(result).toEqual({
      nombre: "",
      apellido: "",
      correo: "",
      password: "",
      confirmPassword: "",
    });
  });
});

describe("register.js - isValidEmail()", () => {
  test.each([
    ["ana@test.com", true],
    ["usuario.nombre@dominio.edu", true],
    ["correo-invalido", false],
    ["ana@", false],
    ["@test.com", false],
    ["", false],
  ])("debe evaluar el correo '%s' como %s", (email, expected) => {
    expect(isValidEmail(email)).toBe(expected);
  });
});

describe("register.js - validateRegisterForm()", () => {
  test("debe devolver error si todos los campos están vacíos", () => {
    const result = validateRegisterForm({});

    expect(result.isValid).toBe(false);

    expect(result.errors).toEqual({
      nombre: "El nombre es obligatorio.",
      apellido: "El apellido es obligatorio.",
      correo: "El correo electrónico es obligatorio.",
      password: "La contraseña es obligatoria.",
      confirmPassword: "Confirma tu contraseña.",
    });
  });

  test("debe devolver error si el correo tiene formato inválido", () => {
    const result = validateRegisterForm(
      buildValidRegisterForm({
        correo: "correo-sin-arroba",
      }),
    );

    expect(result.isValid).toBe(false);
    expect(result.errors.correo).toBe("Ingresa un correo electrónico válido.");
  });

  test("debe devolver error si la contraseña tiene menos de 6 caracteres", () => {
    const result = validateRegisterForm(
      buildValidRegisterForm({
        password: "12345",
        confirmPassword: "12345",
      }),
    );

    expect(result.isValid).toBe(false);
    expect(result.errors.password).toBe(
      `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`,
    );
  });

  test("debe devolver error si las contraseñas no coinciden", () => {
    const result = validateRegisterForm(
      buildValidRegisterForm({
        password: "123456",
        confirmPassword: "abcdef",
      }),
    );

    expect(result.isValid).toBe(false);
    expect(result.errors.confirmPassword).toBe("Las contraseñas no coinciden.");
  });

  test("debe aprobar la validación cuando los datos son correctos", () => {
    const result = validateRegisterForm(buildValidRegisterForm());

    expect(result.isValid).toBe(true);
    expect(result.errors).toEqual({});

    expect(result.values).toEqual({
      nombre: "Ana",
      apellido: "García",
      correo: "ana.garcia@test.com",
      password: "123456",
      confirmPassword: "123456",
    });
  });
});

describe("register.js - registerUser()", () => {
  test("no debe llamar al backend si el formulario tiene errores de validación", async () => {
    const result = await registerUser({
      nombre: "",
      apellido: "",
      correo: "correo-invalido",
      password: "123",
      confirmPassword: "456",
    });

    expect(result.ok).toBe(false);
    expect(result.type).toBe("validation");
    expect(result.message).toBe(REGISTER_MESSAGES.validation);

  
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  test("debe llamar a /auth/register con los datos correctos cuando el formulario es válido", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse({
        message: "Usuario registrado correctamente",
      }),
    );

    const result = await registerUser(buildValidRegisterForm());

    expect(result.ok).toBe(true);

    
    expect(apiFetchMock).toHaveBeenCalledWith("/auth/register", {
      method: "POST",
      body: JSON.stringify({
        nombre: "Ana",
        apellido: "García",
        correo: "ana.garcia@test.com",
        password: "123456",
      }),
    });
  });

  test("no debe enviar confirmPassword al backend", async () => {
    apiFetchMock.mockResolvedValue(createMockResponse({}));

    await registerUser(buildValidRegisterForm());

    const [, options] = apiFetchMock.mock.calls[0];
    const body = JSON.parse(options.body);

    
    expect(body.confirmPassword).toBeUndefined();
  });

  test("debe devolver mensaje de éxito si el backend registra correctamente", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse({
        message: "Usuario registrado correctamente",
        user: {
          id: 10,
          nombre: "Ana",
          apellido: "García",
          correo: "ana.garcia@test.com",
        },
      }),
    );

    const result = await registerUser(buildValidRegisterForm());

    expect(result).toEqual({
      ok: true,
      type: "success",
      message: "Usuario registrado correctamente",
      user: {
        id: 10,
        nombre: "Ana",
        apellido: "García",
        correo: "ana.garcia@test.com",
      },
    });
  });

  test("debe usar mensaje de éxito por defecto si el backend no envía message", async () => {
    apiFetchMock.mockResolvedValue(createMockResponse({}));

    const result = await registerUser(buildValidRegisterForm());

    expect(result.ok).toBe(true);
    expect(result.message).toBe(REGISTER_MESSAGES.success);
  });

  test("debe devolver el error del backend si el correo ya existe", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse(
        {
          error: "El correo ya está registrado",
        },
        false,
        409,
      ),
    );

    const result = await registerUser(buildValidRegisterForm());

    expect(result.ok).toBe(false);
    expect(result.type).toBe("server");
    expect(result.message).toBe("El correo ya está registrado");
  });

  test("debe usar mensaje genérico si el backend falla sin enviar error", async () => {
    apiFetchMock.mockResolvedValue(createMockResponse({}, false, 500));

    const result = await registerUser(buildValidRegisterForm());

    expect(result.ok).toBe(false);
    expect(result.type).toBe("server");
    expect(result.message).toBe(REGISTER_MESSAGES.serverError);
  });

  test("debe manejar error de conexión si el backend no responde", async () => {
    apiFetchMock.mockRejectedValue(new Error("Backend apagado"));

    const result = await registerUser(buildValidRegisterForm());

    expect(result.ok).toBe(false);
    expect(result.type).toBe("network");
    expect(result.message).toBe(REGISTER_MESSAGES.networkError);
  });
});