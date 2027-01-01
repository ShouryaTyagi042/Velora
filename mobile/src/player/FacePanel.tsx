import { setFace, type ActorTag } from '@/api/media';
import { ActorChoices } from '@/components/ActorChoices';
import { useActors } from '@/hooks/useActors';
import type { Filing } from '@/library/kinds';
import { palette } from '@/theme/theme';

import { Panel } from './Panel';

type Props = {
  mediaId: string;
  /** Where the film is paused, in seconds. */
  at: number;
  actors: ActorTag[];
  filing: Filing;
  onClose: () => void;
};

/** Whose picture the paused frame becomes. */
export function FacePanel({ mediaId, at, actors, filing, onClose }: Props) {
  const people = useActors(filing);
  return (
    <Panel title={`Use this frame as the ${filing === 'series' ? 'picture' : 'face'} of`} onClose={onClose}>
      <ActorChoices
        actors={actors}
        people={people.actors}
        c={palette.dark}
        doneText="Picture set"
        onChoose={async (name) => {
          await setFace(name, mediaId, Math.round(at * 1000));
          people.refetch();
        }}
      />
    </Panel>
  );
}
