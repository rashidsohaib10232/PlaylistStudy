import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { extractPlaylistId } from '../lib/api';
import { useTheme } from '../lib/theme';

interface AddCourseModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (params: {
    title: string;
    playlistUrl: string;
    playlistId: string;
  }) => Promise<void>;
}

export function AddCourseModal({
  visible,
  onClose,
  onSubmit,
}: AddCourseModalProps) {
  const { colors } = useTheme();
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleClose = () => {
    if (submitting) return;
    setError(null);
    onClose();
  };

  const handleCreate = async () => {
    const playlistId = extractPlaylistId(url);
    if (!playlistId) {
      setError('Paste a valid YouTube playlist URL (with list=...) or playlist ID.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const finalTitle =
        title.trim() || `Playlist ${playlistId.slice(0, 8)}`;
      await onSubmit({
        title: finalTitle,
        playlistUrl: url.trim().startsWith('http')
          ? url.trim()
          : `https://www.youtube.com/playlist?list=${playlistId}`,
        playlistId,
      });
      setUrl('');
      setTitle('');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to add course.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <Text style={[styles.heading, { color: colors.text }]}>
            Add Course
          </Text>
          <Text style={[styles.label, { color: colors.textMuted }]}>
            YouTube Playlist Link
          </Text>
          <TextInput
            value={url}
            onChangeText={(t) => {
              setUrl(t);
              if (error) setError(null);
            }}
            placeholder="https://www.youtube.com/playlist?list=..."
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            style={[
              styles.input,
              {
                color: colors.text,
                backgroundColor: colors.bg,
                borderColor: colors.border,
              },
            ]}
          />

          <Text style={[styles.label, { color: colors.textMuted }]}>
            Course Title (optional)
          </Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="e.g. Linear Algebra"
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              {
                color: colors.text,
                backgroundColor: colors.bg,
                borderColor: colors.border,
              },
            ]}
          />

          {error && (
            <Text style={[styles.error, { color: colors.danger }]}>
              {error}
            </Text>
          )}

          <View style={styles.actions}>
            <Pressable
              onPress={handleClose}
              style={[
                styles.button,
                {
                  backgroundColor: colors.surfaceElevated,
                },
              ]}
            >
              <Text style={[styles.buttonText, { color: colors.text }]}>
                Cancel
              </Text>
            </Pressable>
            <Pressable
              onPress={handleCreate}
              disabled={submitting}
              style={[
                styles.button,
                {
                  backgroundColor: colors.accent,
                  opacity: submitting ? 0.7 : 1,
                },
              ]}
            >
              {submitting ? (
                <ActivityIndicator color={colors.accentText} size="small" />
              ) : (
                <Text style={[styles.buttonText, { color: colors.accentText }]}>
                  Add Course
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    padding: 20,
  },
  sheet: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    gap: 12,
  },
  heading: {
    fontSize: 19,
    fontWeight: '700',
    marginBottom: 4,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    minHeight: 48,
  },
  error: {
    fontSize: 13,
    fontWeight: '500',
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  button: {
    flex: 1,
    minHeight: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
