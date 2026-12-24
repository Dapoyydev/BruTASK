import React, { useEffect, useState } from 'react';
import {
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
import { BORDERS, COLORS, FONTS, SHADOWS } from '../theme/tokens';
import {
  ALL_SCHEDULE_DAYS,
  CreateCourseScheduleInput,
  DAY_SHORT_ID,
  DEFAULT_IMPORT_CLASS,
  DEFAULT_IMPORT_SEMESTER,
  ScheduleDay,
  ScheduleKind,
  normalizeTime,
} from '../types/schedule';
import { BrutalButton } from './BrutalButton';

interface ScheduleAddModalProps {
  visible: boolean;
  onClose: () => void;
  onSave: (input: CreateCourseScheduleInput) => Promise<void>;
}

export function ScheduleAddModal({ visible, onClose, onSave }: ScheduleAddModalProps) {
  const [courseName, setCourseName] = useState('');
  const [day, setDay] = useState<ScheduleDay>(1);
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('09:40');
  const [room, setRoom] = useState('');
  const [lecturer, setLecturer] = useState('');
  const [className, setClassName] = useState(DEFAULT_IMPORT_CLASS);
  const [semester, setSemester] = useState(String(DEFAULT_IMPORT_SEMESTER));
  const [kind, setKind] = useState<ScheduleKind>('TEORI');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  // Android edge-to-edge no longer resizes the window for the keyboard,
  // so track its height and keep the card above it manually.
  // (Pola yang sama dengan QuickAddComposer / TaskDetailModal /
  // ShareWhatsAppModal yang sudah terkonfirmasi aman.)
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

  useEffect(() => {
    if (!visible) return;
    setCourseName('');
    setDay(1);
    setStartTime('08:00');
    setEndTime('09:40');
    setRoom('');
    setLecturer('');
    setClassName(DEFAULT_IMPORT_CLASS);
    setSemester(String(DEFAULT_IMPORT_SEMESTER));
    setKind('TEORI');
    setError(null);
    setSaving(false);
  }, [visible]);

  const screen = Dimensions.get('window');
  const keyboardOpen = keyboardHeight > 0;
  const availableHeight = screen.height - (keyboardOpen ? keyboardHeight : 0) - 32;
  const bodyMaxHeight = Math.max(180, availableHeight - 150);

  const handleClose = () => {
    Keyboard.dismiss();
    onClose();
  };

  if (!visible) return null;

  const handleSave = async () => {
    const name = courseName.trim();
    if (!name) {
      setError('Nama mata kuliah tidak boleh kosong.');
      return;
    }
    const start = normalizeTime(startTime);
    const end = normalizeTime(endTime);
    if (!start || !end) {
      setError('Jam harus format HH:MM, contoh 08:00.');
      return;
    }
    if (end <= start) {
      setError('Jam selesai harus setelah jam mulai.');
      return;
    }
    const semesterNumber = semester.trim() ? Number(semester.trim()) : null;
    if (
      semesterNumber !== null &&
      (!Number.isInteger(semesterNumber) || semesterNumber < 1 || semesterNumber > 14)
    ) {
      setError('Semester harus angka 1-14, atau kosongkan.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSave({
        course_name: name,
        day,
        start_time: start,
        end_time: end,
        room: room.trim() || null,
        lecturer: lecturer.trim() || null,
        class_name: className.trim() || null,
        semester: semesterNumber,
        kind,
      });
      handleClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan jadwal.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[
          styles.root,
          Platform.OS === 'android' &&
            keyboardOpen && { paddingBottom: keyboardHeight + 16 },
        ]}
      >
        <Pressable style={[StyleSheet.absoluteFill, styles.backdrop]} onPress={handleClose} />
        <View style={styles.outer}>
          <View pointerEvents="none" style={styles.shadow} />
          <View style={styles.card}>
            <View style={styles.header}>
              <Text style={styles.headerTitle}>TAMBAH JADWAL KULIAH</Text>
              <Pressable onPress={handleClose} hitSlop={8} style={styles.closeBtn}>
                <Text style={styles.closeText}>✕</Text>
              </Pressable>
            </View>

            <ScrollView
              style={{ maxHeight: bodyMaxHeight }}
              contentContainerStyle={styles.body}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.section}>
                <Text style={styles.label}>MATA KULIAH</Text>
                <TextInput
                  value={courseName}
                  onChangeText={setCourseName}
                  placeholder="Contoh: Pemrograman Web"
                  placeholderTextColor={COLORS.mutedText}
                  style={styles.input}
                />
              </View>

              <View style={styles.section}>
                <Text style={styles.label}>HARI</Text>
                <View style={styles.chipRow}>
                  {ALL_SCHEDULE_DAYS.map((item) => {
                    const active = day === item;
                    return (
                      <Pressable
                        key={item}
                        onPress={() => setDay(item)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={[
                          styles.chip,
                          { backgroundColor: active ? COLORS.yellow : COLORS.canvas },
                          active && styles.chipActive,
                        ]}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {DAY_SHORT_ID[item]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.row}>
                <View style={[styles.section, styles.flex]}>
                  <Text style={styles.label}>JAM MULAI</Text>
                  <TextInput
                    value={startTime}
                    onChangeText={setStartTime}
                    placeholder="08:00"
                    placeholderTextColor={COLORS.mutedText}
                    keyboardType="numbers-and-punctuation"
                    style={[styles.input, styles.monoInput]}
                  />
                </View>
                <View style={[styles.section, styles.flex]}>
                  <Text style={styles.label}>JAM SELESAI</Text>
                  <TextInput
                    value={endTime}
                    onChangeText={setEndTime}
                    placeholder="09:40"
                    placeholderTextColor={COLORS.mutedText}
                    keyboardType="numbers-and-punctuation"
                    style={[styles.input, styles.monoInput]}
                  />
                </View>
              </View>

              <View style={styles.section}>
                <Text style={styles.label}>JENIS</Text>
                <View style={styles.chipRow}>
                  {(['TEORI', 'PRAKTIKUM'] as ScheduleKind[]).map((item) => {
                    const active = kind === item;
                    return (
                      <Pressable
                        key={item}
                        onPress={() => setKind(item)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active
                              ? item === 'PRAKTIKUM'
                                ? COLORS.pink
                                : COLORS.blue
                              : COLORS.canvas,
                          },
                          active && styles.chipActive,
                        ]}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {item}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.row}>
                <View style={[styles.section, styles.flex]}>
                  <Text style={styles.label}>RUANGAN</Text>
                  <TextInput
                    value={room}
                    onChangeText={setRoom}
                    placeholder="R. 201"
                    placeholderTextColor={COLORS.mutedText}
                    style={styles.input}
                  />
                </View>
                <View style={[styles.section, styles.flex]}>
                  <Text style={styles.label}>DOSEN</Text>
                  <TextInput
                    value={lecturer}
                    onChangeText={setLecturer}
                    placeholder="Nama dosen"
                    placeholderTextColor={COLORS.mutedText}
                    style={styles.input}
                  />
                </View>
              </View>

              <View style={styles.row}>
                <View style={[styles.section, styles.flex]}>
                  <Text style={styles.label}>KELAS</Text>
                  <TextInput
                    value={className}
                    onChangeText={setClassName}
                    placeholder="A"
                    placeholderTextColor={COLORS.mutedText}
                    autoCapitalize="characters"
                    style={[styles.input, styles.monoInput]}
                  />
                </View>
                <View style={[styles.section, styles.flex]}>
                  <Text style={styles.label}>SEMESTER</Text>
                  <TextInput
                    value={semester}
                    onChangeText={setSemester}
                    placeholder="5"
                    placeholderTextColor={COLORS.mutedText}
                    keyboardType="number-pad"
                    style={[styles.input, styles.monoInput]}
                  />
                </View>
              </View>

              {!!error && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              )}
            </ScrollView>

            <View style={styles.footer}>
              <BrutalButton
                label="BATAL"
                backgroundColor={COLORS.surface}
                shadowOffset={SHADOWS.sm}
                onPress={handleClose}
              />
              <BrutalButton
                label={saving ? 'MENYIMPAN...' : 'SIMPAN JADWAL'}
                backgroundColor={COLORS.yellow}
                shadowOffset={SHADOWS.sm}
                disabled={saving}
                onPress={handleSave}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  backdrop: {
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  outer: {
    position: 'relative',
    width: '100%',
    maxWidth: 480,
    paddingRight: SHADOWS.lg,
    paddingBottom: SHADOWS.lg,
  },
  shadow: {
    position: 'absolute',
    top: SHADOWS.lg,
    left: SHADOWS.lg,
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
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    backgroundColor: COLORS.yellow,
    borderBottomWidth: BORDERS.thin,
    borderBottomColor: COLORS.ink,
  },
  headerTitle: {
    fontFamily: FONTS.heading,
    fontSize: 15,
    letterSpacing: 0.5,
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
  closeText: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 13,
    color: COLORS.ink,
  },
  body: {
    padding: 14,
    gap: 12,
  },
  section: {
    gap: 6,
  },
  flex: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  label: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 10,
    letterSpacing: 0.5,
    color: COLORS.ink,
  },
  input: {
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    backgroundColor: COLORS.canvas,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontFamily: FONTS.bodyBold,
    fontSize: 14,
    color: COLORS.ink,
  },
  monoInput: {
    fontFamily: FONTS.monoExtraBold,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  chipActive: {
    borderWidth: 2,
  },
  chipText: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    color: COLORS.ink,
  },
  chipTextActive: {
    fontFamily: FONTS.monoExtraBold,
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
  footer: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    borderTopWidth: BORDERS.thin,
    borderTopColor: COLORS.ink,
    backgroundColor: COLORS.canvas,
  },
});
