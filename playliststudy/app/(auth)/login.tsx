import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../lib/auth';
import { isSupabaseConfigured } from '../../lib/supabase';
import { useTheme } from '../../lib/theme';

export default function LoginScreen() {
  const { colors } = useTheme();
  const { signInWithEmail, signUpWithEmail, signInWithGoogle } = useAuth();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loadingEmail, setLoadingEmail] = useState(false);
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleEmailAuth = async () => {
    if (!email.trim() || !password) {
      setError('Enter both email and password.');
      return;
    }
    setError(null);
    setInfo(null);
    setLoadingEmail(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password);
      } else {
        const msg = await signUpWithEmail(email, password);
        if (msg) setInfo(msg);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Authentication failed.'
      );
    } finally {
      setLoadingEmail(false);
    }
  };

  const handleGoogleAuth = async () => {
    setError(null);
    setInfo(null);
    setLoadingGoogle(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Google sign-in failed.'
      );
    } finally {
      setLoadingGoogle(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.brand}>
            <View
              style={[styles.logoBox, { backgroundColor: colors.accentSoft }]}
            >
              <Ionicons name="play-circle" size={34} color={colors.accent} />
            </View>
            <Text style={[styles.appName, { color: colors.text }]}>
              PlaylistStudy
            </Text>
            <Text style={[styles.tagline, { color: colors.textMuted }]}>
              Sign in with your web account to sync courses, notes, and timeline.
            </Text>
          </View>

          {!isSupabaseConfigured && (
            <View
              style={[
                styles.banner,
                {
                  backgroundColor: colors.dangerSoft,
                  borderColor: colors.danger,
                },
              ]}
            >
              <Text style={[styles.bannerText, { color: colors.danger }]}>
                Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY
                in .env
              </Text>
            </View>
          )}

          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            <Pressable
              onPress={handleGoogleAuth}
              disabled={loadingGoogle || loadingEmail}
              style={({ pressed }) => [
                styles.googleBtn,
                {
                  backgroundColor: colors.surfaceElevated,
                  borderColor: colors.border,
                  opacity: pressed || loadingGoogle ? 0.8 : 1,
                },
              ]}
            >
              {loadingGoogle ? (
                <ActivityIndicator color={colors.text} size="small" />
              ) : (
                <>
                  <Ionicons name="logo-google" size={18} color={colors.text} />
                  <Text style={[styles.googleText, { color: colors.text }]}>
                    Continue with Google
                  </Text>
                </>
              )}
            </Pressable>

            <View style={styles.dividerRow}>
              <View
                style={[styles.dividerLine, { backgroundColor: colors.border }]}
              />
              <Text style={[styles.dividerText, { color: colors.textMuted }]}>
                OR
              </Text>
              <View
                style={[styles.dividerLine, { backgroundColor: colors.border }]}
              />
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textMuted }]}>
                Email
              </Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                placeholderTextColor={colors.textMuted}
                keyboardType="email-address"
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
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textMuted }]}>
                Password
              </Text>
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="••••••••"
                placeholderTextColor={colors.textMuted}
                secureTextEntry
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
            </View>

            {error && (
              <Text style={[styles.message, { color: colors.danger }]}>
                {error}
              </Text>
            )}
            {info && (
              <Text style={[styles.message, { color: colors.success }]}>
                {info}
              </Text>
            )}

            <Pressable
              onPress={handleEmailAuth}
              disabled={loadingEmail || loadingGoogle}
              style={({ pressed }) => [
                styles.primaryBtn,
                {
                  backgroundColor: colors.accent,
                  opacity: pressed || loadingEmail ? 0.85 : 1,
                },
              ]}
            >
              {loadingEmail ? (
                <ActivityIndicator color={colors.accentText} size="small" />
              ) : (
                <Text
                  style={[styles.primaryText, { color: colors.accentText }]}
                >
                  {mode === 'signin' ? 'Sign In' : 'Create Account'}
                </Text>
              )}
            </Pressable>

            <Pressable
              onPress={() => {
                setMode((m) => (m === 'signin' ? 'signup' : 'signin'));
                setError(null);
                setInfo(null);
              }}
              style={styles.switchBtn}
            >
              <Text style={[styles.switchText, { color: colors.textMuted }]}>
                {mode === 'signin'
                  ? "Don't have an account? Create one"
                  : 'Already have an account? Sign in'}
              </Text>
            </Pressable>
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
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
    gap: 20,
  },
  brand: {
    alignItems: 'center',
    gap: 10,
    marginBottom: 4,
  },
  logoBox: {
    width: 64,
    height: 64,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appName: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  tagline: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 300,
  },
  banner: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  bannerText: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  card: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 20,
    gap: 14,
  },
  googleBtn: {
    minHeight: 50,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  googleText: {
    fontSize: 15,
    fontWeight: '700',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 2,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  dividerText: {
    fontSize: 12,
    fontWeight: '600',
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
  input: {
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  message: {
    fontSize: 13,
    fontWeight: '500',
  },
  primaryBtn: {
    minHeight: 50,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryText: {
    fontSize: 16,
    fontWeight: '700',
  },
  switchBtn: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
