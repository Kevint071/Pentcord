/** Lo que comparten la ida a Google (`login.ts`) y la vuelta (`auth/google`). */

/** Recuerda, mientras se está en Google, el `state` y a dónde había que volver. */
export const COOKIE_DE_GOOGLE = "google_login";

/** Dirección pública de la app. En producción hay que definir `APP_URL`. */
export function urlDeLaApp() {
  return process.env.APP_URL ?? "http://localhost:3000";
}

/** Tiene que estar registrada tal cual en Google Cloud Console. */
export function urlDeRetorno() {
  return new URL("/api/v1/auth/google", urlDeLaApp()).toString();
}
