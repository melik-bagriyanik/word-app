import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { db } from '@/db';
import { countDue, getDay } from '@/db/progress';
import { dayKey } from '@/lib/date';
import { logError } from '@/lib/logger';
import { planReminders } from '@/services/reminders';
import { getSettings } from '@/store';

/**
 * The daily reminder (plan §7, §11): local notifications only, no push
 * server. Scheduling happens on the phone with the counts the phone has.
 */

const CHANNEL_ID = 'daily-reminder';

Notifications.setNotificationHandler({
  // A reminder that arrives while the app is open is old news: the learner
  // is already here. Show it in the list only.
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export type PermissionState = 'granted' | 'denied' | 'undetermined';

export async function notificationPermission(): Promise<PermissionState> {
  try {
    const status = await Notifications.getPermissionsAsync();
    if (status.granted || status.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL) {
      return 'granted';
    }
    return status.canAskAgain ? 'undetermined' : 'denied';
  } catch (error) {
    logError(error, { where: 'notifications.getPermissions' });
    return 'denied';
  }
}

/** Asks once, at the moment the learner picks a reminder time. */
export async function requestNotificationPermission(): Promise<PermissionState> {
  try {
    if (Platform.OS === 'android') {
      // Android 13+ shows the permission prompt only once a channel exists.
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'Günlük hatırlatma',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
    const status = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowSound: true, allowBadge: false },
    });
    return status.granted ? 'granted' : status.canAskAgain ? 'undetermined' : 'denied';
  } catch (error) {
    logError(error, { where: 'notifications.requestPermissions' });
    return 'denied';
  }
}

/**
 * Replaces every pending reminder with a fresh week of them. Cheap, and run
 * whenever the app goes to the background, so the "12 kelime" in tomorrow's
 * reminder reflects what was answered today.
 */
export async function rescheduleReminders(): Promise<void> {
  try {
    const settings = getSettings();
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (!settings.onboarded || settings.reminderTime === null) {
      return;
    }
    if ((await notificationPermission()) !== 'granted') {
      return;
    }
    const now = Date.now();
    const today = db.read((sql) => getDay(sql, dayKey(now)));
    const plan = planReminders({
      now,
      reminderTime: settings.reminderTime,
      goal: settings.dailyGoal,
      goalMetToday: today?.goalMet ?? false,
      dueBy: (at) => db.read((sql) => countDue(sql, at)),
    });
    for (const reminder of plan) {
      await Notifications.scheduleNotificationAsync({
        content: { title: reminder.title, body: reminder.body, data: { url: reminder.url } },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: reminder.at,
          channelId: CHANNEL_ID,
        },
      });
    }
  } catch (error) {
    // Expo Go on Android, a revoked permission mid-run: reminders are a nicety.
    logError(error, { where: 'notifications.reschedule' });
  }
}

/**
 * A tap on a reminder opens the screen it talks about, from a cold start too.
 * Waits for `ready`: navigating before the root stack mounts throws.
 */
export function useReminderNavigation(ready: boolean): void {
  useEffect(() => {
    if (!ready) {
      return;
    }
    function open(notification: Notifications.Notification) {
      const url = notification.request.content.data?.url;
      if (url === '/review' || url === '/learn') {
        router.push(url as Href);
      }
    }
    const last = Notifications.getLastNotificationResponse();
    if (last?.notification) {
      open(last.notification);
      Notifications.clearLastNotificationResponse();
    }
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      open(response.notification);
    });
    return () => subscription.remove();
  }, [ready]);
}
