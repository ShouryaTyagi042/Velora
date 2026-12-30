import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';

/** Reloads when the screen comes back into view (progress moved in the player), not when it first opens. */
export function useRefetchOnReturn(refetch: () => void) {
  const seen = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (seen.current) refetch();
      seen.current = true;
    }, [refetch]),
  );
}
