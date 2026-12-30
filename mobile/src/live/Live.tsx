import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentRef, ReactNode, RefObject } from 'react';
import { useWindowDimensions, type View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useActive } from '@/hooks/useActive';
import { PreviewProvider, usePreview } from '@/preview/PreviewProvider';
import { useReduceMotion, useTabInset } from '@/theme/theme';

/** A list's outer view. */
export type Box = ComponentRef<typeof View>;

/**
 * One list on a screen is live: its front cards play clips, every other list is still. Scrolling a
 * row makes it the live one. Scrolling the page keeps it until it leaves, then the row most in
 * view takes over.
 */
type Live = {
  /** The live list. */
  id: string | null;
  /** The user picked it by scrolling it, and hasn't moved the page since. */
  byHand: boolean;
  /** Video may play at all: the screen is in front, Reduce Motion is off, no long-press preview is on. */
  playing: boolean;
  /** This list is being scrolled. */
  take: (id: string) => void;
  /** The page is being scrolled. */
  pageMoved: () => void;
  join: (id: string, box: RefObject<Box | null>) => () => void;
};

const LiveContext = createContext<Live | null>(null);

/** How often a moving page is looked at. */
const LOOK_MS = 150;
/** A row keeps playing while this much of it shows, and may start from a fifth. */
const KEEP = 0.75;
const START = 0.2;

type Seen = { id: string; top: number; shown: number };

const measure = (id: string, box: RefObject<Box | null>, from: number, to: number) =>
  new Promise<Seen | null>((done) => {
    if (!box.current) return done(null);
    box.current.measureInWindow((_x, top, _w, height) =>
      done(height > 0 ? { id, top, shown: (Math.min(top + height, to) - Math.max(top, from)) / height } : null),
    );
  });

/** Wrap a screen whose lists play. It brings the long-press preview with it. */
export function LiveScreen({ children }: { children: ReactNode }) {
  return (
    <PreviewProvider>
      <Lists>{children}</Lists>
    </PreviewProvider>
  );
}

function Lists({ children }: { children: ReactNode }) {
  const [now, setNow] = useState<{ id: string | null; byHand: boolean }>({ id: null, byHand: false });
  const boxes = useRef(new Map<string, RefObject<Box | null>>());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const active = useActive();
  const reduce = useReduceMotion();
  const preview = usePreview();
  const stopPreview = preview?.stop;
  const playing = active && !reduce && !preview?.activeKey;

  const from = useSafeAreaInsets().top;
  const to = useWindowDimensions().height - useTabInset();
  const view = useRef({ from, to });
  useEffect(() => {
    view.current = { from, to };
  }, [from, to]);

  const look = useCallback(() => {
    if (timer.current) return;
    timer.current = setTimeout(() => {
      timer.current = undefined;
      const all = [...boxes.current].map(([id, box]) => measure(id, box, view.current.from, view.current.to));
      void Promise.all(all).then((found) => {
        const rows = found.filter((r) => r !== null);
        if (rows.length === 0) return; // covered by another screen
        setNow((cur) => {
          if (rows.some((r) => r.id === cur.id && r.shown >= KEEP)) return cur;
          const best = rows.reduce((a, b) => {
            const more = b.shown - a.shown;
            return more > 0.01 || (more > -0.01 && b.top < a.top) ? b : a;
          });
          const id = best.shown >= START ? best.id : null;
          return id === cur.id ? cur : { id, byHand: false };
        });
      });
    }, LOOK_MS);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  const take = useCallback(
    (id: string) => {
      setNow((cur) => (cur.id === id && cur.byHand ? cur : { id, byHand: true }));
      stopPreview?.(); // another video is starting
    },
    [stopPreview],
  );
  const pageMoved = useCallback(() => {
    setNow((cur) => (cur.byHand ? { ...cur, byHand: false } : cur));
    look();
  }, [look]);
  const join = useCallback(
    (id: string, box: RefObject<Box | null>) => {
      boxes.current.set(id, box);
      look();
      return () => {
        if (boxes.current.get(id) === box) boxes.current.delete(id);
        look();
      };
    },
    [look],
  );

  const value = useMemo(() => ({ ...now, playing, take, pageMoved, join }), [now, playing, take, pageMoved, join]);
  return <LiveContext.Provider value={value}>{children}</LiveContext.Provider>;
}

export function useLive(): Live | null {
  return useContext(LiveContext);
}

/**
 * A list's place among those of its screen, told apart by `id`; `box` is its outer view. Returns
 * whether its front cards play now, and what to call when it is scrolled.
 */
export function useLiveList(id: string, box: RefObject<Box | null>): { live: boolean; take: () => void } {
  const all = useLive();
  const join = all?.join;
  const takeOver = all?.take;
  useEffect(() => join?.(id, box), [join, id, box]);
  const take = useCallback(() => takeOver?.(id), [takeOver, id]);
  return { live: !!all && all.playing && all.id === id, take };
}
