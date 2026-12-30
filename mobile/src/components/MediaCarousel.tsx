import type { ReactNode } from 'react';

import type { Media } from '@/api/media';
import { useWide } from '@/theme/theme';

import { Carousel } from './Carousel';
import { MediaCard } from './MediaCard';

type Props = {
  title: string;
  /** All of one kind. */
  items: Media[];
  /** The cards go straight back into the film or comic. */
  resume?: boolean;
  action?: { title: string; onPress: () => void };
  trailing?: ReactNode;
  on?: string;
};

/** A titled, sideways-scrolling row of videos or comics. */
export function MediaCarousel({ title, items, resume, action, trailing, on }: Props) {
  const wide = useWide();
  const video = items[0]?.kind !== 'comic';
  const width = video ? (wide ? 296 : 236) : wide || resume ? 160 : 124;
  return (
    <Carousel
      title={title}
      items={items}
      keyOf={(m) => m.id}
      itemWidth={width}
      render={(m, live) => (
        <MediaCard media={m} live={live} width={width} previewKey={`${title}:${m.id}`} resume={resume} on={on} />
      )}
      action={action}
      trailing={trailing}
    />
  );
}
