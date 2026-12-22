import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../theme/colors';
import { BABY_FOOD_COLOR, BABY_FOOD_REACTION_LABEL } from '../utils/babyFood';
import { BabyFoodSummary, formatBabyFoodTotals, formatNumber } from '../utils/babyFoodStats';

interface BabyFoodStatsProps {
  summary: BabyFoodSummary;
  range: 'week' | 'all';
}

const ALLERGY_LIMIT = 5;

const REACTIONS = [
  { key: 'good', color: BABY_FOOD_COLOR },
  { key: 'normal', color: COLORS.accent },
  { key: 'refused', color: COLORS.primary },
] as const;

// 평균은 정수로 반올림하되 1 미만이면 소수 1자리입니다.
const formatAverage = (total: number, meals: number) => {
  const average = total / meals;
  return formatNumber(average < 1 ? Math.round(average * 10) / 10 : Math.round(average));
};

// 올해 기록은 `12/16`, 그 밖은 `2025.12.16`으로 적습니다.
const formatAllergyDate = (timestamp: number) => {
  const date = new Date(timestamp);
  const monthDay = [date.getMonth() + 1, date.getDate()];
  return date.getFullYear() === new Date().getFullYear() ? monthDay.join('/') : [date.getFullYear(), ...monthDay].join('.');
};

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <View style={styles.section}>
    <Text style={styles.sectionTitle}>{title}</Text>
    {children}
  </View>
);

export const BabyFoodStats: React.FC<BabyFoodStatsProps> = ({ summary, range }) => {
  const { count, activeDays, grams, ml, reactions, topMenus, newMenus, allergies } = summary;
  const totals = formatBabyFoodTotals(summary);
  const amounts = [{ unit: 'g', ...grams }, { unit: 'ml', ...ml }].filter(amount => amount.total > 0);
  const reactionTotal = reactions.good + reactions.normal + reactions.refused;
  const hiddenAllergies = allergies.length - ALLERGY_LIMIT;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>🥣 이유식 통계</Text>
      {range === 'week' && count === 0 ? (
        <Text style={styles.summaryText}>최근 7일에는 이유식 기록이 없어요.</Text>
      ) : (
        <>
          <Text style={styles.summaryText}>
            {range === 'week' ? `7일 중 ${activeDays}일, 모두 ${formatNumber(count)}번 먹었어요` : `이유식을 먹은 날 ${formatNumber(activeDays)}일, 모두 ${formatNumber(count)}번 먹었어요`}
          </Text>

          {totals !== '' && (
            <Section title="먹은 양">
              <Text style={styles.amountTotal}>{totals}</Text>
              {amounts.map(amount => (
                <Text key={amount.unit} style={styles.subText}>한 번에 평균 {formatAverage(amount.total, amount.meals)}{amount.unit}</Text>
              ))}
            </Section>
          )}

          {reactionTotal > 0 && (
            <Section title="먹은 반응">
              <View style={styles.reactionBar}>
                {REACTIONS.map(({ key, color }) => reactions[key] > 0 && <View key={key} style={{ flex: reactions[key], backgroundColor: color }} />)}
              </View>
              <View style={styles.legendRow}>
                {REACTIONS.map(({ key, color }) => (
                  <View key={key} style={styles.legendItem}>
                    <View style={[styles.legendDot, { backgroundColor: color }]} />
                    <Text style={styles.legendText}>{BABY_FOOD_REACTION_LABEL[key]} {formatNumber(reactions[key])}</Text>
                  </View>
                ))}
              </View>
            </Section>
          )}

          {topMenus.length > 0 && (
            <Section title="자주 먹은 메뉴">
              {topMenus.map(item => (
                <View key={item.menu} style={styles.menuRow} accessible accessibilityLabel={`${item.menu} ${item.count}번`}>
                  <Text style={styles.menuName}>{item.menu}</Text>
                  <Text style={styles.menuCount}>{formatNumber(item.count)}번</Text>
                </View>
              ))}
            </Section>
          )}

          {range === 'week' && newMenus.length > 0 && (
            <Section title="처음 먹은 메뉴">
              <View style={styles.chipRow}>
                {newMenus.map(menu => (
                  <View key={menu} style={styles.chip}>
                    <Text style={styles.chipText}>{menu}</Text>
                  </View>
                ))}
              </View>
            </Section>
          )}

          {allergies.length > 0 && (
            <Section title="⚠️ 알레르기 의심">
              {allergies.slice(0, ALLERGY_LIMIT).map(item => (
                <View key={item.id} style={styles.menuRow} accessible accessibilityLabel={`${item.menu} ${formatAllergyDate(item.timestamp)} 알레르기 의심`}>
                  <Text style={[styles.menuName, styles.allergyText]}>{item.menu}</Text>
                  <Text style={[styles.menuCount, styles.allergyText]}>{formatAllergyDate(item.timestamp)}</Text>
                </View>
              ))}
              {hiddenAllergies > 0 && <Text style={[styles.subText, styles.allergyText]}>외 {formatNumber(hiddenAllergies)}건</Text>}
            </Section>
          )}
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  // 카드 모양은 통계 화면의 chartCard와 같습니다.
  card: { backgroundColor: COLORS.card, borderRadius: 22, padding: 16, marginBottom: 20, borderWidth: 1, borderColor: COLORS.border, elevation: 2 },
  title: { fontSize: 14, fontWeight: 'bold', color: COLORS.text, marginBottom: 10 },
  summaryText: { fontSize: 15, fontWeight: 'bold', color: COLORS.text },
  section: { marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: COLORS.border },
  sectionTitle: { fontSize: 12, fontWeight: 'bold', color: COLORS.textMuted, marginBottom: 8 },
  amountTotal: { fontSize: 17, fontWeight: 'bold', color: COLORS.text, marginBottom: 4 },
  subText: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  reactionBar: { flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden' },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6, marginTop: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', maxWidth: '100%' },
  legendDot: { width: 9, height: 9, borderRadius: 5, marginRight: 6 },
  legendText: { flexShrink: 1, color: COLORS.textMuted, fontSize: 11, fontWeight: '600' },
  menuRow: { flexDirection: 'row', alignItems: 'flex-start', columnGap: 10, paddingVertical: 3 },
  menuName: { flex: 1, minWidth: 0, fontSize: 13, color: COLORS.text },
  menuCount: { flexShrink: 0, fontSize: 13, fontWeight: 'bold', color: COLORS.text },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { maxWidth: '100%', backgroundColor: '#F1F6E9', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { fontSize: 12, color: COLORS.text },
  allergyText: { color: COLORS.danger },
});
