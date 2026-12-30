import { Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyView } from '@/components/EmptyView';
import { Collection } from '@/library/Collection';
import { LiveScreen } from '@/live/Live';
import { close } from '@/nav';
import { useColors } from '@/theme/theme';

/** Everything with one tag. */
export default function TagRoute() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <LiveScreen>
      <Stack.Screen options={{ title: name }} />
      <View style={[styles.page, { backgroundColor: c.bg }]}>
        <Collection
          key={name}
          of={{ tag: name }}
          rail={false}
          bottomInset={insets.bottom}
          empty={
            <EmptyView
              icon="tag"
              title={`Nothing is tagged “${name}”`}
              detail="The last thing that had it lost it, or went to the bin."
              action={{ title: 'Go back', onPress: close }}
            />
          }
        />
      </View>
    </LiveScreen>
  );
}

const styles = StyleSheet.create({ page: { flex: 1 } });
