import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { COLORS } from '../theme/colors';
import { formatTime } from '../utils/date';
import { formatAgo, formatBoardDate } from '../utils/tabletBoard';

interface TabletStatusBoardProps {
  now: number;
  babyName: string;
  dday: number;
  latestFeeding?: { timestamp: number; amountMl?: number };
  nextFeedingAt?: number | null;
  nextFeedingMinutes: number | null;
  onPressNextFeeding: () => void;
  activeTimed: { key: string; title: string; color: string; elapsedText: string }[];
  latestDiaper?: { timestamp: number; kind: 'stool' | 'urine' };
  today: { formulaMl: number; targetMl: number; stools: number; urines: number; baths: number };
}

// 멀리서도 읽히도록 큰 글씨로 지금 상태만 보여 주는 첫째 칸입니다. 계산은 Dashboard가 하고 여기서는 그리기만 합니다.
export const TabletStatusBoard: React.FC<TabletStatusBoardProps> = ({
  now,
  babyName,
  dday,
  latestFeeding,
  nextFeedingAt,
  nextFeedingMinutes,
  onPressNextFeeding,
  activeTimed,
  latestDiaper,
  today,
}) => {
  const progress = today.targetMl > 0 ? Math.min(1, today.formulaMl / today.targetMl) : 0;
  const overdue = nextFeedingMinutes !== null && nextFeedingMinutes <= 0;
  const remainingText = nextFeedingMinutes !== null && nextFeedingMinutes > 0
    ? `${Math.floor(nextFeedingMinutes / 60) > 0 ? `${Math.floor(nextFeedingMinutes / 60)}시간 ` : ''}${nextFeedingMinutes % 60}분 남음`
    : '수유 시간이 지났어요';

  return (
    <View style={styles.board}>
      <View style={styles.clockBlock}>
        <Text style={styles.clock}>{formatTime(now)}</Text>
        <Text style={styles.date}>{formatBoardDate(now)}</Text>
        <View style={styles.nameRow}>
          <Text style={styles.babyName}>{babyName}</Text>
          <View style={styles.ddayBadge}>
            <Text style={styles.ddayText}>D+{dday}</Text>
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>🍼 마지막 수유</Text>
        {latestFeeding ? (
          <>
            <Text style={styles.bigValue}>{formatAgo(latestFeeding.timestamp, now)}</Text>
            <Text style={styles.cardSub}>
              {formatTime(latestFeeding.timestamp)}
              {latestFeeding.amountMl ? ` · ${latestFeeding.amountMl}ml` : ''}
            </Text>
          </>
        ) : (
          <Text style={styles.emptyValue}>기록 없음</Text>
        )}
      </View>

      {latestFeeding && nextFeedingAt ? (
        <TouchableOpacity
          style={[styles.card, styles.nextFeedingCard]}
          onPress={onPressNextFeeding}
          accessibilityRole="button"
          accessibilityLabel="다음 수유 시간 변경"
        >
          <Text style={styles.cardTitle}>⏰ 다음 수유</Text>
          <Text style={[styles.bigValue, styles.nextFeedingTime]}>{formatTime(nextFeedingAt)}</Text>
          <Text style={[styles.remaining, overdue && styles.overdueText]}>{remainingText}</Text>
        </TouchableOpacity>
      ) : null}

      {activeTimed.length > 0 ? (
        <View style={styles.activeBlock}>
          {activeTimed.map(item => (
            <Text key={item.key} style={[styles.activeText, { color: item.color }]}>
              {item.title} · {item.elapsedText}
            </Text>
          ))}
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>🧷 마지막 기저귀</Text>
        {latestDiaper ? (
          <>
            <Text style={styles.bigValue}>{formatAgo(latestDiaper.timestamp, now)}</Text>
            <Text style={styles.cardSub}>{latestDiaper.kind === 'stool' ? '대변' : '소변'}</Text>
          </>
        ) : (
          <Text style={styles.emptyValue}>기록 없음</Text>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>오늘 합계</Text>
        <Text style={styles.totalValue}>
          {today.formulaMl} <Text style={styles.totalUnit}>/ {today.targetMl}ml</Text>
        </Text>
        <View style={styles.progressBarBg}>
          <View style={[styles.progressBarFill, { width: `${progress * 100}%` }]} />
        </View>
        <View style={styles.countRow}>
          <View style={styles.countItem}>
            <Text style={styles.countLabel}>💩 대변</Text>
            <Text style={styles.countValue}>{today.stools}</Text>
          </View>
          <View style={styles.countItem}>
            <Text style={styles.countLabel}>💧 소변</Text>
            <Text style={styles.countValue}>{today.urines}</Text>
          </View>
          <View style={styles.countItem}>
            <Text style={styles.countLabel}>🛁 목욕</Text>
            <Text style={styles.countValue}>{today.baths}</Text>
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  board: {
    gap: 16,
  },
  clockBlock: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  clock: {
    fontSize: 56,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  date: {
    fontSize: 20,
    fontWeight: '600',
    color: COLORS.textMuted,
    marginTop: 2,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
  },
  babyName: {
    fontSize: 22,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  ddayBadge: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 4,
    paddingHorizontal: 12,
  },
  ddayText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 16,
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.textMuted,
    marginBottom: 6,
  },
  bigValue: {
    fontSize: 40,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  emptyValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: COLORS.textMuted,
  },
  cardSub: {
    fontSize: 18,
    color: COLORS.textMuted,
    marginTop: 4,
  },
  nextFeedingCard: {
    backgroundColor: '#F3EFE8',
    borderColor: COLORS.primary + '35',
  },
  nextFeedingTime: {
    color: COLORS.primary,
  },
  remaining: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#62825E',
    marginTop: 4,
  },
  overdueText: {
    color: '#D95D5D',
  },
  activeBlock: {
    gap: 8,
    paddingHorizontal: 4,
  },
  activeText: {
    fontSize: 24,
    fontWeight: 'bold',
  },
  totalValue: {
    fontSize: 40,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  totalUnit: {
    fontSize: 20,
    fontWeight: 'normal',
    color: COLORS.textMuted,
  },
  progressBarBg: {
    height: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
    borderRadius: 6,
    marginTop: 12,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: COLORS.primary,
    borderRadius: 6,
  },
  countRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 18,
  },
  countItem: {
    flex: 1,
    alignItems: 'center',
  },
  countLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  countValue: {
    fontSize: 32,
    fontWeight: 'bold',
    color: COLORS.text,
  },
});
