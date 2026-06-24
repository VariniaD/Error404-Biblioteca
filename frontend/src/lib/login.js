import { login as authLogin } from "./auth.js";

/*
  Mensajes centralizados para el módulo de login.

  Esto ayuda a mantener textos ordenados y reutilizables.
  Si mañana cambias un mensaje, lo haces aquí y no en todo el sistema.
*/
export const LOGIN_MESSAGES = {
  validation: "Por favor revisa los campos marcados.",
  invalidEmail: "Ingresa un correo electrónico válido.",
  emailRequired: "El correo electrónico es obligatorio.",
  passwordRequired: "La contraseña es obligatoria.",
  passwordMinLength: "La contraseña debe tener al menos 6 caracteres.",
  loginError: "No se pudo iniciar sesión.",
};

/*
  Longitud mínima que manejaremos para la contraseña.
  Esto mantiene consistencia con el formulario de registro.
*/
export const MIN_LOGIN_PASSWORD_LENGTH = 6;

/*
  Valida si un correo tiene formato correcto.

  No es una validación empresarial compleja.
  Solo revisa que tenga:
  - texto antes del @
  - @
  - dominio
  - punto final
*/
export function isValidLoginEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
}

/*
  Limpia los datos del formulario de login.

  El correo se convierte a minúscula para evitar errores como:
  ADMIN@BIBLIOTECA.COM
  admin@biblioteca.com

  La contraseña no se transforma a minúscula porque las contraseñas
  pueden ser sensibles a mayúsculas.
*/
export function normalizeLoginForm(input = {}) {
  return {
    correo: String(input.correo || "").trim().toLowerCase(),
    password: String(input.password || ""),
  };
}

/*
  Valida los campos antes de llamar al backend.

  Retorna:
  - isValid: true/false
  - errors: errores por campo
  - values: datos ya normalizados
*/
export function validateLoginForm(input = {}) {
  const values = normalizeLoginForm(input);
  const errors = {};

  if (!values.correo) {
    errors.correo = LOGIN_MESSAGES.emailRequired;
  } else if (!isValidLoginEmail(values.correo)) {
    errors.correo = LOGIN_MESSAGES.invalidEmail;
  }

  if (!values.password) {
    errors.password = LOGIN_MESSAGES.passwordRequired;
  } else if (values.password.length < MIN_LOGIN_PASSWORD_LENGTH) {
    errors.password = LOGIN_MESSAGES.passwordMinLength;
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    values,
  };
}

/*
  Valida si una URL next es segura para redirección interna.

  Permitimos rutas internas como:
  /catalogo
  /catalogo/detalle?id=5
  /estudiante/dashboard

  No permitimos URLs externas como:
  https://sitio-raro.com

  Esto evita redirecciones peligrosas.
*/
export function isSafeInternalPath(path) {
  const value = String(path || "").trim();

  if (!value) return false;

  return value.startsWith("/") && !value.startsWith("//");
}

/*
  Decide a dónde debe ir el usuario después de iniciar sesión.

  Prioridad:
  1. Si existe next y es una ruta interna segura, usa next.
  2. Si no, usa el dashboard del usuario.
  3. Si no hay dashboard, manda a /.
*/
export function resolveLoginRedirect(user = {}, next = "") {
  if (isSafeInternalPath(next)) {
    return next;
  }

  if (user?.dashboard) {
    return user.dashboard;
  }

  return "/";
}

/*
  Ejecuta el flujo completo de login.

  Primero valida el formulario.
  Si hay errores, NO llama a authLogin.

  Si todo está correcto:
  - llama a authLogin(correo, password)
  - recibe la respuesta de auth.js
  - calcula la ruta final de redirección
*/
export async function submitLoginForm(input = {}, next = "") {
  const validation = validateLoginForm(input);

  if (!validation.isValid) {
    return {
      ok: false,
      type: "validation",
      message: LOGIN_MESSAGES.validation,
      errors: validation.errors,
      redirectTo: null,
    };
  }

  const { correo, password } = validation.values;

  const result = await authLogin(correo, password);

  if (!result.ok) {
    return {
      ok: false,
      type: "auth",
      message: result.message || LOGIN_MESSAGES.loginError,
      errors: {},
      redirectTo: null,
    };
  }

  return {
    ok: true,
    type: "success",
    message: result.message || "Inicio de sesión correcto.",
    user: result.user,
    errors: {},
    redirectTo: resolveLoginRedirect(result.user, next),
  };
}