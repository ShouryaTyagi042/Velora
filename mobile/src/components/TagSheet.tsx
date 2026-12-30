import { addTag, getMedia, listTags, removeTag } from '@/api/media';
import { plural } from '@/format';
import { useAsync } from '@/hooks/useAsync';

import { NamePicker, type Choice } from './NamePicker';

/** The tags of a video or comic: every one in use to choose from, or a new one. */
export function TagSheet({ id, onChange, onClose }: { id: string; onChange?: () => void; onClose: () => void }) {
  const { state, refetch } = useAsync(
    async (signal) => {
      const [m, tags] = await Promise.all([getMedia(id, { signal }), listTags({ signal })]);
      return { on: new Set(m.tags), tags: tags.items };
    },
    [id],
  );
  const choices = state.data?.tags.map((t): Choice => ({
    name: t.name,
    detail: plural(t.count, 'item'),
    on: state.data!.on.has(t.name),
  }));
  return (
    <NamePicker
      title="Tags"
      noun="tag"
      choices={choices}
      error={state.status === 'error' ? state.error : undefined}
      onRetry={refetch}
      explain="Nothing has this tag yet. Everything you give it is found together under Tags on Home."
      maxLength={40}
      onSet={async (name, on) => {
        await (on ? addTag(id, name) : removeTag(id, name));
        onChange?.();
        refetch();
      }}
      onClose={onClose}
    />
  );
}
