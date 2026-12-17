import AsyncStorage from '@react-native-async-storage/async-storage';
import { CachedBundle, QueuedWrite } from './types';

const BUNDLE_KEY_PREFIX = 'playliststudy:cache:v1:';
const QUEUE_KEY_PREFIX = 'playliststudy:queue:v1:';
const THEME_KEY = 'playliststudy:theme:v1';

const emptyBundle: CachedBundle = {
  courses: [],
  videosByCourse: {},
  progressByVideo: {},
  notesByVideo: {},
  timelineItems: [],
  lastSyncedAt: null,
};

export async function getCachedBundle(userId: string): Promise<CachedBundle> {
  try {
    const raw = await AsyncStorage.getItem(`${BUNDLE_KEY_PREFIX}${userId}`);
    if (!raw) return emptyBundle;
    const parsed = JSON.parse(raw) as Partial<CachedBundle>;
    return {
      courses: parsed.courses ?? [],
      videosByCourse: parsed.videosByCourse ?? {},
      progressByVideo: parsed.progressByVideo ?? {},
      notesByVideo: parsed.notesByVideo ?? {},
      timelineItems: parsed.timelineItems ?? [],
      lastSyncedAt: parsed.lastSyncedAt ?? null,
    };
  } catch {
    return emptyBundle;
  }
}

export async function saveCachedBundle(
  userId: string,
  partial: Partial<CachedBundle>
): Promise<CachedBundle> {
  const existing = await getCachedBundle(userId);
  const merged: CachedBundle = {
    courses: partial.courses ?? existing.courses,
    videosByCourse: partial.videosByCourse
      ? { ...existing.videosByCourse, ...partial.videosByCourse }
      : existing.videosByCourse,
    progressByVideo: partial.progressByVideo
      ? { ...existing.progressByVideo, ...partial.progressByVideo }
      : existing.progressByVideo,
    notesByVideo: partial.notesByVideo
      ? { ...existing.notesByVideo, ...partial.notesByVideo }
      : existing.notesByVideo,
    timelineItems: partial.timelineItems ?? existing.timelineItems,
    lastSyncedAt: partial.lastSyncedAt ?? existing.lastSyncedAt,
  };
  try {
    await AsyncStorage.setItem(
      `${BUNDLE_KEY_PREFIX}${userId}`,
      JSON.stringify(merged)
    );
  } catch (err) {
    console.warn('Failed to write cache bundle', err);
  }
  return merged;
}

export async function getWriteQueue(userId: string): Promise<QueuedWrite[]> {
  try {
    const raw = await AsyncStorage.getItem(`${QUEUE_KEY_PREFIX}${userId}`);
    if (!raw) return [];
    return JSON.parse(raw) as QueuedWrite[];
  } catch {
    return [];
  }
}

export async function setWriteQueue(
  userId: string,
  queue: QueuedWrite[]
): Promise<void> {
  try {
    await AsyncStorage.setItem(
      `${QUEUE_KEY_PREFIX}${userId}`,
      JSON.stringify(queue)
    );
  } catch (err) {
    console.warn('Failed to persist offline write queue', err);
  }
}

export async function enqueueWrite(
  userId: string,
  item: QueuedWrite
): Promise<QueuedWrite[]> {
  const queue = await getWriteQueue(userId);
  let next: QueuedWrite[];

  if (item.type === 'progress_upsert') {
    const filtered = queue.filter(
      (q) =>
        !(
          q.type === 'progress_upsert' &&
          q.payload.video_id === item.payload.video_id
        )
    );
    next = [...filtered, item];
  } else if (item.type === 'note_upsert') {
    const filtered = queue.filter(
      (q) =>
        !(q.type === 'note_upsert' && q.payload.video_id === item.payload.video_id)
    );
    next = [...filtered, item];
  } else {
    const idx = queue.findIndex(
      (q) => q.type === 'timeline_update' && q.itemId === item.itemId
    );
    if (idx >= 0) {
      const existing = queue[idx];
      if (existing.type === 'timeline_update') {
        next = [...queue];
        next[idx] = {
          type: 'timeline_update',
          itemId: item.itemId,
          patch: { ...existing.patch, ...item.patch },
        };
      } else {
        next = [...queue, item];
      }
    } else {
      next = [...queue, item];
    }
  }

  await setWriteQueue(userId, next);
  return next;
}

export async function getThemePreference(): Promise<'dark' | 'light'> {
  try {
    const val = await AsyncStorage.getItem(THEME_KEY);
    return val === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export async function saveThemePreference(mode: 'dark' | 'light'): Promise<void> {
  try {
    await AsyncStorage.setItem(THEME_KEY, mode);
  } catch {
    // ignore storage write failures
  }
}
