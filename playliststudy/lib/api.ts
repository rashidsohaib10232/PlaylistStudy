import {
  enqueueWrite,
  getCachedBundle,
  getWriteQueue,
  saveCachedBundle,
  setWriteQueue,
} from './cache';
import { supabase } from './supabase';
import {
  CachedBundle,
  Course,
  Note,
  Progress,
  QueuedWrite,
  TimelineItem,
  Video,
} from './types';

function isLikelyNetworkError(err: unknown): boolean {
  if (!err) return false;
  const msg =
    typeof err === 'object' && err !== null && 'message' in err
      ? String((err as { message: unknown }).message).toLowerCase()
      : String(err).toLowerCase();
  return (
    msg.includes('network') ||
    msg.includes('fetch') ||
    msg.includes('failed to fetch') ||
    msg.includes('timeout') ||
    msg.includes('offline') ||
    msg.includes('internet')
  );
}

export function extractPlaylistId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (/^(PL|OL|UU|LL|FL|RD)[A-Za-z0-9_-]{8,}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const listParam = parsed.searchParams.get('list');
    if (listParam && listParam.trim().length > 0) {
      return listParam.trim();
    }
  } catch {
    const match = trimmed.match(/[?&]list=([A-Za-z0-9_-]+)/);
    if (match?.[1]) return match[1];
  }

  return null;
}

export async function fetchVideoTitleNoKey(
  videoId: string
): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(
      `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${encodeURIComponent(
        videoId
      )}&format=json`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as { title?: string };
    return json.title?.trim() || null;
  } catch {
    return null;
  }
}

export async function fetchDashboardData(
  userId: string
): Promise<{ bundle: CachedBundle; fromCache: boolean }> {
  try {
    const [coursesRes, progressRes, timelineRes] = await Promise.all([
      supabase
        .from('courses')
        .select('*')
        .eq('user_id', userId)
        .order('position', { ascending: true }),
      supabase.from('progress').select('*').eq('user_id', userId),
      supabase
        .from('timeline_items')
        .select('*')
        .eq('user_id', userId)
        .order('sort_order', { ascending: true }),
    ]);

    if (coursesRes.error) throw coursesRes.error;
    if (progressRes.error) throw progressRes.error;
    if (timelineRes.error) throw timelineRes.error;

    const courses = (coursesRes.data ?? []) as Course[];
    const courseIds = courses.map((c) => c.id);

    let allVideos: Video[] = [];
    if (courseIds.length > 0) {
      const videosRes = await supabase
        .from('videos')
        .select('*')
        .in('course_id', courseIds)
        .order('position', { ascending: true });
      if (videosRes.error) throw videosRes.error;
      allVideos = (videosRes.data ?? []) as Video[];
    }

    const videosByCourse: Record<string, Video[]> = {};
    for (const c of courses) {
      videosByCourse[c.id] = [];
    }
    for (const v of allVideos) {
      if (!videosByCourse[v.course_id]) videosByCourse[v.course_id] = [];
      videosByCourse[v.course_id].push(v);
    }

    const progressByVideo: Record<string, Progress> = {};
    for (const p of (progressRes.data ?? []) as Progress[]) {
      progressByVideo[p.video_id] = p;
    }

    const cached = await saveCachedBundle(userId, {
      courses,
      videosByCourse,
      progressByVideo,
      timelineItems: (timelineRes.data ?? []) as TimelineItem[],
      lastSyncedAt: new Date().toISOString(),
    });

    return { bundle: cached, fromCache: false };
  } catch (err) {
    const cached = await getCachedBundle(userId);
    if (
      cached.courses.length > 0 ||
      cached.timelineItems.length > 0 ||
      isLikelyNetworkError(err)
    ) {
      return { bundle: cached, fromCache: true };
    }
    throw err;
  }
}

export async function createCourse(
  userId: string,
  params: { title: string; playlistUrl: string; playlistId: string }
): Promise<Course> {
  const existing = await supabase
    .from('courses')
    .select('position')
    .eq('user_id', userId)
    .order('position', { ascending: false })
    .limit(1);

  const nextPos =
    existing.data && existing.data.length > 0
      ? Number(existing.data[0].position ?? 0) + 1
      : 0;

  const { data, error } = await supabase
    .from('courses')
    .insert({
      user_id: userId,
      title: params.title.trim(),
      playlist_id: params.playlistId,
      playlist_url: params.playlistUrl.trim(),
      position: nextPos,
    })
    .select('*')
    .single();

  if (error) throw error;
  const created = data as Course;

  const cached = await getCachedBundle(userId);
  await saveCachedBundle(userId, {
    courses: [...cached.courses, created],
    videosByCourse: { [created.id]: [] },
  });

  return created;
}

export async function renameCourse(
  userId: string,
  courseId: string,
  newTitle: string
): Promise<Course> {
  const { data, error } = await supabase
    .from('courses')
    .update({ title: newTitle.trim() })
    .eq('id', courseId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error) throw error;
  const updated = data as Course;

  const cached = await getCachedBundle(userId);
  await saveCachedBundle(userId, {
    courses: cached.courses.map((c) => (c.id === courseId ? updated : c)),
  });

  return updated;
}

