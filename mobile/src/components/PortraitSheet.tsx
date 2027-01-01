import { clearFace, clearPortrait, setPortrait, type Actor } from '@/api/media';

import { CoverSheet } from './CoverSheet';

type Props = { actor: Actor; onChange: () => void; onClose: () => void };

/** Which of an actor's videos plays on their page and, unless a frame was chosen, gives them their picture. */
export function PortraitSheet({ actor, onChange, onClose }: Props) {
  const { name } = actor;
  return (
    <CoverSheet
      title={`Cover video for ${name}`}
      explain={
        actor.series
          ? 'It plays at the top of the series’ page, and its thumbnail is the series’ picture. For a better picture, pause an episode and press Set as picture.'
          : 'It plays at the top of their page, and its thumbnail is their picture. For a better picture, pause a video and press Set as face.'
      }
      of={{ actor: name, kind: actor.series ? 'anime' : 'video' }}
      current={actor.portrait?.mediaId}
      onChoose={(id) => setPortrait(name, id)}
      undo={[
        ...(actor.faceVersion ? [{ title: 'Stop using the chosen frame', run: () => clearFace(name) }] : []),
        ...(actor.portraitChosen ? [{ title: 'Choose the video automatically', run: () => clearPortrait(name) }] : []),
      ]}
      onChange={onChange}
      onClose={onClose}
    />
  );
}
