import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { BabyLogEntry, FormulaLog, SleepLog, TummyTimeLog, PlayLog, WeightLog, TemperatureLog } from '../types';
import { COLORS } from '../theme/colors';
import { withoutDiaryLogs } from '../utils/diary';
import { WeeklyFlow } from '../components/WeeklyFlow';
import { BabyFoodStats } from '../components/BabyFoodStats';
import { BABY_FOOD_COLOR } from '../utils/babyFood';
import { formatNumber, summarizeBabyFood } from '../utils/babyFoodStats';

interface StatisticsProps { logs: BabyLogEntry[]; }
type Range = 'week' | 'weekly' | 'all';

const DAY = 24 * 60 * 60 * 1000;
const formatDate = (timestamp: number) => {
  const date = new Date(timestamp);
  return `${date.getFullYear()}.${date.getMonth() + 1}.${date.getDate()}`;
};
type TimedLog = SleepLog | TummyTimeLog | PlayLog;
const getActivityMinutes = (activity: TimedLog) => Math.max(0, Math.floor(((activity.endedAt ?? Date.now()) - activity.timestamp) / 60_000));
const getActivityMinutesForDay = (activity: TimedLog, day: Date) => {
  const dayStart = new Date(day);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(dayStart);
  dayEnd.setDate(dayEnd.getDate() + 1);
  const overlapStart = Math.max(activity.timestamp, dayStart.getTime());
  const overlapEnd = Math.min(activity.endedAt ?? Date.now(), dayEnd.getTime());
  return Math.max(0, Math.floor((overlapEnd - overlapStart) / 60_000));
};
const getNapMinutesForDay = (sleep: SleepLog, day: Date) => {
  const napStart = new Date(day);
  napStart.setHours(9, 0, 0, 0);
  const napEnd = new Date(day);
  napEnd.setHours(19, 0, 0, 0);
  const overlapStart = Math.max(sleep.timestamp, napStart.getTime());
  const overlapEnd = Math.min(sleep.endedAt ?? Date.now(), napEnd.getTime());
  return Math.max(0, Math.floor((overlapEnd - overlapStart) / 60_000));
};
const getNapMinutes = (sleep: SleepLog) => {
  const end = sleep.endedAt ?? Date.now();
  if (end <= sleep.timestamp) return 0;
  const day = new Date(sleep.timestamp);
  day.setHours(0, 0, 0, 0);
  let total = 0;
  while (day.getTime() <= end) {
    total += getNapMinutesForDay(sleep, day);
    day.setDate(day.getDate() + 1);
  }
  return total;
};
const formatDuration = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;
  return hours > 0 ? `${hours}시간${restMinutes > 0 ? ` ${restMinutes}분` : ''}` : `${restMinutes}분`;
};

const Metric = ({ emoji, label, value, unit, tint }: { emoji: string; label: string; value: string | number; unit: string; tint: string }) => (
  <View style={[styles.metricItem, { backgroundColor: tint }]} accessible accessibilityLabel={[label, value, unit].filter(part => part !== '').join(' ')}>
    <View style={styles.metricHeader}>
      <Text style={styles.metricEmoji}>{emoji}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
    {/* 값은 띄어쓰기에서만 줄이 바뀌도록 낱말마다 Text를 나눕니다. */}
    <View style={styles.metricValueRow}>
      {String(value).split(' ').map((part, index) => <Text key={index} style={styles.metricValue}>{part}</Text>)}
      {unit !== '' && <Text style={styles.metricUnit}>{unit}</Text>}
    </View>
  </View>
);

