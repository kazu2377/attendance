import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Card, MobileScreen } from '@/components/mobile-screen';
import { Spacing } from '@/constants/theme';
import { type ReportType, reportTypeLabels } from '@/data/mock-attendance';
import { useTheme } from '@/hooks/use-theme';

const reportTypes: ReportType[] = ['absent', 'late', 'early_leave', 'public_absence'];

function todayInJapan() {
  return new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  }).format(new Date());
}

export default function ReportScreen() {
  const theme = useTheme();
  const [type, setType] = useState<ReportType>('absent');
  const [periods, setPeriods] = useState<number[]>([]);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const dateLabel = useMemo(todayInJapan, []);

  function togglePeriod(period: number) {
    setPeriods((current) =>
      current.includes(period)
        ? current.filter((value) => value !== period)
        : [...current, period].sort((a, b) => a - b),
    );
    setSubmitted(false);
  }

  function submit() {
    if (periods.length === 0 || reason.trim().length === 0) {
      Alert.alert('入力を確認してください', '対象時限と理由を入力してください。');
      return;
    }
    setSubmitted(true);
  }

  return (
    <MobileScreen>
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.text }]}>新しい届出</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          欠席・遅刻・早退・公欠を学校へ連絡します
        </Text>
      </View>

      {submitted ? (
        <Card style={{ backgroundColor: theme.successSoft, borderColor: theme.success }}>
          <View style={styles.successRow}>
            <View style={[styles.successIcon, { backgroundColor: theme.success }]}>
              <Text style={styles.successIconText}>✓</Text>
            </View>
            <View style={styles.successBody}>
              <Text style={[styles.successTitle, { color: theme.success }]}>届出を受け付けました</Text>
              <Text style={[styles.successCaption, { color: theme.textSecondary }]}>
                現在は動作確認用です。API接続後に学校へ送信されます。
              </Text>
            </View>
          </View>
        </Card>
      ) : null}

      <View style={styles.field}>
        <Text style={[styles.label, { color: theme.text }]}>日付</Text>
        <Card>
          <View style={styles.dateRow}>
            <View style={[styles.calendarMark, { backgroundColor: theme.primarySoft }]}>
              <Text style={[styles.calendarMarkText, { color: theme.primary }]}>日</Text>
            </View>
            <Text style={[styles.dateText, { color: theme.text }]}>{dateLabel}</Text>
            <Text style={[styles.chevron, { color: theme.textSecondary }]}>›</Text>
          </View>
        </Card>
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
                  setSubmitted(false);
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
            欠席換算の目安：{periods.length === 0 ? '—' : periods.length <= 3 ? '0.5日' : '1.0日'}
          </Text>
        </Card>
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: theme.text }]}>理由</Text>
        <TextInput
          value={reason}
          onChangeText={(value) => {
            setReason(value);
            setSubmitted(false);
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

      <Pressable
        onPress={submit}
        style={({ pressed }) => [
          styles.submitButton,
          { backgroundColor: theme.primary },
          pressed && styles.pressed,
        ]}>
        <Text style={styles.submitText}>この内容で届け出る</Text>
      </Pressable>
      <Text style={[styles.disclaimer, { color: theme.textSecondary }]}>
        提出後の変更・取消は管理者へ連絡してください
      </Text>
    </MobileScreen>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: Spacing.one,
    marginBottom: Spacing.one,
  },
  title: {
    fontSize: 28,
    lineHeight: 38,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 18,
  },
  field: {
    gap: Spacing.two,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    fontSize: 14,
    fontWeight: '800',
  },
  helper: {
    fontSize: 11,
    fontWeight: '600',
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  calendarMark: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarMarkText: {
    fontSize: 14,
    fontWeight: '900',
  },
  dateText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
  },
  chevron: {
    fontSize: 26,
    fontWeight: '300',
  },
  typeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  typeButton: {
    width: '48%',
    flexGrow: 1,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: Spacing.three,
    alignItems: 'center',
  },
  typeText: {
    fontSize: 14,
    fontWeight: '800',
  },
  periodGrid: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  periodButton: {
    flex: 1,
    aspectRatio: 0.82,
    borderWidth: 1,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodNumber: {
    fontSize: 18,
    fontWeight: '800',
  },
  periodUnit: {
    fontSize: 9,
    fontWeight: '700',
  },
  preview: {
    textAlign: 'right',
    fontSize: 11,
    fontWeight: '600',
    marginTop: Spacing.three,
  },
  input: {
    minHeight: 54,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    fontSize: 15,
  },
  noteInput: {
    minHeight: 100,
    textAlignVertical: 'top',
  },
  submitButton: {
    minHeight: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.two,
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  disclaimer: {
    textAlign: 'center',
    fontSize: 11,
    lineHeight: 17,
    marginTop: -Spacing.two,
  },
  successRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  successIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successIconText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '900',
  },
  successBody: {
    flex: 1,
    gap: 3,
  },
  successTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  successCaption: {
    fontSize: 11,
    lineHeight: 16,
  },
  pressed: {
    opacity: 0.72,
  },
});
