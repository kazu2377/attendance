import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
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

import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { getApiHostLabel } from '@/lib/api';
import { useTheme } from '@/hooks/use-theme';

type FieldProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  secureTextEntry?: boolean;
  autoComplete?: 'username' | 'current-password' | 'new-password';
};

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  autoComplete,
}: FieldProps) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: theme.text }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.textSecondary}
        secureTextEntry={secureTextEntry}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={autoComplete}
        style={[
          styles.input,
          {
            color: theme.text,
            backgroundColor: theme.backgroundElement,
            borderColor: theme.border,
          },
        ]}
      />
    </View>
  );
}

function AuthShell({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scrollContent}>
          <View style={styles.authContainer}>{children}</View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function LoginScreen() {
  const theme = useTheme();
  const { login, error, busy } = useAuth();
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');

  async function submit() {
    if (!loginId.trim() || !password) {
      Alert.alert('入力を確認してください', 'ログインIDとパスワードを入力してください。');
      return;
    }
    await login(loginId.trim(), password).catch(() => undefined);
  }

  return (
    <AuthShell>
      <View style={styles.brand}>
        <Image source={require('../../assets/images/favicon.png')} style={styles.logo} />
        <Text style={[styles.brandName, { color: theme.text }]}>Attend</Text>
        <Text style={[styles.brandCaption, { color: theme.textSecondary }]}>
          出席管理を、いつでも手元に。
        </Text>
      </View>

      <View
        style={[
          styles.authCard,
          { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        ]}>
        <View style={styles.cardHeading}>
          <Text style={[styles.title, { color: theme.text }]}>ログイン</Text>
          <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
            学校から案内された受講生アカウントを入力してください
          </Text>
        </View>

        <Field
          label="ログインID"
          value={loginId}
          onChangeText={setLoginId}
          placeholder="例：student01"
          autoComplete="username"
        />
        <Field
          label="パスワード"
          value={password}
          onChangeText={setPassword}
          placeholder="パスワードを入力"
          secureTextEntry
          autoComplete="current-password"
        />

        {error ? (
          <View style={[styles.errorBox, { backgroundColor: theme.warningSoft }]}>
            <Text style={[styles.errorText, { color: theme.warning }]}>{error}</Text>
          </View>
        ) : null}

        <Pressable
          disabled={busy}
          onPress={submit}
          style={({ pressed }) => [
            styles.primaryButton,
            { backgroundColor: theme.primary },
            (pressed || busy) && styles.pressed,
          ]}>
          {busy ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryButtonText}>ログインする</Text>
          )}
        </Pressable>

        <Text style={[styles.host, { color: theme.textSecondary }]}>
          接続先：{getApiHostLabel()}
        </Text>
      </View>
    </AuthShell>
  );
}

export function PasswordChangeScreen() {
  const theme = useTheme();
  const { changePassword, logout, busy } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newPasswordConfirmation, setNewPasswordConfirmation] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    try {
      const message = await changePassword({
        currentPassword,
        newPassword,
        newPasswordConfirmation,
      });
      Alert.alert('変更しました', message);
    } catch (changeError) {
      setError(changeError instanceof Error ? changeError.message : '変更に失敗しました。');
    }
  }

  return (
    <AuthShell>
      <View style={styles.cardHeading}>
        <Text style={[styles.title, { color: theme.text }]}>初期パスワードの変更</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          安全に利用するため、英字と数字を含む10文字以上のパスワードへ変更してください
        </Text>
      </View>

      <View
        style={[
          styles.authCard,
          { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        ]}>
        <Field
          label="現在のパスワード"
          value={currentPassword}
          onChangeText={setCurrentPassword}
          placeholder="現在のパスワード"
          secureTextEntry
          autoComplete="current-password"
        />
        <Field
          label="新しいパスワード"
          value={newPassword}
          onChangeText={setNewPassword}
          placeholder="英字・数字を含む10文字以上"
          secureTextEntry
          autoComplete="new-password"
        />
        <Field
          label="新しいパスワード（確認）"
          value={newPasswordConfirmation}
          onChangeText={setNewPasswordConfirmation}
          placeholder="もう一度入力"
          secureTextEntry
          autoComplete="new-password"
        />

        {error ? (
          <View style={[styles.errorBox, { backgroundColor: theme.warningSoft }]}>
            <Text style={[styles.errorText, { color: theme.warning }]}>{error}</Text>
          </View>
        ) : null}

        <Pressable
          disabled={busy}
          onPress={submit}
          style={({ pressed }) => [
            styles.primaryButton,
            { backgroundColor: theme.primary },
            (pressed || busy) && styles.pressed,
          ]}>
          {busy ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryButtonText}>変更してログインへ戻る</Text>
          )}
        </Pressable>
        <Pressable disabled={busy} onPress={logout} style={styles.textButton}>
          <Text style={[styles.textButtonLabel, { color: theme.textSecondary }]}>
            ログインへ戻る
          </Text>
        </Pressable>
      </View>
    </AuthShell>
  );
}

