import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { authedSource } from '@/api/client';
import { portraitUrl, type Actor } from '@/api/media';
import { motion, radius, useColors, useReduceMotion } from '@/theme/theme';

import { Text } from './Text';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => [...w][0])
    .filter((_, i, all) => i === 0 || i === all.length - 1)
    .join('')
    .toUpperCase();

/**
 * An actor, as seen in their own films: the server picks one of their thumbnails, cropped here to
 * whatever shape is asked for. Their initials until there is one.
 */
export function ActorPortrait({
  actor,
  size = 'card',
  style,
  children,
}: {
  actor: Actor;
  size?: 'tile' | 'card' | 'page';
  style?: StyleProp<ViewStyle>;
  /** Over the picture. */
  children?: ReactNode;
}) {
  const c = useColors();
  const reduce = useReduceMotion();
  const uri = portraitUrl(actor);
  const [failed, setFailed] = useState<string>();
  return (
    <View style={[styles.frame, { backgroundColor: c.surfaceAlt }, style]}>
      {uri && failed !== uri ? (
        <Image
          source={authedSource(uri)}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="disk"
          transition={reduce ? 0 : motion.fast}
          onError={() => setFailed(uri)}
          accessible={false}
        />
      ) : (
        <Text
          variant={size === 'tile' ? 'headline' : 'display'}
          color={c.textMuted}
          style={size === 'page' && styles.large}
          accessible={false}>
          {initials(actor.name)}
        </Text>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  large: { fontSize: 72, lineHeight: 80 },
});
