import React, { useState } from 'react';
import { Animated, Easing, Platform, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

type PressableScaleProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  // Android ripple colour. Leave out on cards, where a rectangular ripple would cross the rounded corners.
  rippleColor?: string;
};

// Shrinks slightly while pressed (fast in, slower out), like a physical button.
export function PressableScale({ style, rippleColor, onPressIn, onPressOut, disabled, children, ...props }: PressableScaleProps) {
  const [scale] = useState(() => new Animated.Value(1));
  const animateTo = (toValue: number, duration: number) => {
    Animated.timing(scale, { toValue, duration, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  };

  return (
    <AnimatedPressable
      {...props}
      disabled={disabled}
      android_ripple={rippleColor ? { color: rippleColor, foreground: true } : undefined}
      onPressIn={(event) => {
        if (!disabled) animateTo(0.97, 100);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        animateTo(1, 160);
        onPressOut?.(event);
      }}
      // overflow clips the Android ripple to the rounded shape; iOS keeps it visible so shadows aren't clipped.
      style={[style, !!rippleColor && Platform.OS === 'android' && { overflow: 'hidden' }, { transform: [{ scale }] }]}
    >
      {children}
    </AnimatedPressable>
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
