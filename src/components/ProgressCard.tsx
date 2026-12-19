import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { BORDERS, COLORS, FONTS, MOTION, SHADOWS } from '../theme/tokens';
import { DailyProgress } from '../logic/taskFilters';

interface ProgressCardProps {
  progress: DailyProgress;
}

export function ProgressCard({ progress }: ProgressCardProps) {
  const reducedMotion = useReducedMotion();
  const fillRatio = useSharedValue(progress.percent);

  useEffect(() => {
    fillRatio.value = reducedMotion
      ? withTiming(progress.percent, { duration: MOTION.reducedDurationMs })
      : withSpring(progress.percent, MOTION.spring);
  }, [progress.percent, reducedMotion, fillRatio]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${Math.max(0, Math.min(100, fillRatio.value))}%`,
  }));

  return (
    <View style={styles.outer}>
      <View pointerEvents="none" style={styles.shadow} />
      <View style={styles.card}>
        <View style={styles.topRow}>
          <View style={styles.leftCol}>
            <Text style={styles.eyebrow}>PROGRES HARI INI</Text>
            <View style={styles.countRow}>
              <Text style={styles.countText}>
                {progress.completedToday}/{progress.totalToday}
              </Text>
              <Text style={styles.countSuffix}>TUGAS SELESAI</Text>
            </View>
          </View>

          <View
            style={[
              styles.streakBadge,
              { backgroundColor: progress.streakDays > 0 ? COLORS.yellow : COLORS.doneCard },
            ]}
          >
            <Text style={styles.streakNumber}>🔥 {progress.streakDays}H</Text>
            <Text style={styles.streakLabel}>STREAK</Text>
          </View>
        </View>

        <View style={styles.track}>
          <Animated.View style={[styles.fill, fillStyle]} />
          <Text style={styles.percentLabel}>{progress.percent}%</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    position: 'relative',
    paddingRight: SHADOWS.md,
    paddingBottom: SHADOWS.md,
    marginBottom: 14,
  },
  shadow: {
    position: 'absolute',
    top: SHADOWS.md,
    left: SHADOWS.md,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.ink,
    borderRadius: BORDERS.radius,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderWidth: BORDERS.thick,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    padding: 14,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  leftCol: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    letterSpacing: 1,
    color: COLORS.mutedText,
  },
  countRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  countText: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 24,
    color: COLORS.ink,
  },
  countSuffix: {
    fontFamily: FONTS.heading,
    fontSize: 13,
    color: COLORS.ink,
  },
  streakBadge: {
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'center',
    minWidth: 74,
  },
  streakNumber: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 14,
    color: COLORS.ink,
  },
  streakLabel: {
    fontFamily: FONTS.mono,
    fontSize: 9,
    letterSpacing: 0.8,
    color: COLORS.ink,
  },
  track: {
    height: 22,
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    backgroundColor: COLORS.canvas,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: COLORS.green,
    borderRightWidth: 2,
    borderRightColor: COLORS.ink,
  },
  percentLabel: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 11,
    color: COLORS.ink,
    textAlign: 'right',
    paddingRight: 8,
  },
});
