import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AddCourseModal } from '../../components/AddCourseModal';
import { CourseCard } from '../../components/CourseCard';
import { RenameCourseModal } from '../../components/RenameCourseModal';
import { useToast } from '../../components/Toast';
import { createCourse, deleteCourse, renameCourse } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useSync } from '../../lib/sync';
import { useTheme } from '../../lib/theme';
import { Course } from '../../lib/types';

export default function CoursesScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();
  const {
    courses,
    courseStatsMap,
    isOnline,
    isSyncing,
    pendingCount,
    refreshAll,
  } = useSync();

  const [addVisible, setAddVisible] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [actionsVisible, setActionsVisible] = useState(false);
  const [renameVisible, setRenameVisible] = useState(false);

  const handleAddCourse = async (params: {
    title: string;
    playlistUrl: string;
    playlistId: string;
  }) => {
    if (!user) return;
    const created = await createCourse(user.id, params);
    await refreshAll();
    showToast('Course added');
    router.push(`/course/${created.id}`);
  };

  const handleLongPressCourse = (course: Course) => {
    setSelectedCourse(course);
    setActionsVisible(true);
  };

  const handleRename = async (newTitle: string) => {
    if (!user || !selectedCourse) return;
    await renameCourse(user.id, selectedCourse.id, newTitle);
    await refreshAll();
    showToast('Course renamed');
  };

  const handleDeleteConfirm = () => {
    if (!user || !selectedCourse) return;
    const target = selectedCourse;
    setActionsVisible(false);

    Alert.alert(
      'Delete Course',
      `Delete "${target.title}"? This removes the course from your synced account.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteCourse(user.id, target.id);
              await refreshAll();
              showToast('Course deleted');
            } catch (err) {
              showToast(
                err instanceof Error ? err.message : 'Failed to delete course'
              );
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safe, { backgroundColor: colors.bg }]}
    >
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={[styles.title, { color: colors.text }]}>Courses</Text>
          {(!isOnline || pendingCount > 0) && (
            <View
              style={[
                styles.statusBadge,
                {
                  backgroundColor: !isOnline
                    ? colors.warningSoft
                    : colors.accentSoft,
                },
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeText,
                  { color: !isOnline ? colors.warning : colors.accent },
                ]}
              >
                {!isOnline
                  ? 'Offline cache'
                  : `${pendingCount} pending sync`}
              </Text>
            </View>
          )}
        </View>

        <Pressable
          onPress={() => setAddVisible(true)}
          style={({ pressed }) => [
            styles.addBtn,
            {
              backgroundColor: colors.accent,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Add YouTube playlist course"
        >
          <Ionicons name="add" size={20} color={colors.accentText} />
          <Text style={[styles.addBtnText, { color: colors.accentText }]}>
            Add
          </Text>
        </Pressable>
      </View>

      <FlatList
        data={courses}
        keyExtractor={(item) => item.id}
        contentContainerStyle={
          courses.length === 0 ? styles.emptyContainer : styles.listContent
        }
        refreshControl={
          <RefreshControl
            refreshing={isSyncing}
            onRefresh={refreshAll}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
        renderItem={({ item }) => {
          const stats = courseStatsMap[item.id] ?? {
            course: item,
            totalVideos: 0,
            watchedVideos: 0,
            ratio: 0,
          };
          return (
            <CourseCard
              item={stats}
              onPress={() => router.push(`/course/${item.id}`)}
              onLongPress={() => handleLongPressCourse(item)}
            />
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons
              name="play-circle-outline"
              size={48}
              color={colors.textMuted}
            />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              No courses yet
            </Text>
            <Text style={[styles.emptySub, { color: colors.textMuted }]}>
              Tap Add and paste a YouTube playlist URL to start studying.
            </Text>
            <Pressable
              onPress={() => setAddVisible(true)}
              style={[styles.emptyBtn, { backgroundColor: colors.accent }]}
            >
              <Text style={[styles.emptyBtnText, { color: colors.accentText }]}>
                Add Playlist Course
              </Text>
            </Pressable>
          </View>
        }
      />

      <AddCourseModal
        visible={addVisible}
        onClose={() => setAddVisible(false)}
        onSubmit={handleAddCourse}
      />

      <Modal
        visible={actionsVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setActionsVisible(false)}
      >
        <View style={styles.actionBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setActionsVisible(false)}
          />
          <View
            style={[
              styles.actionSheet,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            <Text
              style={[styles.actionHeading, { color: colors.text }]}
              numberOfLines={1}
            >
              {selectedCourse?.title}
            </Text>

            <Pressable
              onPress={() => {
                setActionsVisible(false);
                setRenameVisible(true);
              }}
              style={[
                styles.actionItem,
                { backgroundColor: colors.surfaceElevated },
              ]}
            >
              <Ionicons name="pencil-outline" size={18} color={colors.text} />
              <Text style={[styles.actionItemText, { color: colors.text }]}>
                Rename Course
              </Text>
            </Pressable>

            <Pressable
              onPress={handleDeleteConfirm}
              style={[
                styles.actionItem,
                { backgroundColor: colors.dangerSoft },
              ]}
            >
              <Ionicons name="trash-outline" size={18} color={colors.danger} />
              <Text style={[styles.actionItemText, { color: colors.danger }]}>
                Delete Course
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setActionsVisible(false)}
              style={styles.cancelRow}
            >
              <Text style={[styles.cancelText, { color: colors.textMuted }]}>
                Cancel
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <RenameCourseModal
        visible={renameVisible}
        initialTitle={selectedCourse?.title ?? ''}
        onClose={() => setRenameVisible(false)}
        onSubmit={handleRename}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  addBtn: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  addBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
    gap: 12,
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
  },
  emptyBox: {
    alignItems: 'center',
    gap: 12,
  },
  emptyTitle: {
    fontSize: 19,
    fontWeight: '700',
  },
  emptySub: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 280,
  },
  emptyBtn: {
    minHeight: 48,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  emptyBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  actionBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
    padding: 16,
  },
  actionSheet: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  actionHeading: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  actionItem: {
    minHeight: 50,
    borderRadius: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  actionItemText: {
    fontSize: 15,
    fontWeight: '700',
  },
  cancelRow: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: 15,
    fontWeight: '600',
  },
});
