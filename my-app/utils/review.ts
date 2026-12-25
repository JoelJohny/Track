import AsyncStorage from '@react-native-async-storage/async-storage';
import * as StoreReview from 'expo-store-review';

const LAST_PROMPT_KEY = 'jetsum-last-review-prompt';
const MIN_DAYS_BETWEEN_PROMPTS = 120;

export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.jetsum.app';

// Asks for a store review after a success moment (25th expense on a trip, group settled up).
// Play policy: never from a button and never after a "do you like it?" question. Play also
// decides on its own whether to show the dialog, so a call may show nothing.
export async function maybeAskForReview() {
  try {
    if (!(await StoreReview.hasAction())) {
      return;
    }

    const lastPrompt = Number(await AsyncStorage.getItem(LAST_PROMPT_KEY)) || 0;
    if (Date.now() - lastPrompt < MIN_DAYS_BETWEEN_PROMPTS * 24 * 60 * 60 * 1000) {
      return;
    }

    await AsyncStorage.setItem(LAST_PROMPT_KEY, String(Date.now()));
    await StoreReview.requestReview();
  } catch {
    // A review prompt is never worth an error message.
  }
}