export const Statistics: React.FC<StatisticsProps> = ({ logs: allLogs }) => {
  const [range, setRange] = useState<Range>('week');
  // 일기와 댓글은 활동이 아니므로, 하루 평균의 일수와 "총 N개의 활동 기록"까지 모든 계산에서 뺍니다.
  const logs = withoutDiaryLogs(allLogs);
  const last7Days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));
    date.setHours(0, 0, 0, 0);
    return date;
  });
  const dailyData = last7Days.map(date => {
    const nextDate = new Date(date);
    nextDate.setDate(nextDate.getDate() + 1);
    const dayLogs = logs.filter(log => log.timestamp >= date.getTime() && log.timestamp < nextDate.getTime());
    const formulaAmount = dayLogs.filter((log): log is FormulaLog => log.type === 'formula').reduce((sum, log) => sum + log.amount, 0);
    const stools = dayLogs.filter(log => log.type === 'stool').length;
    const urines = dayLogs.filter(log => log.type === 'urine').length;
    const baths = dayLogs.filter(log => log.type === 'bath').length;
    const babyFoods = dayLogs.filter(log => log.type === 'babyFood').length;
    const sleepMinutes = logs.filter((log): log is SleepLog => log.type === 'sleep').reduce((sum, log) => sum + getActivityMinutesForDay(log, date), 0);
    const napMinutes = logs.filter((log): log is SleepLog => log.type === 'sleep').reduce((sum, log) => sum + getNapMinutesForDay(log, date), 0);
    const tummyTimeMinutes = logs.filter((log): log is TummyTimeLog => log.type === 'tummyTime').reduce((sum, log) => sum + getActivityMinutesForDay(log, date), 0);
    const playMinutes = logs.filter((log): log is PlayLog => log.type === 'play').reduce((sum, log) => sum + getActivityMinutesForDay(log, date), 0);
    return {
      dateStr: `${date.getMonth() + 1}/${date.getDate()}`,
      dayName: ['일', '월', '화', '수', '목', '금', '토'][date.getDay()],
      formulaAmount, stools, urines, baths, babyFoods, sleepMinutes, napMinutes, tummyTimeMinutes, playMinutes, totalDiapers: stools + urines,
    };
  });

  const weekFormula = dailyData.reduce((sum, day) => sum + day.formulaAmount, 0);
  const weekStools = dailyData.reduce((sum, day) => sum + day.stools, 0);
  const weekUrines = dailyData.reduce((sum, day) => sum + day.urines, 0);
  const weekBaths = dailyData.reduce((sum, day) => sum + day.baths, 0);
  const weekSleepMinutes = dailyData.reduce((sum, day) => sum + day.sleepMinutes, 0);
  const weekNapMinutes = dailyData.reduce((sum, day) => sum + day.napMinutes, 0);
  const weekTummyTimeMinutes = dailyData.reduce((sum, day) => sum + day.tummyTimeMinutes, 0);
  const weekPlayMinutes = dailyData.reduce((sum, day) => sum + day.playMinutes, 0);
  const allFormula = logs.filter((log): log is FormulaLog => log.type === 'formula').reduce((sum, log) => sum + log.amount, 0);
  const allStools = logs.filter(log => log.type === 'stool').length;
  const allUrines = logs.filter(log => log.type === 'urine').length;
  const allBaths = logs.filter(log => log.type === 'bath').length;
  const allSleepMinutes = logs.filter((log): log is SleepLog => log.type === 'sleep').reduce((sum, log) => sum + getActivityMinutes(log), 0);
  const allNapMinutes = logs.filter((log): log is SleepLog => log.type === 'sleep').reduce((sum, log) => sum + getNapMinutes(log), 0);
  const allTummyTimeMinutes = logs.filter((log): log is TummyTimeLog => log.type === 'tummyTime').reduce((sum, log) => sum + getActivityMinutes(log), 0);
  const allPlayMinutes = logs.filter((log): log is PlayLog => log.type === 'play').reduce((sum, log) => sum + getActivityMinutes(log), 0);
  const weightLogs = logs.filter((log): log is WeightLog => log.type === 'weight').sort((a, b) => a.timestamp - b.timestamp);
  const latestWeight = weightLogs[weightLogs.length - 1];
  const firstWeight = weightLogs[0];
  const temperatureLogs = logs.filter((log): log is TemperatureLog => log.type === 'temperature').sort((a, b) => a.timestamp - b.timestamp);
  const latestTemperature = temperatureLogs[temperatureLogs.length - 1];
  // 선택한 기간(최근 7일/전체) 안의 최고 체온
  const rangeTemperatures = range === 'week' ? temperatureLogs.filter(log => log.timestamp >= last7Days[0].getTime()) : temperatureLogs;
  const maxTemperature = rangeTemperatures.length > 0 ? Math.max(...rangeTemperatures.map(log => log.temperatureC)) : undefined;
  const sortedTimestamps = logs.map(log => log.timestamp).sort((a, b) => a - b);
  const firstDay = sortedTimestamps[0];
  const lastDay = sortedTimestamps[sortedTimestamps.length - 1];
  const elapsedDays = firstDay ? Math.max(1, Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(firstDay).setHours(0, 0, 0, 0)) / DAY) + 1) : 1;
  const divisor = range === 'week' ? 7 : elapsedDays;
  // 최근 7일의 끝은 내일 현지 자정입니다. 막대, 요약 격자, 이유식 카드가 같은 기간을 셉니다.
  const tomorrow = new Date(last7Days[6]);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const allBabyFood = summarizeBabyFood(logs);
  const hasBabyFood = allBabyFood.count > 0;
  const babyFood = range === 'week' ? summarizeBabyFood(logs, { start: last7Days[0].getTime(), end: tomorrow.getTime() }) : allBabyFood;
  const summary = range === 'week'
    ? { formula: formatNumber(Math.round(weekFormula / divisor)), stools: (weekStools / divisor).toFixed(1), urines: (weekUrines / divisor).toFixed(1), baths: (weekBaths / divisor).toFixed(1), sleep: (weekSleepMinutes / divisor / 60).toFixed(1), nap: formatDuration(Math.round(weekNapMinutes / divisor)), tummyTime: formatDuration(Math.round(weekTummyTimeMinutes / divisor)), play: formatDuration(Math.round(weekPlayMinutes / divisor)) }
    : { formula: formatNumber(allFormula), stools: formatNumber(allStools), urines: formatNumber(allUrines), baths: formatNumber(allBaths), sleep: formatDuration(allSleepMinutes), nap: formatDuration(allNapMinutes), tummyTime: formatDuration(allTummyTimeMinutes), play: formatDuration(allPlayMinutes) };
  const maxFormula = Math.max(1000, ...dailyData.map(day => day.formulaAmount));
  const maxDiapers = Math.max(8, ...dailyData.map(day => day.totalDiapers));
  const maxBaths = Math.max(2, ...dailyData.map(day => day.baths));
  const maxBabyFoods = Math.max(3, ...dailyData.map(day => day.babyFoods));

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      <Text style={styles.screenTitle}>통계 & 분석</Text>
      <Text style={styles.subtitle}>{range === 'week' ? '최근 7일의 생활 패턴을 한눈에 확인해요.' : range === 'weekly' ? '한 주씩 넘기며 생활 패턴의 변화를 확인해요.' : '처음 기록한 날부터 지금까지의 누적 통계예요.'}</Text>

      <View style={styles.rangeTabs}>
        {([['week', '최근 7일'], ['weekly', '주별 흐름'], ['all', '전체']] as const).map(([value, label]) => (
          <TouchableOpacity key={value} style={[styles.rangeTab, range === value && styles.rangeTabActive]} onPress={() => setRange(value)} accessibilityRole="tab" accessibilityState={{ selected: range === value }}>
            <Text style={[styles.rangeTabText, range === value && styles.rangeTabTextActive]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {range === 'all' && (
        <View style={styles.periodCard}>
          <Text style={styles.periodTitle}>총 {logs.length}개의 활동 기록</Text>
          <Text style={styles.periodText}>{firstDay ? `${formatDate(firstDay)} ~ ${formatDate(lastDay)} · ${elapsedDays}일간` : '아직 저장된 기록이 없어요.'}</Text>
        </View>
      )}

      {range === 'weekly' && <WeeklyFlow logs={logs} />}
      {range !== 'weekly' && (
        <>
        <View style={styles.summaryCard}>
          <Text style={styles.cardHeader}>{range === 'week' ? '일일 평균' : '전체 누적'}</Text>
          <View style={styles.metricGrid}>
            <Metric emoji="🍼" label="수유량" value={summary.formula} unit="ml" tint={COLORS.lightPink} />
            <Metric emoji="💩" label="대변" value={summary.stools} unit="회" tint={COLORS.lightYellow} />
            <Metric emoji="💧" label="소변" value={summary.urines} unit="회" tint={COLORS.lightBlue} />
            <Metric emoji="🛁" label="목욕" value={summary.baths} unit="회" tint={COLORS.lightMint} />
            <Metric emoji="🌙" label={range === 'week' ? '평균 수면' : '수면 시간'} value={summary.sleep} unit={range === 'week' ? '시간' : ''} tint="#EDE9F8" />
            <Metric emoji="☀️" label={range === 'week' ? '평균 낮잠' : '낮잠 시간'} value={summary.nap} unit="" tint="#FFF3D6" />
            <Metric emoji="🤸" label={range === 'week' ? '평균 터미타임' : '터미타임'} value={summary.tummyTime} unit="" tint="#FDF1E4" />
            <Metric emoji="🎈" label={range === 'week' ? '평균 놀기시간' : '놀기시간'} value={summary.play} unit="" tint="#EDF7ED" />
            {hasBabyFood && <Metric emoji="🥣" label="이유식" value={range === 'week' ? (babyFood.count / 7).toFixed(1) : formatNumber(babyFood.count)} unit="회" tint="#F1F6E9" />}
            {latestWeight && <Metric emoji="⚖️" label="최근 체중" value={latestWeight.weightKg} unit="kg" tint="#EAF0F7" />}
            {latestTemperature && <Metric emoji="🌡️" label="최근 체온" value={latestTemperature.temperatureC} unit="℃" tint="#FBECE7" />}
          </View>
          {range === 'all' && logs.length > 0 && <Text style={styles.averageHint}>하루 평균 수유 {Math.round(allFormula / elapsedDays)}ml · 기저귀 {((allStools + allUrines) / elapsedDays).toFixed(1)}회</Text>}
        </View>

        {range === 'week' && (
          <>
            <View style={styles.chartCard}>
              <Text style={styles.chartTitle}>일일 수유량 (ml)</Text>
              <View style={styles.barChartContainer}>
                {dailyData.map((day, index) => <Bar key={day.dateStr} value={day.formulaAmount} max={maxFormula} day={day} color={index === 6 ? COLORS.primary : COLORS.secondary} />)}
              </View>
            </View>
            <View style={styles.chartCard}>
              <Text style={styles.chartTitle}>기저귀 교체 횟수 (회)</Text>
              <View style={styles.barChartContainer}>
                {dailyData.map(day => <DiaperBar key={day.dateStr} day={day} max={maxDiapers} />)}
              </View>
              <View style={styles.legendRow}>
                <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: COLORS.secondary }]} /><Text style={styles.legendText}>소변</Text></View>
                <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: COLORS.accent }]} /><Text style={styles.legendText}>대변</Text></View>
              </View>
            </View>
            <View style={styles.chartCard}>
              <Text style={styles.chartTitle}>목욕 횟수 (회)</Text>
              <View style={styles.barChartContainer}>
                {dailyData.map(day => <Bar key={day.dateStr} value={day.baths} max={maxBaths} day={day} color={COLORS.bath} />)}
              </View>
            </View>
            {hasBabyFood && (
              <View style={styles.chartCard}>
                <Text style={styles.chartTitle}>이유식 횟수 (회)</Text>
                <View style={styles.barChartContainer}>
                  {dailyData.map(day => <Bar key={day.dateStr} value={day.babyFoods} max={maxBabyFoods} day={day} color={BABY_FOOD_COLOR} />)}
                </View>
              </View>
            )}
          </>
        )}
        {hasBabyFood && <BabyFoodStats summary={babyFood} range={range} />}
        {latestWeight && (
          <View style={styles.periodCard}>
            <Text style={styles.periodTitle}>⚖️ 성장 기록</Text>
            <Text style={styles.periodText}>최근 {latestWeight.weightKg}kg · {formatDate(latestWeight.timestamp)}{firstWeight && firstWeight.id !== latestWeight.id ? ` · 첫 기록보다 ${(latestWeight.weightKg - firstWeight.weightKg).toFixed(2)}kg` : ''}</Text>
          </View>
        )}
        {latestTemperature && (
          <View style={styles.periodCard}>
            <Text style={styles.periodTitle}>🌡️ 체온 기록</Text>
            <Text style={styles.periodText}>최근 {latestTemperature.temperatureC}℃ · {formatDate(latestTemperature.timestamp)}{maxTemperature !== undefined ? ` · 최고 ${maxTemperature}℃` : ''}</Text>
          </View>
        )}
        </>
      )}
    </ScrollView>
  );
};

