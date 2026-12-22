import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { COLORS } from '../theme/colors';
import type { DailyTotals } from '../utils/tabletBoard';

interface DailyMiniChartProps {
  days: DailyTotals[];
  onPress: () => void;
}

const BAR_AREA_HEIGHT = 110;
const MIN_SCALE_ML = 1000;

// 최근 7일 수유량 막대와 기저귀 횟수를 보여 주는 작은 그래프입니다. 카드를 누르면 통계 화면으로 갑니다.
export const DailyMiniChart: React.FC<DailyMiniChartProps> = ({ days, onPress }) => {
  const scale = Math.max(MIN_SCALE_ML, ...days.map(day => day.formulaMl));
  const todayIndex = days.length - 1;

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="최근 7일 통계 보기">
      <View style={styles.header}>
        <Text style={styles.title}>최근 7일</Text>
        <Text style={styles.more}>통계 ›</Text>
      </View>
      <View style={styles.columns}>
        {days.map((day, index) => {
          const isToday = index === todayIndex;
          const barHeight = day.formulaMl > 0 ? Math.max(3, Math.round((day.formulaMl / scale) * BAR_AREA_HEIGHT)) : 0;
          return (
            <View key={day.start} style={styles.column}>
              <Text style={[styles.ml, isToday && styles.todayText]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1}>{day.formulaMl}</Text>
              <View style={styles.barArea}>
                <View style={[styles.bar, { height: barHeight, backgroundColor: isToday ? COLORS.primary : COLORS.primary + '55' }]} />
              </View>
              <Text style={[styles.label, isToday && styles.todayText]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1}>{day.label}</Text>
              <Text style={[styles.dayName, isToday && styles.todayText]}>{day.dayName}</Text>
              <Text style={styles.diapers} numberOfLines={1} maxFontSizeMultiplier={1}>💩{day.stools}</Text>
              <Text style={styles.diapers} numberOfLines={1} maxFontSizeMultiplier={1}>💧{day.urines}</Text>
            </View>
          );
        })}
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 17,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  more: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  columns: {
    flexDirection: 'row',
    gap: 4,
  },
  column: {
    flex: 1,
    alignItems: 'center',
  },
  ml: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
    marginBottom: 4,
  },
  barArea: {
    height: BAR_AREA_HEIGHT,
    width: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  bar: {
    width: '70%',
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
  },
  label: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 6,
  },
  dayName: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  todayText: {
    color: COLORS.primary,
    fontWeight: 'bold',
  },
  diapers: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
});
