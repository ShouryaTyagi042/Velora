import { useState, type ReactElement } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { haptic } from '@/haptics';
import { fold, matching } from '@/library/match';
import { hitTarget, space, useColors } from '@/theme/theme';

import { Button } from './Button';
import { ErrorView, messageFor } from './ErrorView';
import { Icon } from './Icon';
import { Loading } from './Loading';
import { SearchInput } from './SearchInput';
import { Sheet } from './Sheet';
import { Text } from './Text';
import { Tick } from './Tick';

export type Choice = {
  name: string;
  detail?: string;
  /** The item has it. */
  on: boolean;
  /** It can't be taken off here; `detail` says why. */
  locked?: boolean;
};

type Props = {
  title: string;
  noun: 'actor' | 'series' | 'tag';
  /** Every one there is, by name. Missing while it loads. */
  choices?: Choice[];
  error?: Error;
  onRetry: () => void;
  /** What a new one means, under its name, before it is made. */
  explain: string;
  maxLength: number;
  onSet: (name: string, on: boolean) => Promise<unknown>;
  onClose: () => void;
  picture?: (name: string) => ReactElement;
};

/**
 * Which of the existing names an item has. Typing finds one; a name nobody has asks before it is
 * made, so a slip of the finger doesn't become a second person.
 */
export function NamePicker({
  title,
  noun,
  choices,
  error,
  onRetry,
  explain,
  maxLength,
  onSet,
  onClose,
  picture,
}: Props) {
  const c = useColors();
  const [text, setText] = useState('');
  const [asking, setAsking] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string>();
  // Changed here, until the lists behind this catch up.
  const [changed, setChanged] = useState<Record<string, boolean>>({});
  // Those it had when this opened stay on top, so that no row moves from under a finger.
  const [had, setHad] = useState<ReadonlySet<string>>();
  if (choices && !had) setHad(new Set(choices.filter((x) => x.on).map((x) => x.name)));

  const known = new Set(choices?.map((x) => x.name));
  const made = Object.keys(changed).filter((name) => !known.has(name));
  const all = [...(choices ?? []), ...made.map((name): Choice => ({ name, on: true }))].map((x) => ({
    ...x,
    on: changed[x.name] ?? x.on,
  }));
  const typed = text.trim().replace(/\s+/g, ' ');
  const first = (x: Choice) => (had?.has(x.name) || made.includes(x.name) ? 0 : 1);
  const shown = typed ? matching(all, typed) : [...all].sort((a, b) => first(a) - first(b));
  const exact = all.find((x) => fold(x.name) === fold(typed));

  const set = async (name: string, on: boolean) => {
    if (busy) return;
    setBusy(true);
    setFailed(undefined);
    try {
      await onSet(name, on);
      haptic.success();
      setChanged((was) => ({ ...was, [name]: on }));
      setText('');
      setAsking(undefined);
    } catch (e) {
      setFailed(messageFor(e instanceof Error ? e : new Error(String(e))).title);
    } finally {
      setBusy(false);
    }
  };
  const submit = () => {
    const only = exact ?? (shown.length === 1 ? shown[0] : undefined);
    if (!typed || !choices) return;
    if (only?.on) setText('');
    else if (only) void set(only.name, true);
    else if (shown.length === 0) setAsking(typed);
  };

  const problem = !!failed && (
    <Text variant="meta" color={c.danger} accessibilityRole="alert">
      {failed}
    </Text>
  );

  if (asking !== undefined)
    return (
      <Sheet title={`New ${noun}: “${asking}”`} onClose={() => setAsking(undefined)}>
        <Text muted>{explain}</Text>
        {problem}
        <View style={styles.actions}>
          <Button title="Back" variant="secondary" onPress={() => setAsking(undefined)} style={styles.flex} />
          <Button title={`Create ${noun}`} onPress={() => void set(asking, true)} busy={busy} style={styles.flex} />
        </View>
      </Sheet>
    );

  let list;
  if (!choices) list = error ? <ErrorView error={error} onRetry={onRetry} /> : <Loading />;
  else
    list = (
      <FlatList
        style={styles.flex}
        data={shown}
        keyExtractor={(x) => x.name}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={12}
        ListHeaderComponent={
          typed && !exact ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Create ${noun} ${typed}`}
              onPress={() => setAsking(typed)}
              style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
              <Icon name="add" color={c.accent} />
              <Text variant="label" color={c.accent} numberOfLines={1} style={styles.flex}>
                Create “{typed}”
              </Text>
            </Pressable>
          ) : undefined
        }
        ListEmptyComponent={typed ? undefined : <Text muted>None yet. Type a name to make the first.</Text>}
        renderItem={({ item: x }) => (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel={[x.name, x.detail].filter(Boolean).join(', ')}
            aria-checked={x.on}
            aria-disabled={x.locked}
            disabled={x.locked}
            onPress={() => void set(x.name, !x.on)}
            style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
            {picture?.(x.name)}
            <View style={styles.flex}>
              <Text variant="label" numberOfLines={1}>
                {x.name}
              </Text>
              {!!x.detail && (
                <Text variant="meta" muted numberOfLines={1}>
                  {x.detail}
                </Text>
              )}
            </View>
            <Tick box on={x.on} color={x.locked ? c.textFaint : undefined} />
          </Pressable>
        )}
      />
    );

  return (
    <Sheet title={title} onClose={onClose} tall>
      <SearchInput
        value={text}
        onChange={(v) => setText(v.slice(0, maxLength))}
        placeholder={`Find or create ${noun === 'actor' ? 'an actor' : `a ${noun}`}`}
        onSubmit={submit}
        capitalize={noun === 'tag' ? 'sentences' : 'words'}
        raised
      />
      {problem}
      {list}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: hitTarget + space.md },
  actions: { flexDirection: 'row', gap: space.sm, marginTop: space.sm },
});
