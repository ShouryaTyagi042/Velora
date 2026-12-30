import { StyleSheet, TextInput, View } from 'react-native';

import { hitTarget, radius, space, typography, useColors } from '@/theme/theme';

import { Icon } from './Icon';
import { IconButton } from './IconButton';

type Props = {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  onSubmit?: () => void;
  capitalize?: 'none' | 'words' | 'sentences';
  /** On a sheet, which has the field's usual colour itself. */
  raised?: boolean;
};

export function SearchInput({ value, onChange, placeholder, onSubmit, capitalize = 'none', raised }: Props) {
  const c = useColors();
  return (
    <View style={[styles.field, { backgroundColor: raised ? c.surfaceAlt : c.surface }]}>
      <Icon name="search" color={c.textMuted} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={c.textMuted}
        autoCorrect={false}
        autoCapitalize={capitalize}
        returnKeyType={onSubmit ? 'done' : 'search'}
        onSubmitEditing={onSubmit}
        submitBehavior={onSubmit ? 'submit' : undefined}
        accessibilityLabel={placeholder}
        style={[typography.body, styles.input, { color: c.text }]}
      />
      {value !== '' && (
        <IconButton icon="remove" label="Clear search" onPress={() => onChange('')} color={c.textMuted} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingLeft: space.md,
    borderRadius: radius.md,
    minHeight: hitTarget + space.xs,
    width: '100%',
    maxWidth: 640,
  },
  input: { flex: 1, minHeight: hitTarget, outlineWidth: 0 },
});
