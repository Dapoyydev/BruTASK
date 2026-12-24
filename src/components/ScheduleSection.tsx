import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BORDERS, COLORS, FONTS, SHADOWS } from '../theme/tokens';
import {
  ALL_SCHEDULE_DAYS,
  CourseSchedule,
  DAY_NAMES_ID,
  ScheduleDay,
  scheduleDayOf,
} from '../types/schedule';
import { BrutalButton } from './BrutalButton';

interface ScheduleSectionProps {
  schedules: CourseSchedule[];
  now: Date;
  onAddPress: () => void;
  onImportPress: () => void;
  onDeleteSchedule: (id: string) => void;
}

function metaLine(entry: CourseSchedule): string {
  const parts: string[] = [];
  if (entry.semester !== null || entry.class_name !== null) {
    const group = [
      entry.semester !== null ? `SEM ${entry.semester}` : null,
      entry.class_name !== null ? `KELAS ${entry.class_name}` : null,
    ]
      .filter(Boolean)
      .join(' · ');
    parts.push(group);
  }
  if (entry.room) parts.push(entry.room.toUpperCase());
  if (entry.lecturer) parts.push(entry.lecturer.toUpperCase());
  return parts.join(' · ');
}

export function ScheduleSection({
  schedules,
  now,
  onAddPress,
  onImportPress,
  onDeleteSchedule,
}: ScheduleSectionProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const today = scheduleDayOf(now);

  const byDay = useMemo(() => {
    const map = new Map<ScheduleDay, CourseSchedule[]>();
    for (const day of ALL_SCHEDULE_DAYS) map.set(day, []);
    for (const entry of schedules) {
      map.get(entry.day)?.push(entry);
    }
    for (const entries of map.values()) {
      entries.sort(
        (a, b) =>
          a.start_time.localeCompare(b.start_time) ||
          a.course_name.localeCompare(b.course_name)
      );
    }
    return map;
  }, [schedules]);

  return (
    <View style={styles.section}>
      <View style={styles.actionRow}>
        <BrutalButton
          label="+ TAMBAH JADWAL"
          backgroundColor={COLORS.yellow}
          shadowOffset={SHADOWS.sm}
          style={styles.actionButton}
          onPress={onAddPress}
        />
        <BrutalButton
          label="IMPOR JADWAL"
          backgroundColor={COLORS.blue}
          shadowOffset={SHADOWS.sm}
          style={styles.actionButton}
          onPress={onImportPress}
        />
      </View>

      <Text style={styles.hint}>
        JADWAL KULIAH BERULANG TIAP MINGGU · TERPISAH DARI TUGAS
      </Text>

      {schedules.length === 0 && (
        <View style={styles.emptyWrap}>
          <View pointerEvents="none" style={styles.emptyShadow} />
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>BELUM ADA JADWAL KULIAH</Text>
            <Text style={styles.emptySubtitle}>
              Tambah satu mata kuliah manual, atau impor sekaligus dengan menempel teks
              jadwal dari PDF / Excel kampus.
            </Text>
          </View>
        </View>
      )}

      {ALL_SCHEDULE_DAYS.map((day) => {
        const entries = byDay.get(day) ?? [];
        if (schedules.length === 0) return null;
        if (entries.length === 0 && day !== today) return null;
        const isToday = day === today;
        return (
          <View key={day} style={styles.dayBlock}>
            <View
              style={[
                styles.dayHeader,
                { backgroundColor: isToday ? COLORS.yellow : COLORS.surface },
              ]}
            >
              <Text style={styles.dayTitle}>{DAY_NAMES_ID[day]}</Text>
              {isToday && (
                <View style={styles.todayPill}>
                  <Text style={styles.todayPillText}>HARI INI</Text>
                </View>
              )}
              <Text style={styles.dayCount}>{entries.length} MK</Text>
            </View>

            {entries.length === 0 ? (
              <Text style={styles.dayEmpty}>TIDAK ADA KULIAH HARI INI</Text>
            ) : (
              entries.map((entry) => (
                <View key={entry.id} style={styles.entryWrap}>
                  <View pointerEvents="none" style={styles.entryShadow} />
                  <View style={styles.entryCard}>
                    <View
                      style={[
                        styles.timeBlock,
                        {
                          backgroundColor:
                            entry.kind === 'PRAKTIKUM' ? COLORS.pink : COLORS.blue,
                        },
                      ]}
                    >
                      <Text style={styles.timeText}>{entry.start_time}</Text>
                      <Text style={styles.timeText}>{entry.end_time}</Text>
                    </View>
                    <View style={styles.entryBody}>
                      <Text style={styles.courseName}>{entry.course_name}</Text>
                      <Text style={styles.entryMeta}>
                        {entry.kind}
                        {metaLine(entry) ? ` · ${metaLine(entry)}` : ''}
                      </Text>
                    </View>
                    {confirmDeleteId === entry.id ? (
                      <Pressable
                        onPress={() => {
                          setConfirmDeleteId(null);
                          onDeleteSchedule(entry.id);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`Hapus jadwal ${entry.course_name}`}
                        style={styles.confirmDeleteBtn}
                      >
                        <Text style={styles.confirmDeleteText}>HAPUS?</Text>
                      </Pressable>
                    ) : (
                      <Pressable
                        onPress={() => setConfirmDeleteId(entry.id)}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`Hapus jadwal ${entry.course_name}`}
                        style={styles.deleteBtn}
                      >
                        <Text style={styles.deleteText}>✕</Text>
                      </Pressable>
                    )}
                  </View>
                </View>
              ))
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: 8,
    gap: 12,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  actionButton: {
    flex: 1,
  },
  hint: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 10,
    letterSpacing: 0.5,
    color: COLORS.mutedText,
  },
  emptyWrap: {
    position: 'relative',
    paddingRight: SHADOWS.md,
    paddingBottom: SHADOWS.md,
  },
  emptyShadow: {
    position: 'absolute',
    top: SHADOWS.md,
    left: SHADOWS.md,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.ink,
    borderRadius: BORDERS.radius,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    padding: 20,
    gap: 6,
  },
  emptyTitle: {
    fontFamily: FONTS.heading,
    fontSize: 16,
    color: COLORS.ink,
  },
  emptySubtitle: {
    fontFamily: FONTS.body,
    fontSize: 13,
    color: COLORS.mutedText,
    lineHeight: 19,
  },
  dayBlock: {
    gap: 8,
  },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  dayTitle: {
    fontFamily: FONTS.heading,
    fontSize: 14,
    letterSpacing: 0.5,
    color: COLORS.ink,
    flex: 1,
  },
  todayPill: {
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 3,
    backgroundColor: COLORS.ink,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  todayPillText: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 10,
    color: COLORS.yellow,
  },
  dayCount: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 11,
    color: COLORS.ink,
  },
  dayEmpty: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    color: COLORS.mutedText,
    paddingHorizontal: 4,
  },
  entryWrap: {
    position: 'relative',
    paddingRight: SHADOWS.sm,
    paddingBottom: SHADOWS.sm,
  },
  entryShadow: {
    position: 'absolute',
    top: SHADOWS.sm,
    left: SHADOWS.sm,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.ink,
    borderRadius: BORDERS.radius,
  },
  entryCard: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    padding: 10,
  },
  timeBlock: {
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    paddingHorizontal: 8,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeText: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 12,
    color: COLORS.ink,
  },
  entryBody: {
    flex: 1,
    justifyContent: 'center',
    gap: 3,
  },
  courseName: {
    fontFamily: FONTS.heading,
    fontSize: 15,
    color: COLORS.ink,
  },
  entryMeta: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    letterSpacing: 0.3,
    color: COLORS.mutedText,
  },
  deleteBtn: {
    width: 28,
    height: 28,
    alignSelf: 'center',
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteText: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 13,
    color: COLORS.ink,
  },
  confirmDeleteBtn: {
    alignSelf: 'center',
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    backgroundColor: COLORS.pink,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  confirmDeleteText: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 11,
    color: COLORS.ink,
  },
});
