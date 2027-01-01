import { useEffect, useId, useState, useSyncExternalStore } from 'react';

/**
 * Who may be heard: of the clips that want sound, the one that asked first, until it stops. Several
 * cards play at once, and all of them out loud would be noise. One that goes `first` (a film on
 * Home, whose sound was asked for by its own button) goes ahead of every card.
 */
let queue: string[] = [];
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};

/** Whether this one is heard now, while it `wants` to be. */
export function useSoundTurn(wants: boolean, first = false, again = 0): boolean {
  const id = useId();
  useEffect(() => {
    if (!wants) return;
    queue = first ? [id, ...queue] : [...queue, id];
    emit();
    return () => {
      queue = queue.filter((x) => x !== id);
      emit();
    };
  }, [wants, first, again, id]);
  return useSyncExternalStore(subscribe, () => wants && queue[0] === id);
}

/**
 * A clip with its own speaker button, playing while `playing`. Until the button is pressed it wants
 * sound if `auto` does (the setting for cards). Pressed while quiet, it takes the sound from whatever
 * has it; pressed while heard, it goes quiet.
 */
export function useSpeaker(playing: boolean, auto: boolean) {
  const [asked, setAsked] = useState<{ on: boolean; n: number }>();
  const wants = playing && (asked ? asked.on : auto);
  const heard = useSoundTurn(wants, !!asked?.on, asked?.n);
  return { heard, toggle: () => setAsked((a) => ({ on: !heard, n: (a?.n ?? 0) + 1 })) };
}
