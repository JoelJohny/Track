import { Alert, AlertButton, Platform } from 'react-native';

// react-native-web's Alert.alert does nothing, which silently disables every
// confirm-then-act flow (delete trip, delete expense, settle, import) on web.
// Map it onto the browser's own dialogs: one confirm() per non-cancel button,
// in order, falling back to the cancel button.
export const installWebAlert = () => {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return;
  }

  Alert.alert = (title: string, message?: string, buttons?: AlertButton[]) => {
    const text = [title, message].filter(Boolean).join('\n\n');
    const options: AlertButton[] = buttons && buttons.length > 0 ? buttons : [{ text: 'OK' }];
    const cancelButton = options.find((button) => button.style === 'cancel');
    const actionButtons = options.filter((button) => button !== cancelButton);

    if (actionButtons.length === 0 || (actionButtons.length === 1 && !cancelButton)) {
      window.alert(text);
      (actionButtons[0] || cancelButton)?.onPress?.();
      return;
    }

    for (const button of actionButtons) {
      const prompt = actionButtons.length === 1 ? text : `${text}\n\n${button.text}?`;
      if (window.confirm(prompt)) {
        button.onPress?.();
        return;
      }
    }

    cancelButton?.onPress?.();
  };
};
