import { setFace, type ActorTag } from '@/api/media';
import { ActorChoices } from '@/components/ActorChoices';
import { useActors } from '@/hooks/useActors';
import { palette } from '@/theme/theme';

import { Panel } from './Panel';

type Props = {
  mediaId: string;
  /** Where the film is paused, in seconds. */
  at: number;
  actors: ActorTag[];
  onClose: () => void;
};

/** Whose picture the paused frame becomes. */
export function FacePanel({ mediaId, at, actors, onClose }: Props) {
  const people = useActors();
  return (
    <Panel title="Use this frame as the face of" onClose={onClose}>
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
