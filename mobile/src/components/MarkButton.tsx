import { useRef, useState } from 'react';

import type { Mark, MediaKind } from '@/api/media';
import { haptic } from '@/haptics';
import { setMark, useMarks } from '@/marks';
import { useColors } from '@/theme/theme';

import { StackButton } from './StackButton';

type Props = {
  item: { id: string; kind: MediaKind; favorite?: boolean; watchLater?: boolean };
  mark: Mark;
  /** On always-dark content: the colours for off and on. */
  colors?: { off: string; on: string };
  /** Little room for the word. */
  short?: boolean;
};

/** Puts something on Favourites or Watch later, or takes it off. */
export function MarkButton({ item, mark, colors, short }: Props) {
  const c = useColors();
  const on = useMarks().get(item.id)?.[mark] ?? !!item[mark];
  const [failed, setFailed] = useState(false);
  const busy = useRef(false); // two requests could arrive in either order
  const press = async () => {
    if (busy.current) return;
    busy.current = true;
    setFailed(false);
    haptic.impact();
    try {
      await setMark(item.id, mark, !on);
    } catch {
      setFailed(true);
    } finally {
      busy.current = false;
    }
  };
  const favorite = mark === 'favorite';
  const later = item.kind === 'comic' ? 'Read later' : 'Watch later';
  const name = favorite ? 'Favourite' : later;
  return (
    <StackButton
      icon={favorite ? (on ? 'favoriteOn' : 'favorite') : on ? 'laterOn' : 'later'}
      text={failed ? 'Not saved' : short && !favorite ? 'Later' : name}
      label={failed ? `${name}. Couldn’t be saved, try again` : name}
      on={on}
      onPress={() => void press()}
      color={on ? (colors?.on ?? c.accent) : (colors?.off ?? c.text)}
    />
  );
}
