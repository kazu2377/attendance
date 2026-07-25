import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Card, MobileScreen } from '@/components/mobile-screen';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useTheme } from '@/hooks/use-theme';
import { type ReportType, reportTypeLabels } from '@/types/api';

const reportTypes: ReportType[] = ['absent', 'late', 'early_leave', 'public_absence'];

function todayInJapan() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

function formatDateRange(startDate?: string, endDate?: string) {
  if (!startDate || !endDate) return '';
  return `提出可能期間：${startDate} 〜 ${endDate}`;
}

export default function ReportScreen() {
  const theme = useTheme();
  const { dashboard, submitReport, busy } = useAuth();
  const [attendanceDate, setAttendanceDate] = useState(todayInJapan);
  const [type, setType] = useState<ReportType>('absent');
  const [periods, setPeriods] = useState<number[]>([]);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const enrollment = dashboard?.enrollment;
  const dateRange = useMemo(
    () => formatDateRange(enrollment?.startDate, enrollment?.endDate),
    [enrollment?.endDate, enrollment?.startDate],
  );

  function togglePeriod(period: number) {
    setPeriods((current) =>
      current.includes(period)
        ? current.filter((value) => value !== period)
        : [...current, period].sort((a, b) => a - b),
    );
    setError(null);
  }

  async function submit() {
    if (!/^\d{4}-\d{2}-\d{2}$/u.test(attendanceDate)) {
      Alert.alert('日付を確認してください', '日付は YYYY-MM-DD 形式で入力してください。');
      return;
    }
    if (periods.length === 0 || reason.trim().length === 0) {
      Alert.alert('入力を確認してください', '対象時限と理由を入力してください。');
      return;
    }

    setError(null);
    try {
      await submitReport({
        attendanceDate,
        reportType: type,
        reason: reason.trim(),
        note: note.trim(),
        periods,
      });
      setPeriods([]);
      setReason('');
      setNote('');
      Alert.alert('届出を受け付けました', '学校へ届出を送信しました。', [
        { text: '履歴を見る', onPress: () => router.replace('/history') },
      ]);
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : '届出を送信できませんでした。',
      );
    }
  }

  return (
    <MobileScreen>
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.text }]}>新しい届出</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          欠席・遅刻・早退・公欠を学校へ連絡します
        </Text>
      </View>

      {!enrollment ? (
        <Card style={{ backgroundColor: theme.warningSoft }}>
          <Text style={[styles.errorText, { color: theme.warning }]}>
            有効な訓練情報がないため、届出を提出できません。
          </Text>
        </Card>
      ) : null}

      <View style={styles.field}>
        <Text style={[styles.label, { color: theme.text }]}>日付</Text>
        <TextInput
          value={attendanceDate}
          onChangeText={(value) => {
            setAttendanceDate(value);
            setError(null);
          }}
          placeholder="YYYY-MM-DD"
          placeholderTextColor={theme.textSecondary}
          autoCapitalize="none"
          maxLength={10}
          style={[
            styles.input,
            {
              color: theme.text,
              backgroundColor: theme.backgroundElement,
              borderColor: theme.border,
            },
          ]}
        />
        <Text style={[styles.helper, { color: theme.textSecondary }]}>{dateRange}</Text>
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: theme.text }]}>届出区分</Text>
        <View style={styles.typeGrid}>
          {reportTypes.map((item) => {
            const selected = item === type;
            return (
              <Pressable
                key={item}
                onPress={() => {
                  setType(item);
                  setError(null);
                }}
                style={({ pressed }) => [
                  styles.typeButton,
                  {
                    backgroundColor: selected ? theme.primary : theme.backgroundElement,
                    borderColor: selected ? theme.primary : theme.border,
                  },
                  pressed && styles.pressed,
                ]}>
                <Text style={[styles.typeText, { color: selected ? '#FFFFFF' : theme.text }]}>
                  {reportTypeLabels[item]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.field}>
        <View style={styles.labelRow}>
          <Text style={[styles.label, { color: theme.text }]}>対象時限</Text>
          <Text style={[styles.helper, { color: theme.textSecondary }]}>複数選択できます</Text>
        </View>
        <Card>
          <View style={styles.periodGrid}>
            {[1, 2, 3, 4, 5, 6].map((period) => {
              const selected = periods.includes(period);
              return (
                <Pressable
                  key={period}
                  onPress={() => togglePeriod(period)}
                  style={({ pressed }) => [
                    styles.periodButton,
                    {
                      backgroundColor: selected ? theme.primarySoft : theme.background,
                      borderColor: selected ? theme.primary : theme.border,
                    },
                    pressed && styles.pressed,
                  ]}>
                  <Text
                    style={[
                      styles.periodNumber,
                      { color: selected ? theme.primary : theme.textSecondary },
                    ]}>
                    {period}
                  </Text>
                  <Text
                    style={[
                      styles.periodUnit,
                      { color: selected ? theme.primary : theme.textSecondary },
                    ]}>
                    限
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[styles.preview, { color: theme.textSecondary }]}>
            欠席換算の目安：
            {type === 'public_absence'
              ? '0日'
              : periods.length === 0
                ? '—'
                : periods.length <= 3
                  ? '0.5日'
                  : '1.0日'}
          </Text>
        </Card>
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: theme.text }]}>理由</Text>
        <TextInput
          value={reason}
          onChangeText={(value) => {
            setReason(value);
            setError(null);
          }}
          placeholder="例：体調不良のため"
          placeholderTextColor={theme.textSecondary}
          maxLength={100}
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

      <View style={styles.field}>
        <View style={styles.labelRow}>
          <Text style={[styles.label, { color: theme.text }]}>備考</Text>
          <Text style={[styles.helper, { color: theme.textSecondary }]}>任意</Text>
        </View>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="学校へ伝えたいことがあれば入力"
          placeholderTextColor={theme.textSecondary}
          multiline
          maxLength={500}
          style={[
            styles.input,
            styles.noteInput,
            {
              color: theme.text,
              backgroundColor: theme.backgroundElement,
              borderColor: theme.border,
            },
          ]}
        />
      </View>

      {error ? (
        <View style={[styles.errorBox, { backgroundColor: theme.warningSoft }]}>
          <Text style={[styles.errorText, { color: theme.warning }]}>{error}</Text>
        </View>
      ) : null}

      <Pressable
        disabled={busy || !enrollment}
        onPress={submit}
        style={({ pressed }) => [
          styles.submitButton,
          { backgroundColor: enrollment ? theme.primary : theme.textSecondary },
          (pressed || busy || !enrollment) && styles.pressed,
        ]}>
        {busy ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.submitText}>この内容で届け出る</Text>
        )}
      </Pressable>
      <Text style={[styles.disclaimer, { color: theme.textSecondary }]}>
        提出後の変更・取消は管理者へ連絡してください
      </Text>
    </MobileScreen>
  );
}

