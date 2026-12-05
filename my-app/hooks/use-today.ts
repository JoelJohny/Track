import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { todayKey } from '../utils/date';

const msUntilNextMidnight = () => {
  const now = new Date();
  const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return nextMidnight.getTime() - now.getTime() + 1000;
};

// Today's date key. Tab screens never unmount, so a plain `new Date()` in render
// would leave trip status and "Day X of Y" stuck on the day the app was opened.
export function useTodayKey() {
  const [today, setToday] = useState(() => todayKey());

  useEffect(() => {
    const refresh = () => setToday(todayKey());

    let timer: ReturnType<typeof setTimeout>;
    const scheduleMidnightRefresh = () => {
      timer = setTimeout(() => {
        refresh();
        scheduleMidnightRefresh();
      }, msUntilNextMidnight());
    };
    scheduleMidnightRefresh();

    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') {
        refresh();
      }
    });

    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, []);

  return today;
}
