import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { close } from '@/nav';
import { palette, radius, scrim, space } from '@/theme/theme';

import { IconButton } from './IconButton';

/** The way back on pages whose picture runs to the top edge: readable on any picture, in either theme. */
export function BackButton() {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.place, { top: insets.top + space.sm }]}>
      <IconButton icon="back" label="Back" onPress={close} color={palette.dark.text} />
    </View>
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute', left: space.md, borderRadius: radius.pill, backgroundColor: scrim.badge },
});
