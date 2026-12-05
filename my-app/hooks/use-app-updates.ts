import { useEffect } from 'react';
import { Alert, Platform } from 'react-native';
import * as Updates from 'expo-updates';

// False in development (Metro / Expo Go) and on web, where expo-updates' web stub
// claims to be enabled but has nothing to download.
export const areUpdatesSupported = Updates.isEnabled && Platform.OS !== 'web';

let isRestartPromptVisible = false;
let hasPromptedAutomatically = false;

export const promptToRestartForUpdate = () => {
  if (isRestartPromptVisible) {
    return;
  }

  isRestartPromptVisible = true;
  const dismiss = () => {
    isRestartPromptVisible = false;
  };

  Alert.alert(
    'Update ready',
    'A new version of TripTrack has been downloaded. Restart now to use it? Otherwise it starts the next time you open the app.',
    [
      { text: 'Later', style: 'cancel', onPress: dismiss },
      {
        text: 'Restart',
        onPress: () => {
          dismiss();
          Updates.reloadAsync().catch(() => undefined);
        },
      },
    ],
    { cancelable: true, onDismiss: dismiss }
  );
};

// With checkAutomatically: ON_LOAD, expo-updates downloads a newer update in the
// background at launch but only runs it on the next cold start. Offer to restart
// into it right away, once per launch.
export function useUpdateRestartPrompt() {
  const { isUpdatePending } = Updates.useUpdates();

  useEffect(() => {
    if (!areUpdatesSupported || !isUpdatePending || hasPromptedAutomatically) {
      return;
    }

    hasPromptedAutomatically = true;
    promptToRestartForUpdate();
  }, [isUpdatePending]);
}

export type UpdateCheckOutcome = 'unsupported' | 'up-to-date' | 'ready' | 'failed';

// Manual check (Profile screen). Downloads the update if there is one; the caller
// then offers the restart.
export const checkAndFetchUpdate = async (): Promise<UpdateCheckOutcome> => {
  if (!areUpdatesSupported) {
    return 'unsupported';
  }

  try {
    const result = await Updates.checkForUpdateAsync();
    if (!result.isAvailable) {
      return 'up-to-date';
    }

    await Updates.fetchUpdateAsync();
    return 'ready';
  } catch {
    return 'failed';
  }
};
