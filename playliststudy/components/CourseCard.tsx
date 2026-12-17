import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../lib/theme';
import { CourseWithStats } from '../lib/types';
import { ProgressBar } from './ProgressBar';

interface CourseCardProps {
  item: CourseWithStats;
  onPress: () => void;
  onLongPress: () => void;
}

export function CourseCard({ item, onPress, onLongPress }: CourseCardProps) {
  const { colors } = useTheme();
  const { course, totalVideos, watchedVideos, ratio } = item;
  const percent = totalVideos > 0 ? Math.round(ratio * 100) : 0;

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      android_ripple={{ color: colors.accentSoft }}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          opacity: pressed ? 0.92 : 1,
        },
      ]}
      accessibilityRole="button"
      accessibilityLabel={`Open course ${course.title}`}
    >
      <View style={styles.headerRow}>
        <View style={styles.titleWrap}>
          <Text
            style={[styles.title, { color: colors.text }]}
            numberOfLines={2}
          >
            {course.title}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>
            {totalVideos > 0
              ? `${watchedVideos} / ${totalVideos} videos watched`
              : 'Tap to load playlist videos'}
          </Text>
        </View>
        <View style={styles.rightMeta}>
          <Text style={[styles.percent, { color: colors.accent }]}>
            {percent}%
          </Text>
          <Ionicons
            name="chevron-forward"
            size={20}
            color={colors.textMuted}
          />
        </View>
      </View>

      <ProgressBar ratio={ratio} height={7} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 12,
    minHeight: 88,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  titleWrap: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    lineHeight: 22,
  },
  subtitle: {
    fontSize: 13,
  },
  rightMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  percent: {
    fontSize: 14,
    fontWeight: '700',
  },
});
