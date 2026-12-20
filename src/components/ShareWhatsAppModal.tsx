import React, { useEffect, useState } from 'react';
import {
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { BORDERS, COLORS, FONTS, SHADOWS } from '../theme/tokens';
import { Task } from '../types/task';
import {
  buildWhatsAppUrl,
  formatTasksForWhatsApp,
  SHARE_SCOPES,
  ShareScope,
} from '../logic/shareSchedule';
import { BrutalButton } from './BrutalButton';

interface ShareWhatsAppModalProps {
  visible: boolean;
  tasks: Task[];
  now: Date;
  onClose: () => void;
  onNotify: (message: string) => void;
}

async function copyTextWeb(text: string): Promise<boolean> {
  try {
    if (globalThis.navigator?.clipboard?.writeText) {
      await globalThis.navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below for restricted webviews/non-HTTPS contexts
  }

  try {
    const doc = (globalThis as { document?: Document }).document;
    if (!doc) return false;
    const ta = doc.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    doc.body.appendChild(ta);
    ta.select();
    const ok = doc.execCommand('copy');
    doc.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function ShareWhatsAppModal({
  visible,
  tasks,
  now,
  onClose,
  onNotify,
}: ShareWhatsAppModalProps) {
  const [scope, setScope] = useState<ShareScope>('ACTIVE');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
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

  useEffect(() => {
    if (!visible) return;
    setMessage(formatTasksForWhatsApp(tasks, scope, now));
    setError(null);
  }, [visible, tasks, scope, now]);

  const screen = Dimensions.get('window');
  const keyboardOpen = keyboardHeight > 0;
  const availableHeight = screen.height - (keyboardOpen ? keyboardHeight : 0) - 32;
  const previewMaxHeight = Math.max(90, Math.min(280, availableHeight - 260));

  const handleClose = () => {
    Keyboard.dismiss();
    onClose();
  };

  if (!visible) return null;

  const handleCopyOrShare = async () => {
    setError(null);
    if (Platform.OS === 'web') {
      const ok = await copyTextWeb(message);
      if (ok) {
        onNotify('TEKS DISALIN · SIAP TEMPEL KE WA');
      } else {
        setError('Gagal menyalin otomatis. Silakan blok teks di atas lalu Ctrl+C.');
      }
      return;
    }

    try {
      await Share.share({ message });
    } catch {
      setError('Gagal membuka menu bagikan.');
    }
  };

  const handleSendWhatsApp = async () => {
    setError(null);
    const url = buildWhatsAppUrl(message);
    try {
      await Linking.openURL(url);
      onNotify('MEMBUKA WHATSAPP...');
    } catch {
      setError('Tidak bisa membuka WhatsApp. Gunakan tombol Salin Teks.');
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
              <Text style={styles.headerTitle}>EXPORT TEKS / WHATSAPP</Text>
              <Pressable onPress={handleClose} hitSlop={8} style={styles.closeBtn}>
                <Text style={styles.closeText}>✕</Text>
              </Pressable>
            </View>

            <View style={styles.body}>
              <View style={styles.section}>
                <Text style={styles.label}>PILIH TUGAS YANG DIKIRIM</Text>
                <View style={styles.chipRow}>
                  {SHARE_SCOPES.map((item) => {
                    const active = scope === item.key;
                    return (
                      <Pressable
                        key={item.key}
                        onPress={() => setScope(item.key)}
                        style={[
                          styles.chip,
                          { backgroundColor: active ? COLORS.yellow : COLORS.canvas },
                          active && styles.chipActive,
                        ]}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {item.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.section}>
                <Text style={styles.label}>PREVIEW PESAN (BISA DIEDIT)</Text>
                <TextInput
                  value={message}
                  onChangeText={setMessage}
                  multiline
                  textAlignVertical="top"
                  style={[
                    styles.previewBox,
                    {
                      minHeight: Math.min(190, previewMaxHeight),
                      maxHeight: previewMaxHeight,
                    },
                  ]}
                />
              </View>

              {!!error && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              )}
            </View>

            <View style={styles.footer}>
              <BrutalButton
                label={Platform.OS === 'web' ? 'SALIN TEKS' : 'BAGIKAN'}
                backgroundColor={COLORS.yellow}
                shadowOffset={SHADOWS.sm}
                onPress={handleCopyOrShare}
              />
              <BrutalButton
                label="KIRIM KE WA"
                backgroundColor={COLORS.green}
                shadowOffset={SHADOWS.sm}
                onPress={handleSendWhatsApp}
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
    backgroundColor: COLORS.green,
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
  label: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 10,
    letterSpacing: 0.5,
    color: COLORS.ink,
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
  previewBox: {
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    backgroundColor: COLORS.canvas,
    padding: 10,
    minHeight: 190,
    maxHeight: 280,
    fontFamily: FONTS.mono,
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.ink,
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
