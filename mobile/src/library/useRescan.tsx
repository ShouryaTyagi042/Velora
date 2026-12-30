import { Platform, RefreshControl, StyleSheet, View } from 'react-native';

import { messageFor } from '@/components/ErrorView';
import { IconButton } from '@/components/IconButton';
import { Notice } from '@/components/Notice';
import { Text } from '@/components/Text';
import { useScan } from '@/hooks/useScan';
import { useColors, useGutter } from '@/theme/theme';

/** Pull to refresh = rescan the library on the server, then reload. The parts a library tab shows for it. */
export function useRescan(reload: () => void) {
  const c = useColors();
  const gutter = useGutter();
  const { scan, scanning, job, error } = useScan(reload);
  return {
    scan: () => void scan(),
    control: <RefreshControl refreshing={scanning} onRefresh={scan} />,
    // A browser has no pull to refresh.
    button: Platform.OS === 'web' && (
      <IconButton
        icon="refresh"
        label="Rescan library"
        onPress={() => void scan()}
        disabled={scanning}
        color={c.textMuted}
      />
    ),
    status: scanning ? (
      <Text variant="meta" muted style={styles.line} accessibilityLiveRegion="polite">
        {job && job.total > 0 ? `Scanning… ${job.done} found` : 'Scanning your library…'}
      </Text>
    ) : error ? (
      <View style={{ paddingHorizontal: gutter }}>
        <Notice
          text={`The rescan didn’t finish. ${messageFor(error).title}.`}
          action="Try again"
          onPress={() => void scan()}
        />
      </View>
    ) : undefined,
  };
}

const styles = StyleSheet.create({ line: { textAlign: 'center' } });
