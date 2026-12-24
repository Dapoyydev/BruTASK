import React, { useEffect, useMemo, useState } from 'react';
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
import { CreateCourseScheduleInput } from '../types/schedule';
import {
  describeParsedRow,
  groupScheduleRows,
  parseScheduleText,
  parsedRowToInput,
  ScheduleGroup,
  ScheduleParseResult,
} from '../logic/scheduleImport';
import { BrutalButton } from './BrutalButton';
import { BrutalCheckbox } from './BrutalCheckbox';

interface ScheduleImportModalProps {
  visible: boolean;
  onClose: () => void;
  onSave: (inputs: CreateCourseScheduleInput[]) => Promise<void>;
}

const EXAMPLE_TEXT =
  'Hari\tJam\tMata Kuliah\tKelas\tSemester\tRuang\tDosen\tJenis\n' +
  'Senin\t08.00-09.40\tPemrograman Web\tA\t5\tR. 201\tDr. Sari\tTeori';

export function ScheduleImportModal({ visible, onClose, onSave }: ScheduleImportModalProps) {
  const [text, setText] = useState('');
  const [result, setResult] = useState<ScheduleParseResult | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [removedKeys, setRemovedKeys] = useState<Set<string>>(new Set());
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
    setText('');
    setResult(null);
    setSelectedKeys(new Set());
    setRemovedKeys(new Set());
    setError(null);
    setSaving(false);
  }, [visible]);

  const screen = Dimensions.get('window');
  const keyboardOpen = keyboardHeight > 0;
  const availableHeight = screen.height - (keyboardOpen ? keyboardHeight : 0) - 32;
  const bodyMaxHeight = Math.max(200, availableHeight - 150);
  const pasteMinHeight = keyboardOpen ? 90 : 170;

  const visibleRows = useMemo(
    () => (result ? result.rows.filter((row) => !removedKeys.has(row.key)) : []),
    [result, removedKeys]
  );
  const groups = useMemo(() => groupScheduleRows(visibleRows), [visibleRows]);
  const selectedRows = useMemo(
    () => visibleRows.filter((row) => selectedKeys.has(row.key)),
    [visibleRows, selectedKeys]
  );

  const handleClose = () => {
    Keyboard.dismiss();
    onClose();
  };

  if (!visible) return null;

  const handlePreview = () => {
    Keyboard.dismiss();
    const parsed = parseScheduleText(text);
    setResult(parsed);
    setRemovedKeys(new Set());
    // Kelompok semester 5 kelas A (kelas Davi) terpilih duluan;
    // kelompok lain menunggu dicentang manual.
    const preselected = new Set<string>();
    for (const group of groupScheduleRows(parsed.rows)) {
      if (group.defaultSelected) {
        for (const row of group.rows) preselected.add(row.key);
      }
    }
    setSelectedKeys(preselected);
    setError(
      parsed.rows.length === 0
        ? 'Belum ada baris jadwal yang terbaca. Cek lagi teks tempelannya ya.'
        : null
    );
  };

  const toggleRow = (key: string) => {
    setSelectedKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleGroup = (group: ScheduleGroup) => {
    const allSelected = group.rows.every((row) => selectedKeys.has(row.key));
    setSelectedKeys((current) => {
      const next = new Set(current);
      for (const row of group.rows) {
        if (allSelected) next.delete(row.key);
        else next.add(row.key);
      }
      return next;
    });
  };

  const removeRow = (key: string) => {
    setRemovedKeys((current) => new Set(current).add(key));
    setSelectedKeys((current) => {
      const next = new Set(current);
      next.delete(key);
      return next;
    });
  };

  const handleSave = async () => {
    if (selectedRows.length === 0) {
      setError('Centang dulu jadwal yang mau disimpan.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSave(selectedRows.map(parsedRowToInput));
      handleClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan jadwal impor.');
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
              <Text style={styles.headerTitle}>
                {result ? 'PRATINJAU IMPOR JADWAL' : 'IMPOR JADWAL KULIAH'}
              </Text>
              <Pressable onPress={handleClose} hitSlop={8} style={styles.closeBtn}>
                <Text style={styles.closeText}>✕</Text>
              </Pressable>
            </View>

            <ScrollView
              style={{ maxHeight: bodyMaxHeight }}
              contentContainerStyle={styles.body}
              keyboardShouldPersistTaps="handled"
            >
              {!result ? (
                <>
                  <Text style={styles.hint}>
                    TEMPEL TEKS JADWAL DARI PDF / EXCEL KAMPUS DI SINI. SEMUA KELAS
                    BOLEH IKUT, NANTI DIKELOMPOKKAN PER SEMESTER & KELAS DAN KAMU PILIH
                    SEBELUM DISIMPAN.
                  </Text>
                  <TextInput
                    value={text}
                    onChangeText={setText}
                    multiline
                    textAlignVertical="top"
                    placeholder={EXAMPLE_TEXT}
                    placeholderTextColor={COLORS.mutedText}
                    style={[styles.pasteBox, { minHeight: pasteMinHeight }]}
                  />
                </>
              ) : (
                <>
                  <Text style={styles.hint}>
                    {visibleRows.length} BARIS TERBACA · {result.failed.length} GAGAL ·{' '}
                    {selectedRows.length} TERPILIH
                  </Text>

                  {groups.map((group) => {
                    const allSelected =
                      group.rows.length > 0 &&
                      group.rows.every((row) => selectedKeys.has(row.key));
                    return (
                      <View key={group.key} style={styles.groupBlock}>
                        <View
                          style={[
                            styles.groupHeader,
                            {
                              backgroundColor: group.defaultSelected
                                ? COLORS.yellow
                                : COLORS.canvas,
                            },
                          ]}
                        >
                          <BrutalCheckbox
                            checked={allSelected}
                            onToggle={() => toggleGroup(group)}
                            accessibilityLabel={`Pilih semua jadwal ${group.label}`}
                          />
                          <Text style={styles.groupTitle}>{group.label}</Text>
                          {group.defaultSelected && (
                            <View style={styles.classPill}>
                              <Text style={styles.classPillText}>KELAS KAMU</Text>
                            </View>
                          )}
                          <Text style={styles.groupCount}>{group.rows.length} MK</Text>
                        </View>

                        {group.rows.map((row) => (
                          <View key={row.key} style={styles.previewRow}>
                            <BrutalCheckbox
                              checked={selectedKeys.has(row.key)}
                              onToggle={() => toggleRow(row.key)}
                              accessibilityLabel={`Pilih jadwal ${row.course_name}`}
                            />
                            <View style={styles.previewBody}>
                              <Text style={styles.previewCourse}>{row.course_name}</Text>
                              <Text style={styles.previewMeta}>
                                {describeParsedRow(row)}
                              </Text>
                            </View>
                            <Pressable
                              onPress={() => removeRow(row.key)}
                              hitSlop={8}
                              accessibilityRole="button"
                              accessibilityLabel={`Buang baris ${row.course_name} dari pratinjau`}
                              style={styles.removeBtn}
                            >
                              <Text style={styles.removeText}>✕</Text>
                            </Pressable>
                          </View>
                        ))}
                      </View>
                    );
                  })}

                  {result.failed.length > 0 && (
                    <View style={styles.failedBlock}>
                      <Text style={styles.failedTitle}>
                        BARIS GAGAL TERBACA ({result.failed.length})
                      </Text>
                      {result.failed.map((row) => (
                        <View key={row.lineNumber} style={styles.failedRow}>
                          <Text style={styles.failedRaw}>
                            Baris {row.lineNumber}: {row.raw}
                          </Text>
                          <Text style={styles.failedReason}>{row.reason}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                </>
              )}

              {!!error && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              )}
            </ScrollView>

            <View style={styles.footer}>
              {!result ? (
                <>
                  <BrutalButton
                    label="BATAL"
                    backgroundColor={COLORS.surface}
                    shadowOffset={SHADOWS.sm}
                    onPress={handleClose}
                  />
                  <BrutalButton
                    label="LIHAT PRATINJAU"
                    backgroundColor={COLORS.blue}
                    shadowOffset={SHADOWS.sm}
                    disabled={text.trim().length === 0}
                    onPress={handlePreview}
                    style={{ flex: 1 }}
                  />
                </>
              ) : (
                <>
                  <BrutalButton
                    label="EDIT TEKS"
                    backgroundColor={COLORS.surface}
                    shadowOffset={SHADOWS.sm}
                    onPress={() => {
                      setResult(null);
                      setError(null);
                    }}
                  />
                  <BrutalButton
                    label={
                      saving
                        ? 'MENYIMPAN...'
                        : `SIMPAN ${selectedRows.length} JADWAL`
                    }
                    backgroundColor={COLORS.green}
                    shadowOffset={SHADOWS.sm}
                    disabled={saving || selectedRows.length === 0}
                    onPress={handleSave}
                    style={{ flex: 1 }}
                  />
                </>
              )}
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
    backgroundColor: COLORS.blue,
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
  hint: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 10,
    lineHeight: 15,
    letterSpacing: 0.4,
    color: COLORS.mutedText,
  },
  pasteBox: {
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    backgroundColor: COLORS.canvas,
    padding: 10,
    maxHeight: 320,
    fontFamily: FONTS.mono,
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.ink,
  },
  groupBlock: {
    gap: 6,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  groupTitle: {
    fontFamily: FONTS.heading,
    fontSize: 13,
    letterSpacing: 0.4,
    color: COLORS.ink,
    flex: 1,
  },
  classPill: {
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 3,
    backgroundColor: COLORS.ink,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  classPillText: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 9,
    color: COLORS.yellow,
  },
  groupCount: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 11,
    color: COLORS.ink,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  previewBody: {
    flex: 1,
    gap: 2,
  },
  previewCourse: {
    fontFamily: FONTS.heading,
    fontSize: 14,
    color: COLORS.ink,
  },
  previewMeta: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    letterSpacing: 0.3,
    color: COLORS.mutedText,
  },
  removeBtn: {
    width: 26,
    height: 26,
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeText: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 12,
    color: COLORS.ink,
  },
  failedBlock: {
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    backgroundColor: '#FFE4EC',
    padding: 10,
    gap: 8,
  },
  failedTitle: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 11,
    letterSpacing: 0.4,
    color: COLORS.ink,
  },
  failedRow: {
    gap: 1,
  },
  failedRaw: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    color: COLORS.ink,
  },
  failedReason: {
    fontFamily: FONTS.bodyBold,
    fontSize: 11,
    color: COLORS.mutedText,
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
