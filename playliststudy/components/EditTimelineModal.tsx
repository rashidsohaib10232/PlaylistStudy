import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useTheme } from '../lib/theme';
import { TimelineItem } from '../lib/types';

interface EditTimelineModalProps {
  visible: boolean;
  item: TimelineItem | null;
  onClose: () => void;
  onSave: (
    itemId: string,
    patch: { hours: number; start_date: string; end_date: string }
  ) => Promise<void>;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function EditTimelineModal({
  visible,
  item,
  onClose,
  onSave,
}: EditTimelineModalProps) {
  const { colors } = useTheme();
  const [hours, setHours] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible && item) {
      setHours(String(item.hours));
      setStartDate(item.start_date);
      setEndDate(item.end_date);
      setError(null);
    }
  }, [visible, item]);

  const handleSave = async () => {
    if (!item) return;
    const parsedHours = Number(hours);
    if (!Number.isFinite(parsedHours) || parsedHours < 0) {
      setError('Enter valid hours (0 or more).');
      return;
    }
    if (!DATE_RE.test(startDate.trim()) || !DATE_RE.test(endDate.trim())) {
      setError('Dates must be in YYYY-MM-DD format.');
      return;
    }
    if (endDate.trim() < startDate.trim()) {
      setError('End date cannot be earlier than start date.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(item.id, {
        hours: parsedHours,
        start_date: startDate.trim(),
        end_date: endDate.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save changes.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <Text style={[styles.heading, { color: colors.text }]} numberOfLines={2}>
            {item?.title ?? 'Edit Timeline Item'}
          </Text>

          <Text style={[styles.label, { color: colors.textMuted }]}>Hours</Text>
          <TextInput
            value={hours}
            onChangeText={setHours}
            keyboardType="numeric"
            placeholder="e.g. 12"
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

          <Text style={[styles.label, { color: colors.textMuted }]}>
            Start Date (YYYY-MM-DD)
          </Text>
          <TextInput
            value={startDate}
            onChangeText={setStartDate}
            placeholder="2026-01-15"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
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
            End Date (YYYY-MM-DD)
          </Text>
          <TextInput
            value={endDate}
            onChangeText={setEndDate}
            placeholder="2026-01-25"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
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
              onPress={onClose}
              style={[
                styles.button,
                { backgroundColor: colors.surfaceElevated },
              ]}
            >
              <Text style={[styles.buttonText, { color: colors.text }]}>
                Cancel
              </Text>
            </Pressable>
            <Pressable
              onPress={handleSave}
              disabled={saving}
              style={[styles.button, { backgroundColor: colors.accent }]}
            >
              {saving ? (
                <ActivityIndicator color={colors.accentText} size="small" />
              ) : (
                <Text style={[styles.buttonText, { color: colors.accentText }]}>
                  Save
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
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
    gap: 10,
  },
  heading: {
    fontSize: 18,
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
