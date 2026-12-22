/**
 * The signed-in session lives in sessionStorage, so each browser tab has its
 * own login (an employee and the founder can sit side by side).
 * Only src/lib/db may import this file.
 */

const SESSION = "bbm-attendance:session";
const PENDING = "bbm-attendance:pending-login";

const get = (k: string) =>
  typeof window === "undefined" ? null : window.sessionStorage.getItem(k);

export const getSessionUser = () => get(SESSION);
export const setSessionUser = (userId: string) =>
  window.sessionStorage.setItem(SESSION, userId);
export const clearSessionUser = () => window.sessionStorage.removeItem(SESSION);

export const getPendingLogin = () => get(PENDING);
export const setPendingLogin = (requestId: string) =>
  window.sessionStorage.setItem(PENDING, requestId);
export const clearPendingLogin = () => window.sessionStorage.removeItem(PENDING);
