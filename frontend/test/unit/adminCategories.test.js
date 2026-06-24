import { jest, describe, test, expect, beforeEach } from "@jest/globals";

/*
  FASE ADMIN 3 - TEST UNITARIO DE CATEGORÍAS

  Este archivo prueba la lógica de:
  - limpieza de datos,
  - normalización,
  - validación,
  - carga de categorías,
  - creación de categorías,
  - manejo de errores.

  No probamos HTML aquí.
  Solo probamos la lógica de adminCategories.js.
*/

const apiFetchMock = jest.fn();

/*
  Mockeamos auth.js porque adminCategories.js usa apiFetch.

  En otras palabras:
  no queremos llamar al backend real durante el test.
  Queremos simular respuestas controladas.
*/
jest.unstable_mockModule("../../src/lib/auth.js", () => ({
  apiFetch: apiFetchMock,
}));

/*
  Importamos adminCategories.js después del mock.

  Este orden es importante porque estamos usando ES Modules.
*/
const {
  ADMIN_CATEGORY_MESSAGES,
  toSafeText,
  toSafeId,
  normalizeAdminCategory,
  filterAdminCategories,
  validateCategoryInput,
  buildCategoryPayload,
  loadAdminCategories,
  createAdminCategory,
} = await import("../../src/lib/adminCategories.js");

/*
  Función auxiliar para simular respuestas del backend.

  Ejemplo:
  createMockResponse([{ id: 1, nombre: "Novela" }])
*/
function createMockResponse(body, ok = true, status = 200) {
  return {
    ok,
    status,
    json: jest.fn().mockResolvedValue(body),
  };
}

/*
  Categoría base para reutilizar en pruebas.
*/
function buildCategory(overrides = {}) {
  return {
    id: 1,
    nombre: "Programación",
    descripcion: "Libros sobre desarrollo de software",
    createdAt: "2026-06-07T00:00:00.000Z",
    updatedAt: "2026-06-07T00:00:00.000Z",
    ...overrides,
  };
}

beforeEach(() => {
  /*
    Limpiamos los mocks antes de cada prueba.

    Así evitamos que una prueba contamine a otra.
  */
  jest.clearAllMocks();
});

describe("adminCategories.js - constantes", () => {
  test("debe tener mensajes principales del módulo", () => {
    expect(ADMIN_CATEGORY_MESSAGES.categoriesLoaded).toBe(
      "Categorías cargadas correctamente.",
    );

    expect(ADMIN_CATEGORY_MESSAGES.categoryCreated).toBe(
      "Categoría creada correctamente.",
    );

    expect(ADMIN_CATEGORY_MESSAGES.networkError).toBe(
      "No se pudo conectar con el servidor.",
    );
  });
});

describe("adminCategories.js - helpers básicos", () => {
  test("toSafeText debe limpiar textos", () => {
    expect(toSafeText("  Novela  ")).toBe("Novela");
    expect(toSafeText(null)).toBe("");
    expect(toSafeText(undefined)).toBe("");
    expect(toSafeText(undefined, "Sin nombre")).toBe("Sin nombre");
    expect(toSafeText(2026)).toBe("2026");
  });

  test("toSafeId debe aceptar solo enteros positivos", () => {
    expect(toSafeId(1)).toBe(1);
    expect(toSafeId("5")).toBe(5);

    expect(toSafeId(0)).toBeNull();
    expect(toSafeId(-3)).toBeNull();
    expect(toSafeId("abc")).toBeNull();
    expect(toSafeId(1.5)).toBeNull();
  });
});

describe("adminCategories.js - normalización", () => {
  test("normalizeAdminCategory debe normalizar una categoría completa", () => {
    const result = normalizeAdminCategory(buildCategory());

    expect(result).toEqual({
      id: 1,
      nombre: "Programación",
      descripcion: "Libros sobre desarrollo de software",
      createdAt: "2026-06-07T00:00:00.000Z",
      updatedAt: "2026-06-07T00:00:00.000Z",
    });
  });

  test("normalizeAdminCategory debe manejar datos incompletos", () => {
    const result = normalizeAdminCategory({
      id: "2",
      nombre: "  Ciencia  ",
    });

    expect(result).toEqual({
      id: 2,
      nombre: "Ciencia",
      descripcion: "",
      createdAt: null,
      updatedAt: null,
    });
  });

  test("normalizeAdminCategory debe usar nombre por defecto si no llega nombre", () => {
    const result = normalizeAdminCategory({
      id: 3,
      nombre: null,
    });

    expect(result.nombre).toBe("Sin nombre");
  });
});

describe("adminCategories.js - filtro de categorías", () => {
  test("filterAdminCategories debe filtrar por nombre", () => {
    const categories = [
      buildCategory({
        id: 1,
        nombre: "Programación",
      }),
      buildCategory({
        id: 2,
        nombre: "Historia",
      }),
    ];

    const result = filterAdminCategories(categories, "programación");

    expect(result).toHaveLength(1);
    expect(result[0].nombre).toBe("Programación");
  });

  test("filterAdminCategories debe filtrar por descripción", () => {
    const categories = [
      buildCategory({
        id: 1,
        nombre: "Programación",
        descripcion: "Libros sobre software",
      }),
      buildCategory({
        id: 2,
        nombre: "Literatura",
        descripcion: "Novelas clásicas",
      }),
    ];

    const result = filterAdminCategories(categories, "clásicas");

    expect(result).toHaveLength(1);
    expect(result[0].nombre).toBe("Literatura");
  });

  test("filterAdminCategories debe devolver todas si no hay búsqueda", () => {
    const categories = [
      buildCategory({ id: 1 }),
      buildCategory({ id: 2, nombre: "Historia" }),
    ];

    const result = filterAdminCategories(categories, "");

    expect(result).toHaveLength(2);
  });

  test("filterAdminCategories debe manejar valores que no sean arreglo", () => {
    const result = filterAdminCategories(null, "programación");

    expect(result).toEqual([]);
  });
});

