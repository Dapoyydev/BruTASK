import React from 'react';
import { Pressable, StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { BORDERS, COLORS, FONTS, MOTION, SHADOWS } from '../theme/tokens';

interface BrutalButtonProps {
  label?: string;
  onPress: () => void;
  backgroundColor?: string;
  textColor?: string;
  shadowOffset?: number;
  borderWidth?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
  children?: React.ReactNode;
}

export function BrutalButton({
  label,
  onPress,
  backgroundColor = COLORS.yellow,
  textColor = COLORS.ink,
  shadowOffset = SHADOWS.md,
  borderWidth = BORDERS.thin,
  disabled = false,
  style,
  contentStyle,
  textStyle,
  accessibilityLabel,
  children,
}: BrutalButtonProps) {
  const reducedMotion = useReducedMotion();
  const pressed = useSharedValue(0);

  const animatedSurfaceStyle = useAnimatedStyle(() => {
    if (reducedMotion) {
      return {
        opacity: pressed.value > 0 ? 0.78 : 1,
        transform: [{ translateX: 0 }, { translateY: 0 }],
      };
    }
    const shift = pressed.value * shadowOffset;
    return {
      transform: [{ translateX: shift }, { translateY: shift }],
    };
  }, [reducedMotion, shadowOffset]);

  const handlePressIn = () => {
    if (disabled) return;
    pressed.value = reducedMotion
      ? withTiming(1, { duration: MOTION.reducedDurationMs })
      : withSpring(1, MOTION.spring);
  };

  const handlePressOut = () => {
    pressed.value = reducedMotion
      ? withTiming(0, { duration: MOTION.reducedDurationMs })
      : withSpring(0, MOTION.spring);
  };

  return (
    <View style={[styles.wrapper, { paddingRight: shadowOffset, paddingBottom: shadowOffset }, style]}>
      {shadowOffset > 0 && (
        <View
          pointerEvents="none"
          style={[
            styles.shadow,
            {
              top: shadowOffset,
              left: shadowOffset,
              right: 0,
              bottom: 0,
              borderRadius: BORDERS.radius,
            },
          ]}
        />
      )}
      <Pressable
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
      >
        <Animated.View
          style={[
            styles.surface,
            {
              backgroundColor: disabled ? COLORS.doneCard : backgroundColor,
              borderWidth,
              borderRadius: BORDERS.radius,
            },
            contentStyle,
            animatedSurfaceStyle,
          ]}
        >
          {children ?? (
            <Text style={[styles.label, { color: textColor }, textStyle]} numberOfLines={1}>
              {label}
            </Text>
          )}
        </Animated.View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
  },
  shadow: {
    position: 'absolute',
    backgroundColor: COLORS.ink,
  },
  surface: {
    borderColor: COLORS.ink,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  label: {
    fontFamily: FONTS.heading,
    fontSize: 13,
    letterSpacing: 0.4,
  },
});
