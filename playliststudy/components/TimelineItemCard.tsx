import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../lib/theme';
import { CourseWithStats, TimelineItem } from '../lib/types';
import { ProgressBar } from './ProgressBar';

export type TimelineStatus = 'Done' | 'Overdue' | 'Active' | 'Upcoming';

export function getTimelineStatus(
  item: TimelineItem,
  todayStr: string
): TimelineStatus {
  if (item.completed) return 'Done';
  if (item.end_date && item.end_date < todayStr) return 'Overdue';
  if (
    item.start_date &&
    item.end_date &&
    item.start_date <= todayStr &&
    todayStr <= item.end_date
  ) {
    return 'Active';
  }
  return 'Upcoming';
}

interface TimelineItemCardProps {
  index: number;
  item: TimelineItem;
  todayStr: string;
  linkedCourse?: CourseWithStats;
  onToggleComplete: () => void;
  onPressEdit: () => void;
}

export function TimelineItemCard({
  index,
  item,
  todayStr,
  linkedCourse,
  onToggleComplete,
  onPressEdit,
}: TimelineItemCardProps) {
  const { colors } = useTheme();
  const status = getTimelineStatus(item, todayStr);
  const isActiveToday = status === 'Active';

  const chipStyle = (() => {
    switch (status) {
      case 'Done':
        return { bg: colors.successSoft, fg: colors.success };
      case 'Overdue':
        return { bg: colors.dangerSoft, fg: colors.danger };
      case 'Active':
        return { bg: colors.accentSoft, fg: colors.accent };
      case 'Upcoming':
      default:
        return { bg: colors.surfaceElevated, fg: colors.textMuted };
    }
  })();

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: isActiveToday ? colors.accentSoft : colors.surface,
          borderColor: isActiveToday ? colors.accent : colors.border,
          borderWidth: isActiveToday ? 1.5 : 1,
        },
      ]}
    >
      <View style={styles.topRow}>
        <Pressable
          onPress={onToggleComplete}
          hitSlop={4}
          style={styles.checkboxHit}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: item.completed }}
          accessibilityLabel={`Mark ${item.title} completed`}
        >
          <View
            style={[
              styles.checkbox,
              {
                borderColor: item.completed ? colors.success : colors.border,
                backgroundColor: item.completed
                  ? colors.success
                  : 'transparent',
              },
            ]}
          >
            {item.completed && (
              <Ionicons name="checkmark" size={16} color="#FFFFFF" />
            )}
          </View>
        </Pressable>

        <Pressable
          onPress={onPressEdit}
          style={styles.body}
          accessibilityRole="button"
          accessibilityLabel={`Edit ${item.title} dates and hours`}
        >
          <View style={styles.titleLine}>
            <Text style={[styles.num, { color: colors.textMuted }]}>
              #{index + 1}
            </Text>
            <Text
              style={[
                styles.title,
                {
                  color: colors.text,
                  textDecorationLine: item.completed ? 'line-through' : 'none',
                  opacity: item.completed ? 0.72 : 1,
                },
              ]}
              numberOfLines={2}
            >
              {item.title}
            </Text>
          </View>

          <View style={styles.metaRow}>
            <Text style={[styles.metaText, { color: colors.textMuted }]}>
              {item.hours}h · {item.start_date} → {item.end_date}
            </Text>
            <View style={[styles.chip, { backgroundColor: chipStyle.bg }]}>
              <Text style={[styles.chipText, { color: chipStyle.fg }]}>
                {status}
              </Text>
            </View>
          </View>
        </Pressable>

        <Pressable
          onPress={onPressEdit}
          style={styles.editHit}
          accessibilityRole="button"
          accessibilityLabel={`Edit ${item.title}`}
        >
          <Ionicons
            name="create-outline"
            size={18}
            color={colors.textMuted}
          />
        </Pressable>
      </View>

      {linkedCourse && (
        <View
          style={[
            styles.courseBox,
            {
              backgroundColor: colors.bg,
              borderColor: colors.border,
            },
          ]}
        >
          <View style={styles.courseHeader}>
            <Text
              style={[styles.courseTitle, { color: colors.text }]}
              numberOfLines={1}
            >
              {linkedCourse.course.title}
            </Text>
            <Text style={[styles.courseCount, { color: colors.textMuted }]}>
              {linkedCourse.watchedVideos}/{linkedCourse.totalVideos}
            </Text>
          </View>
          <ProgressBar ratio={linkedCourse.ratio} height={5} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    padding: 12,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  checkboxHit: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    gap: 6,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  num: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  title: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  metaText: {
    fontSize: 12,
    fontWeight: '500',
  },
  chip: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  chipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  editHit: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  courseBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    gap: 6,
    marginLeft: 8,
  },
  courseHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  courseTitle: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  courseCount: {
    fontSize: 12,
    fontWeight: '600',
  },
});
