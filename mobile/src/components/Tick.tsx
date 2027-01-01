import { StyleSheet, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { iconSize, useColors } from '@/theme/theme';

import { Icon } from './Icon';

type Props = {
  on: boolean;
  color?: string;
  size?: keyof typeof iconSize;
  /** A box to tick (many can be chosen): shows an empty circle while off. One of a set shows nothing. */
  box?: boolean;
};

/** The mark on a chosen row: a filled circle with a tick that springs in when it is chosen. */
export function Tick({ on, color, size = 'md', box }: Props) {
  const c = useColors();
  if (!on) return box ? <Icon name="unticked" size={size} color={c.textFaint} /> : null;
  return (
    <View style={styles.box}>
      <Animated.View entering={ZoomIn.springify().damping(12).stiffness(300)}>
        <Icon name="ticked" size={size} color={color ?? c.accent} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({ box: { alignItems: 'center', justifyContent: 'center' } });
