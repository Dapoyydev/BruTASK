import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { BORDERS, COLORS, FONTS } from '../theme/tokens';
import { applyDateInput, applyTimeInput, formatTimeHHmm, toDateInputValue } from '../utils/dateFormat';

interface DateTimePickerInputProps {
  value: Date;
  mode: 'date' | 'time';
  onChange: (next: Date) => void;
  onDismiss: () => void;
}

export function DateTimePickerInput({
  value,
  mode,
  onChange,
  onDismiss,
}: DateTimePickerInputProps) {
  if (Platform.OS === 'web') {
    const inputValue = mode === 'date' ? toDateInputValue(value) : formatTimeHHmm(value);
    const label = mode === 'date' ? 'PILIH TANGGAL' : 'PILIH JAM';

    return (
      <View style={styles.wrap}>
        <Text style={styles.webLabel}>{label}</Text>
        <View style={styles.webRow}>
          {React.createElement('input', {
            type: mode,
            value: inputValue,
            onChange: (e: { target: { value: string } }) => {
              const raw = e.target?.value ?? '';
              const next = mode === 'date' ? applyDateInput(value, raw) : applyTimeInput(value, raw);
              if (next) onChange(next);
            },
            style: {
              flex: 1,
              fontFamily: 'JetBrains Mono, monospace',
              fontSize: 13,
              fontWeight: 700,
              color: COLORS.ink,
              backgroundColor: COLORS.surface,
              border: '2px solid #000000',
              borderRadius: 4,
              padding: '7px 10px',
              outline: 'none',
            },
          })}
          <Pressable onPress={onDismiss} style={styles.doneBtn}>
            <Text style={styles.doneText}>OK</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const handleNativeChange = (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') {
      onDismiss();
    }
    if (event.type === 'dismissed' || !selected) return;
    const next = new Date(value.getTime());
    if (mode === 'date') {
      next.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
    } else {
      next.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
    }
    onChange(next);
  };

  return (
    <View style={styles.wrap}>
      <DateTimePicker value={value} mode={mode} is24Hour onChange={handleNativeChange} />
      {Platform.OS === 'ios' && (
        <Pressable onPress={onDismiss} style={[styles.doneBtn, { alignSelf: 'flex-end' }]}>
          <Text style={styles.doneText}>OK</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    padding: 8,
    backgroundColor: COLORS.canvas,
    gap: 6,
  },
  webLabel: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 10,
    letterSpacing: 0.4,
    color: COLORS.ink,
  },
  webRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  doneBtn: {
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    backgroundColor: COLORS.yellow,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  doneText: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 11,
    color: COLORS.ink,
  },
});
