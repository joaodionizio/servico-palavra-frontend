import { api, ApiError } from "@/lib/api";
import { InvalidSessionResponseError } from "@/lib/authRevalidation";
import type {
  ApiEnvelope,
  ApiMessageResponse,
  AuthResponse,
  BackendAuthResponse,
  BackendUsuario,
  ForgotPasswordPayload,
  LoginPayload,
  RegisterPayload,
  ResetPasswordPayload,
  UpdateProfilePayload,
  Usuario
} from "@/types/auth";

function normalizeUsuario(usuario: BackendUsuario): Usuario {
  const roles = Array.isArray(usuario.roles) ? usuario.roles.filter((role): role is string => typeof role === "string") : [];
  const isAdmin = roles.some((role) => ["admin", "administrador"].includes(role.trim().toLowerCase()));

  return {
    id: usuario.id ?? "",
    nome: usuario.nome ?? "",
    email: usuario.email ?? "",
    roles,
    perfil: isAdmin ? "admin" : "aluno"
  };
}

function normalizeAuthResponse(response: BackendAuthResponse): AuthResponse {
  const usuario = response.data.usuario ?? response.data;

  return {
    usuario: normalizeUsuario(usuario)
  };
}

export async function login(payload: LoginPayload, sessionTransition: number, sessionIntent: AbortSignal) {
  const response = await api.post<BackendAuthResponse, LoginPayload>("/api/auth/login", payload, {
    sessionTransition, sessionIntent, skipAuthExpiredHandler: true
  });
  return normalizeAuthResponse(response);
}

export async function register(payload: RegisterPayload, sessionTransition: number, sessionIntent: AbortSignal) {
  const response = await api.post<BackendAuthResponse, RegisterPayload>("/api/auth/register", payload, {
    sessionTransition, sessionIntent, skipAuthExpiredHandler: true
  });
  return normalizeAuthResponse(response);
}

export async function requestPasswordReset(payload: ForgotPasswordPayload, intent?: AbortSignal) {
  return api.post<ApiMessageResponse, ForgotPasswordPayload>("/api/auth/password/forgot", payload, { skipAuthExpiredHandler: true, sessionIntent: intent });
}

export async function resetPassword(payload: ResetPasswordPayload, intent?: AbortSignal) {
  return api.post<ApiMessageResponse, ResetPasswordPayload>("/api/auth/password/reset", payload, { skipAuthExpiredHandler: true, sessionIntent: intent });
}

export async function getMe(onResponseHeaders?: (response?: Response) => void) {
  const response = await api.get<ApiEnvelope<BackendUsuario>>("/api/auth/me", { skipAuthExpiredHandler: true, onResponseHeaders })
    .catch((error: unknown) => {
      // An HTML login/error page from an intermediary is not the API's 401.
      if (error instanceof ApiError && error.status === 401 && error.responseContentType?.toLowerCase().includes("text/html")) {
        throw new InvalidSessionResponseError();
      }
      throw error;
    });
  const user = response?.data;
  if (response?.success === false || !user || typeof user.id !== "string" || !user.id.trim() ||
      typeof user.nome !== "string" || !user.nome.trim() || typeof user.email !== "string" || !user.email.trim() ||
      !Array.isArray(user.roles) || !user.roles.every((role) => typeof role === "string")) {
    throw new InvalidSessionResponseError();
  }
  return normalizeUsuario(user);
}

export async function updateMe(payload: UpdateProfilePayload) {
  const response = await api.put<ApiEnvelope<BackendUsuario>, UpdateProfilePayload>("/api/auth/me", payload);
  return normalizeUsuario(response.data);
}

export async function logout(sessionTransition: number) {
  // Authorization runs before CSRF validation and returns 401 if there is no
  // active session. An error preparing CSRF still fails the logout attempt.
  return api.post<void>("/api/auth/logout", undefined, {
    sessionTransition, acceptUnauthorized: true
  });
}
