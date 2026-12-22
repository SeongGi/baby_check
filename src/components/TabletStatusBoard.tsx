import React, { useMemo } from 'react';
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
  /** 이 상태판을 놓을 수 있는 칸의 크기(dp)입니다. 주면 한 화면에 들어오도록 글씨와 여백을 맞춥니다. */
  fit?: { width: number; height: number } | null;
}

// 크기 1일 때 상태판이 차지하는 폭과 높이(dp)입니다. 칸이 이보다 작으면 줄이고 크면 조금 키웁니다.
const REFERENCE_WIDTH = 520;
const REFERENCE_HEIGHT = 640;
const ACTIVE_ROW_EXTRA = 30; // 진행 중 항목 하나가 두 줄이 될 때 더 드는 높이
const MIN_SCALE = 0.7;
const MAX_SCALE = 1.25;

/** 칸 크기에 맞는 배율입니다. 칸 크기를 모르면 1입니다. */
export const getBoardScale = (fit?: { width: number; height: number } | null, activeCount = 0): number => {
  if (!fit || !(fit.width > 0) || !(fit.height > 0)) return 1;
  const scale = Math.min(fit.width / REFERENCE_WIDTH, fit.height / (REFERENCE_HEIGHT + ACTIVE_ROW_EXTRA * activeCount));
  return Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale));
};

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
  fit,
}) => {
  const scale = getBoardScale(fit, activeTimed.length);
  const styles = useMemo(() => makeStyles(scale), [scale]);
  const progress = today.targetMl > 0 ? Math.min(1, today.formulaMl / today.targetMl) : 0;
  const overdue = nextFeedingMinutes !== null && nextFeedingMinutes <= 0;
  const remainingText = nextFeedingMinutes !== null && nextFeedingMinutes > 0
    ? `${Math.floor(nextFeedingMinutes / 60) > 0 ? `${Math.floor(nextFeedingMinutes / 60)}시간 ` : ''}${nextFeedingMinutes % 60}분 남음`
    : '수유 시간이 지났어요';

  return (
    <View style={styles.board}>
      <View style={styles.clockBlock}>
        <Text style={styles.clock} numberOfLines={1} adjustsFontSizeToFit>{formatTime(now)}</Text>
        <View style={styles.metaRow}>
          <Text style={styles.date}>{formatBoardDate(now)}</Text>
          <Text style={styles.babyName} numberOfLines={1}>{babyName}</Text>
          <View style={styles.ddayBadge}>
            <Text style={styles.ddayText}>D+{dday}</Text>
          </View>
        </View>
      </View>

      {/* 거치해 두고 멀리서 보는 화면이라 가장 중요한 두 가지(마지막 수유, 다음 수유)를 가장 크게 놓습니다. */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>🍼 마지막 수유</Text>
        {latestFeeding ? (
          <View style={styles.valueRow}>
            <Text style={styles.heroValue} numberOfLines={1} adjustsFontSizeToFit>{formatAgo(latestFeeding.timestamp, now)}</Text>
            <Text style={styles.valueSub} numberOfLines={1}>
              {formatTime(latestFeeding.timestamp)}
              {latestFeeding.amountMl ? ` · ${latestFeeding.amountMl}ml` : ''}
            </Text>
          </View>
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
          <View style={styles.valueRow}>
            <Text style={[styles.heroValue, styles.nextFeedingTime]} numberOfLines={1} adjustsFontSizeToFit>{formatTime(nextFeedingAt)}</Text>
            <Text style={[styles.remaining, overdue && styles.overdueText]} numberOfLines={1}>{remainingText}</Text>
          </View>
        </TouchableOpacity>
      ) : (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>⏰ 다음 수유</Text>
          <Text style={styles.emptyValue}>정하지 않음</Text>
        </View>
      )}

      <View style={styles.cardRow}>
        <View style={[styles.card, styles.halfCard]}>
          <Text style={styles.cardTitle}>🧷 마지막 기저귀</Text>
          {latestDiaper ? (
            <View style={styles.valueRow}>
              <Text style={styles.bigValue} numberOfLines={1} adjustsFontSizeToFit>{formatAgo(latestDiaper.timestamp, now)}</Text>
              <Text style={styles.cardSub}>{latestDiaper.kind === 'stool' ? '대변' : '소변'}</Text>
            </View>
          ) : (
            <Text style={styles.emptyValue}>기록 없음</Text>
          )}
        </View>

        <View style={[styles.card, styles.halfCard]}>
          <Text style={styles.cardTitle}>⏱ 진행 중</Text>
          {activeTimed.length > 0 ? activeTimed.map(item => (
            <View key={item.key} style={[styles.valueRow, styles.activeRow]}>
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

// 크기 1 기준의 값입니다. 길이를 뜻하는 값은 모두 s()로 배율을 곱합니다.
const makeStyles = (scale: number) => {
  const s = (value: number) => Math.round(value * scale);
  return StyleSheet.create({
    board: {
      gap: s(10),
    },
    clockBlock: {
      alignItems: 'center',
      paddingTop: s(2),
    },
    // 멀리서도 바로 읽히도록 시계를 가장 크게 둡니다. 칸이 좁으면 adjustsFontSizeToFit이 더 줄입니다.
    clock: {
      fontSize: s(96),
      lineHeight: s(106),
      fontWeight: 'bold',
      color: COLORS.text,
      alignSelf: 'stretch',
      textAlign: 'center',
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: s(12),
      marginTop: s(2),
    },
    date: {
      fontSize: s(22),
      fontWeight: '600',
      color: COLORS.textMuted,
    },
    babyName: {
      fontSize: s(22),
      fontWeight: 'bold',
      color: COLORS.text,
      flexShrink: 1,
    },
    ddayBadge: {
      backgroundColor: COLORS.primary,
      borderRadius: s(12),
      paddingVertical: s(3),
      paddingHorizontal: s(12),
    },
    ddayText: {
      color: '#FFFFFF',
      fontWeight: 'bold',
      fontSize: s(17),
    },
    cardRow: {
      flexDirection: 'row',
      gap: s(10),
    },
    card: {
      backgroundColor: COLORS.card,
      borderRadius: s(24),
      paddingVertical: s(10),
      paddingHorizontal: s(18),
      borderWidth: 1,
      borderColor: COLORS.border,
    },
    halfCard: {
      flex: 1,
      minWidth: 0,
    },
    cardTitle: {
      fontSize: s(18),
      fontWeight: '600',
      color: COLORS.textMuted,
    },
    valueRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      gap: s(12),
    },
    // 제목과 경과 시간이 한 줄에 안 들어가면 경과 시간을 다음 줄로 내립니다.
    activeRow: {
      flexWrap: 'wrap',
      columnGap: s(12),
      rowGap: 0,
    },
    heroValue: {
      fontSize: s(56),
      lineHeight: s(64),
      fontWeight: 'bold',
      color: COLORS.text,
      flexShrink: 1,
    },
    valueSub: {
      fontSize: s(22),
      color: COLORS.textMuted,
      paddingBottom: s(8),
      flexShrink: 0,
    },
    bigValue: {
      fontSize: s(38),
      lineHeight: s(46),
      fontWeight: 'bold',
      color: COLORS.text,
      flexShrink: 1,
    },
    emptyValue: {
      fontSize: s(26),
      fontWeight: 'bold',
      color: COLORS.textMuted,
      marginTop: s(4),
    },
    cardSub: {
      fontSize: s(18),
      color: COLORS.textMuted,
      paddingBottom: s(6),
      flexShrink: 0,
    },
    nextFeedingCard: {
      backgroundColor: '#F3EFE8',
      borderColor: COLORS.primary + '35',
    },
    nextFeedingTime: {
      color: COLORS.primary,
    },
    remaining: {
      fontSize: s(24),
      fontWeight: 'bold',
      color: '#62825E',
      paddingBottom: s(8),
      flexShrink: 0,
    },
    overdueText: {
      color: '#D95D5D',
    },
    activeTitle: {
      fontSize: s(18),
      fontWeight: '600',
      paddingBottom: s(6),
      flexShrink: 1,
    },
    activeElapsed: {
      fontSize: s(38),
      lineHeight: s(46),
      fontWeight: 'bold',
    },
    totalHeader: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      gap: s(12),
    },
    totalValue: {
      fontSize: s(38),
      fontWeight: 'bold',
      color: COLORS.text,
    },
    totalUnit: {
      fontSize: s(20),
      fontWeight: 'normal',
      color: COLORS.textMuted,
    },
    progressBarBg: {
      height: s(12),
      backgroundColor: 'rgba(0, 0, 0, 0.05)',
      borderRadius: s(6),
      marginTop: s(4),
      overflow: 'hidden',
    },
    progressBarFill: {
      height: '100%',
      backgroundColor: COLORS.primary,
      borderRadius: s(6),
    },
    countRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: s(8),
    },
    countText: {
      fontSize: s(18),
      fontWeight: '600',
      color: COLORS.textMuted,
    },
    countValue: {
      fontSize: s(30),
      fontWeight: 'bold',
      color: COLORS.text,
    },
  });
};
