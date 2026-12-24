import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, Platform, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import { BORDERS, COLORS, FONTS, SHADOWS } from '../theme/tokens';
import { CreateTaskInput, Task, TaskTab, UpdateTaskInput } from '../types/task';
import { CourseSchedule, CreateCourseScheduleInput } from '../types/schedule';
import {
  computeDailyProgress,
  countTasksByTab,
  filterTasksByTab,
} from '../logic/taskFilters';
import {
  createCourseSchedules,
  createTask,
  deleteCourseSchedule,
  initDatabase,
  listCourseSchedules,
  listTasks,
  snoozeTaskReminder,
  softDeleteTask,
  toggleTaskCompletion,
  updateTask,
} from '../db/database';
import {
  cancelTaskReminder,
  configureNotifications,
  NOTIFICATION_ACTIONS,
  resyncAllReminders,
  syncTaskReminder,
} from '../notifications/reminders';
import { formatHeaderDate } from '../utils/dateFormat';
import { ProgressCard } from '../components/ProgressCard';
import { TabBar } from '../components/TabBar';
import { CardRect, TaskCard } from '../components/TaskCard';
import { TaskDetailModal } from '../components/TaskDetailModal';
import { QuickAddComposer } from '../components/QuickAddComposer';
import { ShareWhatsAppModal } from '../components/ShareWhatsAppModal';
import { BrutalButton } from '../components/BrutalButton';
import { ScheduleSection } from '../components/ScheduleSection';
import { ScheduleAddModal } from '../components/ScheduleAddModal';
import { ScheduleImportModal } from '../components/ScheduleImportModal';

type HomeMode = 'TUGAS' | 'JADWAL';

const EMPTY_MESSAGES: Record<TaskTab, { title: string; subtitle: string }> = {
  HARI_INI: {
    title: 'HARI INI BERSIH',
    subtitle: 'Tekan tombol [+] di pojok kanan bawah untuk tambah tugas cepat.',
  },
  MENDATANG: {
    title: 'BELUM ADA JADWAL MENDATANG',
    subtitle: 'Tugas dengan tenggat besok atau nanti otomatis muncul di sini.',
  },
  TERLEWAT: {
    title: 'ZERO OVERDUE',
    subtitle: 'Tidak ada tugas yang terlewat. Mantap.',
  },
  SELESAI: {
    title: 'BELUM ADA YANG SELESAI',
    subtitle: 'Centang tugas yang rampung untuk mulai bangun streak harian.',
  },
};