const styles = StyleSheet.create({
  header: { gap: Spacing.one, marginBottom: Spacing.one },
  title: { fontSize: 28, lineHeight: 38, fontWeight: '800', letterSpacing: -0.6 },
  subtitle: { fontSize: 12, lineHeight: 18 },
  field: { gap: Spacing.two },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { fontSize: 14, fontWeight: '800' },
  helper: { fontSize: 10, lineHeight: 16, fontWeight: '600' },
  input: {
    minHeight: 54,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: Spacing.four,
    fontSize: 15,
  },
  typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  typeButton: {
    width: '48%',
    flexGrow: 1,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: Spacing.three,
    alignItems: 'center',
  },
  typeText: { fontSize: 14, fontWeight: '800' },
  periodGrid: { flexDirection: 'row', gap: Spacing.two },
  periodButton: {
    flex: 1,
    aspectRatio: 0.82,
    borderWidth: 1,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodNumber: { fontSize: 18, fontWeight: '800' },
  periodUnit: { fontSize: 9, fontWeight: '700' },
  preview: { textAlign: 'right', fontSize: 11, fontWeight: '600', marginTop: Spacing.three },
  noteInput: {
    minHeight: 112,
    paddingTop: Spacing.four,
    textAlignVertical: 'top',
  },
  errorBox: { borderRadius: 14, padding: Spacing.three },
  errorText: { fontSize: 12, lineHeight: 18, fontWeight: '700' },
  submitButton: {
    minHeight: 58,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.one,
  },
  submitText: { color: '#FFFFFF', fontSize: 15, fontWeight: '900' },
  disclaimer: { textAlign: 'center', fontSize: 10, marginTop: -Spacing.two },
  pressed: { opacity: 0.65 },
});
