import React from 'react';
import { View, StyleSheet, ViewStyle, ViewProps, StyleProp } from 'react-native';
import { Colors, Shadows, Border, Sizing } from '../constants/theme';
import { useColorScheme } from '../hooks/use-color-scheme';

interface CardProps extends ViewProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  variant?: 'elevated' | 'outlined' | 'filled';
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

export const Card: React.FC<CardProps> = ({
  children,
  style,
  variant = 'elevated',
  padding = 'md',
  ...props
}) => {
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];

  const getPadding = () => {
    switch (padding) {
      case 'none': return 0;
      case 'sm': return Sizing.sm;
      case 'lg': return Sizing.lg;
      case 'md':
      default: return Sizing.md;
    }
  };

  const getVariantStyles = (): ViewStyle => {
    switch (variant) {
      case 'outlined':
        return {
          backgroundColor: theme.surface,
          borderWidth: 1,
          borderColor: theme.border,
        };
      case 'filled':
        return {
          backgroundColor: theme.background,
        };
      case 'elevated':
      default:
        return {
          backgroundColor: theme.surface,
          ...Shadows.sm,
        };
    }
  };

  return (
    <View
      style={[
        styles.card,
        getVariantStyles(),
        { padding: getPadding() },
        style,
      ]}
      {...props}
    >
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: Border.lg,
    overflow: 'hidden', // Ensures inner contents don't bleed out of borders
  },
});
