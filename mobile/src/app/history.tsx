import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Card, Divider, MobileScreen } from '@/components/mobile-screen';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useTheme } from '@/hooks/use-theme';
import {
  type ReportType,
  reportStatusLabels,
  reportTypeLabels,
} from '@/types/api';

type Filter = 'all' | ReportType;

const filters: Array<{ value: Filter; label: string }> = [
  { value: 'all', label: 'すべて' },
  { value: 'absent', label: '欠席' },
  { value: 'late', label: '遅刻' },
  { value: 'early_leave', label: '早退' },
  { value: 'public_absence', label: '公欠' },
];

function formatDate(date: string) {
  return new Intl.DateTimeFormat('ja-JP', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    weekday: 'short',
  }).format(new Date(`${date}T00:00:00+09:00`));
}

function isPending(status: string) {
  return status === 'submitted' || status === 'public_pending';
}

export default function HistoryScreen() {
  const theme = useTheme();
  const { dashboard, refresh, busy } = useAuth();
  const [filter, setFilter] = useState<Filter>('all');
  const reports = dashboard?.reports ?? [];
  const filteredReports = useMemo(
    () =>
      reports.filter(
        (report) => filter === 'all' || report.reportType === filter,
      ),
    [filter, reports],
  );

  return (
    <MobileScreen>
      <View style={styles.headerRow}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: theme.text }]}>届出の履歴</Text>
          <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
            提出済みの記録を確認できます
          </Text>
        </View>
        <Pressable
          accessibilityLabel="履歴を更新"
          disabled={busy}
          onPress={refresh}
          style={[
            styles.refreshButton,
            { backgroundColor: theme.backgroundElement, borderColor: theme.border },
          ]}>
          {busy ? (
            <ActivityIndicator color={theme.primary} size="small" />
          ) : (
            <Text style={[styles.refreshIcon, { color: theme.primary }]}>↻</Text>
          )}
        </Pressable>
      </View>

      <View style={styles.filters}>
        {filters.map((item) => {
          const selected = filter === item.value;
          return (
            <Pressable
              key={item.value}
              onPress={() => setFilter(item.value)}
              style={[
                styles.filterChip,
                {
                  backgroundColor: selected ? theme.primary : theme.backgroundElement,
                  borderColor: selected ? theme.primary : theme.border,
                },
              ]}>
              <Text
                style={[
                  styles.filterText,
                  { color: selected ? '#FFFFFF' : theme.textSecondary },
                ]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Card style={styles.listCard}>
        {filteredReports.map((report, index) => (
          <View key={report.id}>
            <View style={styles.reportRow}>
              <View
                style={[
                  styles.typeMark,
                  {
                    backgroundColor:
                      report.reportType === 'public_absence'
                        ? theme.successSoft
                        : theme.primarySoft,
                  },
                ]}>
                <Text
                  style={[
                    styles.typeMarkText,
                    {
                      color:
                        report.reportType === 'public_absence'
                          ? theme.success
                          : theme.primary,
                    },
                  ]}>
                  {reportTypeLabels[report.reportType].slice(0, 1)}
                </Text>
              </View>
              <View style={styles.reportBody}>
                <View style={styles.reportTitleRow}>
                  <Text style={[styles.reportType, { color: theme.text }]}>
                    {reportTypeLabels[report.reportType]}
                  </Text>
                  <Text style={[styles.reportDate, { color: theme.textSecondary }]}>
                    {formatDate(report.attendanceDate)}
                  </Text>
                </View>
                <Text style={[styles.reportReason, { color: theme.textSecondary }]}>
                  {report.reason}
                </Text>
                <View style={styles.reportMeta}>
                  <View style={[styles.periodBadge, { backgroundColor: theme.background }]}>
                    <Text style={[styles.periodText, { color: theme.textSecondary }]}>
                      {report.periods.join('・')}時限
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.statusBadge,
                      {
                        backgroundColor: isPending(report.status)
                          ? theme.warningSoft
                          : theme.successSoft,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.statusText,
                        {
                          color: isPending(report.status) ? theme.warning : theme.success,
                        },
                      ]}>
                      {reportStatusLabels[report.status] ?? report.status}
                    </Text>
                  </View>
                </View>
              </View>
            </View>
            {index < filteredReports.length - 1 ? <Divider /> : null}
          </View>
        ))}

        {filteredReports.length === 0 ? (
          <View style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              {reports.length === 0 ? 'まだ届出はありません' : '該当する届出はありません'}
            </Text>
            <Text style={[styles.emptyCaption, { color: theme.textSecondary }]}>
              {reports.length === 0
                ? '「届出」タブから欠席や遅刻を提出できます'
                : '別の区分を選択してください'}
            </Text>
          </View>
        ) : null}
      </Card>
    </MobileScreen>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  header: { gap: Spacing.one, marginBottom: Spacing.one },
  title: { fontSize: 28, lineHeight: 38, fontWeight: '800', letterSpacing: -0.6 },
  subtitle: { fontSize: 12, lineHeight: 18 },
  refreshButton: {
    width: 44,
    height: 44,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshIcon: { fontSize: 23, fontWeight: '800' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  filterChip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterText: { fontSize: 12, fontWeight: '700' },
  listCard: { padding: 0, overflow: 'hidden' },
  reportRow: { flexDirection: 'row', gap: Spacing.three, padding: Spacing.four },
  typeMark: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  typeMarkText: { fontSize: 15, fontWeight: '900' },
  reportBody: { flex: 1, gap: 5 },
  reportTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.two,
  },
  reportType: { fontSize: 15, fontWeight: '800' },
  reportDate: { fontSize: 10, fontWeight: '600' },
  reportReason: { fontSize: 12, lineHeight: 17 },
  reportMeta: { flexDirection: 'row', gap: Spacing.two, marginTop: 3 },
  periodBadge: { borderRadius: 999, paddingHorizontal: Spacing.two, paddingVertical: 4 },
  periodText: { fontSize: 10, fontWeight: '700' },
  statusBadge: { borderRadius: 999, paddingHorizontal: Spacing.two, paddingVertical: 4 },
  statusText: { fontSize: 10, fontWeight: '800' },
  empty: { paddingVertical: Spacing.seven, alignItems: 'center', gap: Spacing.one },
  emptyTitle: { fontSize: 14, fontWeight: '800' },
  emptyCaption: { fontSize: 11, textAlign: 'center' },
});
