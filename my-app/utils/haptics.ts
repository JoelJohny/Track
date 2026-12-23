import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

// Used for four moments only: something saved or created, a category picked, and a
// destructive confirm. Android uses its own haptic constants; impactAsync there is a plain vibration.
const play = (ios: () => Promise<void>, android: Haptics.AndroidHaptics) => {
  const run = Platform.OS === 'ios' ? ios : Platform.OS === 'android' ? () => Haptics.performAndroidHapticsAsync(android) : null;
  run?.().catch(() => {});
};

export const hapticSuccess = () =>
  play(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success), Haptics.AndroidHaptics.Confirm);

export const hapticSelection = () =>
  play(() => Haptics.selectionAsync(), Haptics.AndroidHaptics.Segment_Tick);

export const hapticWarning = () =>
  play(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning), Haptics.AndroidHaptics.Reject);