export function LoadingScreen() {
  const theme = useTheme();
  return (
    <SafeAreaView style={[styles.centered, { backgroundColor: theme.background }]}>
      <Image source={require('../../assets/images/favicon.png')} style={styles.loadingLogo} />
      <ActivityIndicator color={theme.primary} size="large" />
      <Text style={[styles.loadingText, { color: theme.textSecondary }]}>
        出席情報を読み込んでいます
      </Text>
    </SafeAreaView>
  );
}

export function ConnectionErrorScreen() {
  const theme = useTheme();
  const { error, refresh, logout, busy } = useAuth();
  return (
    <SafeAreaView style={[styles.centered, { backgroundColor: theme.background }]}>
      <View
        style={[
          styles.connectionCard,
          { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        ]}>
        <Text style={styles.connectionIcon}>!</Text>
        <Text style={[styles.connectionTitle, { color: theme.text }]}>
          サーバーへ接続できません
        </Text>
        <Text style={[styles.connectionText, { color: theme.textSecondary }]}>
          {error ?? '通信環境を確認して、もう一度お試しください。'}
        </Text>
        <Pressable
          disabled={busy}
          onPress={refresh}
          style={[styles.primaryButton, { backgroundColor: theme.primary }]}>
          {busy ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryButtonText}>再接続する</Text>
          )}
        </Pressable>
        <Pressable disabled={busy} onPress={logout} style={styles.textButton}>
          <Text style={[styles.textButtonLabel, { color: theme.textSecondary }]}>
            ログイン情報を削除
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: Spacing.five,
  },
  authContainer: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    gap: Spacing.five,
  },
  brand: {
    alignItems: 'center',
  },
  logo: {
    width: 76,
    height: 76,
    borderRadius: 22,
    marginBottom: Spacing.three,
  },
  brandName: {
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: -0.8,
  },
  brandCaption: {
    fontSize: 12,
    marginTop: Spacing.one,
  },
  authCard: {
    borderWidth: 1,
    borderRadius: 26,
    padding: Spacing.five,
    gap: Spacing.four,
  },
  cardHeading: {
    gap: Spacing.one,
  },
  title: {
    fontSize: 24,
    lineHeight: 34,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 19,
  },
  field: {
    gap: Spacing.two,
  },
  label: {
    fontSize: 13,
    fontWeight: '800',
  },
  input: {
    minHeight: 54,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: Spacing.four,
    fontSize: 15,
  },
  errorBox: {
    borderRadius: 14,
    padding: Spacing.three,
  },
  errorText: {
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '700',
  },
  primaryButton: {
    minHeight: 54,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },
  textButton: {
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textButtonLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  host: {
    textAlign: 'center',
    fontSize: 10,
  },
  pressed: {
    opacity: 0.65,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.four,
    padding: Spacing.five,
  },
  loadingLogo: {
    width: 68,
    height: 68,
    borderRadius: 20,
  },
  loadingText: {
    fontSize: 12,
    fontWeight: '700',
  },
  connectionCard: {
    width: '100%',
    maxWidth: 440,
    borderWidth: 1,
    borderRadius: 26,
    padding: Spacing.five,
    alignItems: 'center',
    gap: Spacing.four,
  },
  connectionIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#FFF0DE',
    color: '#B65C16',
    textAlign: 'center',
    lineHeight: 48,
    fontSize: 24,
    fontWeight: '900',
  },
  connectionTitle: {
    fontSize: 20,
    fontWeight: '900',
  },
  connectionText: {
    textAlign: 'center',
    fontSize: 12,
    lineHeight: 19,
  },
});
