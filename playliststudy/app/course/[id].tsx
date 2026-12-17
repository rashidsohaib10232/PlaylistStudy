import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  AppStateStatus,
  BackHandler,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import YoutubePlayer, { YoutubeIframeRef } from 'react-native-youtube-iframe';
import { NotesEditor } from '../../components/NotesEditor';
import { PlaylistExtractorWebView } from '../../components/PlaylistExtractorWebView';
import { ProgressBar } from '../../components/ProgressBar';
import { useToast } from '../../components/Toast';
import {
  fetchCourseDetails,
  insertVideosFromPlaylistIds,
  upsertNote,
  upsertProgress,
} from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';
import { useSync } from '../../lib/sync';
import { useTheme } from '../../lib/theme';
import { Course, Note, Progress, Video } from '../../lib/types';

function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export default function CourseScreen() {
  const { id: courseId } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const { user } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();
  const navigation = useNavigation();
  const { width } = useWindowDimensions();
  const {
    setLocalProgress,
    setLocalVideosForCourse,
    refreshQueueCount,
  } = useSync();

  const playerRef = useRef<YoutubeIframeRef>(null);

  const [loading, setLoading] = useState(true);
  const [importingPlaylist, setImportingPlaylist] = useState(false);
  const [course, setCourse] = useState<Course | null>(null);
  const [videos, setVideos] = useState<Video[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, Progress>>({});
  const [notesMap, setNotesMap] = useState<Record<string, Note>>({});
  const [currentVideoId, setCurrentVideoId] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);

  const pendingSeekRef = useRef<number>(0);
  const currentVideoIdRef = useRef<string | null>(null);
  const progressMapRef = useRef<Record<string, Progress>>({});
  const importedOnceRef = useRef(false);

  useEffect(() => {
    currentVideoIdRef.current = currentVideoId;
  }, [currentVideoId]);

  useEffect(() => {
    progressMapRef.current = progressMap;
  }, [progressMap]);

  const playerHeight = Math.round((width * 9) / 16);

  const pickResumeVideo = useCallback(
    (vids: Video[], prog: Record<string, Progress>): Video | null => {
      if (vids.length === 0) return null;

      let latestVideo: Video | null = null;
      let latestUpdatedAt = '';

      for (const v of vids) {
        const p = prog[v.video_id];
        if (p && p.updated_at && p.updated_at > latestUpdatedAt) {
          latestUpdatedAt = p.updated_at;
          latestVideo = v;
        }
      }

      if (latestVideo) return latestVideo;
      const firstUnwatched = vids.find((v) => !prog[v.video_id]?.watched);
      return firstUnwatched ?? vids[0];
    },
    []
  );

  const loadCourse = useCallback(async () => {
    if (!user || !courseId) return;
    setLoading(true);
    try {
      const details = await fetchCourseDetails(user.id, courseId);
      setCourse(details.course);
      setVideos(details.videos);
      setProgressMap(details.progressByVideo);
      setNotesMap(details.notesByVideo);

      if (details.videos.length > 0 && !currentVideoIdRef.current) {
        const resume = pickResumeVideo(details.videos, details.progressByVideo);
        if (resume) {
          setCurrentVideoId(resume.video_id);
          const resumeSec =
            details.progressByVideo[resume.video_id]?.last_position_seconds ??
            0;
          pendingSeekRef.current = resumeSec;
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load course');
    } finally {
      setLoading(false);
    }
  }, [user, courseId, pickResumeVideo, showToast]);

  useEffect(() => {
    loadCourse();
  }, [loadCourse]);

  // Realtime updates for notes and progress while on Course screen
  useEffect(() => {
    if (!user || !courseId) return;
    const channel = supabase
      .channel(`course-${courseId}-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notes',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const row = payload.new as Note | undefined;
          if (row && row.video_id) {
            setNotesMap((prev) => ({ ...prev, [row.video_id]: row }));
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'progress',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const row = payload.new as Progress | undefined;
          if (row && row.video_id) {
            setProgressMap((prev) => ({ ...prev, [row.video_id]: row }));
            setLocalProgress(row);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, courseId, setLocalProgress]);

  const savePositionForVideo = useCallback(
    async (vid: string | null, forceWatched?: boolean) => {
      if (!user || !vid) return;
      let seconds = progressMapRef.current[vid]?.last_position_seconds ?? 0;
      try {
        const t = await playerRef.current?.getCurrentTime();
        if (typeof t === 'number' && Number.isFinite(t) && t >= 0) {
          seconds = Math.floor(t);
        }
      } catch {
        // Player may be unmounted or not ready yet
      }

      const prevWatched = progressMapRef.current[vid]?.watched ?? false;
      const watched = forceWatched !== undefined ? forceWatched : prevWatched;

      const res = await upsertProgress(user.id, {
        video_id: vid,
        watched,
        last_position_seconds: seconds,
      });

      setProgressMap((prev) => ({ ...prev, [vid]: res.progress }));
      setLocalProgress(res.progress);
      refreshQueueCount();
    },
    [user, setLocalProgress, refreshQueueCount]
  );

  // Save position every ~10 seconds while playing
  useEffect(() => {
    if (!playing || !currentVideoId) return;
    const interval = setInterval(() => {
      savePositionForVideo(currentVideoIdRef.current);
    }, 10000);
    return () => clearInterval(interval);
  }, [playing, currentVideoId, savePositionForVideo]);

  // Save position when app moves to background
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state !== 'active') {
        savePositionForVideo(currentVideoIdRef.current);
      }
    });
    return () => sub.remove();
  }, [savePositionForVideo]);

  // Save position when leaving screen + handle Android hardware Back button
  useEffect(() => {
    const unsubBeforeRemove = navigation.addListener('beforeRemove', () => {
      savePositionForVideo(currentVideoIdRef.current);
    });

    const backSub = BackHandler.addEventListener('hardwareBackPress', () => {
      savePositionForVideo(currentVideoIdRef.current);
      if (router.canGoBack()) {
        router.back();
        return true;
      }
      return false;
    });

    return () => {
      unsubBeforeRemove();
      backSub.remove();
    };
  }, [navigation, router, savePositionForVideo]);

  const handlePlaylistIdsExtracted = useCallback(
    async (ids: string[]) => {
      if (!user || !course || importedOnceRef.current || ids.length === 0) {
        return;
      }
      importedOnceRef.current = true;
      setImportingPlaylist(true);
      try {
        const inserted = await insertVideosFromPlaylistIds(
          user.id,
          course.id,
          ids
        );
        setVideos(inserted);
        setLocalVideosForCourse(course.id, inserted);
        if (inserted.length > 0) {
          setCurrentVideoId(inserted[0].video_id);
        }
        showToast(`Loaded ${inserted.length} videos from playlist`);
      } catch (err) {
        importedOnceRef.current = false;
        showToast(
          err instanceof Error
            ? err.message
            : 'Could not save playlist videos'
        );
      } finally {
        setImportingPlaylist(false);
      }
    },
    [user, course, setLocalVideosForCourse, showToast]
  );

  const handlePlayerReady = useCallback(() => {
    if (pendingSeekRef.current > 2) {
      const target = pendingSeekRef.current;
      pendingSeekRef.current = 0;
      playerRef.current?.seekTo(target, true);
    }
  }, []);

  const handleSelectVideo = async (video: Video) => {
    if (currentVideoId && currentVideoId !== video.video_id) {
      await savePositionForVideo(currentVideoId);
    }
    pendingSeekRef.current =
      progressMap[video.video_id]?.last_position_seconds ?? 0;
    setCurrentVideoId(video.video_id);
    setPlaying(true);
  };

  const handleToggleWatched = async (video: Video) => {
    if (!user) return;
    const prev = progressMap[video.video_id];
    const nextWatched = !(prev?.watched ?? false);
    const seconds =
      video.video_id === currentVideoId
        ? await (async () => {
            try {
              const t = await playerRef.current?.getCurrentTime();
              return typeof t === 'number'
                ? Math.floor(t)
                : prev?.last_position_seconds ?? 0;
            } catch {
              return prev?.last_position_seconds ?? 0;
            }
          })()
        : prev?.last_position_seconds ?? 0;

    const res = await upsertProgress(user.id, {
      video_id: video.video_id,
      watched: nextWatched,
      last_position_seconds: seconds,
    });
    setProgressMap((p) => ({ ...p, [video.video_id]: res.progress }));
    setLocalProgress(res.progress);
    refreshQueueCount();
  };

  const handlePlayerStateChange = useCallback(
    async (state: string) => {
      if (state === 'playing') {
        setPlaying(true);
      } else if (state === 'paused') {
        setPlaying(false);
        savePositionForVideo(currentVideoIdRef.current);
      } else if (state === 'ended') {
        setPlaying(false);
        const vid = currentVideoIdRef.current;
        if (vid) {
          await savePositionForVideo(vid, true);
          const idx = videos.findIndex((v) => v.video_id === vid);
          if (idx >= 0 && idx + 1 < videos.length) {
            const next = videos[idx + 1];
            pendingSeekRef.current =
              progressMapRef.current[next.video_id]?.last_position_seconds ?? 0;
            setCurrentVideoId(next.video_id);
            setPlaying(true);
          }
        }
      }
    },
    [videos, savePositionForVideo]
  );

  const handleOpenGemini = async () => {
    if (!currentVideoId) return;
    const videoUrl = `https://www.youtube.com/watch?v=${currentVideoId}`;
    const promptText = `Make structured study notes from this YouTube video: ${videoUrl}. Include summary, key concepts, formulas/code, and 5 revision questions.`;

    await Clipboard.setStringAsync(promptText);
    showToast('Prompt copied, paste it in Gemini');

    try {
      const canOpenApp = await Linking.canOpenURL('gemini://');
      if (canOpenApp) {
        await Linking.openURL('gemini://');
        return;
      }
    } catch {
      // Fallback to Gemini web URL (Android App Links will also open Gemini app if installed)
    }

    try {
      await Linking.openURL('https://gemini.google.com/app');
    } catch {
      showToast('Prompt copied. Open Gemini manually to paste.');
    }
  };

  const handleSaveNote = useCallback(
    async (videoId: string, content: string, noteId?: string) => {
      if (!user) {
        throw new Error('Not authenticated');
      }
      const res = await upsertNote(user.id, {
        id: noteId,
        video_id: videoId,
        content,
      });
      setNotesMap((prev) => ({ ...prev, [videoId]: res.note }));
      refreshQueueCount();
      return res;
    },
    [user, refreshQueueCount]
  );

  const currentVideo = useMemo(
    () => videos.find((v) => v.video_id === currentVideoId) ?? null,
    [videos, currentVideoId]
  );

  const watchedCount = useMemo(
    () => videos.filter((v) => progressMap[v.video_id]?.watched).length,
    [videos, progressMap]
  );

  if (loading) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.accent} />
      </SafeAreaView>
    );
  }

  if (!course) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.bg }]}>
        <Text style={[styles.errorTitle, { color: colors.text }]}>
          Course not found
        </Text>
        <Pressable
          onPress={() => router.back()}
          style={[styles.backAction, { backgroundColor: colors.accent }]}
        >
          <Text style={{ color: colors.accentText, fontWeight: '700' }}>
            Go Back
          </Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safe, { backgroundColor: colors.bg }]}
    >
      <View
        style={[
          styles.topBar,
          {
            backgroundColor: colors.surface,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <Pressable
          onPress={() => {
            savePositionForVideo(currentVideoIdRef.current);
            router.back();
          }}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Back to courses"
        >
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <View style={styles.topBarText}>
          <Text
            style={[styles.courseTitle, { color: colors.text }]}
            numberOfLines={1}
          >
            {course.title}
          </Text>
          <Text style={[styles.courseSub, { color: colors.textMuted }]}>
            {watchedCount} / {videos.length} watched
          </Text>
        </View>
      </View>

      <View style={[styles.playerBox, { height: playerHeight }]}>
        {videos.length === 0 ? (
          <PlaylistExtractorWebView
            playlistId={course.playlist_id}
            height={playerHeight}
            onPlaylistLoaded={handlePlaylistIdsExtracted}
            onError={(msg) => showToast(msg)}
          />
        ) : (
          <YoutubePlayer
            ref={playerRef}
            height={playerHeight}
            play={playing}
            videoId={currentVideoId ?? videos[0].video_id}
            onReady={handlePlayerReady}
            onChangeState={handlePlayerStateChange}
            initialPlayerParams={{
              rel: false,
            }}
          />
        )}
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {importingPlaylist && (
            <View
              style={[
                styles.importBanner,
                {
                  backgroundColor: colors.accentSoft,
                  borderColor: colors.accent,
                },
              ]}
            >
              <ActivityIndicator size="small" color={colors.accent} />
              <Text style={[styles.importText, { color: colors.accent }]}>
                Syncing playlist videos from YouTube player...
              </Text>
            </View>
          )}

          {currentVideo && (
            <View style={styles.controlsSection}>
              <Text
                style={[styles.activeVideoTitle, { color: colors.text }]}
                numberOfLines={2}
              >
                {currentVideo.title}
              </Text>

              <View style={styles.quickActionRow}>
                <Pressable
                  onPress={handleOpenGemini}
                  style={({ pressed }) => [
                    styles.geminiBtn,
                    {
                      backgroundColor: colors.accent,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Copy Gemini study prompt and open Gemini"
                >
                  <Ionicons
                    name="sparkles"
                    size={17}
                    color={colors.accentText}
                  />
                  <Text
                    style={[styles.geminiText, { color: colors.accentText }]}
                  >
                    Open Gemini
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => handleToggleWatched(currentVideo)}
                  style={({ pressed }) => [
                    styles.watchedToggleBtn,
                    {
                      backgroundColor: progressMap[currentVideo.video_id]
                        ?.watched
                        ? colors.successSoft
                        : colors.surface,
                      borderColor: progressMap[currentVideo.video_id]?.watched
                        ? colors.success
                        : colors.border,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Ionicons
                    name={
                      progressMap[currentVideo.video_id]?.watched
                        ? 'checkmark-circle'
                        : 'ellipse-outline'
                    }
                    size={18}
                    color={
                      progressMap[currentVideo.video_id]?.watched
                        ? colors.success
                        : colors.textMuted
                    }
                  />
                  <Text
                    style={[
                      styles.watchedToggleText,
                      {
                        color: progressMap[currentVideo.video_id]?.watched
                          ? colors.success
                          : colors.text,
                      },
                    ]}
                  >
                    {progressMap[currentVideo.video_id]?.watched
                      ? 'Watched'
                      : 'Mark Watched'}
                  </Text>
                </Pressable>
              </View>
            </View>
          )}

          {currentVideo && (
            <NotesEditor
              course={course}
              video={currentVideo}
              videos={videos}
              notesByVideo={notesMap}
              onSaveNote={handleSaveNote}
            />
          )}

          <View style={styles.playlistSection}>
            <View style={styles.playlistHeader}>
              <Text style={[styles.sectionHeading, { color: colors.text }]}>
                Playlist Videos ({videos.length})
              </Text>
              <ProgressBar
                ratio={videos.length > 0 ? watchedCount / videos.length : 0}
                height={5}
              />
            </View>

            {videos.map((video, idx) => {
              const prog = progressMap[video.video_id];
              const isSelected = video.video_id === currentVideoId;
              const isWatched = Boolean(prog?.watched);
              const resumeSec = prog?.last_position_seconds ?? 0;

              return (
                <View
                  key={video.id || video.video_id}
                  style={[
                    styles.videoRow,
                    {
                      backgroundColor: isSelected
                        ? colors.accentSoft
                        : colors.surface,
                      borderColor: isSelected ? colors.accent : colors.border,
                    },
                  ]}
                >
                  <Pressable
                    onPress={() => handleToggleWatched(video)}
                    style={styles.videoCheckboxHit}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: isWatched }}
                    accessibilityLabel={`Toggle watched for ${video.title}`}
                  >
                    <View
                      style={[
                        styles.checkbox,
                        {
                          borderColor: isWatched
                            ? colors.success
                            : colors.border,
                          backgroundColor: isWatched
                            ? colors.success
                            : 'transparent',
                        },
                      ]}
                    >
                      {isWatched && (
                        <Ionicons name="checkmark" size={15} color="#FFFFFF" />
                      )}
                    </View>
                  </Pressable>

                  <Pressable
                    onPress={() => handleSelectVideo(video)}
                    style={styles.videoBody}
                    accessibilityRole="button"
                    accessibilityLabel={`Play ${video.title}`}
                  >
                    <Text
                      style={[
                        styles.videoTitle,
                        {
                          color: isSelected ? colors.accent : colors.text,
                        },
                      ]}
                      numberOfLines={2}
                    >
                      {idx + 1}. {video.title}
                    </Text>
                    {resumeSec > 0 && !isWatched && (
                      <Text
                        style={[styles.resumeText, { color: colors.textMuted }]}
                      >
                        Resume at {formatSeconds(resumeSec)}
                      </Text>
                    )}
                  </Pressable>

                  <Pressable
                    onPress={() => handleSelectVideo(video)}
                    style={styles.playHit}
                  >
                    <Ionicons
                      name={isSelected && playing ? 'pause-circle' : 'play-circle'}
                      size={26}
                      color={isSelected ? colors.accent : colors.textMuted}
                    />
                  </Pressable>
                </View>
              );
            })}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  backAction: {
    minHeight: 48,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 16,
    borderBottomWidth: 1,
    minHeight: 54,
  },
  backBtn: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarText: {
    flex: 1,
    gap: 2,
  },
  courseTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  courseSub: {
    fontSize: 12,
    fontWeight: '600',
  },
  playerBox: {
    width: '100%',
    backgroundColor: '#000000',
  },
  scrollContent: {
    padding: 14,
    gap: 14,
    paddingBottom: 32,
  },
  importBanner: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  importText: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  controlsSection: {
    gap: 10,
  },
  activeVideoTitle: {
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 22,
  },
  quickActionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  geminiBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  geminiText: {
    fontSize: 14,
    fontWeight: '700',
  },
  watchedToggleBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  watchedToggleText: {
    fontSize: 14,
    fontWeight: '700',
  },
  playlistSection: {
    gap: 8,
    marginTop: 4,
  },
  playlistHeader: {
    gap: 8,
    marginBottom: 4,
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '700',
  },
  videoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    minHeight: 56,
    paddingRight: 4,
  },
  videoCheckboxHit: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoBody: {
    flex: 1,
    paddingVertical: 10,
    gap: 2,
  },
  videoTitle: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 19,
  },
  resumeText: {
    fontSize: 12,
  },
  playHit: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
