import React, { useEffect, useState } from 'react';
import {
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  interpolate,
  interpolateColor,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { BORDERS, COLORS, FONTS, MOTION, SHADOWS } from '../theme/tokens';
import {
  CreateTaskInput,
  DEFAULT_CATEGORY,
  DEFAULT_DURATION_MINUTES,
  DEFAULT_PRIORITY,
  MAX_TITLE_LENGTH,
  Priority,
  RepeatFrequency,
} from '../types/task';
import { buildRRule } from '../logic/rrule';
import { validateTaskTitle } from '../logic/taskFilters';
import { computeDuePreset, DUE_PRESETS, DuePreset, formatFullDateTime } from '../utils/dateFormat';
import { BrutalButton } from './BrutalButton';
import { DateTimePickerInput } from './DateTimePickerInput';

interface QuickAddComposerProps {
  bottomInset: number;
  onCreateTask: (input: CreateTaskInput) => Promise<void>;
}

const PRIORITIES: { key: Priority; label: string; color: string }[] = [
  { key: 'HIGH', label: 'HIGH', color: COLORS.pink },
  { key: 'MEDIUM', label: 'MED', color: COLORS.yellow },
  { key: 'LOW', label: 'LOW', color: COLORS.green },
];

const REPEATS: { key: RepeatFrequency; label: string }[] = [
  { key: 'NONE', label: 'TIDAK' },
  { key: 'DAILY', label: 'HARIAN' },
  { key: 'WEEKLY', label: 'MINGGUAN' },
  { key: 'MONTHLY', label: 'BULANAN' },
];

const CATEGORIES = ['UMUM', 'KERJA', 'PRIBADI', 'BELAJAR', 'KELOMPOK'];
const DURATIONS = [15, 30, 60];

type ReminderMode = 'OFF' | 'AT_DUE' | 'BEFORE_10M';

function AnimatedChip({
  label,
  active,
  activeColor,
  inactiveColor = COLORS.canvas,
  onPress,
}: {
  label: string;
  active: boolean;
  activeColor: string;
  inactiveColor?: string;
  onPress: () => void;
}) {
  const reducedMotion = useReducedMotion();
  const activeProgress = useSharedValue(active ? 1 : 0);
  const pressProgress = useSharedValue(0);
  const stamp = useSharedValue(1);

  useEffect(() => {
    if (reducedMotion) {
      activeProgress.value = withTiming(active ? 1 : 0, { duration: MOTION.reducedDurationMs });
      stamp.value = 1;
      return;
    }
    activeProgress.value = withSpring(active ? 1 : 0, MOTION.spring);
    if (active) {
      stamp.value = withSequence(
        withTiming(0.92, { duration: 45 }),
        withSpring(1, MOTION.spring)
      );
    }
  }, [active, reducedMotion, activeProgress, stamp]);

  const chipStyle = useAnimatedStyle(() => {
    const backgroundColor = interpolateColor(
      activeProgress.value,
      [0, 1],
      [inactiveColor, activeColor]
    );
    if (reducedMotion) {
      return { backgroundColor, opacity: pressProgress.value > 0 ? 0.78 : 1 };
    }
    const restingOffset = (1 - activeProgress.value) * SHADOWS.sm;
    const shift = Math.min(SHADOWS.sm, restingOffset + pressProgress.value * SHADOWS.sm);
    return {
      backgroundColor,
      transform: [{ translateX: shift }, { translateY: shift }, { scale: stamp.value }],
    };
  }, [reducedMotion, inactiveColor, activeColor]);

  const shadowStyle = useAnimatedStyle(
    () => ({
      opacity: reducedMotion
        ? active
          ? 1
          : 0
        : activeProgress.value * (1 - pressProgress.value * 0.85),
    }),
    [reducedMotion, active]
  );

  return (
    <View style={styles.chipWrap}>
      <Animated.View pointerEvents="none" style={[styles.chipShadow, shadowStyle]} />
      <Pressable
        onPress={onPress}
        onPressIn={() => {
          pressProgress.value = reducedMotion
            ? withTiming(1, { duration: MOTION.reducedDurationMs })
            : withSpring(1, MOTION.spring);
        }}
        onPressOut={() => {
          pressProgress.value = reducedMotion
            ? withTiming(0, { duration: MOTION.reducedDurationMs })
            : withSpring(0, MOTION.spring);
        }}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
      >
        <Animated.View style={[styles.chip, chipStyle]}>
          <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
        </Animated.View>
      </Pressable>
    </View>
  );
}

export function QuickAddComposer({ bottomInset, onCreateTask }: QuickAddComposerProps) {
  const reducedMotion = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [priority, setPriority] = useState<Priority>(DEFAULT_PRIORITY);
  const [category, setCategory] = useState(DEFAULT_CATEGORY);
  const [duration, setDuration] = useState(DEFAULT_DURATION_MINUTES);
  const [dueDate, setDueDate] = useState<Date | null>(null);
  const [selectedPreset, setSelectedPreset] = useState<DuePreset | null>(null);
  const [reminderMode, setReminderMode] = useState<ReminderMode>('AT_DUE');
  const [repeatFreq, setRepeatFreq] = useState<RepeatFrequency>('NONE');
  const [pickerMode, setPickerMode] = useState<'date' | 'time' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  // Android edge-to-edge no longer resizes the window for the keyboard,
  // so track its height and lift the composer above it manually.
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (event) => {
      setKeyboardHeight(event.endCoordinates.height);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const morph = useSharedValue(0);

  useEffect(() => {
    morph.value = reducedMotion
      ? withTiming(expanded ? 1 : 0, { duration: MOTION.reducedDurationMs })
      : withSpring(expanded ? 1 : 0, MOTION.spring);
  }, [expanded, reducedMotion, morph]);

  const screen = Dimensions.get('window');
  const expandedWidth = Math.min(screen.width - 28, 480);
  const baseBottom = Math.max(bottomInset, 14) + 10;
  const keyboardOpen = keyboardHeight > 0;
  // Sit just above the keyboard on Android; iOS is handled by
  // KeyboardAvoidingView's padding behavior below.
  const anchorBottom =
    Platform.OS === 'android' && keyboardOpen ? keyboardHeight + 10 : baseBottom;
  // Shrink the form while the keyboard is open so the header and the
  // Batal/Simpan footer stay on screen instead of sliding off the top.
  const availableHeight =
    screen.height - (keyboardOpen ? keyboardHeight + 10 : baseBottom) - 24;
  const composerMaxHeight = Math.max(280, Math.min(500, availableHeight));
  const maxScrollHeight = Math.max(
    140,
    Math.min(370, Math.round(screen.height * 0.44), composerMaxHeight - 116)
  );

  const containerAnimStyle = useAnimatedStyle(() => {
    const width = reducedMotion
      ? expanded
        ? expandedWidth
        : 60
      : interpolate(morph.value, [0, 1], [60, expandedWidth]);

    const backgroundColor = interpolateColor(
      morph.value,
      [0, 1],
      [COLORS.yellow, COLORS.surface]
    );

    return {
      width,
      backgroundColor,
    };
  }, [reducedMotion, expanded, expandedWidth]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: morph.value * 0.45,
  }));

  const resetForm = () => {
    setTitle('');
    setNotes('');
    setPriority(DEFAULT_PRIORITY);
    setCategory(DEFAULT_CATEGORY);
    setDuration(DEFAULT_DURATION_MINUTES);
    setDueDate(null);
    setSelectedPreset(null);
    setReminderMode('AT_DUE');
    setRepeatFreq('NONE');
    setPickerMode(null);
    setError(null);
  };

  const closeComposer = () => {
    Keyboard.dismiss();
    setExpanded(false);
    setPickerMode(null);
    setError(null);
  };

  const setQuickDue = (preset: DuePreset | 'NONE') => {
    if (preset === 'NONE') {
      setDueDate(null);
      setSelectedPreset(null);
      return;
    }
    setDueDate(computeDuePreset(preset));
    setSelectedPreset(preset);
  };

  const sectionLayout = reducedMotion
    ? undefined
    : LinearTransition.springify()
        .stiffness(MOTION.spring.stiffness)
        .damping(MOTION.spring.damping)
        .mass(MOTION.spring.mass);

  const handleSubmit = async () => {
    const validated = validateTaskTitle(title);
    if (!validated.ok) {
      setError(validated.error);
      return;
    }

    let remindAt: string | null = null;
    if (dueDate && reminderMode !== 'OFF') {
      const offsetMs = reminderMode === 'BEFORE_10M' ? -10 * 60 * 1000 : 0;
      remindAt = new Date(dueDate.getTime() + offsetMs).toISOString();
    }

    setSubmitting(true);
    setError(null);
    try {
      await onCreateTask({
        title: validated.title,
        notes: notes.trim() || null,
        priority,
        category: category.trim() || DEFAULT_CATEGORY,
        duration_minutes: duration,
        due_at: dueDate ? dueDate.toISOString() : null,
        remind_at: remindAt,
        repeat_rule: buildRRule(repeatFreq),
      });
      resetForm();
      setExpanded(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat tugas.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {expanded && (
        <Animated.View style={[styles.backdrop, backdropStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={closeComposer} />
        </Animated.View>
      )}

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        pointerEvents="box-none"
        style={[styles.anchor, { bottom: anchorBottom }]}
      >
        <View style={styles.morphOuter}>
          <View pointerEvents="none" style={styles.morphShadow} />
          <Animated.View style={[styles.morphBox, containerAnimStyle]}>
            {!expanded ? (
              <Pressable
                onPress={() => setExpanded(true)}
                style={styles.fabTouch}
                accessibilityRole="button"
                accessibilityLabel="Tambah tugas baru"
              >
                <Text style={styles.fabPlus}>+</Text>
              </Pressable>
            ) : (
              <View style={[styles.composerBody, { maxHeight: composerMaxHeight }]}>
                <View style={styles.composerHeader}>
                  <Text style={styles.composerTitle}>TUGAS BARU</Text>
                  <Pressable onPress={closeComposer} hitSlop={8} style={styles.closeBtn}>
                    <Text style={styles.closeBtnText}>✕</Text>
                  </Pressable>
                </View>

                <ScrollView
                  style={{ maxHeight: maxScrollHeight }}
                  contentContainerStyle={styles.composerScrollContent}
                  keyboardShouldPersistTaps="handled"
                >
                  {!!error && (
                    <View style={styles.errorBox}>
                      <Text style={styles.errorText}>{error}</Text>
                    </View>
                  )}

                  <View>
                    <View style={styles.rowBetween}>
                      <Text style={styles.sectionLabel}>JUDUL TUGAS *</Text>
                      <Text style={styles.counter}>
                        {title.length}/{MAX_TITLE_LENGTH}
                      </Text>
                    </View>
                    <TextInput
                      value={title}
                      onChangeText={setTitle}
                      maxLength={MAX_TITLE_LENGTH}
                      placeholder="Contoh: Kirim laporan sprint"
                      placeholderTextColor="#6B7280"
                      autoFocus
                      style={styles.input}
                    />
                  </View>

                  <TextInput
                    value={notes}
                    onChangeText={setNotes}
                    placeholder="Catatan singkat (opsional)"
                    placeholderTextColor="#6B7280"
                    style={styles.input}
                  />

                  <View style={styles.section}>
                    <Text style={styles.sectionLabel}>PRIORITAS & DURASI</Text>
                    <View style={styles.chipRow}>
                      {PRIORITIES.map((p) => (
                        <AnimatedChip
                          key={p.key}
                          label={p.label}
                          active={priority === p.key}
                          activeColor={p.color}
                          onPress={() => setPriority(p.key)}
                        />
                      ))}
                      {DURATIONS.map((m) => (
                        <AnimatedChip
                          key={m}
                          label={`${m}M`}
                          active={duration === m}
                          activeColor={COLORS.blue}
                          onPress={() => setDuration(m)}
                        />
                      ))}
                    </View>
                  </View>

                  <View style={styles.section}>
                    <Text style={styles.sectionLabel}>KATEGORI</Text>
                    <View style={styles.chipRow}>
                      {CATEGORIES.map((c) => (
                        <AnimatedChip
                          key={c}
                          label={`#${c}`}
                          active={category.toUpperCase() === c}
                          activeColor={COLORS.yellow}
                          onPress={() => setCategory(c)}
                        />
                      ))}
                    </View>
                  </View>

                  <View style={styles.section}>
                    <Text style={styles.sectionLabel}>
                      DEADLINE: {dueDate ? formatFullDateTime(dueDate.toISOString()) : 'TANPA TENGGAT'}
                    </Text>
                    <View style={styles.chipRow}>
                      {DUE_PRESETS.map((preset) => (
                        <AnimatedChip
                          key={preset.key}
                          label={preset.label}
                          active={selectedPreset === preset.key}
                          activeColor={COLORS.yellow}
                          onPress={() => setQuickDue(preset.key)}
                        />
                      ))}
                    </View>
                    <View style={styles.chipRow}>
                      <AnimatedChip
                        label="ATUR TANGGAL"
                        active={pickerMode === 'date'}
                        activeColor={COLORS.yellow}
                        inactiveColor={COLORS.surface}
                        onPress={() => {
                          if (!dueDate) {
                            setDueDate(computeDuePreset('NEXT_WEEK'));
                            setSelectedPreset('NEXT_WEEK');
                          }
                          setPickerMode(pickerMode === 'date' ? null : 'date');
                        }}
                      />
                      <AnimatedChip
                        label="ATUR JAM"
                        active={pickerMode === 'time'}
                        activeColor={COLORS.yellow}
                        inactiveColor={COLORS.surface}
                        onPress={() => {
                          if (!dueDate) {
                            setDueDate(computeDuePreset('NEXT_WEEK'));
                            setSelectedPreset('NEXT_WEEK');
                          }
                          setPickerMode(pickerMode === 'time' ? null : 'time');
                        }}
                      />
                      {dueDate && (
                        <AnimatedChip
                          label="RESET"
                          active={false}
                          activeColor={COLORS.pink}
                          inactiveColor={COLORS.doneCard}
                          onPress={() => {
                            setQuickDue('NONE');
                            setPickerMode(null);
                          }}
                        />
                      )}
                    </View>
                    {pickerMode && (
                      <Animated.View
                        entering={FadeIn.duration(reducedMotion ? MOTION.reducedDurationMs : 150)}
                        exiting={FadeOut.duration(reducedMotion ? MOTION.reducedDurationMs : 120)}
                      >
                        <DateTimePickerInput
                          value={dueDate ?? computeDuePreset('NEXT_WEEK')}
                          mode={pickerMode}
                          onChange={(next) => {
                            setDueDate(next);
                            setSelectedPreset(null);
                          }}
                          onDismiss={() => setPickerMode(null)}
                        />
                      </Animated.View>
                    )}
                  </View>

                  {dueDate && (
                    <Animated.View
                      layout={sectionLayout}
                      entering={FadeIn.duration(reducedMotion ? MOTION.reducedDurationMs : 160)}
                      exiting={FadeOut.duration(reducedMotion ? MOTION.reducedDurationMs : 120)}
                      style={styles.section}
                    >
                      <Text style={styles.sectionLabel}>PENGINGAT</Text>
                      <View style={styles.chipRow}>
                        {(
                          [
                            { key: 'AT_DUE', label: 'TEPAT WAKTU' },
                            { key: 'BEFORE_10M', label: '10M SEBELUM' },
                            { key: 'OFF', label: 'MATI' },
                          ] as const
                        ).map((opt) => (
                          <AnimatedChip
                            key={opt.key}
                            label={opt.label}
                            active={reminderMode === opt.key}
                            activeColor={COLORS.orange}
                            onPress={() => setReminderMode(opt.key)}
                          />
                        ))}
                      </View>
                    </Animated.View>
                  )}

                  <Animated.View layout={sectionLayout} style={styles.section}>
                    <Text style={styles.sectionLabel}>ULANGI</Text>
                    <View style={styles.chipRow}>
                      {REPEATS.map((r) => (
                        <AnimatedChip
                          key={r.key}
                          label={r.label}
                          active={repeatFreq === r.key}
                          activeColor={COLORS.blue}
                          onPress={() => setRepeatFreq(r.key)}
                        />
                      ))}
                    </View>
                  </Animated.View>
                </ScrollView>

                <View style={styles.composerFooter}>
                  <BrutalButton
                    label="BATAL"
                    backgroundColor={COLORS.canvas}
                    shadowOffset={SHADOWS.sm}
                    onPress={closeComposer}
                  />
                  <BrutalButton
                    label={submitting ? 'MENYIMPAN...' : '+ SIMPAN TUGAS'}
                    backgroundColor={COLORS.yellow}
                    shadowOffset={SHADOWS.sm}
                    disabled={submitting}
                    onPress={handleSubmit}
                    style={{ flex: 1 }}
                  />
                </View>
              </View>
            )}
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: COLORS.ink,
    zIndex: 10,
  },
  anchor: {
    position: 'absolute',
    right: 14,
    zIndex: 20,
    alignItems: 'flex-end',
  },
  morphOuter: {
    position: 'relative',
    paddingRight: SHADOWS.lg,
    paddingBottom: SHADOWS.lg,
  },
  morphShadow: {
    position: 'absolute',
    top: SHADOWS.lg,
    left: SHADOWS.lg,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.ink,
    borderRadius: BORDERS.radius,
  },
  morphBox: {
    borderWidth: BORDERS.thick,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    overflow: 'hidden',
  },
  fabTouch: {
    width: 54,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabPlus: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 32,
    lineHeight: 34,
    color: COLORS.ink,
  },
  composerBody: {
    maxHeight: 500,
  },
  composerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: COLORS.yellow,
    borderBottomWidth: BORDERS.thin,
    borderBottomColor: COLORS.ink,
  },
  composerTitle: {
    fontFamily: FONTS.heading,
    fontSize: 15,
    letterSpacing: 0.6,
    color: COLORS.ink,
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 13,
    color: COLORS.ink,
  },
  composerScrollContent: {
    padding: 12,
    gap: 10,
  },
  errorBox: {
    backgroundColor: COLORS.pink,
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    padding: 8,
  },
  errorText: {
    fontFamily: FONTS.bodyBold,
    fontSize: 12,
    color: COLORS.ink,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  section: {
    gap: 6,
  },
  sectionLabel: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 10,
    letterSpacing: 0.5,
    color: COLORS.ink,
  },
  counter: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    color: COLORS.mutedText,
  },
  input: {
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    backgroundColor: COLORS.canvas,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontFamily: FONTS.body,
    fontSize: 14,
    color: COLORS.ink,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chipWrap: {
    position: 'relative',
    paddingRight: SHADOWS.sm,
    paddingBottom: SHADOWS.sm,
  },
  chipShadow: {
    position: 'absolute',
    top: SHADOWS.sm,
    left: SHADOWS.sm,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.ink,
    borderRadius: BORDERS.radius,
  },
  chip: {
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  chipText: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    color: COLORS.ink,
  },
  chipTextActive: {
    fontFamily: FONTS.monoExtraBold,
  },
  composerFooter: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    borderTopWidth: BORDERS.thin,
    borderTopColor: COLORS.ink,
    backgroundColor: COLORS.canvas,
  },
});
