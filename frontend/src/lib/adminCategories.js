import { apiFetch } from "./auth.js";

/*
  FASE ADMIN 3: Gestión de categorías

  Este archivo contiene la lógica reutilizable para categorías.
  La idea es que dashboard.astro no tenga que saber cómo validar,
  normalizar o llamar al backend directamente.

  Por ahora, según el backend actual, existen estos endpoints:

  GET  /api/admin/categories
  POST /api/admin/category

  Importante:
  En el backend actual todavía NO existen endpoints para editar o eliminar
  categorías. Por eso este primer paso se enfoca en listar y crear.
  Si después queremos editar/eliminar categorías, primero tendremos que
  agregar esas rutas en el backend.
*/

/*
  Mensajes centralizados del módulo.

  Ventaja:
  Si mañana cambiamos un mensaje, no buscamos por todo el proyecto.
*/
export const ADMIN_CATEGORY_MESSAGES = {
  categoriesLoaded: "Categorías cargadas correctamente.",
  categoryCreated: "Categoría creada correctamente.",
  validationError: "Revisa los datos del formulario.",
  loadError: "No se pudieron cargar las categorías.",
  saveError: "No se pudo guardar la categoría.",
  networkError: "No se pudo conectar con el servidor.",
};

/*
  Convierte cualquier valor a texto seguro.

  Ejemplos:
  null        -> ""
  undefined   -> ""
  " Novela "  -> "Novela"

  Esto evita errores cuando el backend devuelve valores vacíos.
*/
export function toSafeText(value, fallback = "") {
  if (value === null || value === undefined) return fallback;

  return String(value).trim();
}

/*
  Convierte cualquier valor a ID seguro.

  Solo acepta números enteros positivos.
  Si llega algo inválido, devuelve null.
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

  A veces el backend puede responder sin cuerpo o con algo inesperado.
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
  Normaliza una categoría.

  ¿Para qué sirve?
  Para que la vista siempre reciba una estructura estable:

  {
    id,
    nombre,
    descripcion
  }

  Así evitamos que dashboard.astro falle si viene un dato null,
  undefined o incompleto.
*/
export function normalizeAdminCategory(category = {}) {
  return {
    id: toSafeId(category.id),
    nombre: toSafeText(category.nombre, "Sin nombre"),
    descripcion: toSafeText(category.descripcion),
    createdAt: category.createdAt || null,
    updatedAt: category.updatedAt || null,
  };
}

/*
  Filtra categorías en memoria.

  Busca por:
  - nombre
  - descripción

  Esto es útil si más adelante agregamos un buscador de categorías.
*/
export function filterAdminCategories(categories = [], query = "") {
  const search = toSafeText(query).toLowerCase();

  const normalizedCategories = Array.isArray(categories)
    ? categories.map(normalizeAdminCategory)
    : [];

  if (!search) return normalizedCategories;

  return normalizedCategories.filter((category) => {
    const searchableText = [
      category.nombre,
      category.descripcion,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return searchableText.includes(search);
  });
}

/*
  Valida los datos de una categoría antes de enviarlos al backend.

  Regla principal:
  - El nombre es obligatorio.

  La descripción es opcional.
*/
export function validateCategoryInput(input = {}) {
  const data = {
    nombre: toSafeText(input.nombre),
    descripcion: toSafeText(input.descripcion),
  };

  const errors = {};

  if (!data.nombre) {
    errors.nombre = "El nombre de la categoría es obligatorio.";
  }

  return {
    ok: Object.keys(errors).length === 0,
    errors,
    data,
  };
}

/*
  Construye el payload que se enviará al backend.

  Para categorías usamos JSON normal.
  No usamos FormData porque aquí no enviamos archivos ni imágenes.
*/
export function buildCategoryPayload(input = {}) {
  const validation = validateCategoryInput(input);

  return {
    ...validation,
    payload: validation.data,
  };
}

/*
  Carga categorías desde el backend.

  Endpoint real:
  GET /api/admin/categories

  Devuelve una respuesta controlada:
  {
    ok,
    message,
    categories
  }
*/
export async function loadAdminCategories() {
  try {
    const response = await apiFetch("/admin/categories");
    const data = await readJsonSafe(response);

    if (!response.ok) {
      return {
        ok: false,
        message: getErrorMessage(data, ADMIN_CATEGORY_MESSAGES.loadError),
        categories: [],
      };
    }

    const categories = Array.isArray(data)
      ? data.map(normalizeAdminCategory)
      : [];

    return {
      ok: true,
      message: ADMIN_CATEGORY_MESSAGES.categoriesLoaded,
      categories,
    };
  } catch {
    return {
      ok: false,
      message: ADMIN_CATEGORY_MESSAGES.networkError,
      categories: [],
    };
  }
}

/*
  Crea una nueva categoría.

  Endpoint real:
  POST /api/admin/category

  Antes de llamar al backend:
  - limpia los textos,
  - valida nombre obligatorio,
  - evita enviar datos malos.
*/
export async function createAdminCategory(input = {}) {
  const validation = buildCategoryPayload(input);

  if (!validation.ok) {
    return {
      ok: false,
      message: ADMIN_CATEGORY_MESSAGES.validationError,
      errors: validation.errors,
      category: null,
    };
  }

  try {
    const response = await apiFetch("/admin/category", {
      method: "POST",
      body: JSON.stringify(validation.payload),
    });

    const data = await readJsonSafe(response);

    if (!response.ok) {
      return {
        ok: false,
        message: getErrorMessage(data, ADMIN_CATEGORY_MESSAGES.saveError),
        errors: {},
        category: null,
      };
    }

    return {
      ok: true,
      message: ADMIN_CATEGORY_MESSAGES.categoryCreated,
      errors: {},
      category: normalizeAdminCategory(data.categoria || data),
    };
  } catch {
    return {
      ok: false,
      message: ADMIN_CATEGORY_MESSAGES.networkError,
      errors: {},
      category: null,
    };
  }
}