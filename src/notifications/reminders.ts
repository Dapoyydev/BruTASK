import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { Task } from '../types/task';

export const REMINDER_CHANNEL_ID = 'brutask-reminders';
export const REMINDER_CATEGORY_ID = 'BRUTASK_REMINDER';

export const NOTIFICATION_ACTIONS = {
  DONE: 'ACTION_DONE',
  SNOOZE_10M: 'ACTION_SNOOZE_10M',
  SNOOZE_1H: 'ACTION_SNOOZE_1H',
} as const;

let configured = false;

export function reminderIdentifier(taskId: string): string {
  return `reminder-${taskId}`;
}

export async function configureNotifications(): Promise<boolean> {
  if (Platform.OS === 'web') return false;

  if (!configured) {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    configured = true;
  }

  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
        name: 'Pengingat BRUTASK',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 200, 100, 200],
        lightColor: '#FFDE00',
      });
    }

    await Notifications.setNotificationCategoryAsync(REMINDER_CATEGORY_ID, [
      {
        identifier: NOTIFICATION_ACTIONS.DONE,
        buttonTitle: 'SELESAI',
        options: { opensAppToForeground: false },
      },
      {
        identifier: NOTIFICATION_ACTIONS.SNOOZE_10M,
        buttonTitle: 'TUNDA 10M',
        options: { opensAppToForeground: false },
      },
      {
        identifier: NOTIFICATION_ACTIONS.SNOOZE_1H,
        buttonTitle: 'TUNDA 1J',
        options: { opensAppToForeground: false },
      },
    ]);

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    return finalStatus === 'granted';
  } catch {
    // shortcut: Expo Go on Android SDK 53+ limits some notification APIs; upgrade to dev build for full background actions
    return false;
  }
}

export async function cancelTaskReminder(taskId: string): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Notifications.cancelScheduledNotificationAsync(reminderIdentifier(taskId));
  } catch {
    // Notification may not exist; ignore safely
  }
}

export async function syncTaskReminder(task: Task): Promise<void> {
  if (Platform.OS === 'web') return;

  await cancelTaskReminder(task.id);

  if (task.is_deleted || task.is_completed || !task.remind_at) {
    return;
  }

  const triggerDate = new Date(task.remind_at);
  if (Number.isNaN(triggerDate.getTime()) || triggerDate.getTime() <= Date.now()) {
    return;
  }

  try {
    await Notifications.scheduleNotificationAsync({
      identifier: reminderIdentifier(task.id),
      content: {
        title: `[${task.priority}] ${task.title}`,
        body: task.notes || `Kategori: ${task.category} · Durasi ${task.duration_minutes} menit`,
        data: { taskId: task.id },
        categoryIdentifier: REMINDER_CATEGORY_ID,
        sound: 'default',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: triggerDate,
        channelId: Platform.OS === 'android' ? REMINDER_CHANNEL_ID : undefined,
      },
    });
  } catch {
    // Non-fatal: app stays functional offline even if OS denies alarm scheduling
  }
}

export async function resyncAllReminders(tasks: Task[]): Promise<void> {
  if (Platform.OS === 'web') return;
  await Promise.all(tasks.map((task) => syncTaskReminder(task)));
}
