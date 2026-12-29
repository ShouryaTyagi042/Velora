import { useAuth } from './AuthProvider';

/**
 * The signed-in user's folder in the server's library, for empty-state hints: each account's
 * media lives in <library>/<username>/movies and …/comics (server ADR 016). The server matches
 * the folder name ignoring case.
 */
export function useMediaFolder(): string {
  const { state } = useAuth();
  const name = state.status === 'signedIn' ? state.user?.username : undefined;
  return name ? `${name}/` : 'your folder/';
}
