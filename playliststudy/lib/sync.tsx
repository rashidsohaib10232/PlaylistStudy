import NetInfo from '@react-native-community/netinfo';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, AppStateStatus } from 'react-native';
import {
  fetchDashboardData,
  flushOfflineQueue,
} from './api';
import { useAuth } from './auth';
import { getCachedBundle, getWriteQueue } from './cache';
import { supabase } from './supabase';
import {
  Course,
  CourseWithStats,
  Progress,
  TimelineItem,
  Video,
} from './types';

interface SyncContextValue {
  courses: Course[];
  videosByCourse: Record<string, Video[]>;
  progressByVideo: Record<string, Progress>;
  timelineItems: TimelineItem[];
  courseStatsMap: Record<string, CourseWithStats>;
  isOnline: boolean;
  isSyncing: boolean;
  usingCache: boolean;
  pendingCount: number;
  lastSyncedAt: string | null;
  refreshAll: () => Promise<void>;
  refreshQueueCount: () => Promise<void>;
  setLocalProgress: (p: Progress) => void;
  setLocalTimelineItems: (items: TimelineItem[]) => void;
  setLocalVideosForCourse: (courseId: string, videos: Video[]) => void;
}

const SyncContext = createContext<SyncContextValue>({
  courses: [],
  videosByCourse: {},
  progressByVideo: {},
  timelineItems: [],
  courseStatsMap: {},
  isOnline: true,
  isSyncing: false,
  usingCache: false,
  pendingCount: 0,
  lastSyncedAt: null,
  refreshAll: async () => {},
  refreshQueueCount: async () => {},
  setLocalProgress: () => {},
  setLocalTimelineItems: () => {},
  setLocalVideosForCourse: () => {},
});

export function SyncProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [courses, setCourses] = useState<Course[]>([]);
  const [videosByCourse, setVideosByCourse] = useState<Record<string, Video[]>>({});
  const [progressByVideo, setProgressByVideo] = useState<Record<string, Progress>>({});
  const [timelineItems, setTimelineItems] = useState<TimelineItem[]>([]);
  const [isOnline, setIsOnline] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [usingCache, setUsingCache] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const syncingRef = useRef(false);

  const refreshQueueCount = useCallback(async () => {
    if (!user) {
      setPendingCount(0);
      return;
    }
    const q = await getWriteQueue(user.id);
    setPendingCount(q.length);
  }, [user]);

  const refreshAll = useCallback(async () => {
    if (!user) {
      setCourses([]);
      setVideosByCourse({});
      setProgressByVideo({});
      setTimelineItems([]);
      setPendingCount(0);
      setLastSyncedAt(null);
      return;
    }
    if (syncingRef.current) return;
    syncingRef.current = true;
    setIsSyncing(true);

    try {
      await flushOfflineQueue(user.id);
      const { bundle, fromCache } = await fetchDashboardData(user.id);
      setCourses(bundle.courses);
      setVideosByCourse(bundle.videosByCourse);
      setProgressByVideo(bundle.progressByVideo);
      setTimelineItems(bundle.timelineItems);
      setLastSyncedAt(bundle.lastSyncedAt);
      setUsingCache(fromCache);
      await refreshQueueCount();
    } catch {
      const cached = await getCachedBundle(user.id);
      setCourses(cached.courses);
      setVideosByCourse(cached.videosByCourse);
      setProgressByVideo(cached.progressByVideo);
      setTimelineItems(cached.timelineItems);
      setLastSyncedAt(cached.lastSyncedAt);
      setUsingCache(true);
      await refreshQueueCount();
    } finally {
      syncingRef.current = false;
      setIsSyncing(false);
    }
  }, [user, refreshQueueCount]);

  // Initial load from cache then remote
  useEffect(() => {
    if (!user) {
      setCourses([]);
      setVideosByCourse({});
      setProgressByVideo({});
      setTimelineItems([]);
      setPendingCount(0);
      return;
    }

    getCachedBundle(user.id).then((cached) => {
      if (cached.courses.length > 0 || cached.timelineItems.length > 0) {
        setCourses(cached.courses);
        setVideosByCourse(cached.videosByCourse);
        setProgressByVideo(cached.progressByVideo);
        setTimelineItems(cached.timelineItems);
        setLastSyncedAt(cached.lastSyncedAt);
      }
    });

    refreshAll();
  }, [user, refreshAll]);

  // NetInfo listener: flush offline writes when returning online
  useEffect(() => {
    const unsub = NetInfo.addEventListener((state) => {
      const online = Boolean(
        state.isConnected && state.isInternetReachable !== false
      );
      setIsOnline((prev) => {
        if (!prev && online && user) {
          refreshAll();
        }
        return online;
      });
    });
    return () => unsub();
  }, [user, refreshAll]);

  // AppState foreground listener: sync changes from web app on focus
  useEffect(() => {
    const onAppStateChange = (nextState: AppStateStatus) => {
      if (nextState === 'active' && user) {
        refreshAll();
      }
    };
    const sub = AppState.addEventListener('change', onAppStateChange);
    return () => sub.remove();
  }, [user, refreshAll]);

  // Supabase Realtime subscription for live sync with web app
  useEffect(() => {
    if (!user) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        refreshAll();
      }, 450);
    };

    const channel = supabase
      .channel(`playliststudy-sync-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'courses',
          filter: `user_id=eq.${user.id}`,
        },
        scheduleRefresh
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'videos',
        },
        scheduleRefresh
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'progress',
          filter: `user_id=eq.${user.id}`,
        },
        scheduleRefresh
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'timeline_items',
          filter: `user_id=eq.${user.id}`,
        },
        scheduleRefresh
      )
      .subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [user, refreshAll]);

  const setLocalProgress = useCallback((p: Progress) => {
    setProgressByVideo((prev) => ({ ...prev, [p.video_id]: p }));
  }, []);

  const setLocalTimelineItems = useCallback((items: TimelineItem[]) => {
    setTimelineItems(items);
  }, []);

  const setLocalVideosForCourse = useCallback(
    (courseId: string, videos: Video[]) => {
      setVideosByCourse((prev) => ({ ...prev, [courseId]: videos }));
    },
    []
  );

  const courseStatsMap = useMemo(() => {
    const map: Record<string, CourseWithStats> = {};
    for (const course of courses) {
      const vids = videosByCourse[course.id] ?? [];
      const total = vids.length;
      const watched = vids.filter(
        (v) => progressByVideo[v.video_id]?.watched
      ).length;
      map[course.id] = {
        course,
        totalVideos: total,
        watchedVideos: watched,
        ratio: total > 0 ? watched / total : 0,
      };
    }
    return map;
  }, [courses, videosByCourse, progressByVideo]);

  const value = useMemo(
    () => ({
      courses,
      videosByCourse,
      progressByVideo,
      timelineItems,
      courseStatsMap,
      isOnline,
      isSyncing,
      usingCache,
      pendingCount,
      lastSyncedAt,
      refreshAll,
      refreshQueueCount,
      setLocalProgress,
      setLocalTimelineItems,
      setLocalVideosForCourse,
    }),
    [
      courses,
      videosByCourse,
      progressByVideo,
      timelineItems,
      courseStatsMap,
      isOnline,
      isSyncing,
      usingCache,
      pendingCount,
      lastSyncedAt,
      refreshAll,
      refreshQueueCount,
      setLocalProgress,
      setLocalTimelineItems,
      setLocalVideosForCourse,
    ]
  );

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

export function useSync() {
  return useContext(SyncContext);
}
