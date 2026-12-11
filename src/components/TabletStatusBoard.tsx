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
      <View style={styles.clockRow}>
        <Text style={styles.clock}>{formatTime(now)}</Text>
        <View style={styles.clockSide}>
          <Text style={styles.date}>{formatBoardDate(now)}</Text>
          <View style={styles.nameRow}>
            <Text style={styles.babyName} numberOfLines={1}>{babyName}</Text>
            <View style={styles.ddayBadge}>
              <Text style={styles.ddayText}>D+{dday}</Text>
            </View>
          </View>
        </View>
      </View>

      {/* 거치해 두고 멀리서 보는 화면이라 스크롤 없이 한 화면에 들어오도록 두 칸 격자로 놓습니다. */}
      <View style={styles.cardRow}>
        <View style={[styles.card, styles.halfCard]}>
          <Text style={styles.cardTitle}>🍼 마지막 수유</Text>
          {latestFeeding ? (
            <>
              <Text style={styles.bigValue} numberOfLines={1} adjustsFontSizeToFit>{formatAgo(latestFeeding.timestamp, now)}</Text>
              <Text style={styles.cardSub} numberOfLines={1}>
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
            style={[styles.card, styles.halfCard, styles.nextFeedingCard]}
            onPress={onPressNextFeeding}
            accessibilityRole="button"
            accessibilityLabel="다음 수유 시간 변경"
          >
            <Text style={styles.cardTitle}>⏰ 다음 수유</Text>
            <Text style={[styles.bigValue, styles.nextFeedingTime]} numberOfLines={1} adjustsFontSizeToFit>{formatTime(nextFeedingAt)}</Text>
            <Text style={[styles.remaining, overdue && styles.overdueText]} numberOfLines={1}>{remainingText}</Text>
          </TouchableOpacity>
        ) : (
          <View style={[styles.card, styles.halfCard]}>
            <Text style={styles.cardTitle}>⏰ 다음 수유</Text>
            <Text style={styles.emptyValue}>정하지 않음</Text>
          </View>
        )}
      </View>

      <View style={styles.cardRow}>
        <View style={[styles.card, styles.halfCard]}>
          <Text style={styles.cardTitle}>🧷 마지막 기저귀</Text>
          {latestDiaper ? (
            <>
              <Text style={styles.bigValue} numberOfLines={1} adjustsFontSizeToFit>{formatAgo(latestDiaper.timestamp, now)}</Text>
              <Text style={styles.cardSub}>{latestDiaper.kind === 'stool' ? '대변' : '소변'}</Text>
            </>
          ) : (
            <Text style={styles.emptyValue}>기록 없음</Text>
          )}
        </View>

        <View style={[styles.card, styles.halfCard]}>
          <Text style={styles.cardTitle}>⏱ 진행 중</Text>
          {activeTimed.length > 0 ? activeTimed.map(item => (
            <View key={item.key} style={styles.activeItem}>
              <Text style={[styles.activeTitle, { color: item.color }]} numberOfLines={1}>{item.title}</Text>
              <Text style={[styles.activeElapsed, { color: item.color }]} numberOfLines={1} adjustsFontSizeToFit>{item.elapsedText}</Text>
            </View>
          )) : (
            <Text style={styles.emptyValue}>없음</Text>
          )}
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.totalHeader}>
          <Text style={styles.cardTitle}>오늘 수유</Text>
          <Text style={styles.totalValue}>
            {today.formulaMl} <Text style={styles.totalUnit}>/ {today.targetMl}ml</Text>
          </Text>
        </View>
        <View style={styles.progressBarBg}>
          <View style={[styles.progressBarFill, { width: `${progress * 100}%` }]} />
        </View>
        <View style={styles.countRow}>
          <Text style={styles.countText}>💩 대변 <Text style={styles.countValue}>{today.stools}</Text></Text>
          <Text style={styles.countText}>💧 소변 <Text style={styles.countValue}>{today.urines}</Text></Text>
          <Text style={styles.countText}>🛁 목욕 <Text style={styles.countValue}>{today.baths}</Text></Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  board: {
    gap: 12,
  },
  clockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 4,
  },
  clock: {
    fontSize: 52,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  clockSide: {
    alignItems: 'flex-end',
    flexShrink: 1,
  },
  date: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  babyName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: COLORS.text,
    flexShrink: 1,
  },
  ddayBadge: {
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingVertical: 3,
    paddingHorizontal: 10,
  },
  ddayText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 14,
  },
  cardRow: {
    flexDirection: 'row',
    gap: 12,
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  halfCard: {
    flex: 1,
    minWidth: 0,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textMuted,
    marginBottom: 4,
  },
  bigValue: {
    fontSize: 32,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  emptyValue: {
    fontSize: 22,
    fontWeight: 'bold',
    color: COLORS.textMuted,
    marginTop: 6,
  },
  cardSub: {
    fontSize: 16,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  nextFeedingCard: {
    backgroundColor: '#F3EFE8',
    borderColor: COLORS.primary + '35',
  },
  nextFeedingTime: {
    color: COLORS.primary,
  },
  remaining: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#62825E',
    marginTop: 2,
  },
  overdueText: {
    color: '#D95D5D',
  },
  activeItem: {
    marginTop: 2,
  },
  activeTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  activeElapsed: {
    fontSize: 26,
    fontWeight: 'bold',
  },
  totalHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
  },
  totalValue: {
    fontSize: 32,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  totalUnit: {
    fontSize: 18,
    fontWeight: 'normal',
    color: COLORS.textMuted,
  },
  progressBarBg: {
    height: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
    borderRadius: 5,
    marginTop: 8,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: COLORS.primary,
    borderRadius: 5,
  },
  countRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  countText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  countValue: {
    fontSize: 28,
    fontWeight: 'bold',
    color: COLORS.text,
  },
});
