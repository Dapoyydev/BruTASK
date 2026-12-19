import React, { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { BORDERS, COLORS, FONTS, MOTION, PRIORITY_COLORS, SHADOWS } from '../theme/tokens';
import { Task } from '../types/task';
import { isTaskOverdue } from '../logic/taskFilters';
import { formatRRuleLabel } from '../logic/rrule';
import { formatDueShort, formatTimeHHmm } from '../utils/dateFormat';
import { BrutalCheckbox } from './BrutalCheckbox';

export interface CardRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface TaskCardProps {
  task: Task;
  index: number;
  now: Date;
  onToggleComplete: (task: Task) => void;
  onPressCard: (task: Task, rect: CardRect) => void;
}

/**
 * Custom Snap-Out exit animation per PRD Section 6:
 * 180ms cubic-bezier(0.4, 0, 1, 1): shifts x: +48px, shrinks scale: 0.94, opacity -> 0.
 */
const snapOutExit = () => {
  'worklet';
  const easing = Easing.bezier(
    MOTION.exitBezier[0],
    MOTION.exitBezier[1],
    MOTION.exitBezier[2],
    MOTION.exitBezier[3]
  );
  return {
    initialValues: {
      opacity: 1,
      transform: [{ translateX: 0 }, { scale: 1 }],
    },
    animations: {
      opacity: withTiming(0, { duration: MOTION.exitDurationMs, easing }),
      transform: [
        { translateX: withTiming(MOTION.exitTranslateX, { duration: MOTION.exitDurationMs, easing }) },
        { scale: withTiming(MOTION.exitScale, { duration: MOTION.exitDurationMs, easing }) },
      ],
    },
  };
};

export function TaskCard({ task, index, now, onToggleComplete, onPressCard }: TaskCardProps) {
  const reducedMotion = useReducedMotion();
  const cardRef = useRef<React.ComponentRef<typeof View>>(null);

  const overdue = isTaskOverdue(task, now);
  const completed = task.is_completed;
  const dueLabel = formatDueShort(task.due_at, now);
  const repeatLabel = formatRRuleLabel(task.repeat_rule);
  const remindLabel = task.remind_at ? formatTimeHHmm(new Date(task.remind_at)) : null;

  // Stagger enter: y: +16px with 40ms delay per card, capped at 6 cards (240ms)
  const enterProgress = useSharedValue(reducedMotion ? 1 : 0);
  useEffect(() => {
    if (reducedMotion) {
      enterProgress.value = withTiming(1, { duration: MOTION.reducedDurationMs });
      return;
    }
    const cappedIndex = Math.min(index, MOTION.staggerMaxCards);
    enterProgress.value = withDelay(
      cappedIndex * MOTION.staggerMs,
      withTiming(1, { duration: 180, easing: Easing.out(Easing.cubic) })
    );
  }, [index, reducedMotion, enterProgress]);

  const staggerStyle = useAnimatedStyle(() => {
    if (reducedMotion) {
      return { opacity: enterProgress.value };
    }
    return {
      opacity: enterProgress.value,
      transform: [{ translateY: (1 - enterProgress.value) * MOTION.staggerEnterY }],
    };
  }, [reducedMotion]);

  const surfaceColor = completed
    ? COLORS.doneCard
    : overdue
      ? COLORS.pink
      : COLORS.surface;

  const priorityBarColor = overdue
    ? COLORS.ink
    : completed
      ? '#9CA3AF'
      : PRIORITY_COLORS[task.priority];

  const handlePress = () => {
    if (cardRef.current) {
      cardRef.current.measureInWindow((x, y, width, height) => {
        onPressCard(task, { x, y, width, height });
      });
    } else {
      onPressCard(task, { x: 16, y: 200, width: 340, height: 100 });
    }
  };

  const layoutTransition = reducedMotion
    ? undefined
    : LinearTransition.springify()
        .stiffness(MOTION.spring.stiffness)
        .damping(MOTION.spring.damping)
        .mass(MOTION.spring.mass);

  const badgeLayoutTransition = reducedMotion
    ? undefined
    : LinearTransition.springify()
        .stiffness(MOTION.spring.stiffness)
        .damping(MOTION.spring.damping)
        .mass(MOTION.spring.mass);

  return (
    <Animated.View
      layout={layoutTransition}
      entering={reducedMotion ? FadeIn.duration(MOTION.reducedDurationMs) : undefined}
      exiting={reducedMotion ? FadeOut.duration(MOTION.reducedDurationMs) : snapOutExit}
      style={[
        styles.outer,
        !completed && { paddingRight: SHADOWS.md, paddingBottom: SHADOWS.md },
        staggerStyle,
      ]}
    >
      {!completed && <View pointerEvents="none" style={styles.shadow} />}

      <View
        ref={cardRef}
        collapsable={false}
        style={[
          styles.card,
          {
            backgroundColor: surfaceColor,
            borderWidth: completed ? BORDERS.thin : 2.5,
          },
        ]}
      >
        <View style={[styles.priorityBar, { backgroundColor: priorityBarColor }]} />

        <View style={styles.body}>
          <BrutalCheckbox
            checked={completed}
            inverted={overdue}
            onToggle={() => onToggleComplete(task)}
            accessibilityLabel={completed ? `Batal selesaikan ${task.title}` : `Selesaikan ${task.title}`}
          />

          <Pressable onPress={handlePress} style={styles.contentArea} accessibilityRole="button">
            <View style={styles.titleRow}>
              <Text
                style={[styles.title, completed && styles.titleDone]}
                numberOfLines={2}
              >
                {task.title}
              </Text>
            </View>

            {!!task.notes && (
              <Text style={[styles.notes, completed && styles.notesDone]} numberOfLines={1}>
                {task.notes}
              </Text>
            )}

            <View style={styles.badgeRow}>
              {overdue && (
                <Animated.View
                  layout={badgeLayoutTransition}
                  style={[styles.badge, styles.overdueBadge]}
                >
                  <Text style={styles.overdueBadgeText}>TERLEWAT</Text>
                </Animated.View>
              )}

              {dueLabel && (
                <Animated.View
                  layout={badgeLayoutTransition}
                  style={[
                    styles.badge,
                    { backgroundColor: overdue ? COLORS.canvas : COLORS.yellow },
                  ]}
                >
                  <Text style={styles.badgeText}>
                    {dueLabel} · {task.duration_minutes}M
                  </Text>
                </Animated.View>
              )}

              <Animated.View
                layout={badgeLayoutTransition}
                style={[styles.badge, { backgroundColor: COLORS.canvas }]}
              >
                <Text style={styles.badgeText}>#{task.category}</Text>
              </Animated.View>

              {remindLabel && !completed && (
                <Animated.View
                  layout={badgeLayoutTransition}
                  style={[styles.badge, { backgroundColor: COLORS.orange }]}
                >
                  <Text style={styles.badgeText}>ALARM {remindLabel}</Text>
                </Animated.View>
              )}

              {repeatLabel && (
                <Animated.View
                  layout={badgeLayoutTransition}
                  style={[styles.badge, { backgroundColor: COLORS.blue }]}
                >
                  <Text style={styles.badgeText}>↻ {repeatLabel}</Text>
                </Animated.View>
              )}
            </View>
          </Pressable>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  outer: {
    position: 'relative',
    marginBottom: 12,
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
    flexDirection: 'row',
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    overflow: 'hidden',
  },
  priorityBar: {
    width: BORDERS.priorityBarWidth,
    borderRightWidth: BORDERS.thin,
    borderRightColor: COLORS.ink,
  },
  body: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 12,
    gap: 12,
  },
  contentArea: {
    flex: 1,
    gap: 6,
  },
  titleRow: {
    position: 'relative',
    justifyContent: 'center',
  },
  title: {
    fontFamily: FONTS.bodyBold,
    fontSize: 15,
    lineHeight: 20,
    color: COLORS.ink,
  },
  titleDone: {
    color: '#374151',
    textDecorationLine: 'line-through',
    textDecorationColor: COLORS.ink,
    textDecorationStyle: 'solid',
  },
  notes: {
    fontFamily: FONTS.body,
    fontSize: 13,
    color: COLORS.mutedText,
  },
  notesDone: {
    color: '#6B7280',
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  badge: {
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    color: COLORS.ink,
    letterSpacing: 0.3,
  },
  overdueBadge: {
    backgroundColor: COLORS.ink,
  },
  overdueBadgeText: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 10,
    color: COLORS.yellow,
    letterSpacing: 0.4,
  },
});
