import React from 'react';
import { 
  Text, 
  StyleSheet, 
  ActivityIndicator,
  ViewStyle,
  TextStyle,
  PressableProps,
  StyleProp
} from 'react-native';
import { Colors, Sizing, Border, Type } from '../constants/theme';
import { PressableScale } from './PressableScale';
import { useColorScheme } from '../hooks/use-color-scheme';

interface ButtonProps extends Omit<PressableProps, 'style' | 'children'> {
  title: string;
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

export const Button: React.FC<ButtonProps> = ({
  title,
  variant = 'primary',
  size = 'md',
  loading = false,
  leftIcon,
  rightIcon,
  style,
  textStyle,
  disabled,
  ...props
}) => {
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];
  const isDisabled = Boolean(disabled || loading);

  const getBackgroundColor = () => {
    if (isDisabled) return theme.border;
    switch (variant) {
      case 'primary': return theme.primary;
      case 'secondary': return theme.secondary;
      case 'danger': return theme.danger;
      case 'outline': return 'transparent';
      case 'ghost': return 'transparent';
      default: return theme.primary;
    }
  };

  const getTextColor = () => {
    if (isDisabled) return theme.icon;
    switch (variant) {
      case 'primary':
      case 'secondary':
      case 'danger':
        return '#FFFFFF';
      case 'outline':
      case 'ghost':
        return theme.primaryText;
      default:
        return '#FFFFFF';
    }
  };

  const getBorderColor = () => {
    if (isDisabled) return theme.border;
    if (variant === 'outline') return theme.primary;
    return 'transparent';
  };

  const getHeight = () => {
    switch (size) {
      case 'sm': return 36;
      case 'lg': return 56;
      case 'md':
      default: return 48;
    }
  };

  return (
    <PressableScale
      rippleColor={variant === 'outline' || variant === 'ghost' ? `${theme.primary}33` : 'rgba(255,255,255,0.25)'}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={[
        styles.container,
        {
          backgroundColor: getBackgroundColor(),
          borderColor: getBorderColor(),
          borderWidth: variant === 'outline' ? 1.5 : 0,
          height: getHeight(),
        },
        style,
      ]}
      {...props}
    >
      {loading ? (
        <>
          <ActivityIndicator color={getTextColor()} size="small" />
          <Text
            style={[
              styles.text,
              { color: getTextColor(), marginLeft: Sizing.sm },
              textStyle,
            ]}
          >
            {title}
          </Text>
        </>
      ) : (
        <>
          {leftIcon && <React.Fragment>{leftIcon}</React.Fragment>}
          <Text
            style={[
              styles.text,
              { color: getTextColor(), marginLeft: leftIcon ? Sizing.sm : 0, marginRight: rightIcon ? Sizing.sm : 0 },
              textStyle,
            ]}
          >
            {title}
          </Text>
          {rightIcon && <React.Fragment>{rightIcon}</React.Fragment>}
        </>
      )}
    </PressableScale>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Border.pill,
    paddingHorizontal: Sizing.xl,
  },
  text: {
    ...Type.body,
    fontWeight: '600',
  },
});
