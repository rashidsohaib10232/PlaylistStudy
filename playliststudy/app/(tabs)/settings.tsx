import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../lib/auth';
import { useSync } from '../../lib/sync';
import { useTheme } from '../../lib/theme';

export default function SettingsScreen() {
  const { colors, isDark, toggleTheme } = useTheme();
  const { user, signOut } = useAuth();
  const { isOnline, isSyncing, pendingCount, lastSyncedAt, refreshAll } =
    useSync();
  const { showToast } = useToast();

  const handleSignOut = () => {
    Alert.alert('Log Out', 'Sign out of PlaylistStudy on this device?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log Out',
        style: 'destructive',
        onPress: async () => {
          try {
            await signOut();
          } catch (err) {
            showToast(
              err instanceof Error ? err.message : 'Sign out failed'
            );
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safe, { backgroundColor: colors.bg }]}
    >
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={[styles.title, { color: colors.text }]}>Settings</Text>

        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
            Account
          </Text>
          <View style={styles.row}>
            <Ionicons
              name="person-circle-outline"
              size={22}
              color={colors.accent}
            />
            <Text
              style={[styles.emailText, { color: colors.text }]}
              numberOfLines={1}
            >
              {user?.email ?? 'Signed in'}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
            Appearance
          </Text>
          <Pressable
            onPress={toggleTheme}
            style={styles.toggleRow}
            accessibilityRole="switch"
            accessibilityState={{ checked: isDark }}
            accessibilityLabel="Toggle dark theme"
          >
            <View style={styles.rowLeft}>
              <Ionicons
                name={isDark ? 'moon-outline' : 'sunny-outline'}
                size={20}
                color={colors.text}
              />
              <Text style={[styles.rowTitle, { color: colors.text }]}>
                Dark Theme
              </Text>
            </View>
            <Switch
              value={isDark}
              onValueChange={toggleTheme}
              trackColor={{ false: colors.border, true: colors.accent }}
              thumbColor="#FFFFFF"
            />
          </Pressable>
        </View>

        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
            Sync & Offline Cache
          </Text>
          <View style={styles.syncMetaRow}>
            <Text style={[styles.syncText, { color: colors.text }]}>
              Status: {isOnline ? 'Online' : 'Offline'}
            </Text>
            <Text style={[styles.syncSub, { color: colors.textMuted }]}>
              Pending offline writes: {pendingCount}
            </Text>
            {lastSyncedAt && (
              <Text style={[styles.syncSub, { color: colors.textMuted }]}>
                Last synced: {new Date(lastSyncedAt).toLocaleString()}
              </Text>
            )}
          </View>

          <Pressable
            onPress={async () => {
              await refreshAll();
              showToast('Synced with Supabase');
            }}
            disabled={isSyncing}
            style={({ pressed }) => [
              styles.syncBtn,
              {
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.border,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            {isSyncing ? (
              <ActivityIndicator color={colors.accent} size="small" />
            ) : (
              <>
                <Ionicons
                  name="refresh-outline"
                  size={18}
                  color={colors.accent}
                />
                <Text style={[styles.syncBtnText, { color: colors.text }]}>
                  Sync Now
                </Text>
              </>
            )}
          </Pressable>
        </View>

        <Pressable
          onPress={handleSignOut}
          style={({ pressed }) => [
            styles.logoutBtn,
            {
              backgroundColor: colors.dangerSoft,
              borderColor: colors.danger,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <Ionicons name="log-out-outline" size={20} color={colors.danger} />
          <Text style={[styles.logoutText, { color: colors.danger }]}>
            Log Out
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scroll: {
    padding: 16,
    gap: 14,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.4,
    marginBottom: 4,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 36,
  },
  emailText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  syncMetaRow: {
    gap: 4,
  },
  syncText: {
    fontSize: 15,
    fontWeight: '600',
  },
  syncSub: {
    fontSize: 13,
  },
  syncBtn: {
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  syncBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  logoutBtn: {
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
  },
  logoutText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
