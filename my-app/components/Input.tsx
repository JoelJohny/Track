import React, { useState } from 'react';
import { 
  View, 
  TextInput, 
  StyleSheet, 
  Text,
  TextInputProps,
  ViewStyle
} from 'react-native';
import { Colors, Sizing, Border } from '../constants/theme';
import { useColorScheme } from '../hooks/use-color-scheme';

interface InputProps extends TextInputProps {
  label?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  error?: string;
  containerStyle?: ViewStyle;
}

export const Input: React.FC<InputProps> = ({
  label,
  leftIcon,
  rightIcon,
  error,
  containerStyle,
  onFocus,
  onBlur,
  ...props
}) => {
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View style={[styles.container, containerStyle]}>
      {label && (
        <Text style={[styles.label, { color: theme.text }]}>
          {label}
        </Text>
      )}
      <View
        style={[
          styles.inputContainer,
          {
            backgroundColor: theme.background,
            borderColor: error ? theme.danger : isFocused ? theme.primary : theme.border,
          },
        ]}
      >
        {leftIcon && <View style={styles.leftIcon}>{leftIcon}</View>}
        <TextInput
          style={[
            styles.input,
            { color: theme.text },
          ]}
          placeholderTextColor={theme.icon}
          onFocus={(e) => {
            setIsFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setIsFocused(false);
            onBlur?.(e);
          }}
          {...props}
        />
        {rightIcon && <View style={styles.rightIcon}>{rightIcon}</View>}
      </View>
      {error && (
        <Text style={[styles.errorText, { color: theme.dangerText }]}>
          {error}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: Sizing.md,
  },
  label: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: Sizing.xs,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: Border.md,
    minHeight: 52,
    paddingHorizontal: Sizing.md,
  },
  input: {
    flex: 1,
    fontSize: 16,
    height: '100%',
  },
  leftIcon: {
    marginRight: Sizing.sm,
  },
  rightIcon: {
    marginLeft: Sizing.sm,
  },
  errorText: {
    fontSize: 12,
    marginTop: Sizing.xs,
  },
});
