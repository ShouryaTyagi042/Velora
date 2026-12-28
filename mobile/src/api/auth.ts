import { getJSON, sendJSON } from './client';

export type User = { id: number; username: string };
export type LoginResponse = { token: string; expiresAt: string; user: User };

export const login = (username: string, password: string) =>
  sendJSON<LoginResponse>('POST', '/api/auth/login', { username, password });
export const logout = () => sendJSON<void>('POST', '/api/auth/logout');
export const me = () => getJSON<User>('/api/auth/me');
