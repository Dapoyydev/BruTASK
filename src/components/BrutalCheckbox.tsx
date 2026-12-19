import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { BORDERS, COLORS, FONTS, MOTION } from '../theme/tokens';

interface BrutalCheckboxProps {
  checked: boolean;
  onToggle: () => void;
  inverted?: boolean;
  accessibilityLabel: string;
}

export function BrutalCheckbox({
  checked,
  onToggle,
  inverted = false,
  accessibilityLabel,
}: BrutalCheckboxProps) {
  const reducedMotion = useReducedMotion();
  const stampScale = useSharedValue(1);
  const checkOpacity = useSharedValue(checked ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      stampScale.value = 1;
      checkOpacity.value = withTiming(checked ? 1 : 0, { duration: MOTION.reducedDurationMs });
      return;
    }

    checkOpacity.value = withTiming(checked ? 1 : 0, { duration: 90 });
    if (checked) {
      stampScale.value = withSequence(
        withTiming(0.72, { duration: 45 }),
        withSpring(1, MOTION.spring)
      );
    } else {
      stampScale.value = withSpring(1, MOTION.spring);
    }
  }, [checked, reducedMotion, stampScale, checkOpacity]);

  const boxStyle = useAnimatedStyle(() => ({
    transform: [{ scale: stampScale.value }],
  }));

  const markStyle = useAnimatedStyle(() => ({
    opacity: checkOpacity.value,
    transform: [{ scale: reducedMotion ? 1 : 0.7 + 0.3 * checkOpacity.value }],
  }));

  return (
    <Pressable
      onPress={onToggle}
      hitSlop={8}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={accessibilityLabel}
    >
      <Animated.View
        style={[
          styles.box,
          {
            backgroundColor: checked
              ? COLORS.green
              : inverted
                ? COLORS.canvas
                : COLORS.surface,
          },
          boxStyle,
        ]}
      >
        <Animated.Text style={[styles.checkMark, markStyle]}>✓</Animated.Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    width: 26,
    height: 26,
    borderWidth: 2.5,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 16,
    lineHeight: 18,
    color: COLORS.ink,
  },
});
