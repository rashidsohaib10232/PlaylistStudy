import React, { useMemo, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EditTimelineModal } from '../../components/EditTimelineModal';
import { ProgressBar } from '../../components/ProgressBar';
import {
  getTimelineStatus,
  TimelineItemCard,
} from '../../components/TimelineItemCard';
import { useToast } from '../../components/Toast';
import { updateTimelineItem } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useSync } from '../../lib/sync';
import { useTheme } from '../../lib/theme';
import { TimelineItem } from '../../lib/types';

function getTodayDateString(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatSemesterDivider(semester: string | number): string {
  const s = String(semester ?? '').trim();
  const lower = s.toLowerCase();
  if (lower === '3' || lower === 'third' || lower.includes('third')) {
    return 'THIRD SEMESTER';
  }
  if (/^\d+$/.test(s)) {
    return `SEMESTER ${s}`;
  }
  return s ? s.toUpperCase() : 'NEXT SEMESTER';
}

function daysBetween(fromDateStr: string, toDateStr: string): number {
  const fromMs = new Date(`${fromDateStr}T00:00:00`).getTime();
  const toMs = new Date(`${toDateStr}T00:00:00`).getTime();
  if (Number.isNaN(fromMs) || Number.isNaN(toMs)) return 0;
  return Math.max(0, Math.ceil((toMs - fromMs) / (1000 * 60 * 60 * 24)));
}

export default function TimelineScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const { showToast } = useToast();
  const {
    timelineItems,
    courseStatsMap,
    isSyncing,
    refreshAll,
    refreshQueueCount,
    setLocalTimelineItems,
  } = useSync();

  const [editingItem, setEditingItem] = useState<TimelineItem | null>(null);
  const todayStr = getTodayDateString();

  const orderedItems = useMemo(
    () => [...timelineItems].sort((a, b) => a.sort_order - b.sort_order),
    [timelineItems]
  );

  const summary = useMemo(() => {
    let totalHours = 0;
    let completedHours = 0;
    let overdueCount = 0;
    let lastEndDate = '';

    for (const item of orderedItems) {
      const hrs = Number(item.hours) || 0;
      totalHours += hrs;
      if (item.completed) {
        completedHours += hrs;
      } else if (getTimelineStatus(item, todayStr) === 'Overdue') {
        overdueCount += 1;
      }
      if (item.end_date && (!lastEndDate || item.end_date > lastEndDate)) {
        lastEndDate = item.end_date;
      }
    }

    const ratio = totalHours > 0 ? completedHours / totalHours : 0;
    const percent = Math.round(ratio * 100);
    const daysRemaining = lastEndDate ? daysBetween(todayStr, lastEndDate) : 0;

    return {
      totalHours,
      completedHours,
      ratio,
      percent,
      daysRemaining,
      overdueCount,
    };
  }, [orderedItems, todayStr]);

  const handleToggleComplete = async (item: TimelineItem) => {
    if (!user) return;
    const nextCompleted = !item.completed;
    const patch = {
      completed: nextCompleted,
      completed_at: nextCompleted ? new Date().toISOString() : null,
    };

    setLocalTimelineItems(
      orderedItems.map((it) => (it.id === item.id ? { ...it, ...patch } : it))
    );

    const res = await updateTimelineItem(user.id, item.id, patch);
    await refreshQueueCount();
    if (res.queued) {
      showToast('Saved offline — will sync when online');
    }
  };

  const handleSaveEdit = async (
    itemId: string,
    patch: { hours: number; start_date: string; end_date: string }
  ) => {
    if (!user) return;
    setLocalTimelineItems(
      orderedItems.map((it) => (it.id === itemId ? { ...it, ...patch } : it))
    );
    const res = await updateTimelineItem(user.id, itemId, patch);
    await refreshQueueCount();
    showToast(res.queued ? 'Updated offline' : 'Timeline item updated');
  };

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safe, { backgroundColor: colors.bg }]}
    >
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>Timeline</Text>
      </View>

      <FlatList
        data={orderedItems}
        keyExtractor={(item) => item.id}
        contentContainerStyle={
          orderedItems.length === 0 ? styles.emptyContainer : styles.listContent
        }
        refreshControl={
          <RefreshControl
            refreshing={isSyncing}
            onRefresh={refreshAll}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
        ListHeaderComponent={
          orderedItems.length > 0 ? (
            <View
              style={[
                styles.summaryCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={styles.summaryTop}>
                <View>
                  <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>
                    Study Progress
                  </Text>
                  <Text style={[styles.summaryBig, { color: colors.text }]}>
                    {summary.completedHours} / {summary.totalHours} hrs
                  </Text>
                </View>
                <Text style={[styles.summaryPct, { color: colors.accent }]}>
                  {summary.percent}%
                </Text>
              </View>

              <ProgressBar ratio={summary.ratio} height={8} />

              <View style={styles.summaryStats}>
                <View style={styles.statPill}>
                  <Text style={[styles.statValue, { color: colors.text }]}>
                    {summary.daysRemaining}d
                  </Text>
                  <Text style={[styles.statLabel, { color: colors.textMuted }]}>
                    days left
                  </Text>
                </View>

                <View style={styles.statPill}>
                  <Text
                    style={[
                      styles.statValue,
                      {
                        color:
                          summary.overdueCount > 0
                            ? colors.danger
                            : colors.text,
                      },
                    ]}
                  >
                    {summary.overdueCount}
                  </Text>
                  <Text
                    style={[
                      styles.statLabel,
                      {
                        color:
                          summary.overdueCount > 0
                            ? colors.danger
                            : colors.textMuted,
                      },
                    ]}
                  >
                    overdue
                  </Text>
                </View>
              </View>
            </View>
          ) : undefined
        }
        renderItem={({ item, index }) => {
          const prev = index > 0 ? orderedItems[index - 1] : null;
          const semesterChanged =
            prev !== null &&
            String(prev.semester ?? '') !== String(item.semester ?? '');

          const linkedCourse = item.course_id
            ? courseStatsMap[item.course_id]
            : undefined;

          return (
            <View style={styles.itemGroup}>
              {semesterChanged && (
                <View style={styles.dividerWrap}>
                  <View
                    style={[
                      styles.dividerLine,
                      { backgroundColor: colors.border },
                    ]}
                  />
                  <Text
                    style={[
                      styles.dividerLabel,
                      {
                        color: colors.accent,
                        backgroundColor: colors.bg,
                      },
                    ]}
                  >
                    {formatSemesterDivider(item.semester)}
                  </Text>
                  <View
                    style={[
                      styles.dividerLine,
                      { backgroundColor: colors.border },
                    ]}
                  />
                </View>
              )}

              <TimelineItemCard
                index={index}
                item={item}
                todayStr={todayStr}
                linkedCourse={linkedCourse}
                onToggleComplete={() => handleToggleComplete(item)}
                onPressEdit={() => setEditingItem(item)}
              />
            </View>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              No timeline items yet
            </Text>
            <Text style={[styles.emptySub, { color: colors.textMuted }]}>
              Timeline items added on the PlaylistStudy web app will sync here
              automatically.
            </Text>
          </View>
        }
      />

      <EditTimelineModal
        visible={editingItem !== null}
        item={editingItem}
        onClose={() => setEditingItem(null)}
        onSave={handleSaveEdit}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 28,
    gap: 10,
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
  },
  summaryCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 12,
    marginBottom: 8,
  },
  summaryTop: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  summaryBig: {
    fontSize: 22,
    fontWeight: '800',
    marginTop: 2,
  },
  summaryPct: {
    fontSize: 22,
    fontWeight: '800',
  },
  summaryStats: {
    flexDirection: 'row',
    gap: 16,
    paddingTop: 2,
  },
  statPill: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  statValue: {
    fontSize: 16,
    fontWeight: '800',
  },
  statLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  itemGroup: {
    gap: 10,
  },
  dividerWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 8,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  dividerLabel: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.1,
    paddingHorizontal: 6,
  },
  emptyBox: {
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  emptySub: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 290,
  },
});
