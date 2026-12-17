import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import React, { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useTheme } from '../lib/theme';
import { Course, Note, Video } from '../lib/types';
import { useToast } from './Toast';

interface NotesEditorProps {
  course: Course;
  video: Video;
  videos: Video[];
  notesByVideo: Record<string, Note>;
  onSaveNote: (videoId: string, content: string, noteId?: string) => Promise<{
    note: Note;
    queued: boolean;
  }>;
}

type SaveStatus = 'idle' | 'saving' | 'saved' | 'queued';

export function NotesEditor({
  course,
  video,
  videos,
  notesByVideo,
  onSaveNote,
}: NotesEditorProps) {
  const { colors } = useTheme();
  const { showToast } = useToast();

  const existingNote = notesByVideo[video.video_id];
  const [draft, setDraft] = useState(existingNote?.content ?? '');
  const [status, setStatus] = useState<SaveStatus>('idle');

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestVideoIdRef = useRef(video.video_id);
  const latestDraftRef = useRef(draft);
  const latestNoteIdRef = useRef(existingNote?.id);
  const dirtyRef = useRef(false);

  // Sync draft when switching videos or receiving remote note update when clean
  useEffect(() => {
    const incoming = notesByVideo[video.video_id];
    if (latestVideoIdRef.current !== video.video_id) {
      // Flush previous video's dirty draft before switching
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
      if (dirtyRef.current) {
        const prevVid = latestVideoIdRef.current;
        const prevDraft = latestDraftRef.current;
        const prevNoteId = latestNoteIdRef.current;
        dirtyRef.current = false;
        onSaveNote(prevVid, prevDraft, prevNoteId).catch(() => {});
      }
      latestVideoIdRef.current = video.video_id;
      latestNoteIdRef.current = incoming?.id;
      const nextText = incoming?.content ?? '';
      latestDraftRef.current = nextText;
      setDraft(nextText);
      setStatus(nextText.length > 0 ? 'saved' : 'idle');
    } else if (!dirtyRef.current && incoming) {
      latestNoteIdRef.current = incoming.id;
      if (incoming.content !== latestDraftRef.current) {
        latestDraftRef.current = incoming.content;
        setDraft(incoming.content);
        setStatus('saved');
      }
    }
  }, [video.video_id, notesByVideo, onSaveNote]);

  // Flush on unmount
  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
      if (dirtyRef.current) {
        dirtyRef.current = false;
        onSaveNote(
          latestVideoIdRef.current,
          latestDraftRef.current,
          latestNoteIdRef.current
        ).catch(() => {});
      }
    };
  }, [onSaveNote]);

  const handleChangeText = (text: string) => {
    setDraft(text);
    latestDraftRef.current = text;
    dirtyRef.current = true;
    setStatus('saving');

    if (debounceRef.current) clearTimeout(debounceRef.current);
    const targetVideoId = video.video_id;
    const targetNoteId = existingNote?.id;

    debounceRef.current = setTimeout(async () => {
      try {
        dirtyRef.current = false;
        const res = await onSaveNote(targetVideoId, text, targetNoteId);
        latestNoteIdRef.current = res.note.id;
        if (latestVideoIdRef.current === targetVideoId) {
          setStatus(res.queued ? 'queued' : 'saved');
        }
      } catch {
        if (latestVideoIdRef.current === targetVideoId) {
          setStatus('queued');
        }
      }
    }, 800);
  };

  const handleCopy = async () => {
    if (!draft.trim()) {
      showToast('No notes to copy yet');
      return;
    }
    await Clipboard.setStringAsync(draft);
    showToast('Notes copied to clipboard');
  };

  const handleShare = async () => {
    if (!draft.trim()) {
      showToast('Write some notes before sharing');
      return;
    }
    await Share.share({
      title: `${video.title} - Notes`,
      message: `# ${video.title}\n\n${draft}`,
    });
  };

  const handleExportCourseMarkdown = async () => {
    const sections = videos.map((v, idx) => {
      const content =
        v.video_id === video.video_id
          ? draft
          : notesByVideo[v.video_id]?.content ?? '';
      return `## ${idx + 1}. ${v.title}\nhttps://www.youtube.com/watch?v=${v.video_id}\n\n${
        content.trim() ? content.trim() : '_No notes yet._'
      }`;
    });

    const markdown = `# ${course.title}\n\nPlaylist: ${course.playlist_url}\n\n---\n\n${sections.join(
      '\n\n---\n\n'
    )}\n`;

    const safeName = course.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'course';
    const fileUri = `${FileSystem.cacheDirectory}${safeName}-notes.md`;

    await FileSystem.writeAsStringAsync(fileUri, markdown, {
      encoding: FileSystem.EncodingType.UTF8,
    });

    const canShare = await Sharing.isAvailableAsync();
    if (!canShare) {
      await Clipboard.setStringAsync(markdown);
      showToast('Sharing unavailable — full Markdown copied');
      return;
    }

    await Sharing.shareAsync(fileUri, {
      mimeType: 'text/markdown',
      dialogTitle: `Export ${course.title} Notes (.md)`,
      UTI: 'net.daringfireball.markdown',
    });
  };

  const statusLabel =
    status === 'saving'
      ? 'Saving...'
      : status === 'saved'
      ? 'Saved'
      : status === 'queued'
      ? 'Saved offline'
      : '';

  const statusColor =
    status === 'queued'
      ? colors.warning
      : status === 'saved'
      ? colors.success
      : colors.textMuted;

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
      ]}
    >
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Ionicons
            name="document-text-outline"
            size={18}
            color={colors.accent}
          />
          <Text style={[styles.heading, { color: colors.text }]}>
            Study Notes (Markdown)
          </Text>
        </View>
        {statusLabel !== '' && (
          <View style={styles.statusWrap}>
            {status === 'saved' && (
              <Ionicons
                name="checkmark-circle"
                size={14}
                color={colors.success}
              />
            )}
            <Text style={[styles.statusText, { color: statusColor }]}>
              {statusLabel}
            </Text>
          </View>
        )}
      </View>

      <TextInput
        value={draft}
        onChangeText={handleChangeText}
        multiline
        textAlignVertical="top"
        placeholder="Write or paste Markdown notes here..."
        placeholderTextColor={colors.textMuted}
        style={[
          styles.editor,
          {
            color: colors.text,
            backgroundColor: colors.bg,
            borderColor: colors.border,
          },
        ]}
      />

      <View style={styles.actionsRow}>
        <Pressable
          onPress={handleCopy}
          style={({ pressed }) => [
            styles.actionBtn,
            {
              backgroundColor: colors.surfaceElevated,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <Ionicons name="copy-outline" size={16} color={colors.text} />
          <Text style={[styles.actionText, { color: colors.text }]}>Copy</Text>
        </Pressable>

        <Pressable
          onPress={handleShare}
          style={({ pressed }) => [
            styles.actionBtn,
            {
              backgroundColor: colors.surfaceElevated,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <Ionicons name="share-social-outline" size={16} color={colors.text} />
          <Text style={[styles.actionText, { color: colors.text }]}>Share</Text>
        </Pressable>

        <Pressable
          onPress={handleExportCourseMarkdown}
          style={({ pressed }) => [
            styles.actionBtn,
            styles.exportBtn,
            {
              backgroundColor: colors.accentSoft,
              borderColor: colors.accent,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <Ionicons name="download-outline" size={16} color={colors.accent} />
          <Text style={[styles.actionText, { color: colors.accent }]}>
            Export .md
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heading: {
    fontSize: 15,
    fontWeight: '700',
  },
  statusWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  editor: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    minHeight: 160,
    maxHeight: 280,
    fontSize: 14,
    lineHeight: 20,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  actionBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  exportBtn: {
    borderWidth: 1,
  },
  actionText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