export async function deleteCourse(
  userId: string,
  courseId: string
): Promise<void> {
  const { error } = await supabase
    .from('courses')
    .delete()
    .eq('id', courseId)
    .eq('user_id', userId);

  if (error) throw error;

  const cached = await getCachedBundle(userId);
  const nextVideosByCourse = { ...cached.videosByCourse };
  delete nextVideosByCourse[courseId];

  await saveCachedBundle(userId, {
    courses: cached.courses.filter((c) => c.id !== courseId),
    videosByCourse: nextVideosByCourse,
  });
}

export async function fetchCourseDetails(
  userId: string,
  courseId: string
): Promise<{
  course: Course | null;
  videos: Video[];
  progressByVideo: Record<string, Progress>;
  notesByVideo: Record<string, Note>;
  fromCache: boolean;
}> {
  try {
    const [courseRes, videosRes] = await Promise.all([
      supabase
        .from('courses')
        .select('*')
        .eq('id', courseId)
        .eq('user_id', userId)
        .maybeSingle(),
      supabase
        .from('videos')
        .select('*')
        .eq('course_id', courseId)
        .order('position', { ascending: true }),
    ]);

    if (courseRes.error) throw courseRes.error;
    if (videosRes.error) throw videosRes.error;

    const course = (courseRes.data as Course | null) ?? null;
    const videos = (videosRes.data ?? []) as Video[];
    const videoIds = videos.map((v) => v.video_id);

    const progressByVideo: Record<string, Progress> = {};
    const notesByVideo: Record<string, Note> = {};

    if (videoIds.length > 0) {
      const [progRes, notesRes] = await Promise.all([
        supabase
          .from('progress')
          .select('*')
          .eq('user_id', userId)
          .in('video_id', videoIds),
        supabase
          .from('notes')
          .select('*')
          .eq('user_id', userId)
          .in('video_id', videoIds),
      ]);

      if (progRes.error) throw progRes.error;
      if (notesRes.error) throw notesRes.error;

      for (const p of (progRes.data ?? []) as Progress[]) {
        progressByVideo[p.video_id] = p;
      }
      for (const n of (notesRes.data ?? []) as Note[]) {
        notesByVideo[n.video_id] = n;
      }
    }

    await saveCachedBundle(userId, {
      videosByCourse: { [courseId]: videos },
      progressByVideo,
      notesByVideo,
    });

    return {
      course,
      videos,
      progressByVideo,
      notesByVideo,
      fromCache: false,
    };
  } catch (err) {
    const cached = await getCachedBundle(userId);
    const course = cached.courses.find((c) => c.id === courseId) ?? null;
    if (course || isLikelyNetworkError(err)) {
      return {
        course,
        videos: cached.videosByCourse[courseId] ?? [],
        progressByVideo: cached.progressByVideo,
        notesByVideo: cached.notesByVideo,
        fromCache: true,
      };
    }
    throw err;
  }
}

export async function insertVideosFromPlaylistIds(
  userId: string,
  courseId: string,
  playlistVideoIds: string[]
): Promise<Video[]> {
  if (playlistVideoIds.length === 0) return [];

  const existingRes = await supabase
    .from('videos')
    .select('*')
    .eq('course_id', courseId)
    .order('position', { ascending: true });

  if (existingRes.error) throw existingRes.error;
  const existing = (existingRes.data ?? []) as Video[];
  const existingSet = new Set(existing.map((v) => v.video_id));

  const missingIds = playlistVideoIds.filter((vid) => !existingSet.has(vid));
  if (missingIds.length === 0) {
    return existing;
  }

  const startPos = existing.length;
  const resolvedTitles = await Promise.all(
    missingIds.map(async (vid, idx) => {
      const title = await fetchVideoTitleNoKey(vid);
      return {
        course_id: courseId,
        video_id: vid,
        title: title ?? `Video ${startPos + idx + 1}`,
        position: startPos + idx,
      };
    })
  );

  const { data: inserted, error: insertError } = await supabase
    .from('videos')
    .insert(resolvedTitles)
    .select('*');

  if (insertError) throw insertError;

  const combined = [...existing, ...((inserted ?? []) as Video[])].sort(
    (a, b) => a.position - b.position
  );

  await saveCachedBundle(userId, {
    videosByCourse: { [courseId]: combined },
  });

  return combined;
}

async function performProgressUpsert(payload: {
  user_id: string;
  video_id: string;
  watched: boolean;
  last_position_seconds: number;
  updated_at: string;
}): Promise<Progress> {
  const { data, error } = await supabase
    .from('progress')
    .upsert(payload, { onConflict: 'user_id,video_id' })
    .select('*')
    .single();

  if (error) throw error;
  return data as Progress;
}

