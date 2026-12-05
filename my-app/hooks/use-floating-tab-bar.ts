import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const TAB_BAR_HEIGHT = Platform.OS === 'ios' ? 72 : 64;

// Geometry of the floating tab bar. With Android edge-to-edge the system
// navigation bar sits inside the window, so the bar (and anything placed above
// it, like the Home FAB) must be lifted by the bottom inset.
export function useFloatingTabBar() {
  const insets = useSafeAreaInsets();
  const bottom = Platform.OS === 'ios'
    ? Math.max(insets.bottom - 10, 24)
    : insets.bottom + 16;

  return {
    bottom,
    height: TAB_BAR_HEIGHT,
    // Bottom offset that clears the bar with a small gap.
    clearance: bottom + TAB_BAR_HEIGHT + 14,
  };
}
