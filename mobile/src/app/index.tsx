import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Card, MobileScreen } from '@/components/mobile-screen';
import { Spacing } from '@/constants/theme';
import {
  attendanceSummary,
  reportTypeLabels,
  reports,
  student,
} from '@/data/mock-attendance';
import { useTheme } from '@/hooks/use-theme';

export default function HomeScreen() {
  const theme = useTheme();
  const progress = attendanceSummary.actualAbsenceDays / attendanceSummary.absenceLimitDays;
  const latest = reports[0];

  return (
    <MobileScreen>
      <View style={styles.header}>
        <View>
          <Text style={[styles.eyebrow, { color: theme.textSecondary }]}>おはようございます</Text>
          <Text style={[styles.name, { color: theme.text }]}>{student.displayName}さん</Text>
        </View>
        <Pressable
          accessibilityLabel="お知らせ"
          style={({ pressed }) => [
            styles.notificationButton,
            { backgroundColor: theme.backgroundElement, borderColor: theme.border },
            pressed && styles.pressed,
          ]}>
          <Text style={styles.notificationIcon}>●</Text>
          <View style={[styles.notificationDot, { backgroundColor: theme.danger }]} />
        </Pressable>
      </View>

      <Card style={{ backgroundColor: theme.primary }}>
        <View style={styles.balanceTop}>
          <View>
            <Text style={styles.heroLabel}>退校ラインまで</Text>
            <View style={styles.remainingRow}>
              <Text style={styles.remainingNumber}>
                {attendanceSummary.remainingAbsenceDays}
              </Text>
              <Text style={styles.remainingUnit}>日</Text>
            </View>
          </View>
          <View style={styles.safeBadge}>
            <Text style={styles.safeBadgeText}>現在は安全圏</Text>
          </View>
        </View>

        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${Math.min(progress * 100, 100)}%` }]} />
        </View>
        <View style={styles.progressLabels}>
          <Text style={styles.progressText}>実欠席 {attendanceSummary.actualAbsenceDays}日</Text>
          <Text style={styles.progressText}>上限 {attendanceSummary.absenceLimitDays}日</Text>
        </View>
      </Card>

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
            {attendanceSummary.actualAbsenceDays}
            <Text style={styles.statUnit}> 日</Text>
          </Text>
        </Card>
        <Card style={styles.statCard}>
          <View style={[styles.statIcon, { backgroundColor: theme.warningSoft }]}>
            <Text style={[styles.statIconText, { color: theme.warning }]}>判</Text>
          </View>
          <Text style={[styles.statLabel, { color: theme.textSecondary }]}>判定用</Text>
          <Text style={[styles.statValue, { color: theme.text }]}>
            {attendanceSummary.judgedAbsenceDays}
            <Text style={styles.statUnit}> 日</Text>
          </Text>
        </Card>
      </View>

      <Pressable
        onPress={() => router.push('/report')}
        style={({ pressed }) => [
          styles.reportButton,
          { backgroundColor: theme.text },
          pressed && styles.pressed,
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
        <View style={styles.recentRow}>
          <View style={[styles.dateBadge, { backgroundColor: theme.primarySoft }]}>
            <Text style={[styles.dateMonth, { color: theme.primary }]}>7月</Text>
            <Text style={[styles.dateDay, { color: theme.text }]}>18</Text>
          </View>
          <View style={styles.recentBody}>
            <View style={styles.recentTitleRow}>
              <Text style={[styles.recentType, { color: theme.text }]}>
                {reportTypeLabels[latest.type]}
              </Text>
              <View style={[styles.statusBadge, { backgroundColor: theme.successSoft }]}>
                <Text style={[styles.statusText, { color: theme.success }]}>確認済み</Text>
              </View>
            </View>
            <Text style={[styles.recentReason, { color: theme.textSecondary }]}>
              {latest.reason} ・ {latest.periods.join(', ')}時限
            </Text>
          </View>
        </View>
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
  eyebrow: {
    fontSize: 13,
    lineHeight: 20,
    fontWeight: '600',
  },
  name: {
    fontSize: 24,
    lineHeight: 34,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  notificationButton: {
    width: 44,
    height: 44,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notificationIcon: {
    color: '#6B778C',
    fontSize: 10,
  },
  notificationDot: {
    position: 'absolute',
    top: 9,
    right: 9,
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  balanceTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  heroLabel: {
    color: '#DCE7FF',
    fontSize: 13,
    fontWeight: '700',
  },
  remainingRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: Spacing.one,
  },
  remainingNumber: {
    color: '#FFFFFF',
    fontSize: 48,
    lineHeight: 56,
    fontWeight: '800',
    letterSpacing: -1.5,
  },
  remainingUnit: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
    marginLeft: Spacing.one,
  },
  safeBadge: {
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: 7,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  safeBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  progressTrack: {
    height: 7,
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderRadius: 999,
    overflow: 'hidden',
    marginTop: Spacing.four,
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
  },
  progressLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.two,
  },
  progressText: {
    color: '#DCE7FF',
    fontSize: 11,
    fontWeight: '600',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.one,
  },
  sectionTitle: {
    fontSize: 18,
    lineHeight: 26,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  sectionCaption: {
    fontSize: 12,
    fontWeight: '600',
  },
  statsRow: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  statCard: {
    flex: 1,
    gap: Spacing.two,
  },
  statIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statIconText: {
    fontSize: 13,
    fontWeight: '900',
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  statValue: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  statUnit: {
    fontSize: 13,
    fontWeight: '600',
  },
  reportButton: {
    minHeight: 76,
    borderRadius: 20,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reportButtonTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  reportButtonCaption: {
    color: '#C9D1DF',
    fontSize: 11,
    marginTop: 3,
  },
  reportButtonArrow: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '300',
  },
  link: {
    fontSize: 12,
    fontWeight: '700',
  },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  dateBadge: {
    width: 54,
    height: 58,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateMonth: {
    fontSize: 10,
    fontWeight: '800',
  },
  dateDay: {
    fontSize: 22,
    fontWeight: '800',
    lineHeight: 25,
  },
  recentBody: {
    flex: 1,
    gap: Spacing.one,
  },
  recentTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  recentType: {
    fontSize: 15,
    fontWeight: '800',
  },
  recentReason: {
    fontSize: 12,
    lineHeight: 18,
  },
  statusBadge: {
    borderRadius: 999,
    paddingHorizontal: Spacing.two,
    paddingVertical: 5,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '800',
  },
  pressed: {
    opacity: 0.76,
    transform: [{ scale: 0.99 }],
  },
});