const Bar = ({ value, max, day, color }: { value: number; max: number; day: { dateStr: string; dayName: string }; color: string }) => (
  <View style={styles.barCol}>
    <Text style={styles.barValue}>{value || ''}</Text>
    <View style={styles.barTrack}><View style={[styles.barFill, { height: `${(value / max) * 100}%`, backgroundColor: color }]} /></View>
    <Text style={styles.barLabel}>{day.dateStr}</Text>
    <Text style={styles.barSubLabel}>({day.dayName})</Text>
  </View>
);

const DiaperBar = ({ day, max }: { day: { dateStr: string; dayName: string; urines: number; stools: number; totalDiapers: number }; max: number }) => (
  <View style={styles.barCol}>
    <Text style={styles.barValue}>{day.totalDiapers || ''}</Text>
    <View style={styles.barTrack}>
      <View style={[styles.barSegment, { height: `${(day.stools / max) * 100}%`, backgroundColor: COLORS.accent }]} />
      <View style={[styles.barSegment, { height: `${(day.urines / max) * 100}%`, backgroundColor: COLORS.secondary }]} />
    </View>
    <Text style={styles.barLabel}>{day.dateStr}</Text>
    <Text style={styles.barSubLabel}>({day.dayName})</Text>
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  contentContainer: { padding: 20, paddingBottom: 40 },
  screenTitle: { fontSize: 22, fontWeight: 'bold', color: COLORS.text, marginBottom: 4 },
  subtitle: { fontSize: 13, color: COLORS.textMuted, marginBottom: 16 },
  rangeTabs: { flexDirection: 'row', backgroundColor: '#F1EEE8', padding: 4, borderRadius: 14, marginBottom: 18 },
  rangeTab: { flex: 1, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  rangeTabActive: { backgroundColor: COLORS.card, elevation: 2 },
  rangeTabText: { color: COLORS.textMuted, fontSize: 14, fontWeight: '700' },
  rangeTabTextActive: { color: COLORS.primary, fontWeight: 'bold' },
  periodCard: { backgroundColor: COLORS.lightMint, borderRadius: 16, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: '#D8EEE9' },
  periodTitle: { color: COLORS.text, fontSize: 15, fontWeight: 'bold', marginBottom: 4 },
  periodText: { color: COLORS.textMuted, fontSize: 12 },
  summaryCard: { backgroundColor: COLORS.card, borderRadius: 22, padding: 16, marginBottom: 20, borderWidth: 1, borderColor: COLORS.border, elevation: 2 },
  cardHeader: { fontSize: 15, fontWeight: 'bold', color: COLORS.text, marginBottom: 12 },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metricItem: { width: '48%', flexGrow: 1, minWidth: 0, minHeight: 86, borderRadius: 16, padding: 12, justifyContent: 'center' },
  metricHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  metricEmoji: { fontSize: 18, marginRight: 6 },
  metricLabel: { flexShrink: 1, fontSize: 11, color: COLORS.textMuted },
  metricValueRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 4 },
  metricValue: { fontSize: 17, fontWeight: 'bold', color: COLORS.text },
  metricUnit: { fontSize: 11, fontWeight: 'normal', color: COLORS.textMuted },
  averageHint: { marginTop: 12, color: COLORS.textMuted, fontSize: 12, textAlign: 'center' },
  chartCard: { backgroundColor: COLORS.card, borderRadius: 22, padding: 16, marginBottom: 20, borderWidth: 1, borderColor: COLORS.border, elevation: 2 },
  chartTitle: { fontSize: 14, fontWeight: 'bold', color: COLORS.text, marginBottom: 18 },
  barChartContainer: { flexDirection: 'row', alignItems: 'flex-end', minHeight: 170, paddingHorizontal: 4 },
  barCol: { flex: 1, alignItems: 'center' },
  barValue: { minHeight: 14, fontSize: 9, fontWeight: 'bold', color: COLORS.textMuted },
  barTrack: { width: 15, height: 120, backgroundColor: 'rgba(0,0,0,0.035)', borderRadius: 7, justifyContent: 'flex-end', overflow: 'hidden', marginBottom: 7 },
  barFill: { width: '100%', borderRadius: 7 },
  barSegment: { width: '100%' },
  barLabel: { fontSize: 10, fontWeight: 'bold', color: COLORS.text },
  barSubLabel: { fontSize: 8, color: COLORS.textMuted, marginTop: 1 },
  chartHint: { textAlign: 'center', color: COLORS.textMuted, fontSize: 11, marginTop: 12 },
  legendRow: { flexDirection: 'row', justifyContent: 'center', gap: 20, marginTop: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center' },
  legendDot: { width: 9, height: 9, borderRadius: 5, marginRight: 6 },
  legendText: { color: COLORS.textMuted, fontSize: 11, fontWeight: '600' },
});
