import { clearFace, clearPortrait, setPortrait, type Actor } from '@/api/media';

import { CoverSheet } from './CoverSheet';

type Props = { actor: Actor; onChange: () => void; onClose: () => void };

/** Which of an actor's videos plays on their page and, unless a frame was chosen, gives them their picture. */
export function PortraitSheet({ actor, onChange, onClose }: Props) {
  const { name } = actor;
  return (
    <CoverSheet
      title={`Cover video for ${name}`}
      explain="It plays at the top of their page, and its thumbnail is their picture. For a better picture, pause a video and press Set as face."
      of={{ actor: name }}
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
