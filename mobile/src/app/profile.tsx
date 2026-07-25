import Constants from 'expo-constants';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { Card, Divider, MobileScreen } from '@/components/mobile-screen';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useTheme } from '@/hooks/use-theme';

type SettingRowProps = {
  label: string;
  value?: string;
  onPress?: () => void;
};

function SettingRow({ label, value, onPress }: SettingRowProps) {
  const theme = useTheme();
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.settingRow, pressed && styles.pressed]}>
      <Text style={[styles.settingLabel, { color: theme.text }]}>{label}</Text>
      <View style={styles.settingRight}>
        {value ? (
          <Text style={[styles.settingValue, { color: theme.textSecondary }]}>{value}</Text>
        ) : null}
        {onPress ? <Text style={[styles.chevron, { color: theme.textSecondary }]}>›</Text> : null}
      </View>
    </Pressable>
  );
}

function formatPeriod(startDate?: string, endDate?: string) {
  if (!startDate || !endDate) return '未登録';
  return `${startDate.replaceAll('-', '/')} 〜 ${endDate.replaceAll('-', '/')}`;
}

export default function ProfileScreen() {
  const theme = useTheme();
  const { dashboard, logout, refresh, busy } = useAuth();
  const user = dashboard?.user;
  const enrollment = dashboard?.enrollment;

  if (!user) return null;

  function confirmLogout() {
    Alert.alert('ログアウトしますか？', '次回はIDとパスワードの入力が必要です。', [
      { text: 'キャンセル', style: 'cancel' },
      { text: 'ログアウト', style: 'destructive', onPress: () => void logout() },
    ]);
  }

  return (
    <MobileScreen>
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.text }]}>マイページ</Text>
      </View>

      <Card>
        <View style={styles.profileRow}>
          <View style={[styles.avatar, { backgroundColor: theme.primary }]}>
            <Text style={styles.avatarText}>{user.displayName.slice(0, 1)}</Text>
          </View>
          <View style={styles.profileBody}>
            <Text style={[styles.profileName, { color: theme.text }]}>{user.displayName}</Text>
            <Text style={[styles.profileId, { color: theme.textSecondary }]}>{user.loginId}</Text>
          </View>
          <View style={[styles.studentBadge, { backgroundColor: theme.primarySoft }]}>
            <Text style={[styles.studentBadgeText, { color: theme.primary }]}>受講生</Text>
          </View>
        </View>
      </Card>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>訓練情報</Text>
        <Card style={styles.settingCard}>
          <SettingRow label="コース" value={enrollment?.courseName ?? '未登録'} />
          <Divider />
          <SettingRow
            label="訓練期間"
            value={formatPeriod(enrollment?.startDate, enrollment?.endDate)}
          />
          <Divider />
          <SettingRow
            label="欠席上限"
            value={enrollment ? `${enrollment.absenceLimitDays}日` : '未登録'}
          />
        </Card>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>アプリ</Text>
        <Card style={styles.settingCard}>
          <SettingRow
            label="出席情報を更新"
            value={busy ? '更新中' : undefined}
            onPress={() => void refresh()}
          />
          <Divider />
          <SettingRow
            label="利用規約・プライバシー"
            onPress={() =>
              Alert.alert('利用規約・プライバシー', '公開前に学校指定の文書を設定します。')
            }
          />
        </Card>
      </View>

      <Pressable
        disabled={busy}
        onPress={confirmLogout}
        style={({ pressed }) => [
          styles.logoutButton,
          { backgroundColor: theme.backgroundElement, borderColor: theme.border },
          (pressed || busy) && styles.pressed,
        ]}>
        {busy ? (
          <ActivityIndicator color={theme.danger} />
        ) : (
          <Text style={[styles.logoutText, { color: theme.danger }]}>ログアウト</Text>
        )}
      </Pressable>

      <Text style={[styles.version, { color: theme.textSecondary }]}>
        Attend Mobile v{Constants.expoConfig?.version ?? '0.1.0'}
      </Text>
    </MobileScreen>
  );
}

const styles = StyleSheet.create({
  header: { marginBottom: Spacing.one },
  title: { fontSize: 28, lineHeight: 38, fontWeight: '800', letterSpacing: -0.6 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  avatar: { width: 54, height: 54, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF', fontSize: 21, fontWeight: '800' },
  profileBody: { flex: 1, gap: 3 },
  profileName: { fontSize: 18, fontWeight: '800' },
  profileId: { fontSize: 11, fontWeight: '600' },
  studentBadge: { borderRadius: 999, paddingHorizontal: Spacing.three, paddingVertical: 7 },
  studentBadgeText: { fontSize: 10, fontWeight: '800' },
  section: { gap: Spacing.two },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginLeft: Spacing.one,
  },
  settingCard: { padding: 0, overflow: 'hidden' },
  settingRow: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  settingLabel: { fontSize: 13, fontWeight: '700' },
  settingRight: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: Spacing.two,
  },
  settingValue: { textAlign: 'right', fontSize: 11, lineHeight: 16, fontWeight: '600' },
  chevron: { fontSize: 24, fontWeight: '300' },
  logoutButton: {
    minHeight: 54,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.two,
  },
  logoutText: { fontSize: 14, fontWeight: '800' },
  version: { textAlign: 'center', fontSize: 10, marginTop: -Spacing.one },
  pressed: { opacity: 0.65 },
});