export async function upsertProgress(
  userId: string,
  input: {
    video_id: string;
    watched: boolean;
    last_position_seconds: number;
  }
): Promise<{ progress: Progress; queued: boolean }> {
  const payload = {
    user_id: userId,
    video_id: input.video_id,
    watched: input.watched,
    last_position_seconds: Math.max(0, Math.floor(input.last_position_seconds)),
    updated_at: new Date().toISOString(),
  };

  await saveCachedBundle(userId, {
    progressByVideo: { [payload.video_id]: payload },
  });

  try {
    const saved = await performProgressUpsert(payload);
    await saveCachedBundle(userId, {
      progressByVideo: { [saved.video_id]: saved },
    });
    return { progress: saved, queued: false };
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      await enqueueWrite(userId, { type: 'progress_upsert', payload });
      return { progress: payload, queued: true };
    }
    await enqueueWrite(userId, { type: 'progress_upsert', payload });
    return { progress: payload, queued: true };
  }
}

async function performNoteUpsert(payload: {
  id?: string;
  user_id: string;
  video_id: string;
  content: string;
  updated_at: string;
}): Promise<Note> {
  const baseRow = {
    user_id: payload.user_id,
    video_id: payload.video_id,
    content: payload.content,
    updated_at: payload.updated_at,
  };

  const { data, error } = payload.id
    ? await supabase
        .from('notes')
        .upsert({ id: payload.id, ...baseRow }, { onConflict: 'user_id,video_id' })
        .select('*')
        .single()
    : await supabase
        .from('notes')
        .upsert(baseRow, { onConflict: 'user_id,video_id' })
        .select('*')
        .single();

  if (error) {
    // Fallback if notes table uses id PK without a composite unique constraint on (user_id, video_id)
    if (error.code === '42P10' && payload.id) {
      const retry = await supabase
        .from('notes')
        .upsert({ id: payload.id, ...baseRow })
        .select('*')
        .single();
      if (retry.error) throw retry.error;
      return retry.data as Note;
    }
    throw error;
  }

  return data as Note;
}

export async function upsertNote(
  userId: string,
  input: {
    id?: string;
    video_id: string;
    content: string;
  }
): Promise<{ note: Note; queued: boolean }> {
  const now = new Date().toISOString();
  const payload = {
    id: input.id,
    user_id: userId,
    video_id: input.video_id,
    content: input.content,
    updated_at: now,
  };

  const optimistic: Note = {
    id: input.id ?? `local-${input.video_id}`,
    user_id: userId,
    video_id: input.video_id,
    content: input.content,
    updated_at: now,
  };

  await saveCachedBundle(userId, {
    notesByVideo: { [input.video_id]: optimistic },
  });

  try {
    const saved = await performNoteUpsert(payload);
    await saveCachedBundle(userId, {
      notesByVideo: { [saved.video_id]: saved },
    });
    return { note: saved, queued: false };
  } catch {
    await enqueueWrite(userId, { type: 'note_upsert', payload });
    return { note: optimistic, queued: true };
  }
}

export async function updateTimelineItem(
  userId: string,
  itemId: string,
  patch: Partial<
    Pick<
      TimelineItem,
      'completed' | 'completed_at' | 'hours' | 'start_date' | 'end_date'
    >
  >
): Promise<{ item: TimelineItem | null; queued: boolean }> {
  const cached = await getCachedBundle(userId);
  const nextItems = cached.timelineItems.map((it) =>
    it.id === itemId ? { ...it, ...patch } : it
  );
  await saveCachedBundle(userId, { timelineItems: nextItems });
  const optimistic = nextItems.find((it) => it.id === itemId) ?? null;

  try {
    const { data, error } = await supabase
      .from('timeline_items')
      .update(patch)
      .eq('id', itemId)
      .eq('user_id', userId)
      .select('*')
      .single();

    if (error) throw error;
    const saved = data as TimelineItem;
    const latest = (await getCachedBundle(userId)).timelineItems.map((it) =>
      it.id === itemId ? saved : it
    );
    await saveCachedBundle(userId, { timelineItems: latest });
    return { item: saved, queued: false };
  } catch {
    await enqueueWrite(userId, { type: 'timeline_update', itemId, patch });
    return { item: optimistic, queued: true };
  }
}

export async function flushOfflineQueue(
  userId: string
): Promise<{ flushed: number; remaining: number }> {
  const queue = await getWriteQueue(userId);
  if (queue.length === 0) return { flushed: 0, remaining: 0 };

  const remaining: QueuedWrite[] = [];
  let flushed = 0;

  for (let i = 0; i < queue.length; i++) {
    const entry = queue[i];
    try {
      if (entry.type === 'progress_upsert') {
        await performProgressUpsert(entry.payload);
      } else if (entry.type === 'note_upsert') {
        await performNoteUpsert(entry.payload);
      } else if (entry.type === 'timeline_update') {
        const { error } = await supabase
          .from('timeline_items')
          .update(entry.patch)
          .eq('id', entry.itemId)
          .eq('user_id', userId);
        if (error) throw error;
      }
      flushed++;
    } catch {
      remaining.push(...queue.slice(i));
      break;
    }
  }

  await setWriteQueue(userId, remaining);
  return { flushed, remaining: remaining.length };
}
