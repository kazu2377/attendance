import { router } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Card, MobileScreen } from '@/components/mobile-screen';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useTheme } from '@/hooks/use-theme';
import { reportStatusLabels, reportTypeLabels } from '@/types/api';

function formatDays(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0+$/u, '');
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 11) return 'おはようございます';
  if (hour < 18) return 'こんにちは';
  return 'こんばんは';
}

export default function HomeScreen() {
  const theme = useTheme();
  const { dashboard, refresh, busy } = useAuth();

  if (!dashboard) return null;

  const { enrollment, reports, summary } = dashboard;
  const latest = reports[0];
  const actualAbsenceDays = summary?.actualAbsenceDays ?? 0;
  const judgedAbsenceDays = summary?.judgedAbsenceDays ?? 0;
  const remainingAbsenceDays =
    summary?.remainingAbsenceDays ?? enrollment?.absenceLimitDays ?? 0;
  const absenceLimitDays = enrollment?.absenceLimitDays ?? 0;
  const progress =
    absenceLimitDays > 0 ? Math.min((actualAbsenceDays / absenceLimitDays) * 100, 100) : 0;
  const reachedLine = summary?.reachedWithdrawalLine ?? false;

  return (
    <MobileScreen>
      <View style={styles.header}>
        <View>
          <Text style={[styles.eyebrow, { color: theme.textSecondary }]}>{greeting()}</Text>
          <Text style={[styles.name, { color: theme.text }]}>
            {dashboard.user.displayName}さん
          </Text>
        </View>
        <Pressable
          accessibilityLabel="最新情報に更新"
          disabled={busy}
          onPress={refresh}
          style={({ pressed }) => [
            styles.refreshButton,
            { backgroundColor: theme.backgroundElement, borderColor: theme.border },
            (pressed || busy) && styles.pressed,
          ]}>
          {busy ? (
            <ActivityIndicator color={theme.primary} size="small" />
          ) : (
            <Text style={[styles.refreshIcon, { color: theme.primary }]}>↻</Text>
          )}
        </Pressable>
      </View>

      {enrollment ? (
        <Card style={{ backgroundColor: reachedLine ? theme.danger : theme.primary }}>
          <View style={styles.balanceTop}>
            <View>
              <Text style={styles.heroLabel}>退校ラインまで</Text>
              <View style={styles.remainingRow}>
                <Text style={styles.remainingNumber}>{formatDays(remainingAbsenceDays)}</Text>
                <Text style={styles.remainingUnit}>日</Text>
              </View>
            </View>
            <View style={styles.safeBadge}>
              <Text style={styles.safeBadgeText}>
                {reachedLine ? 'ライン到達' : '現在は安全圏'}
              </Text>
            </View>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progress}%` }]} />
          </View>
          <View style={styles.progressLabels}>
            <Text style={styles.progressText}>実欠席 {formatDays(actualAbsenceDays)}日</Text>
            <Text style={styles.progressText}>上限 {formatDays(absenceLimitDays)}日</Text>
          </View>
        </Card>
      ) : (
        <Card style={{ backgroundColor: theme.warningSoft }}>
          <Text style={[styles.noEnrollmentTitle, { color: theme.warning }]}>
            有効な訓練情報がありません
          </Text>
          <Text style={[styles.noEnrollmentText, { color: theme.textSecondary }]}>
            学校の管理者へ受講期間の登録を依頼してください。
          </Text>
        </Card>
      )}

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>出席サマリー</Text>
        <Text style={[styles.sectionCaption, { color: theme.textSecondary }]}>今日時点</Text>
      </View>

      <View style={styles.statsRow}>
        <Card style={styles.statCard}>
          <View style={[styles.statIcon, { backgroundColor: theme.primarySoft }]}>
            <Text style={[styles.statIconText, { color: theme.primary }]}>実</Text>
          </View>
          <Text style={[styles.statLabel, { color: theme.textSecondary }]}>実欠席</Text>
          <Text style={[styles.statValue, { color: theme.text }]}>
            {formatDays(actualAbsenceDays)}
            <Text style={styles.statUnit}> 日</Text>
          </Text>
        </Card>
        <Card style={styles.statCard}>
          <View style={[styles.statIcon, { backgroundColor: theme.warningSoft }]}>
            <Text style={[styles.statIconText, { color: theme.warning }]}>判</Text>
          </View>
          <Text style={[styles.statLabel, { color: theme.textSecondary }]}>判定用</Text>
          <Text style={[styles.statValue, { color: theme.text }]}>
            {formatDays(judgedAbsenceDays)}
            <Text style={styles.statUnit}> 日</Text>
          </Text>
        </Card>
      </View>

      <Pressable
        disabled={!enrollment}
        onPress={() => router.push('/report')}
        style={({ pressed }) => [
          styles.reportButton,
          { backgroundColor: enrollment ? theme.text : theme.textSecondary },
          (pressed || !enrollment) && styles.pressed,
        ]}>
        <View>
          <Text style={styles.reportButtonTitle}>欠席・遅刻を届け出る</Text>
          <Text style={styles.reportButtonCaption}>1分ほどで入力できます</Text>
        </View>
        <Text style={styles.reportButtonArrow}>›</Text>
      </Pressable>

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>最近の届出</Text>
        <Pressable onPress={() => router.push('/history')}>
          <Text style={[styles.link, { color: theme.primary }]}>すべて見る</Text>
        </Pressable>
      </View>

      <Card>
        {latest ? (
          <View style={styles.recentRow}>
            <View style={[styles.dateBadge, { backgroundColor: theme.primarySoft }]}>
              <Text style={[styles.dateMonth, { color: theme.primary }]}>
                {Number(latest.attendanceDate.slice(5, 7))}月
              </Text>
              <Text style={[styles.dateDay, { color: theme.text }]}>
                {Number(latest.attendanceDate.slice(8, 10))}
              </Text>
            </View>
            <View style={styles.recentBody}>
              <View style={styles.recentTitleRow}>
                <Text style={[styles.recentType, { color: theme.text }]}>
                  {reportTypeLabels[latest.reportType]}
                </Text>
                <View style={[styles.statusBadge, { backgroundColor: theme.successSoft }]}>
                  <Text style={[styles.statusText, { color: theme.success }]}>
                    {reportStatusLabels[latest.status] ?? latest.status}
                  </Text>
                </View>
              </View>
              <Text style={[styles.recentReason, { color: theme.textSecondary }]}>
                {latest.reason} ・ {latest.periods.join('・')}時限
              </Text>
            </View>
          </View>
        ) : (
          <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
            まだ届出はありません
          </Text>
        )}
      </Card>
    </MobileScreen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.one,
  },
  eyebrow: { fontSize: 13, lineHeight: 20, fontWeight: '600' },
  name: { fontSize: 24, lineHeight: 34, fontWeight: '800', letterSpacing: -0.5 },
  refreshButton: {
    width: 44,
    height: 44,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshIcon: { fontSize: 23, lineHeight: 28, fontWeight: '800' },
  balanceTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  heroLabel: { color: '#DCE7FF', fontSize: 13, fontWeight: '700' },
  remainingRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: Spacing.one },
  remainingNumber: {
    color: '#FFFFFF',
    fontSize: 48,
    lineHeight: 56,
    fontWeight: '800',
    letterSpacing: -1.5,
  },
  remainingUnit: { color: '#FFFFFF', fontSize: 18, fontWeight: '700', marginLeft: Spacing.one },
  safeBadge: {
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: 7,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  safeBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  progressTrack: {
    height: 7,
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderRadius: 999,
    overflow: 'hidden',
    marginTop: Spacing.four,
  },
  progressFill: { height: '100%', borderRadius: 999, backgroundColor: '#FFFFFF' },
  progressLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: Spacing.two },
  progressText: { color: '#DCE7FF', fontSize: 11, fontWeight: '600' },
  noEnrollmentTitle: { fontSize: 15, fontWeight: '900', marginBottom: Spacing.one },
  noEnrollmentText: { fontSize: 12, lineHeight: 18 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.one,
  },
  sectionTitle: { fontSize: 18, lineHeight: 26, fontWeight: '800', letterSpacing: -0.2 },
  sectionCaption: { fontSize: 12, fontWeight: '600' },
  statsRow: { flexDirection: 'row', gap: Spacing.three },
  statCard: { flex: 1, gap: Spacing.two },
  statIcon: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  statIconText: { fontSize: 13, fontWeight: '900' },
  statLabel: { fontSize: 12, fontWeight: '600' },
  statValue: { fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
  statUnit: { fontSize: 12, fontWeight: '700' },
  reportButton: {
    minHeight: 76,
    borderRadius: 22,
    paddingHorizontal: Spacing.four,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reportButtonTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  reportButtonCaption: { color: '#C9D2E2', fontSize: 10, marginTop: 4 },
  reportButtonArrow: { color: '#FFFFFF', fontSize: 30, fontWeight: '300' },
  link: { fontSize: 12, fontWeight: '800' },
  recentRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  dateBadge: { width: 54, height: 58, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  dateMonth: { fontSize: 10, fontWeight: '800' },
  dateDay: { fontSize: 20, lineHeight: 24, fontWeight: '900' },
  recentBody: { flex: 1, gap: 6 },
  recentTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  recentType: { fontSize: 15, fontWeight: '800' },
  statusBadge: { borderRadius: 999, paddingHorizontal: Spacing.two, paddingVertical: 4 },
  statusText: { fontSize: 9, fontWeight: '800' },
  recentReason: { fontSize: 11, lineHeight: 16 },
  emptyText: { textAlign: 'center', paddingVertical: Spacing.three, fontSize: 12 },
  pressed: { opacity: 0.65 },
});