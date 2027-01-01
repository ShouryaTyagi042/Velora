import { StyleSheet } from 'react-native';

import { addActor, removeActor, type Actor, type ActorTag } from '@/api/media';
import { plural } from '@/format';
import type { useActors } from '@/hooks/useActors';
import { WORDS, type Filing } from '@/library/kinds';
import { radius } from '@/theme/theme';

import { ActorPortrait } from './ActorPortrait';
import { NamePicker, type Choice } from './NamePicker';

type Props = {
  id: string;
  filing: Filing;
  /** Who is in it. */
  tags: ActorTag[];
  people: ReturnType<typeof useActors>;
  onChange: () => void;
  onClose: () => void;
};

/** Who is in a video, or its series: everyone in the library to choose from, or someone new. */
export function ActorSheet({ id, filing, tags, people, onChange, onClose }: Props) {
  const { actors, state, refetch } = people;
  const byName = new Map<string, Actor>(actors?.map((a) => [a.name, a]));
  const choices = actors?.map((a): Choice => {
    const tag = tags.find((t) => t.name === a.name);
    const locked = tag?.source === 'folder';
    return {
      name: a.name,
      detail: locked ? 'From the folder’s name' : plural(a.videoCount, WORDS[filing].video),
      on: !!tag,
      locked,
    };
  });
  return (
    <NamePicker
      title={filing === 'series' ? 'Series' : 'Actors'}
      noun={filing}
      choices={choices}
      error={state.status === 'error' ? state.error : undefined}
      onRetry={refetch}
      explain={
        filing === 'series'
          ? 'No series in your library has this name yet. This will be its first episode.'
          : 'Nobody in your library has this name yet. This video will be the first on their page.'
      }
      maxLength={100}
      onSet={async (name, on) => {
        await (on ? addActor(id, name) : removeActor(id, name));
        onChange();
        refetch();
      }}
      onClose={onClose}
      picture={(name) => (
        <ActorPortrait
          actor={byName.get(name) ?? { name, videoCount: 0, durationMs: 0 }}
          size="tile"
          style={styles.portrait}
        />
      )}
    />
  );
}

const styles = StyleSheet.create({ portrait: { width: 36, height: 48, borderRadius: radius.sm } });