describe("adminCategories.js - validación", () => {
  test("validateCategoryInput debe aceptar datos válidos", () => {
    const result = validateCategoryInput({
      nombre: " Programación ",
      descripcion: " Libros de desarrollo ",
    });

    expect(result.ok).toBe(true);
    expect(result.errors).toEqual({});
    expect(result.data).toEqual({
      nombre: "Programación",
      descripcion: "Libros de desarrollo",
    });
  });

  test("validateCategoryInput debe exigir nombre obligatorio", () => {
    const result = validateCategoryInput({
      nombre: "",
      descripcion: "Descripción cualquiera",
    });

    expect(result.ok).toBe(false);
    expect(result.errors.nombre).toBe(
      "El nombre de la categoría es obligatorio.",
    );
  });

  test("buildCategoryPayload debe construir payload válido", () => {
    const result = buildCategoryPayload({
      nombre: " Ciencia ",
      descripcion: " Libros científicos ",
    });

    expect(result.ok).toBe(true);
    expect(result.payload).toEqual({
      nombre: "Ciencia",
      descripcion: "Libros científicos",
    });
  });
});

describe("adminCategories.js - loadAdminCategories()", () => {
  test("debe cargar categorías desde /admin/categories", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse([
        buildCategory({
          id: 1,
          nombre: "Programación",
        }),
      ]),
    );

    const result = await loadAdminCategories();

    expect(apiFetchMock).toHaveBeenCalledWith("/admin/categories");

    expect(result.ok).toBe(true);
    expect(result.message).toBe(ADMIN_CATEGORY_MESSAGES.categoriesLoaded);
    expect(result.categories).toHaveLength(1);
    expect(result.categories[0].nombre).toBe("Programación");
  });

  test("debe manejar error del backend al cargar categorías", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse(
        {
          error: "No autorizado",
        },
        false,
        401,
      ),
    );

    const result = await loadAdminCategories();

    expect(result.ok).toBe(false);
    expect(result.message).toBe("No autorizado");
    expect(result.categories).toEqual([]);
  });

  test("debe manejar respuesta inesperada al cargar categorías", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse({
        mensaje: "Esto no es un arreglo",
      }),
    );

    const result = await loadAdminCategories();

    expect(result.ok).toBe(true);
    expect(result.categories).toEqual([]);
  });

  test("debe manejar error de conexión al cargar categorías", async () => {
    apiFetchMock.mockRejectedValue(new Error("Backend apagado"));

    const result = await loadAdminCategories();

    expect(result.ok).toBe(false);
    expect(result.message).toBe(ADMIN_CATEGORY_MESSAGES.networkError);
    expect(result.categories).toEqual([]);
  });
});

describe("adminCategories.js - createAdminCategory()", () => {
  test("debe crear categoría usando POST /admin/category", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse(
        {
          categoria: buildCategory({
            id: 3,
            nombre: "Base de Datos",
            descripcion: "Libros sobre bases de datos",
          }),
        },
        true,
        201,
      ),
    );

    const result = await createAdminCategory({
      nombre: " Base de Datos ",
      descripcion: " Libros sobre bases de datos ",
    });

    expect(apiFetchMock).toHaveBeenCalledWith("/admin/category", {
      method: "POST",
      body: JSON.stringify({
        nombre: "Base de Datos",
        descripcion: "Libros sobre bases de datos",
      }),
    });

    expect(result.ok).toBe(true);
    expect(result.message).toBe(ADMIN_CATEGORY_MESSAGES.categoryCreated);
    expect(result.category.nombre).toBe("Base de Datos");
  });

  test("no debe llamar al backend si el nombre está vacío", async () => {
    const result = await createAdminCategory({
      nombre: "",
      descripcion: "Categoría sin nombre",
    });

    expect(result.ok).toBe(false);
    expect(result.message).toBe(ADMIN_CATEGORY_MESSAGES.validationError);
    expect(result.errors.nombre).toBe(
      "El nombre de la categoría es obligatorio.",
    );

    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  test("debe manejar error del backend al crear categoría", async () => {
    apiFetchMock.mockResolvedValue(
      createMockResponse(
        {
          error: "La categoría ya existe",
        },
        false,
        400,
      ),
    );

    const result = await createAdminCategory({
      nombre: "Programación",
      descripcion: "Duplicada",
    });

    expect(result.ok).toBe(false);
    expect(result.message).toBe("La categoría ya existe");
    expect(result.category).toBeNull();
  });

  test("debe manejar error de conexión al crear categoría", async () => {
    apiFetchMock.mockRejectedValue(new Error("Servidor apagado"));

    const result = await createAdminCategory({
      nombre: "Nueva categoría",
      descripcion: "Descripción",
    });

    expect(result.ok).toBe(false);
    expect(result.message).toBe(ADMIN_CATEGORY_MESSAGES.networkError);
    expect(result.category).toBeNull();
  });
});