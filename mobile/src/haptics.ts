import * as Haptics from 'expo-haptics';

/** Small, deliberate feedback: play/pause, a filter, a page turn. Never fails the action. */
export const haptic = {
  tap: () => void Haptics.selectionAsync().catch(() => {}),
  impact: () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}),
  success: () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
};