export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [activeTab, setActiveTab] = useState<TaskTab>('HARI_INI');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [selected, setSelected] = useState<{ task: Task; rect: CardRect } | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [mode, setMode] = useState<HomeMode>('TUGAS');
  const [schedules, setSchedules] = useState<CourseSchedule[]>([]);
  const [scheduleAddOpen, setScheduleAddOpen] = useState(false);
  const [scheduleImportOpen, setScheduleImportOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 2400);
  }, []);

  const reloadTasks = useCallback(async (syncAlarms = false) => {
    const rows = await listTasks();
    setTasks(rows);
    setNow(new Date());
    if (syncAlarms) {
      await resyncAllReminders(rows);
    }
  }, []);

  const reloadSchedules = useCallback(async () => {
    const rows = await listCourseSchedules();
    setSchedules(rows);
  }, []);

  // Initialize DB + local notifications on mount
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await initDatabase();
        await configureNotifications();
        const rows = await listTasks();
        const scheduleRows = await listCourseSchedules();
        if (mounted) {
          setTasks(rows);
          setSchedules(scheduleRows);
          setLoading(false);
        }
        await resyncAllReminders(rows);
      } catch {
        if (mounted) setLoading(false);
      }
    })();

    // Refresh clock every 60s and on app foreground so OVERDUE tab stays live
    const interval = setInterval(() => setNow(new Date()), 60000);
    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        reloadTasks(false);
        reloadSchedules();
      }
    });

    return () => {
      mounted = false;
      clearInterval(interval);
      appStateSub.remove();
    };
  }, [reloadTasks, reloadSchedules]);

  // Listen for notification quick actions (SELESAI, TUNDA 10M, TUNDA 1J)
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = Notifications.addNotificationResponseReceivedListener(async (response) => {
      const taskId = response.notification.request.content.data?.taskId;
      if (typeof taskId !== 'string') return;

      const actionId = response.actionIdentifier;
      try {
        if (actionId === NOTIFICATION_ACTIONS.DONE) {
          const { updated, spawnedNext } = await toggleTaskCompletion(taskId);
          await syncTaskReminder(updated);
          if (spawnedNext) await syncTaskReminder(spawnedNext);
          await reloadTasks(false);
          showToast('TUGAS DITANDAI SELESAI');
        } else if (actionId === NOTIFICATION_ACTIONS.SNOOZE_10M) {
          const updated = await snoozeTaskReminder(taskId, 10);
          await syncTaskReminder(updated);
          await reloadTasks(false);
          showToast('PENGINGAT DITUNDA 10 MENIT');
        } else if (actionId === NOTIFICATION_ACTIONS.SNOOZE_1H) {
          const updated = await snoozeTaskReminder(taskId, 60);
          await syncTaskReminder(updated);
          await reloadTasks(false);
          showToast('PENGINGAT DITUNDA 1 JAM');
        }
      } catch {
        // Task may already have been deleted
      }
    });

    return () => sub.remove();
  }, [reloadTasks, showToast]);

  const tabCounts = useMemo(() => countTasksByTab(tasks, now), [tasks, now]);
  const visibleTasks = useMemo(
    () => filterTasksByTab(tasks, activeTab, now),
    [tasks, activeTab, now]
  );
  const progress = useMemo(() => computeDailyProgress(tasks, now), [tasks, now]);

  const handleCreateTask = async (input: CreateTaskInput) => {
    const created = await createTask(input);
    await syncTaskReminder(created);
    await reloadTasks(false);
    showToast('TUGAS DITAMBAHKAN');
  };

  const handleUpdateTask = async (id: string, patch: UpdateTaskInput) => {
    const updated = await updateTask(id, patch);
    await syncTaskReminder(updated);
    await reloadTasks(false);
    showToast('PERUBAHAN DISIMPAN');
  };

  const handleDeleteTask = async (id: string) => {
    await softDeleteTask(id);
    await cancelTaskReminder(id);
    await reloadTasks(false);
    showToast('TUGAS DIHAPUS');
  };

  const handleToggleComplete = async (task: Task) => {
    const { updated, spawnedNext } = await toggleTaskCompletion(task.id);
    await syncTaskReminder(updated);
    if (spawnedNext) {
      await syncTaskReminder(spawnedNext);
      showToast('SELESAI · JADWAL BERULANG BERIKUTNYA DIBUAT');
    }
    await reloadTasks(false);
  };

  const handleSnooze = async (task: Task, minutes: number) => {
    const updated = await snoozeTaskReminder(task.id, minutes);
    await syncTaskReminder(updated);
    await reloadTasks(false);
    showToast(`PENGINGAT DITUNDA ${minutes === 60 ? '1 JAM' : `${minutes} MENIT`}`);
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await reloadTasks(true);
    await reloadSchedules();
    setRefreshing(false);
  };

  const handleAddSchedule = async (input: CreateCourseScheduleInput) => {
    await createCourseSchedules([input]);
    await reloadSchedules();
    showToast('JADWAL KULIAH DITAMBAHKAN');
  };

  const handleImportSchedules = async (inputs: CreateCourseScheduleInput[]) => {
    const created = await createCourseSchedules(inputs);
    await reloadSchedules();
    showToast(`${created.length} JADWAL KULIAH DIIMPOR`);
  };

  const handleDeleteSchedule = async (id: string) => {
    await deleteCourseSchedule(id);
    await reloadSchedules();
    showToast('JADWAL KULIAH DIHAPUS');
  };

  const emptyState = EMPTY_MESSAGES[activeTab];

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 16) + 96 },
        ]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={COLORS.ink} />
        }
      >
        {/* Top Brand Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>BRUTASK</Text>
            <Text style={styles.dateText}>{formatHeaderDate(now)}</Text>
          </View>
          <View style={styles.headerActions}>
            <BrutalButton
              label="WA / TEKS"
              backgroundColor={COLORS.green}
              shadowOffset={SHADOWS.sm}
              contentStyle={styles.shareHeaderBtn}
              textStyle={styles.shareHeaderText}
              onPress={() => setShareOpen(true)}
            />
            <View style={styles.offlinePill}>
              <Text style={styles.offlinePillText}>OFFLINE-FIRST</Text>
            </View>
          </View>
        </View>

        {/* Mode Toggle: Tugas vs Jadwal Kuliah */}
        <View style={styles.modeRow}>
          <BrutalButton
            label="TUGAS"
            backgroundColor={mode === 'TUGAS' ? COLORS.yellow : COLORS.surface}
            shadowOffset={SHADOWS.sm}
            style={styles.modeButton}
            onPress={() => setMode('TUGAS')}
          />
          <BrutalButton
            label="JADWAL"
            backgroundColor={mode === 'JADWAL' ? COLORS.blue : COLORS.surface}
            shadowOffset={SHADOWS.sm}
            style={styles.modeButton}
            onPress={() => setMode('JADWAL')}
          />
        </View>

        {mode === 'JADWAL' ? (
          <ScheduleSection
            schedules={schedules}
            now={now}
            onAddPress={() => setScheduleAddOpen(true)}
            onImportPress={() => setScheduleImportOpen(true)}
            onDeleteSchedule={handleDeleteSchedule}
          />
        ) : (
          <>
            {/* Daily Progress + Streak */}
            <ProgressCard progress={progress} />

            {/* 4 Automatic Tabs */}
            <TabBar activeTab={activeTab} counts={tabCounts} onSelectTab={setActiveTab} />

        {/* Task List */}
        <View style={styles.listSection}>
          {loading ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>MEMUAT TUGAS...</Text>
            </View>
          ) : visibleTasks.length === 0 ? (
            <View style={styles.emptyWrap}>
              <View pointerEvents="none" style={styles.emptyShadow} />
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>{emptyState.title}</Text>
                <Text style={styles.emptySubtitle}>{emptyState.subtitle}</Text>
              </View>
            </View>
          ) : (
            visibleTasks.map((task, index) => (
              <TaskCard
                key={task.id}
                task={task}
                index={index}
                now={now}
                onToggleComplete={handleToggleComplete}
                onPressCard={(t, rect) => setSelected({ task: t, rect })}
              />
            ))
          )}
            </View>
          </>
        )}
      </ScrollView>

      {/* Mechanical Toast Feedback */}
      {toast && (
        <View pointerEvents="none" style={[styles.toastWrap, { bottom: Math.max(insets.bottom, 16) + 86 }]}>
          <View style={styles.toast}>
            <Text style={styles.toastText}>{toast}</Text>
          </View>
        </View>
      )}

      {/* Morphing FAB [+] -> Quick Add Composer (mode tugas saja) */}
      {mode === 'TUGAS' && (
        <QuickAddComposer bottomInset={insets.bottom} onCreateTask={handleCreateTask} />
      )}

      {/* Tambah Jadwal Kuliah Manual */}
      <ScheduleAddModal
        visible={scheduleAddOpen}
        onClose={() => setScheduleAddOpen(false)}
        onSave={handleAddSchedule}
      />

      {/* Impor Jadwal Kuliah dari Teks Tempelan */}
      <ScheduleImportModal
        visible={scheduleImportOpen}
        onClose={() => setScheduleImportOpen(false)}
        onSave={handleImportSchedules}
      />

      {/* Shared-Element Detail / Edit Modal */}
      <TaskDetailModal
        task={selected?.task ?? null}
        originRect={selected?.rect ?? null}
        onClose={() => setSelected(null)}
        onSave={handleUpdateTask}
        onDelete={handleDeleteTask}
        onToggleComplete={handleToggleComplete}
        onSnooze={handleSnooze}
      />

      {/* Export Plain Text / WhatsApp Modal */}
      <ShareWhatsAppModal
        visible={shareOpen}
        tasks={tasks}
        now={now}
        onClose={() => setShareOpen(false)}
        onNotify={showToast}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  brand: {
    fontFamily: FONTS.heading,
    fontSize: 28,
    letterSpacing: 1.2,
    color: COLORS.ink,
  },
  dateText: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    color: COLORS.mutedText,
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  shareHeaderBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  shareHeaderText: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 10,
    letterSpacing: 0.4,
  },
  offlinePill: {
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    backgroundColor: COLORS.yellow,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  offlinePillText: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 10,
    color: COLORS.ink,
    letterSpacing: 0.4,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  modeButton: {
    flex: 1,
  },
  listSection: {
    marginTop: 8,
  },
  emptyWrap: {
    position: 'relative',
    paddingRight: SHADOWS.md,
    paddingBottom: SHADOWS.md,
    marginTop: 6,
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
  toastWrap: {
    position: 'absolute',
    left: 14,
    right: 88,
    zIndex: 15,
  },
  toast: {
    backgroundColor: COLORS.ink,
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  toastText: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 11,
    color: COLORS.yellow,
    letterSpacing: 0.4,
  },
});
