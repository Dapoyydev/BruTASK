import React, { useEffect, useState } from 'react';
import {
  Alert,
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { BORDERS, COLORS, FONTS, MOTION, PRIORITY_COLORS, SHADOWS } from '../theme/tokens';
import {
  MAX_TITLE_LENGTH,
  Priority,
  RepeatFrequency,
  Task,
  UpdateTaskInput,
} from '../types/task';
import { buildRRule, parseRRule } from '../logic/rrule';
import { isTaskOverdue, validateTaskTitle } from '../logic/taskFilters';
import { computeDuePreset, DUE_PRESETS, formatFullDateTime } from '../utils/dateFormat';
import { BrutalButton } from './BrutalButton';
import { DateTimePickerInput } from './DateTimePickerInput';
import { CardRect } from './TaskCard';

interface TaskDetailModalProps {
  task: Task | null;
  originRect: CardRect | null;
  onClose: () => void;
  onSave: (id: string, patch: UpdateTaskInput) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onToggleComplete: (task: Task) => Promise<void>;
  onSnooze: (task: Task, minutes: number) => Promise<void>;
}

const DURATIONS = [15, 30, 60, 90];
const PRIORITIES: { key: Priority; label: string; color: string }[] = [
  { key: 'HIGH', label: 'TINGGI', color: COLORS.pink },
  { key: 'MEDIUM', label: 'SEDANG', color: COLORS.yellow },
  { key: 'LOW', label: 'RENDAH', color: COLORS.green },
];
const REPEATS: { key: RepeatFrequency; label: string }[] = [
  { key: 'NONE', label: 'TIDAK' },
  { key: 'DAILY', label: 'HARIAN' },
  { key: 'WEEKLY', label: 'MINGGUAN' },
  { key: 'MONTHLY', label: 'BULANAN' },
];
const CATEGORY_PRESETS = ['UMUM', 'KERJA', 'PRIBADI', 'BELAJAR', 'KELOMPOK', 'KESEHATAN'];

type PickerTarget = 'due_date' | 'due_time' | 'remind_date' | 'remind_time' | null;

export function TaskDetailModal({
  task,
  originRect,
  onClose,
  onSave,
  onDelete,
  onToggleComplete,
  onSnooze,
}: TaskDetailModalProps) {
  const reducedMotion = useReducedMotion();
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [priority, setPriority] = useState<Priority>('MEDIUM');
  const [category, setCategory] = useState('UMUM');
  const [duration, setDuration] = useState(30);
  const [dueDate, setDueDate] = useState<Date | null>(null);
  const [remindDate, setRemindDate] = useState<Date | null>(null);
  const [repeatFreq, setRepeatFreq] = useState<RepeatFrequency>('NONE');
  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  // Android edge-to-edge no longer resizes the window for the keyboard,
  // so track its height and keep the card above it manually.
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

  // Shared Element transition values (morph from tapped card rect to modal frame)
  const progress = useSharedValue(0);

  useEffect(() => {
    if (!task) return;
    setTitle(task.title);
    setNotes(task.notes ?? '');
    setPriority(task.priority);
    setCategory(task.category);
    setDuration(task.duration_minutes);
    setDueDate(task.due_at ? new Date(task.due_at) : null);
    setRemindDate(task.remind_at ? new Date(task.remind_at) : null);
    setRepeatFreq(parseRRule(task.repeat_rule)?.freq ?? 'NONE');
    setError(null);

    progress.value = 0;
    progress.value = reducedMotion
      ? withTiming(1, { duration: MOTION.reducedDurationMs })
      : withSpring(1, MOTION.spring);
  }, [task, reducedMotion, progress]);

  const screen = Dimensions.get('window');
  const targetWidth = Math.min(screen.width - 28, 480);
  const keyboardOpen = keyboardHeight > 0;
  // Space left above the keyboard; shrink the scroll area into it so the
  // header and footer buttons stay visible while typing.
  const availableHeight = screen.height - (keyboardOpen ? keyboardHeight : 0) - 28;
  const scrollMaxHeight = Math.max(160, Math.min(460, availableHeight - 140));
  const startYOffset = originRect ? originRect.y - screen.height * 0.12 : 40;
  const startScale = originRect ? Math.max(0.85, Math.min(1, originRect.width / targetWidth)) : 0.94;

  const modalAnimStyle = useAnimatedStyle(() => {
    if (reducedMotion) {
      return { opacity: progress.value };
    }
    return {
      opacity: Math.min(1, progress.value * 1.4),
      transform: [
        { translateY: (1 - progress.value) * startYOffset * 0.45 },
        { scale: startScale + (1 - startScale) * progress.value },
      ],
    };
  }, [reducedMotion, startYOffset, startScale]);

  const backdropAnimStyle = useAnimatedStyle(() => ({
    opacity: progress.value * 0.55,
  }));

  if (!task) return null;

  const overdue = isTaskOverdue(task);
  const priorityBarColor = overdue ? COLORS.ink : PRIORITY_COLORS[priority];

  const handlePickerValueChange = (next: Date) => {
    if (!pickerTarget) return;
    if (pickerTarget.startsWith('due')) {
      setDueDate(next);
    } else {
      setRemindDate(next);
    }
  };

  const handleSave = async () => {
    const validated = validateTaskTitle(title);
    if (!validated.ok) {
      setError(validated.error);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(task.id, {
        title: validated.title,
        notes: notes.trim() || null,
        priority,
        category: category.trim() || 'UMUM',
        duration_minutes: duration,
        due_at: dueDate ? dueDate.toISOString() : null,
        remind_at: remindDate ? remindDate.toISOString() : null,
        repeat_rule: buildRRule(repeatFreq),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = () => {
    if (Platform.OS === 'web') {
      const ok = globalThis.confirm?.(`Hapus tugas "${task.title}"?`);
      if (ok) {
        onDelete(task.id).then(onClose);
      }
      return;
    }
    Alert.alert('Hapus Tugas?', `Tugas "${task.title}" akan dihapus.`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          await onDelete(task.id);
          onClose();
        },
      },
    ]);
  };

  const handleClose = () => {
    Keyboard.dismiss();
    onClose();
  };

  return (
    <Modal visible transparent animationType="none" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[
          styles.root,
          Platform.OS === 'android' &&
            keyboardOpen && { paddingBottom: keyboardHeight + 14 },
        ]}
      >
        <Animated.View style={[styles.backdrop, backdropAnimStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        </Animated.View>

        <Animated.View
          style={[
            styles.cardOuter,
            { width: targetWidth, maxHeight: keyboardOpen ? availableHeight : '88%' },
            modalAnimStyle,
          ]}
        >
          <View pointerEvents="none" style={styles.cardShadow} />
          <View style={styles.card}>
            {/* Shared element priority strip preserved in detail modal */}
            <View style={[styles.priorityBar, { backgroundColor: priorityBarColor }]} />

            <View style={styles.cardInner}>
              <View style={styles.header}>
                <Text style={styles.headerTitle}>DETAIL TUGAS</Text>
                <Pressable onPress={handleClose} hitSlop={8} style={styles.closeBtn}>
                  <Text style={styles.closeBtnText}>✕</Text>
                </Pressable>
              </View>

              <ScrollView
                style={[styles.scroll, { maxHeight: scrollMaxHeight }]}
                contentContainerStyle={styles.scrollContent}
                keyboardShouldPersistTaps="handled"
              >
                {!!error && (
                  <View style={styles.errorBox}>
                    <Text style={styles.errorText}>{error}</Text>
                  </View>
                )}

                <View style={styles.field}>
                  <View style={styles.labelRow}>
                    <Text style={styles.label}>JUDUL</Text>
                    <Text style={styles.counter}>
                      {title.length}/{MAX_TITLE_LENGTH}
                    </Text>
                  </View>
                  <TextInput
                    value={title}
                    onChangeText={setTitle}
                    maxLength={MAX_TITLE_LENGTH}
                    placeholder="Judul tugas..."
                    placeholderTextColor="#6B7280"
                    style={styles.input}
                  />
                </View>

                <View style={styles.field}>
                  <Text style={styles.label}>CATATAN</Text>
                  <TextInput
                    value={notes}
                    onChangeText={setNotes}
                    placeholder="Catatan tambahan (opsional)"
                    placeholderTextColor="#6B7280"
                    multiline
                    numberOfLines={3}
                    style={[styles.input, styles.textArea]}
                  />
                </View>

                <View style={styles.field}>
                  <Text style={styles.label}>PRIORITAS</Text>
                  <View style={styles.chipRow}>
                    {PRIORITIES.map((p) => {
                      const active = priority === p.key;
                      return (
                        <Pressable
                          key={p.key}
                          onPress={() => setPriority(p.key)}
                          style={[
                            styles.chip,
                            { backgroundColor: active ? p.color : COLORS.canvas },
                            active && styles.chipActive,
                          ]}
                        >
                          <Text style={styles.chipText}>{p.label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.field}>
                  <Text style={styles.label}>KATEGORI</Text>
                  <TextInput
                    value={category}
                    onChangeText={setCategory}
                    maxLength={24}
                    placeholder="UMUM"
                    placeholderTextColor="#6B7280"
                    autoCapitalize="characters"
                    style={styles.input}
                  />
                  <View style={styles.chipRow}>
                    {CATEGORY_PRESETS.map((preset) => (
                      <Pressable
                        key={preset}
                        onPress={() => setCategory(preset)}
                        style={[
                          styles.smallChip,
                          category.toUpperCase() === preset && { backgroundColor: COLORS.yellow },
                        ]}
                      >
                        <Text style={styles.smallChipText}>#{preset}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                <View style={styles.field}>
                  <Text style={styles.label}>TENGGAT (DEADLINE)</Text>
                  <Text style={styles.valuePreview}>{formatFullDateTime(dueDate?.toISOString() ?? null)}</Text>
                  <View style={styles.chipRow}>
                    {DUE_PRESETS.map((preset) => (
                      <Pressable
                        key={preset.key}
                        onPress={() => setDueDate(computeDuePreset(preset.key))}
                        style={styles.smallChip}
                      >
                        <Text style={styles.smallChipText}>{preset.label}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <View style={styles.chipRow}>
                    <Pressable
                      onPress={() => {
                        if (!dueDate) setDueDate(computeDuePreset('NEXT_WEEK'));
                        setPickerTarget('due_date');
                      }}
                      style={[styles.smallChip, { backgroundColor: COLORS.yellow }]}
                    >
                      <Text style={styles.smallChipText}>ATUR TANGGAL</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        if (!dueDate) setDueDate(computeDuePreset('NEXT_WEEK'));
                        setPickerTarget('due_time');
                      }}
                      style={[styles.smallChip, { backgroundColor: COLORS.yellow }]}
                    >
                      <Text style={styles.smallChipText}>ATUR JAM</Text>
                    </Pressable>
                    {dueDate && (
                      <Pressable
                        onPress={() => {
                          setDueDate(null);
                          if (pickerTarget?.startsWith('due')) setPickerTarget(null);
                        }}
                        style={[styles.smallChip, { backgroundColor: COLORS.doneCard }]}
                      >
                        <Text style={styles.smallChipText}>HAPUS</Text>
                      </Pressable>
                    )}
                  </View>
                  {pickerTarget?.startsWith('due') && (
                    <DateTimePickerInput
                      value={dueDate ?? computeDuePreset('NEXT_WEEK')}
                      mode={pickerTarget.endsWith('date') ? 'date' : 'time'}
                      onChange={handlePickerValueChange}
                      onDismiss={() => setPickerTarget(null)}
                    />
                  )}
                </View>

                <View style={styles.field}>
                  <Text style={styles.label}>DURASI</Text>
                  <View style={styles.chipRow}>
                    {DURATIONS.map((m) => (
                      <Pressable
                        key={m}
                        onPress={() => setDuration(m)}
                        style={[
                          styles.smallChip,
                          duration === m && { backgroundColor: COLORS.blue },
                        ]}
                      >
                        <Text style={styles.smallChipText}>{m} MENIT</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                <View style={styles.field}>
                  <Text style={styles.label}>PENGINGAT LOKAL</Text>
                  <Text style={styles.valuePreview}>
                    {formatFullDateTime(remindDate?.toISOString() ?? null)}
                  </Text>
                  <View style={styles.chipRow}>
                    <Pressable
                      onPress={() => {
                        if (!remindDate) setRemindDate(new Date(dueDate ?? Date.now() + 1800000));
                        setPickerTarget('remind_date');
                      }}
                      style={[styles.smallChip, { backgroundColor: COLORS.orange }]}
                    >
                      <Text style={styles.smallChipText}>TANGGAL ALARM</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        if (!remindDate) setRemindDate(new Date(dueDate ?? Date.now() + 1800000));
                        setPickerTarget('remind_time');
                      }}
                      style={[styles.smallChip, { backgroundColor: COLORS.orange }]}
                    >
                      <Text style={styles.smallChipText}>JAM ALARM</Text>
                    </Pressable>
                    {remindDate && (
                      <Pressable
                        onPress={() => setRemindDate(null)}
                        style={[styles.smallChip, { backgroundColor: COLORS.doneCard }]}
                      >
                        <Text style={styles.smallChipText}>MATIKAN</Text>
                      </Pressable>
                    )}
                  </View>
                  {pickerTarget?.startsWith('remind') && (
                    <DateTimePickerInput
                      value={remindDate ?? new Date(dueDate ?? Date.now() + 1800000)}
                      mode={pickerTarget.endsWith('date') ? 'date' : 'time'}
                      onChange={handlePickerValueChange}
                      onDismiss={() => setPickerTarget(null)}
                    />
                  )}
                </View>

                <View style={styles.field}>
                  <Text style={styles.label}>PENGULANGAN (RRULE)</Text>
                  <View style={styles.chipRow}>
                    {REPEATS.map((r) => (
                      <Pressable
                        key={r.key}
                        onPress={() => setRepeatFreq(r.key)}
                        style={[
                          styles.smallChip,
                          repeatFreq === r.key && { backgroundColor: COLORS.blue },
                        ]}
                      >
                        <Text style={styles.smallChipText}>{r.label}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                {!task.is_completed && (
                  <View style={styles.field}>
                    <Text style={styles.label}>AKSI CEPAT PENGINGAT</Text>
                    <View style={styles.chipRow}>
                      <Pressable
                        onPress={async () => {
                          await onSnooze(task, 10);
                          onClose();
                        }}
                        style={[styles.smallChip, { backgroundColor: COLORS.orange }]}
                      >
                        <Text style={styles.smallChipText}>TUNDA +10M</Text>
                      </Pressable>
                      <Pressable
                        onPress={async () => {
                          await onSnooze(task, 60);
                          onClose();
                        }}
                        style={[styles.smallChip, { backgroundColor: COLORS.orange }]}
                      >
                        <Text style={styles.smallChipText}>TUNDA +1 JAM</Text>
                      </Pressable>
                    </View>
                  </View>
                )}
              </ScrollView>

              <View style={styles.footer}>
                <BrutalButton
                  label="HAPUS"
                  backgroundColor={COLORS.pink}
                  shadowOffset={SHADOWS.sm}
                  onPress={confirmDelete}
                />
                <BrutalButton
                  label={task.is_completed ? 'BUKA LAGI' : 'SELESAI'}
                  backgroundColor={COLORS.green}
                  shadowOffset={SHADOWS.sm}
                  onPress={async () => {
                    await onToggleComplete(task);
                    onClose();
                  }}
                />
                <BrutalButton
                  label={saving ? 'SIMPAN...' : 'SIMPAN'}
                  backgroundColor={COLORS.yellow}
                  shadowOffset={SHADOWS.sm}
                  disabled={saving}
                  onPress={handleSave}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 14,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: COLORS.ink,
  },
  cardOuter: {
    position: 'relative',
    paddingRight: SHADOWS.lg,
    paddingBottom: SHADOWS.lg,
    maxHeight: '88%',
  },
  cardShadow: {
    position: 'absolute',
    top: SHADOWS.lg,
    left: SHADOWS.lg,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.ink,
    borderRadius: BORDERS.radius,
  },
  card: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderWidth: BORDERS.thick,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    overflow: 'hidden',
    maxHeight: '100%',
  },
  priorityBar: {
    width: BORDERS.priorityBarWidth,
    borderRightWidth: BORDERS.thin,
    borderRightColor: COLORS.ink,
  },
  cardInner: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: BORDERS.thin,
    borderBottomColor: COLORS.ink,
    backgroundColor: COLORS.canvas,
  },
  headerTitle: {
    fontFamily: FONTS.heading,
    fontSize: 16,
    letterSpacing: 0.6,
    color: COLORS.ink,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 14,
    color: COLORS.ink,
  },
  scroll: {
    maxHeight: 460,
  },
  scrollContent: {
    padding: 14,
    gap: 14,
  },
  errorBox: {
    backgroundColor: COLORS.pink,
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    padding: 10,
  },
  errorText: {
    fontFamily: FONTS.bodyBold,
    fontSize: 12,
    color: COLORS.ink,
  },
  field: {
    gap: 6,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  label: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 11,
    letterSpacing: 0.6,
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
    paddingVertical: 9,
    fontFamily: FONTS.body,
    fontSize: 14,
    color: COLORS.ink,
  },
  textArea: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  valuePreview: {
    fontFamily: FONTS.mono,
    fontSize: 12,
    color: COLORS.ink,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  chipActive: {
    borderWidth: 2.5,
  },
  chipText: {
    fontFamily: FONTS.heading,
    fontSize: 12,
    color: COLORS.ink,
  },
  smallChip: {
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    paddingHorizontal: 8,
    paddingVertical: 5,
    backgroundColor: COLORS.canvas,
  },
  smallChipText: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    color: COLORS.ink,
  },
  pickerBox: {
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    padding: 8,
    backgroundColor: COLORS.canvas,
  },
  footer: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    borderTopWidth: BORDERS.thin,
    borderTopColor: COLORS.ink,
    backgroundColor: COLORS.canvas,
  },
});
