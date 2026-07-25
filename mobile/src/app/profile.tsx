import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { Card, Divider, MobileScreen } from '@/components/mobile-screen';
import { Spacing } from '@/constants/theme';
import { student } from '@/data/mock-attendance';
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

export default function ProfileScreen() {
  const theme = useTheme();

  return (
    <MobileScreen>
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.text }]}>マイページ</Text>
      </View>

      <Card>
        <View style={styles.profileRow}>
          <View style={[styles.avatar, { backgroundColor: theme.primary }]}>
            <Text style={styles.avatarText}>山</Text>
          </View>
          <View style={styles.profileBody}>
            <Text style={[styles.profileName, { color: theme.text }]}>{student.displayName}</Text>
            <Text style={[styles.profileId, { color: theme.textSecondary }]}>{student.loginId}</Text>
          </View>
          <View style={[styles.studentBadge, { backgroundColor: theme.primarySoft }]}>
            <Text style={[styles.studentBadgeText, { color: theme.primary }]}>受講生</Text>
          </View>
        </View>
      </Card>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>訓練情報</Text>
        <Card style={styles.settingCard}>
          <SettingRow label="コース" value={student.courseName} />
          <Divider />
          <SettingRow label="訓練期間" value={student.period} />
        </Card>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>設定</Text>
        <Card style={styles.settingCard}>
          <SettingRow
            label="通知設定"
            value="オン"
            onPress={() => Alert.alert('通知設定', '通知設定画面は次の段階で追加します。')}
          />
          <Divider />
          <SettingRow
            label="パスワード変更"
            onPress={() =>
              Alert.alert('パスワード変更', 'API接続と一緒に実装する予定です。')
            }
          />
          <Divider />
          <SettingRow
            label="利用規約・プライバシー"
            onPress={() => Alert.alert('準備中', '公開前に文書を設定します。')}
          />
        </Card>
      </View>

      <Pressable
        onPress={() => Alert.alert('ログアウト', '動作確認版のためログイン状態は固定です。')}
        style={({ pressed }) => [
          styles.logoutButton,
          { backgroundColor: theme.backgroundElement, borderColor: theme.border },
          pressed && styles.pressed,
        ]}>
        <Text style={[styles.logoutText, { color: theme.danger }]}>ログアウト</Text>
      </Pressable>

      <Text style={[styles.version, { color: theme.textSecondary }]}>Attend Mobile v0.1.0</Text>
    </MobileScreen>
  );
}

const styles = StyleSheet.create({
  header: {
    marginBottom: Spacing.one,
  },
  title: {
    fontSize: 28,
    lineHeight: 38,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '800',
  },
  profileBody: {
    flex: 1,
    gap: 3,
  },
  profileName: {
    fontSize: 18,
    fontWeight: '800',
  },
  profileId: {
    fontSize: 11,
    fontWeight: '600',
  },
  studentBadge: {
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: 7,
  },
  studentBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  section: {
    gap: Spacing.two,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginLeft: Spacing.one,
  },
  settingCard: {
    padding: 0,
    overflow: 'hidden',
  },
  settingRow: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  settingLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  settingRight: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: Spacing.two,
  },
  settingValue: {
    textAlign: 'right',
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '600',
  },
  chevron: {
    fontSize: 24,
    fontWeight: '300',
  },
  logoutButton: {
    minHeight: 54,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.two,
  },
  logoutText: {
    fontSize: 14,
    fontWeight: '800',
  },
  version: {
    textAlign: 'center',
    fontSize: 10,
    marginTop: -Spacing.one,
  },
  pressed: {
    opacity: 0.65,
  },
});
