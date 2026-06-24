import { apiFetch } from "./auth.js";

/*
  Mensajes centralizados del módulo de registro.

  Ventaja:
  Si mañana quieres cambiar un texto, lo cambias aquí
  y no en varios archivos sueltos.
*/
export const REGISTER_MESSAGES = {
  validation: "Por favor revisa los campos marcados.",
  success: "Cuenta creada correctamente. Ahora puedes iniciar sesión.",
  serverError: "No se pudo registrar la cuenta.",
  networkError: "No se pudo conectar con el servidor.",
};

/*
  Longitud mínima de contraseña.
  Se declara como constante para que el test también pueda validarla.
*/
export const MIN_PASSWORD_LENGTH = 6;

/*
  Limpia y normaliza los datos del formulario.

  Ejemplo:
  "  Ana  " pasa a "Ana"
  "  ANA@TEST.COM  " pasa a "ana@test.com"

  No usamos trim en password porque una contraseña puede tener espacios
  si el usuario realmente los escribe.
*/
export function normalizeRegisterForm(input = {}) {
  return {
    nombre: String(input.nombre || "").trim(),
    apellido: String(input.apellido || "").trim(),
    correo: String(input.correo || "").trim().toLowerCase(),
    password: String(input.password || ""),
    confirmPassword: String(input.confirmPassword || ""),
  };
}

/*
  Valida si un correo tiene una estructura básica correcta.

  No intenta validar todos los casos posibles del mundo real.
  Solo evita errores comunes como:
  - falta de @
  - falta de dominio
  - campo vacío
*/
export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
}

/*
  Valida los campos del registro.

  Retorna:
  - isValid: true/false
  - errors: objeto con errores por campo
  - values: datos ya normalizados
*/
export function validateRegisterForm(input = {}) {
  const values = normalizeRegisterForm(input);
  const errors = {};

  if (!values.nombre) {
    errors.nombre = "El nombre es obligatorio.";
  }

  if (!values.apellido) {
    errors.apellido = "El apellido es obligatorio.";
  }

  if (!values.correo) {
    errors.correo = "El correo electrónico es obligatorio.";
  } else if (!isValidEmail(values.correo)) {
    errors.correo = "Ingresa un correo electrónico válido.";
  }

  if (!values.password) {
    errors.password = "La contraseña es obligatoria.";
  } else if (values.password.length < MIN_PASSWORD_LENGTH) {
    errors.password = "La contraseña debe tener al menos 6 caracteres.";
  }

  if (!values.confirmPassword) {
    errors.confirmPassword = "Confirma tu contraseña.";
  } else if (values.password !== values.confirmPassword) {
    errors.confirmPassword = "Las contraseñas no coinciden.";
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    values,
  };
}

/*
  Ejecuta el registro de usuario.

  Primero valida en frontend.
  Si hay errores, NO llama al backend.

  Si todo está bien, llama a:
  POST /api/auth/register

  Usamos apiFetch desde auth.js para mantener la misma lógica de conexión
  que ya usa el resto del frontend.
*/
export async function registerUser(input = {}) {
  const validation = validateRegisterForm(input);

  if (!validation.isValid) {
    return {
      ok: false,
      type: "validation",
      message: REGISTER_MESSAGES.validation,
      errors: validation.errors,
    };
  }

  const { nombre, apellido, correo, password } = validation.values;

  try {
    const response = await apiFetch("/auth/register", {
      method: "POST",
      body: JSON.stringify({
        nombre,
        apellido,
        correo,
        password,
      }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return {
        ok: false,
        type: "server",
        message: data.error || REGISTER_MESSAGES.serverError,
        errors: {},
      };
    }

    return {
      ok: true,
      type: "success",
      message: data.message || REGISTER_MESSAGES.success,
      user: data.user || null,
    };
  } catch {
    return {
      ok: false,
      type: "network",
      message: REGISTER_MESSAGES.networkError,
      errors: {},
    };
  }
}