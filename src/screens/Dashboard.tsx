import React, { useEffect, useMemo, useRef, useState } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  TouchableOpacity, 
  Alert,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  RefreshControl
} from 'react-native';
import { BabyLogEntry, BabyProfile, FormulaLog, StoolLog, MilkTemperature, FeedingType, StoolColor, StoolConsistency, StoolAmount, BathLog, BathType, WeightLog, TemperatureLog, SleepLog, TummyTimeLog, PlayLog, BabyFoodLog, BabyFoodReaction, BabyFoodUnit } from '../types';
import { BABY_FOOD_COLOR, BABY_FOOD_REACTION_LABEL, babyFoodEditState, babyFoodSubtitle, buildBabyFoodEdit, formatBabyFoodAmount } from '../utils/babyFood';
import { COLORS } from '../theme/colors';
import { KeyboardAwareScrollView } from '../components/KeyboardAwareScrollView';
import { getDDay, formatTime, getRelativeDateString, formatDateTime } from '../utils/date';
import { BottleSlider } from '../components/BottleSlider';
import { getLatestFeeding, getNextFeedingAt } from '../utils/feedingReminder';
import { DiaryEditor } from '../components/DiaryEditor';
import { TabletStatusBoard } from '../components/TabletStatusBoard';
import { DailyMiniChart } from '../components/DailyMiniChart';
import { findLatest, getDailyTotals } from '../utils/tabletBoard';
import {
  DIARY_MAX_LENGTH,
  DIARY_ROLE_EMOJI,
  DIARY_ROLE_LABEL,
  diaryText,
  groupDiaryByDate,
  pickDiaryLine,
  toDiaryDate,
  withoutDiaryLogs,
} from '../utils/diary';

// 시작/종료를 한 번씩 눌러 기록하는 활동(수면·터미타임·놀기시간)은 동작이 동일해서
// 개별 케이스를 세 번 복붙하는 대신 이 설정으로 공유합니다.
type TimedType = 'sleep' | 'tummyTime' | 'play';
type TimedLog = SleepLog | TummyTimeLog | PlayLog;
const TIMED_TYPES: TimedType[] = ['sleep', 'tummyTime', 'play'];
const isTimedType = (type: string): type is TimedType => (TIMED_TYPES as string[]).includes(type);

const TIMED_META: Record<TimedType, {
  label: string;
  icon: string;
  idleTitle: string;
  activeTitle: string;
  idleSub: string;
  startCta: string;
  endCta: string;
  color: string;
  bg: string;
  border: string;
  activeBg: string;
  activeBorder: string;
  startSectionTitle: string;
  endSectionTitle: string;
  ongoingText: string;
  modalTitleWord: string;
}> = {
  sleep: {
    label: '수면',
    icon: '🌙',
    idleTitle: '🌙 수면 기록',
    activeTitle: '🌙 잠자는 중',
    idleSub: '시작과 종료를 한 번씩 눌러 기록해요',
    startCta: '잠자기 시작',
    endCta: '잠에서 깨기',
    color: '#7A6AB2',
    bg: '#EDE9F8',
    border: '#D9D1F0',
    activeBg: '#E2DCF5',
    activeBorder: '#B9ACDC',
    startSectionTitle: '🌙 잠든 시간 설정',
    endSectionTitle: '☀️ 깬 시간 설정',
    ongoingText: '현재 잠자는 중이에요',
    modalTitleWord: '수면 시작',
  },
  tummyTime: {
    label: '터미타임',
    icon: '🤸',
    idleTitle: '🤸 터미타임 기록',
    activeTitle: '🤸 터미타임 중',
    idleSub: '시작과 종료를 한 번씩 눌러 기록해요',
    startCta: '터미타임 시작',
    endCta: '터미타임 종료',
    color: '#D98A3D',
    bg: '#FDF1E4',
    border: '#F3DDBB',
    activeBg: '#FBE6CB',
    activeBorder: '#EAC28A',
    startSectionTitle: '🤸 시작 시간 설정',
    endSectionTitle: '🏁 종료 시간 설정',
    ongoingText: '현재 터미타임 중이에요',
    modalTitleWord: '터미타임 시작',
  },
  play: {
    label: '놀기시간',
    icon: '🎈',
    idleTitle: '🎈 놀기시간 기록',
    activeTitle: '🎈 노는 중',
    idleSub: '시작과 종료를 한 번씩 눌러 기록해요',
    startCta: '놀기 시작',
    endCta: '놀기 종료',
    color: '#4E9A55',
    bg: '#EDF7ED',
    border: '#CFE8CE',
    activeBg: '#DCEFDC',
    activeBorder: '#A9D4A8',
    startSectionTitle: '🎈 시작 시간 설정',
    endSectionTitle: '🏁 종료 시간 설정',
    ongoingText: '현재 노는 중이에요',
    modalTitleWord: '놀기 시작',
  },
};

interface DashboardProps {
  logs: BabyLogEntry[];
  profile: BabyProfile;
  onAddLog: (log: Omit<BabyLogEntry, 'id'>) => Promise<unknown>;
  onDeleteLog: (id: string) => Promise<void>;
  onUpdateLog: (log: BabyLogEntry) => Promise<boolean>;
  onNavigate: (screen: 'dashboard' | 'formula' | 'diaper' | 'bath' | 'weight' | 'temperature' | 'babyFood' | 'statistics' | 'profile' | 'diary') => void;
  onSaveDiaryLine: (date: string, text: string, targetId: string | null) => Promise<boolean>;
  refreshing?: boolean;
  onRefresh?: () => void;
  onSetNextFeedingTime: (timestamp: number | null, feedingLogId?: string) => Promise<void>;
  // 'wide'이면 가로 세 칸 대시보드, 'tall'이면 큰 상태판 아래로 쌓는 태블릿 세로 배치, 'phone'(기본값)이면 지금의 한 줄 배치입니다.
  layout?: 'phone' | 'wide' | 'tall';
}

export const Dashboard: React.FC<DashboardProps> = ({ 
  logs, 
  profile, 
  onAddLog,
  onDeleteLog, 
  onUpdateLog,
  onNavigate,
  onSaveDiaryLine,
  refreshing,
  onRefresh,
  onSetNextFeedingTime,
  layout = 'phone',
}) => {
  const [now, setNow] = useState(Date.now());
  const timedPendingRef = useRef(new Set<TimedType>());
  const editSavingRef = useRef(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  useEffect(() => {
    // 넓은 배치는 시계가 있어서 10초마다, 휴대폰은 30초마다 갱신합니다.
    const timer = setInterval(() => setNow(Date.now()), layout !== 'phone' ? 10_000 : 30_000);
    return () => clearInterval(timer);
  }, [layout]);
  const dday = getDDay(profile.birthDate);
  const findActiveTimed = (type: TimedType) =>
    logs.find(log => log.type === type && typeof (log as TimedLog).endedAt !== 'number') as TimedLog | undefined;
  const getElapsedMinutes = (log: TimedLog) => Math.max(0, Math.floor(((log.endedAt ?? now) - log.timestamp) / 60_000));
  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const restMinutes = minutes % 60;
    return hours > 0 ? `${hours}시간${restMinutes > 0 ? ` ${restMinutes}분` : ''}` : `${restMinutes}분`;
  };

  const handleTimedAction = async (type: TimedType) => {
    if (timedPendingRef.current.has(type)) return;
    timedPendingRef.current.add(type);
    try {
      const active = findActiveTimed(type);
      const saved = active
        ? await onUpdateLog({ ...active, endedAt: Date.now() } as BabyLogEntry)
        : await onAddLog({ type, timestamp: Date.now() } as Omit<BabyLogEntry, 'id'>);
      if (!saved) Alert.alert('기록 실패', '기록을 저장하지 못했습니다. 다시 시도해 주세요.');
    } catch {
      Alert.alert('기록 실패', '기록을 저장하지 못했습니다. 다시 시도해 주세요.');
    } finally {
      timedPendingRef.current.delete(type);
    }
  };

  // Filter logs for today
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayTimestamp = todayStart.getTime();

  const todayLogs = logs.filter(log => log.timestamp >= todayTimestamp);

  // 7일 그래프 값입니다. 10초마다 바뀌는 now는 의존값에 넣지 않고 오늘 자정 시각으로 날이 바뀌는 것만 따라갑니다.
  const dailyTotals = useMemo(() => getDailyTotals(logs, todayTimestamp), [logs, todayTimestamp]);

  // Compute today's statistics
  const totalFormulaMl = todayLogs
    .filter((log): log is FormulaLog => log.type === 'formula')
    .reduce((sum, log) => sum + log.amount, 0);

  const totalStools = todayLogs.filter(log => log.type === 'stool').length;
  const totalUrines = todayLogs.filter(log => log.type === 'urine').length;
  const totalBaths = todayLogs.filter(log => log.type === 'bath').length;
  const latestWeight = useMemo(
    () => logs
      .filter((log): log is WeightLog => log.type === 'weight')
      .reduce<WeightLog | null>((latest, log) =>
        !latest || log.timestamp > latest.timestamp ? log : latest, null),
    [logs],
  );

  const formulaProgress = Math.min(1, totalFormulaMl / profile.targetFormula);
  const latestFeeding = getLatestFeeding(logs);
  const nextFeedingAt = getNextFeedingAt(logs, profile);
  const nextFeedingMinutes = nextFeedingAt ? Math.ceil((nextFeedingAt - now) / 60000) : null;
  const [showNextFeedingModal, setShowNextFeedingModal] = useState(false);
  const [nextFeedingHour, setNextFeedingHour] = useState('');
  const [nextFeedingMinute, setNextFeedingMinute] = useState('');

  const openNextFeedingModal = () => {
    const base = new Date(nextFeedingAt || Date.now() + 3 * 60 * 60_000);
    setNextFeedingHour(String(base.getHours()).padStart(2, '0'));
    setNextFeedingMinute(String(base.getMinutes()).padStart(2, '0'));
    setShowNextFeedingModal(true);
  };

  const saveNextFeedingTime = async () => {
    if (!latestFeeding) return;
    const hour = Number(nextFeedingHour);
    const minute = Number(nextFeedingMinute);
    if (!Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isInteger(minute) || minute < 0 || minute > 59) {
      Alert.alert('시간 확인', '시간은 0~23, 분은 0~59 사이로 입력해 주세요.');
      return;
    }
    const selected = new Date();
    selected.setHours(hour, minute, 0, 0);
    if (selected.getTime() <= Date.now()) selected.setDate(selected.getDate() + 1);
    await onSetNextFeedingTime(selected.getTime(), latestFeeding.id);
    setShowNextFeedingModal(false);
  };

  // Edit Modal States
  const [editingLog, setEditingLog] = useState<BabyLogEntry | null>(null);
  const [editTimestamp, setEditTimestamp] = useState<number>(0);
  const [editNotes, setEditNotes] = useState('');
  
  // Formula edit states
  const [editFeedingType, setEditFeedingType] = useState<FeedingType>('formula');
  const [editAmount, setEditAmount] = useState<number>(120);
  const [editFormulaAmount, setEditFormulaAmount] = useState('60');
  const [editBreastAmount, setEditBreastAmount] = useState('60');
  const [editTemperature, setEditTemperature] = useState<MilkTemperature>('warm');
  
  // Stool edit states
  const [editStoolColor, setEditStoolColor] = useState<StoolColor>('yellow');
  const [editStoolConsistency, setEditStoolConsistency] = useState<StoolConsistency>('soft');
  const [editStoolAmount, setEditStoolAmount] = useState<StoolAmount>('medium');
  const [editBathType, setEditBathType] = useState<BathType>('full');
  const [editBathDuration, setEditBathDuration] = useState(10);
  const [editWeight, setEditWeight] = useState('');
  const [editBodyTemp, setEditBodyTemp] = useState('');

  // 이유식 edit states
  const [editFoodMenu, setEditFoodMenu] = useState('');
  const [editFoodAmount, setEditFoodAmount] = useState('');
  const [editFoodUnit, setEditFoodUnit] = useState<BabyFoodUnit>('g');
  const [editFoodReaction, setEditFoodReaction] = useState<BabyFoodReaction | undefined>(undefined);
  const [editFoodAllergy, setEditFoodAllergy] = useState(false);

  // Time state inputs
  const [editHour, setEditHour] = useState('0');
  const [editMin, setEditMin] = useState('0');
  const [editEndedAt, setEditEndedAt] = useState<number | undefined>();
  const [editEndHour, setEditEndHour] = useState('0');
  const [editEndMin, setEditEndMin] = useState('0');

  const handleEditPress = (log: BabyLogEntry) => {
    setEditingLog(log);
    setEditTimestamp(log.timestamp);
    setEditNotes(log.notes || '');
    
    const dateObj = new Date(log.timestamp);
    setEditHour(dateObj.getHours().toString());
    setEditMin(dateObj.getMinutes().toString().padStart(2, '0'));

    if (isTimedType(log.type)) {
      const timedLog = log as TimedLog;
      setEditEndedAt(timedLog.endedAt);
      const endDate = new Date(timedLog.endedAt ?? Date.now());
      setEditEndHour(endDate.getHours().toString());
      setEditEndMin(endDate.getMinutes().toString().padStart(2, '0'));
    } else {
      setEditEndedAt(undefined);
    }

    if (log.type === 'formula') {
      setEditFeedingType(log.feedingType || 'formula');
      setEditAmount(log.amount);
      setEditFormulaAmount(log.formulaAmount?.toString() || '60');
      setEditBreastAmount(log.breastAmount?.toString() || '60');
      setEditTemperature(log.temperature || 'warm');
    } else if (log.type === 'stool') {
      setEditStoolColor(log.color);
      setEditStoolConsistency(log.consistency);
      setEditStoolAmount(log.amount);
    } else if (log.type === 'bath') {
      setEditBathType(log.bathType);
      setEditBathDuration(log.durationMinutes);
    } else if (log.type === 'weight') {
      setEditWeight(String(log.weightKg));
    } else if (log.type === 'temperature') {
      setEditBodyTemp(String(log.temperatureC));
    } else if (log.type === 'babyFood') {
      const foodState = babyFoodEditState(log);
      setEditFoodMenu(foodState.menu);
      setEditFoodAmount(foodState.amountText);
      setEditFoodUnit(foodState.unit);
      setEditFoodReaction(foodState.reaction);
      setEditFoodAllergy(foodState.allergy);
    }
  };

  const handleOffsetTime = (minutesOffset: number) => {
    const newTs = editTimestamp + minutesOffset * 60 * 1000;
    setEditTimestamp(newTs);
    const dateObj = new Date(newTs);
    setEditHour(dateObj.getHours().toString());
    setEditMin(dateObj.getMinutes().toString().padStart(2, '0'));
  };

  const handleTimeHourChange = (text: string) => {
    const filtered = text.replace(/[^0-9]/g, '');
    setEditHour(filtered);
    if (filtered !== '') {
      const h = Math.min(23, Math.max(0, parseInt(filtered) || 0));
      const dateObj = new Date(editTimestamp);
      dateObj.setHours(h);
      setEditTimestamp(dateObj.getTime());
    }
  };

  const handleTimeMinChange = (text: string) => {
    const filtered = text.replace(/[^0-9]/g, '');
    setEditMin(filtered);
    if (filtered !== '') {
      const m = Math.min(59, Math.max(0, parseInt(filtered) || 0));
      const dateObj = new Date(editTimestamp);
      dateObj.setMinutes(m);
      setEditTimestamp(dateObj.getTime());
    }
  };

  const updateTimedEndTime = (hourText: string, minuteText: string) => {
    if (!editingLog || !isTimedType(editingLog.type) || editEndedAt === undefined) return;
    const hour = Math.min(23, Math.max(0, parseInt(hourText) || 0));
    const minute = Math.min(59, Math.max(0, parseInt(minuteText) || 0));
    const date = new Date(editEndedAt);
    date.setHours(hour, minute, 0, 0);
    setEditEndedAt(date.getTime());
  };

  const handleEndOffsetTime = (minutesOffset: number) => {
    if (editEndedAt === undefined) return;
    const newTimestamp = editEndedAt + minutesOffset * 60_000;
    const date = new Date(newTimestamp);
    setEditEndedAt(newTimestamp);
    setEditEndHour(String(date.getHours()));
    setEditEndMin(String(date.getMinutes()).padStart(2, '0'));
  };

  const handleSaveEdit = async () => {
    if (!editingLog || editSavingRef.current) return;
    
    let updatedLog: BabyLogEntry = { ...editingLog };
    updatedLog.timestamp = editTimestamp;
    updatedLog.notes = editNotes.trim() ? editNotes.trim() : undefined;
    
    if (editingLog.type === 'formula') {
      let finalAmount = editAmount;
      let mixedFormulaAmount: number | undefined = undefined;
      let mixedBreastAmount: number | undefined = undefined;
      
      if (editFeedingType === 'mixed') {
        const fAmt = parseInt(editFormulaAmount) || 0;
        const bAmt = parseInt(editBreastAmount) || 0;
        finalAmount = fAmt + bAmt;
        mixedFormulaAmount = fAmt;
        mixedBreastAmount = bAmt;
      }
      
      updatedLog = {
        ...updatedLog,
        feedingType: editFeedingType,
        amount: finalAmount,
        formulaAmount: mixedFormulaAmount,
        breastAmount: mixedBreastAmount,
        temperature: editFeedingType === 'breast' ? undefined : editTemperature,
      } as FormulaLog;
    } else if (editingLog.type === 'stool') {
      updatedLog = {
        ...updatedLog,
        color: editStoolColor,
        consistency: editStoolConsistency,
        amount: editStoolAmount,
      } as StoolLog;
    } else if (editingLog.type === 'bath') {
      updatedLog = {
        ...updatedLog,
        bathType: editBathType,
        durationMinutes: editBathDuration,
      } as BathLog;
    } else if (editingLog.type === 'weight') {
      const weightKg = Number(editWeight.replace(',', '.'));
      if (!Number.isFinite(weightKg) || weightKg < 0.5 || weightKg > 50) {
        Alert.alert('체중 확인', '0.5~50kg 사이의 체중을 입력해 주세요.');
        return;
      }
      updatedLog = { ...updatedLog, weightKg } as WeightLog;
    } else if (editingLog.type === 'temperature') {
      const parsed = Number(editBodyTemp.replace(',', '.'));
      if (!Number.isFinite(parsed) || parsed < 34 || parsed > 42) {
        Alert.alert('체온 확인', '34~42℃ 사이의 체온을 입력해 주세요.');
        return;
      }
      const temperatureC = Math.round(parsed * 10) / 10; // 소수 첫째 자리로 반올림
      updatedLog = { ...updatedLog, temperatureC } as TemperatureLog;
    } else if (editingLog.type === 'babyFood') {
      const built = buildBabyFoodEdit(updatedLog as BabyFoodLog, { menu: editFoodMenu, amountText: editFoodAmount, unit: editFoodUnit, reaction: editFoodReaction, allergy: editFoodAllergy });
      if (!built.ok) {
        Alert.alert('이유식 확인', built.message);
        return;
      }
      updatedLog = built.log;
    } else if (isTimedType(editingLog.type)) {
      if (editEndedAt !== undefined && editEndedAt <= editTimestamp) {
        Alert.alert('시간 확인', '종료 시간은 시작 시간보다 늦어야 해요.');
        return;
      }
      updatedLog = { ...updatedLog, endedAt: editEndedAt } as TimedLog as BabyLogEntry;
    }
    
    editSavingRef.current = true;
    setIsSavingEdit(true);
    try {
      const saved = await onUpdateLog(updatedLog);
      if (saved) setEditingLog(null);
      else Alert.alert('수정 실패', '기록을 저장하지 못했습니다. 입력한 내용을 확인하고 다시 시도해 주세요.');
    } catch {
      Alert.alert('수정 실패', '기록을 저장하지 못했습니다. 입력한 내용을 확인하고 다시 시도해 주세요.');
    } finally {
      editSavingRef.current = false;
      setIsSavingEdit(false);
    }
  };

  const handleDeletePress = (id: string, logType: string) => {
    const typeKorean = isTimedType(logType) ? TIMED_META[logType].label
      : logType === 'formula' ? '수유' : logType === 'stool' ? '대변' : logType === 'bath' ? '목욕' : logType === 'weight' ? '체중' : logType === 'temperature' ? '체온' : logType === 'babyFood' ? '이유식' : '소변';
    Alert.alert(
      '기록 삭제',
      `이 ${typeKorean} 기록을 삭제하시겠습니까?`,
      [
        { text: '취소', style: 'cancel' },
        { 
          text: '삭제', 
          style: 'destructive', 
          onPress: () => onDeleteLog(id) 
        }
      ]
    );
  };

  // Helper to render timeline description
  const renderLogDesc = (log: BabyLogEntry) => {
    switch (log.type) {
      case 'formula':
        const typeKo = log.feedingType === 'breast' ? '모유🤱' : log.feedingType === 'mixed' ? '혼합🥛' : '분유🍼';
        const tempKo = log.temperature ? (log.temperature === 'warm' ? '따뜻하게' : log.temperature === 'room' ? '실온' : '차가움') : '';
        return (
          <View>
            <Text style={styles.logDescTitle}>
              {typeKo} <Text style={styles.logHighlight}>{log.amount} ml</Text>
            </Text>
            {log.feedingType === 'mixed' ? (
              <Text style={styles.logDescSub}>분유: {log.formulaAmount} | 모유: {log.breastAmount} {tempKo ? `(${tempKo})` : ''}</Text>
            ) : (
              tempKo ? <Text style={styles.logDescSub}>온도: {tempKo}</Text> : null
            )}
          </View>
        );
      case 'stool':
        const stoolColorKo = {
          yellow: '황색 🟡',
          green: '녹색 🟢',
          brown: '갈색 🟤',
          red: '적색(혈변) 🔴',
          black: '흑색 ⚫',
          grey: '회색 ⚪'
        }[log.color];
        const stoolConsistencyKo = {
          soft: '보통',
          watery: '묽음',
          hard: '단단함'
        }[log.consistency];
        const stoolAmountKo = {
          small: '적음',
          medium: '보통',
          large: '많음'
        }[log.amount];
        return (
          <View>
            <Text style={styles.logDescTitle}>
              대변 💩 <Text style={[styles.logHighlight, { color: COLORS.stool[log.color] || COLORS.text }]}>{stoolColorKo}</Text>
            </Text>
            <Text style={styles.logDescSub}>
              형태: {stoolConsistencyKo} | 양: {stoolAmountKo}
            </Text>
          </View>
        );
      case 'urine':
        return (
          <View>
            <Text style={styles.logDescTitle}>
              소변 💧 <Text style={[styles.logHighlight, { color: COLORS.secondary }]}>교체완료</Text>
            </Text>
            <Text style={styles.logDescSub}>기저귀 교체함</Text>
          </View>
        );
      case 'bath':
        return (
          <View>
            <Text style={styles.logDescTitle}>
              {log.bathType === 'full' ? '목욕 🛁' : '간단 씻기 🧼'}{' '}
              <Text style={[styles.logHighlight, { color: COLORS.bath }]}>{log.durationMinutes}분</Text>
            </Text>
            <Text style={styles.logDescSub}>깨끗하게 씻기 완료</Text>
          </View>
        );
      case 'weight':
        return (
          <View>
            <Text style={styles.logDescTitle}>체중 ⚖️ <Text style={[styles.logHighlight, { color: '#5F7FA3' }]}>{log.weightKg} kg</Text></Text>
            <Text style={styles.logDescSub}>성장 기록</Text>
          </View>
        );
      case 'temperature':
        return (
          <View>
            <Text style={styles.logDescTitle}>체온 🌡️ <Text style={[styles.logHighlight, { color: '#C95F43' }]}>{log.temperatureC}℃</Text>{log.temperatureC >= 38 ? ' · 발열 주의' : ''}</Text>
            <Text style={styles.logDescSub}>건강 기록</Text>
          </View>
        );
      case 'babyFood': {
        const foodAmount = formatBabyFoodAmount(log);
        return (
          <View>
            <Text style={styles.logDescTitle}>이유식 🥣 <Text style={[styles.logHighlight, { color: BABY_FOOD_COLOR }]}>{log.menu}</Text>{foodAmount ? ` ${foodAmount}` : ''}</Text>
            <Text style={[styles.logDescSub, log.allergy === true && { color: COLORS.danger }]}>{babyFoodSubtitle(log)}</Text>
          </View>
        );
      }
      case 'sleep':
      case 'tummyTime':
      case 'play': {
        const meta = TIMED_META[log.type];
        const duration = formatDuration(getElapsedMinutes(log));
        return (
          <View>
            <Text style={styles.logDescTitle}>{meta.label} {meta.icon} <Text style={[styles.logHighlight, { color: meta.color }]}>{duration}</Text></Text>
            <Text style={styles.logDescSub}>{typeof log.endedAt === 'number' ? `${formatTime(log.timestamp)} ~ ${formatTime(log.endedAt)}` : meta.ongoingText}</Text>
          </View>
        );
      }
    }
  };

  // Helper to get log color circle
  const getLogDotColor = (type: string) => {
    if (type === 'formula') return COLORS.primary;
    if (type === 'stool') return COLORS.accent;
    if (type === 'bath') return COLORS.bath;
    if (type === 'weight') return '#7C9CBF';
    if (type === 'temperature') return '#E07A5F';
    if (type === 'babyFood') return BABY_FOOD_COLOR;
    if (isTimedType(type)) return TIMED_META[type].color;
    return COLORS.secondary;
  };

  // Group all logs by day
  // 일기와 댓글은 "활동"이 아니라서 타임라인에서 뺍니다. 자르기, 빈 화면 판정, "더 보기" 건수를 모두 이 목록으로 계산합니다.
  const activityLogs = useMemo(() => withoutDiaryLogs(logs), [logs]);
  // 첫 화면에서 수천 개 기록을 한꺼번에 렌더링하지 않도록 최근 기록만 그립니다.
  const [visibleCount, setVisibleCount] = useState(60);
  const visibleLogs = useMemo(() => activityLogs.slice(0, visibleCount), [activityLogs, visibleCount]);
  const groupedLogs = useMemo(() => visibleLogs.reduce<Record<string, BabyLogEntry[]>>((groups, log) => {
    const dayStr = getRelativeDateString(log.timestamp);
    (groups[dayStr] ||= []).push(log);
    return groups;
  }, {}), [visibleLogs]);

  // 오늘의 한 줄(현지 날짜). 입력 창을 열 때 고른 줄(targetId)과 날짜를 기억해, 자정이 지나도 처음 연 날짜에 저장합니다.
  const todayDate = toDiaryDate(now);
  const todayDiary = useMemo(() => groupDiaryByDate(logs).find(group => group.date === todayDate), [logs, todayDate]);
  const myDiaryRole = profile.diaryRole;
  const myDiaryEntry = todayDiary?.entries.find(entry => entry.role === myDiaryRole);
  const [diaryEditor, setDiaryEditor] = useState<{ date: string; targetId: string | null; initialText: string } | null>(null);
  const openTodayDiaryEditor = () => {
    if (!myDiaryRole) { onNavigate('profile'); return; }
    const target = pickDiaryLine(logs, todayDate, myDiaryRole, { includeEmpty: true });
    setDiaryEditor({ date: todayDate, targetId: target?.id ?? null, initialText: target ? diaryText(target) : '' });
  };

  const poopColorGuides: Record<StoolColor, string> = {
    yellow: '황금',
    green: '녹색',
    brown: '갈색',
    red: '적색',
    black: '흑색',
    grey: '회색',
  };

  // 넓은 배치를 쓰는지 여부입니다. 휴대폰은 아래 값이 모두 기존 styles 그대로입니다.
  // 태블릿(wide와 tall)은 큰 버튼과 상태판 스타일을 함께 씁니다. 세 칸으로 나누는지만 다릅니다.
  const isTablet = layout !== 'phone';
  // 세 칸 배치에서 상태판 칸의 크기입니다. 상태판이 이 크기에 맞춰 글씨를 조절합니다.
  const [boardBox, setBoardBox] = useState<{ width: number; height: number } | null>(null);
  const isThreeColumn = layout === 'wide';
  const sectionHeaderStyle = isTablet ? [styles.sectionHeader, styles.sectionHeaderWide] : styles.sectionHeader;
  const diaryHeaderTitleStyle = isTablet
    ? [styles.sectionHeader, styles.diaryHeaderTitle, styles.sectionHeaderWide]
    : [styles.sectionHeader, styles.diaryHeaderTitle];
  const diaryMoreButtonStyle = isTablet ? [styles.diaryMoreButton, styles.diaryMoreButtonWide] : styles.diaryMoreButton;
  const quickActionsContainerStyle = isTablet ? styles.quickActionsContainerWide : styles.quickActionsContainer;
  const quickButtonStyle = isTablet ? [styles.quickButton, styles.quickButtonWide] : styles.quickButton;
  const quickButtonIconStyle = isTablet ? [styles.quickButtonIcon, styles.quickButtonIconWide] : styles.quickButtonIcon;
  const quickButtonTextStyle = isTablet ? [styles.quickButtonText, styles.quickButtonTextWide] : styles.quickButtonText;
  const timedQuickButtonStyle = isTablet ? [styles.timedQuickButton, styles.timedQuickButtonWide] : styles.timedQuickButton;

  // 당겨서 새로고침은 휴대폰에서는 홈 전체 스크롤에, 넓은 배치에서는 타임라인 칸에 답니다.
  const refreshControl = onRefresh ? (
    <RefreshControl
      refreshing={refreshing || false}
      onRefresh={onRefresh}
      colors={[COLORS.primary]}
      tintColor={COLORS.primary}
    />
  ) : undefined;

  // 홈 화면을 다섯 덩어리로 나눈 JSX입니다. 휴대폰 배치는 이 순서대로 한 ScrollView에 넣고 넓은 배치는 칸마다 나눠 넣습니다.
  const babyCardSection = (
    <>
      {/* Baby Greeting Card (Clickable to edit Profile) */}
      <TouchableOpacity 
        style={styles.babyCard} 
        onPress={() => onNavigate('profile')}
        activeOpacity={0.8}
      >
        <View style={styles.babyCardHeader}>
          <Text style={styles.babyName}>{profile.name}</Text>
          <View style={styles.ddayBadge}>
            <Text style={styles.ddayText}>D+{dday}</Text>
          </View>
        </View>
        <Text style={styles.currentWeight}>
          현재 체중: {latestWeight ? `${latestWeight.weightKg}kg` : '기록 없음'}
        </Text>
        <Text style={styles.babyBirthDate}>생일: {profile.birthDate}</Text>
        <Text style={styles.editIndicator}>아기 정보 수정 ›</Text>
      </TouchableOpacity>
    </>
  );

  const quickActionsSection = (
    <>
      {/* Quick Action Logging Buttons */}
      <Text style={sectionHeaderStyle}>빠른 기록</Text>
      <View style={quickActionsContainerStyle}>
        <TouchableOpacity 
          style={[quickButtonStyle, { backgroundColor: COLORS.primary }]}
          onPress={() => onNavigate('formula')}
        >
          <Text style={quickButtonIconStyle}>🍼</Text>
          <Text style={quickButtonTextStyle}>수유 기록</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[quickButtonStyle, { backgroundColor: COLORS.bath }]}
          onPress={() => onNavigate('bath')}
          accessibilityLabel="목욕 기록 추가"
        >
          <Text style={quickButtonIconStyle}>🛁</Text>
          <Text style={quickButtonTextStyle}>목욕 기록</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={[quickButtonStyle, { backgroundColor: COLORS.accent }]}
          onPress={() => onNavigate('diaper')}
        >
          <Text style={quickButtonIconStyle}>💩/💧</Text>
          <Text style={quickButtonTextStyle}>기저귀 기록</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[quickButtonStyle, { backgroundColor: '#7C9CBF' }]} onPress={() => onNavigate('weight')}>
          <Text style={quickButtonIconStyle}>⚖️</Text>
          <Text style={quickButtonTextStyle}>체중 기록</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[quickButtonStyle, { backgroundColor: '#E07A5F' }]} onPress={() => onNavigate('temperature')} accessibilityRole="button" accessibilityLabel="체온 기록 추가">
          <Text style={quickButtonIconStyle}>🌡️</Text>
          <Text style={quickButtonTextStyle}>체온 기록</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[quickButtonStyle, { backgroundColor: BABY_FOOD_COLOR }]} onPress={() => onNavigate('babyFood')} accessibilityRole="button" accessibilityLabel="이유식 기록 추가">
          <Text style={quickButtonIconStyle}>🥣</Text>
          <Text style={quickButtonTextStyle}>이유식 기록</Text>
        </TouchableOpacity>
        {TIMED_TYPES.map(type => {
          const meta = TIMED_META[type];
          const active = findActiveTimed(type);
          return (
            <TouchableOpacity
              key={type}
              style={[
                timedQuickButtonStyle,
                { backgroundColor: active ? meta.activeBg : meta.bg, borderColor: active ? meta.activeBorder : meta.border },
              ]}
                onPress={() => handleTimedAction(type)}
                disabled={timedPendingRef.current.has(type)}
              accessibilityLabel={active ? `${meta.endCta} 기록` : `${meta.startCta} 기록`}
            >
              <View style={styles.timedQuickInfo}>
                <Text style={styles.timedQuickTitle}>{active ? meta.activeTitle : meta.idleTitle}</Text>
                <Text style={styles.timedQuickSub}>{active ? `${formatDuration(getElapsedMinutes(active))} 경과` : meta.idleSub}</Text>
              </View>
              <View style={[styles.timedQuickAction, { backgroundColor: meta.color }]}>
                <Text style={styles.timedQuickActionText}>{active ? meta.endCta : meta.startCta}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </>
  );

  const summarySection = (
    <>
      {/* Summary Cards */}
      <Text style={styles.sectionHeader}>오늘의 기록 요약</Text>
      <View style={styles.summaryContainer}>
        {latestFeeding && nextFeedingAt && (
          <TouchableOpacity style={styles.nextFeedingCard} onPress={openNextFeedingModal}>
            <View style={styles.nextFeedingLeft}>
              <Text style={styles.nextFeedingTitle}>⏰ 다음 수유</Text>
              <Text style={styles.nextFeedingSub}>
                마지막 {formatTime(latestFeeding.timestamp)} · 터치하여 시간 변경
              </Text>
            </View>
            <View style={styles.nextFeedingRight}>
              <Text style={styles.nextFeedingTime}>{formatTime(nextFeedingAt)}</Text>
              <Text style={[styles.nextFeedingRemaining, nextFeedingMinutes !== null && nextFeedingMinutes <= 0 && styles.overdueText]}>
                {nextFeedingMinutes !== null && nextFeedingMinutes > 0
                  ? `${Math.floor(nextFeedingMinutes / 60) > 0 ? `${Math.floor(nextFeedingMinutes / 60)}시간 ` : ''}${nextFeedingMinutes % 60}분 남음`
                  : '수유 시간이 지났어요'}
              </Text>
            </View>
          </TouchableOpacity>
        )}
        {/* Formula summary */}
        <TouchableOpacity 
          style={styles.summaryCard}
          onPress={() => onNavigate('statistics')}
        >
          <Text style={styles.summaryTitle}>🍼 오늘 수유</Text>
          <Text style={styles.summaryValue}>
            {totalFormulaMl} <Text style={styles.summaryUnit}>/ {profile.targetFormula}ml</Text>
          </Text>
          {/* Custom progress bar */}
          <View style={styles.progressBarBg}>
            <View style={[styles.progressBarFill, { width: `${formulaProgress * 100}%` }]} />
          </View>
        </TouchableOpacity>

        {/* Diaper summary */}
        <View style={styles.doubleCardRow}>
          <TouchableOpacity 
            style={[styles.summaryCard, styles.halfCard, { backgroundColor: COLORS.lightYellow }]}
            onPress={() => onNavigate('statistics')}
          >
            <Text style={styles.summaryTitle}>💩 대변</Text>
            <Text style={styles.summaryValue}>{totalStools} <Text style={styles.summaryUnit}>회</Text></Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.summaryCard, styles.halfCard, { backgroundColor: COLORS.lightBlue }]}
            onPress={() => onNavigate('statistics')}
          >
            <Text style={styles.summaryTitle}>💧 소변</Text>
            <Text style={styles.summaryValue}>{totalUrines} <Text style={styles.summaryUnit}>회</Text></Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity
          style={[styles.summaryCard, { backgroundColor: COLORS.lightMint }]}
          onPress={() => onNavigate('statistics')}
        >
          <Text style={styles.summaryTitle}>🛁 오늘 목욕</Text>
          <Text style={styles.summaryValue}>{totalBaths} <Text style={styles.summaryUnit}>회</Text></Text>
        </TouchableOpacity>
      </View>
    </>
  );

  const diarySection = (
    <>
      {/* 오늘의 한 줄 */}
      <View style={styles.diaryHeaderRow}>
        <Text style={diaryHeaderTitleStyle}>오늘의 한 줄</Text>
        <TouchableOpacity onPress={() => onNavigate('diary')} accessibilityRole="button" accessibilityLabel="일기 모아보기" style={diaryMoreButtonStyle}>
          <Text style={styles.diaryMoreText}>모아보기 ›</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.diaryCard}>
        {(todayDiary?.entries ?? []).map(entry => {
          const mine = entry.role === myDiaryRole;
          return (
            <TouchableOpacity
              key={entry.role}
              style={styles.diaryRow}
              onPress={() => (mine ? openTodayDiaryEditor() : onNavigate('diary'))}
              accessibilityRole="button"
              accessibilityLabel={mine ? '오늘 내 일기 고치기' : `${DIARY_ROLE_LABEL[entry.role]}의 일기 보기`}
            >
              <Text style={styles.diaryRowText} numberOfLines={3}>
                {DIARY_ROLE_EMOJI[entry.role]} {DIARY_ROLE_LABEL[entry.role]}: {diaryText(entry.line)}
              </Text>
              {entry.comments.length > 0 && (
                <Text style={styles.diaryCommentCount}>💬 {entry.comments.length}</Text>
              )}
            </TouchableOpacity>
          );
        })}
        {(todayDiary?.entries.length ?? 0) === 0 && (
          <Text style={styles.diaryEmpty}>아직 오늘의 한 줄이 없어요.</Text>
        )}
        {!myDiaryRole ? (
          <TouchableOpacity style={styles.diaryWriteButton} onPress={() => onNavigate('profile')} accessibilityRole="button">
            <Text style={styles.diaryWriteText}>프로필에서 아빠·엄마를 먼저 정해 주세요</Text>
          </TouchableOpacity>
        ) : !myDiaryEntry ? (
          <TouchableOpacity style={styles.diaryWriteButton} onPress={openTodayDiaryEditor} accessibilityRole="button">
            <Text style={styles.diaryWriteText}>오늘 어땠나요? 한 줄 남겨 보세요</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </>
  );

  const timelineSection = (
    <>
      {/* Chronological History Timeline */}
      <Text style={sectionHeaderStyle}>활동 타임라인</Text>
      {activityLogs.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>🧸</Text>
          <Text style={styles.emptyText}>아직 기록된 활동이 없습니다.</Text>
          <Text style={styles.emptySubText}>수유, 기저귀, 목욕 기록을 시작해보세요!</Text>
        </View>
      ) : (
        <View style={styles.timelineContainer}>
          {Object.keys(groupedLogs).map(day => (
            <View key={day} style={styles.dayGroup}>
              <Text style={styles.dayHeader}>{day}</Text>

              {groupedLogs[day].map((log) => (
                <View key={log.id} style={styles.timelineItem}>
                  {/* Timeline connectors */}
                  <View style={styles.timelineLeft}>
                    <Text style={styles.logTime}>{formatTime(log.timestamp)}</Text>
                    <View style={[styles.logDot, { backgroundColor: getLogDotColor(log.type) }]} />
                    <View style={styles.timelineLine} />
                  </View>

                  {/* Log Content Card */}
                  <View style={styles.logCard}>
                    <View style={styles.logContent}>
                      {renderLogDesc(log)}
                      {log.notes ? (
                        <Text style={styles.logNotes}>📝 {log.notes}</Text>
                      ) : null}
                    </View>

                    <View style={styles.logActionButtons}>
                      <TouchableOpacity 
                        style={styles.actionButton}
                        onPress={() => handleEditPress(log)}
                        accessibilityRole="button" accessibilityLabel={`${formatTime(log.timestamp)} 기록 수정`}
                      >
                        <Text style={styles.actionButtonText}>✏️</Text>
                      </TouchableOpacity>
                      <TouchableOpacity 
                        style={styles.actionButton}
                        onPress={() => handleDeletePress(log.id, log.type)}
                        accessibilityRole="button" accessibilityLabel={`${formatTime(log.timestamp)} 기록 삭제`}
                      >
                        <Text style={[styles.actionButtonText, { color: '#FF5252' }]}>✕</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              ))}
            </View>
          ))}
          {activityLogs.length > visibleLogs.length && (
            <TouchableOpacity onPress={() => setVisibleCount(count => count + 60)} accessibilityRole="button" style={{ paddingVertical: 16 }}>
              <Text style={styles.timelineLimitText}>이전 기록 더 보기 · {visibleLogs.length} / {activityLogs.length}건</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </>
  );

  const phoneLayout = (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
      refreshControl={refreshControl}
    >
      {babyCardSection}
      {quickActionsSection}
      {summarySection}
      {diarySection}
      {timelineSection}
    </ScrollView>
  );

  const activeTimedItems = isTablet ? TIMED_TYPES.flatMap(type => {
    const active = findActiveTimed(type);
    if (!active) return [];
    const meta = TIMED_META[type];
    return [{ key: type, title: meta.activeTitle, color: meta.color, elapsedText: formatDuration(getElapsedMinutes(active)) }];
  }) : [];
  const latestDiaperLog = isTablet ? findLatest(logs, ['stool', 'urine']) : undefined;

  const statusBoard = (
    <TabletStatusBoard
      now={now}
      babyName={profile.name}
      dday={dday}
      latestFeeding={latestFeeding ? { timestamp: latestFeeding.timestamp, amountMl: latestFeeding.amount } : undefined}
      nextFeedingAt={nextFeedingAt}
      nextFeedingMinutes={nextFeedingMinutes}
      onPressNextFeeding={openNextFeedingModal}
      activeTimed={activeTimedItems}
      latestDiaper={latestDiaperLog ? { timestamp: latestDiaperLog.timestamp, kind: latestDiaperLog.type === 'stool' ? 'stool' : 'urine' } : undefined}
      today={{ formulaMl: totalFormulaMl, targetMl: profile.targetFormula, stools: totalStools, urines: totalUrines, baths: totalBaths }}
      fit={isThreeColumn ? boardBox : null}
    />
  );

  // 태블릿을 가로로 둔 세 칸 배치입니다. 상태판 칸을 가장 넓게 잡아 글씨를 크게 키웁니다.
  const wideLayout = (
    <View style={styles.wideContainer}>
      <ScrollView
        style={[styles.wideColumn, { flex: 1.6 }]}
        contentContainerStyle={styles.wideColumnContent}
        onLayout={event => setBoardBox({ width: event.nativeEvent.layout.width - 32, height: event.nativeEvent.layout.height - 32 })}
      >
        {statusBoard}
      </ScrollView>
      <ScrollView style={[styles.wideColumn, { flex: 1.2 }]} contentContainerStyle={styles.wideColumnContent}>
        <View>{quickActionsSection}</View>
        <DailyMiniChart days={dailyTotals} onPress={() => onNavigate('statistics')} />
        <View>{diarySection}</View>
      </ScrollView>
      <ScrollView style={[styles.wideColumn, { flex: 1 }]} contentContainerStyle={styles.wideColumnContent} refreshControl={refreshControl}>
        {timelineSection}
      </ScrollView>
    </View>
  );

  // 태블릿을 세로로 들었을 때는 큰 상태판 아래로 기록 버튼, 그래프, 한 줄 일기, 타임라인을 쌓습니다.
  const tallLayout = (
    <ScrollView
      style={styles.wideColumn}
      contentContainerStyle={[styles.wideColumnContent, styles.tallColumnContent]}
      refreshControl={refreshControl}
    >
      {statusBoard}
      <View>{quickActionsSection}</View>
      <DailyMiniChart days={dailyTotals} onPress={() => onNavigate('statistics')} />
      <View>{diarySection}</View>
      <View>{timelineSection}</View>
    </ScrollView>
  );

  return (
    <View style={{ flex: 1 }}>
      {isThreeColumn ? wideLayout : isTablet ? tallLayout : phoneLayout}

      <Modal visible={showNextFeedingModal} transparent animationType="fade" onRequestClose={() => setShowNextFeedingModal(false)}>
        <KeyboardAvoidingView style={styles.nextTimeModalOverlay} behavior="padding">
          <View style={styles.nextTimeModalCard}>
            <Text style={styles.nextTimeModalTitle}>⏰ 다음 수유 시간 정하기</Text>
            <Text style={styles.nextTimeModalDesc}>현재 시각보다 이전으로 설정하면 내일 시간으로 저장됩니다.</Text>
            <View style={styles.nextTimeInputRow}>
              <TextInput
                style={styles.nextTimeInput}
                value={nextFeedingHour}
                onChangeText={value => setNextFeedingHour(value.replace(/[^0-9]/g, '').slice(0, 2))}
                keyboardType="number-pad"
                maxLength={2}
              />
              <Text style={styles.nextTimeColon}>:</Text>
              <TextInput
                style={styles.nextTimeInput}
                value={nextFeedingMinute}
                onChangeText={value => setNextFeedingMinute(value.replace(/[^0-9]/g, '').slice(0, 2))}
                keyboardType="number-pad"
                maxLength={2}
              />
            </View>
            <TouchableOpacity
              style={styles.nextTimeAutoButton}
              onPress={async () => {
                await onSetNextFeedingTime(null);
                setShowNextFeedingModal(false);
              }}
            >
              <Text style={styles.nextTimeAutoText}>설정된 수유 간격으로 자동 계산</Text>
            </TouchableOpacity>
            <View style={styles.modalFooter}>
              <TouchableOpacity style={[styles.modalButton, styles.modalCancelBtn]} onPress={() => setShowNextFeedingModal(false)}>
                <Text style={styles.modalCancelBtnText}>취소</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalButton, styles.modalSaveBtn]} onPress={saveNextFeedingTime}>
                <Text style={styles.modalSaveBtnText}>시간 저장</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <DiaryEditor
        visible={diaryEditor !== null}
        title={`${myDiaryRole ? DIARY_ROLE_EMOJI[myDiaryRole] : ''} 오늘의 한 줄`}
        description="하루에 한 줄, 내 줄은 다시 쓰면 고쳐져요."
        placeholder="오늘 어땠나요?"
        initialText={diaryEditor?.initialText ?? ''}
        maxLength={DIARY_MAX_LENGTH}
        onSave={text => (diaryEditor ? onSaveDiaryLine(diaryEditor.date, text, diaryEditor.targetId) : Promise.resolve(false))}
        onClose={() => setDiaryEditor(null)}
      />

      {/* Interactive Edit Modal */}
      {editingLog && (
        <Modal
          visible={!!editingLog}
          animationType="slide"
          transparent={true}
          onRequestClose={() => setEditingLog(null)}
        >
          <KeyboardAvoidingView 
            style={styles.modalOverlay}
            behavior="padding"
          >
            <View style={isTablet ? [styles.modalContent, styles.modalContentWide] : styles.modalContent}>
              {/* Modal Header */}
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>기록 수정 ({isTimedType(editingLog.type) ? TIMED_META[editingLog.type].modalTitleWord : editingLog.type === 'formula' ? '수유' : editingLog.type === 'stool' ? '대변' : editingLog.type === 'bath' ? '목욕' : editingLog.type === 'weight' ? '체중' : editingLog.type === 'temperature' ? '체온' : editingLog.type === 'babyFood' ? '이유식' : '소변'})</Text>
                <TouchableOpacity onPress={() => setEditingLog(null)} style={styles.modalCloseButton}>
                  <Text style={styles.modalCloseText}>✕</Text>
                </TouchableOpacity>
              </View>

              <KeyboardAwareScrollView containerStyle={isTablet ? [styles.modalScrollContainer, styles.modalScrollContainerWide] : styles.modalScrollContainer} style={styles.modalScrollView} showsVerticalScrollIndicator={false}>
                {/* 1. Time edit section */}
                <View style={styles.modalSection}>
                  <Text style={styles.modalSectionTitle}>{isTimedType(editingLog.type) ? TIMED_META[editingLog.type].startSectionTitle : '⏰ 시간 설정'}</Text>
                  <Text style={styles.timeDisplay}>{formatDateTime(editTimestamp)}</Text>
                  
                  {/* Offset Buttons */}
                  <View style={styles.timeOffsetRow}>
                    <TouchableOpacity style={styles.offsetButton} onPress={() => handleOffsetTime(-30)}>
                      <Text style={styles.offsetButtonText}>-30분</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.offsetButton} onPress={() => handleOffsetTime(-10)}>
                      <Text style={styles.offsetButtonText}>-10분</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.offsetButton} onPress={() => handleOffsetTime(10)}>
                      <Text style={styles.offsetButtonText}>+10분</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.offsetButton} onPress={() => handleOffsetTime(30)}>
                      <Text style={styles.offsetButtonText}>+30분</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Hour:Min Direct Inputs */}
                  <View style={styles.timeInputRow}>
                    <TextInput
                      style={styles.timeInput}
                      value={editHour}
                      onChangeText={handleTimeHourChange}
                      keyboardType="number-pad"
                      maxLength={2}
                    />
                    <Text style={styles.timeSeparator}>:</Text>
                    <TextInput
                      style={styles.timeInput}
                      value={editMin}
                      onChangeText={handleTimeMinChange}
                      keyboardType="number-pad"
                      maxLength={2}
                    />
                  </View>
                </View>

                {isTimedType(editingLog.type) && editEndedAt !== undefined && (
                  <View style={styles.modalSection}>
                    <Text style={styles.modalSectionTitle}>{TIMED_META[editingLog.type].endSectionTitle}</Text>
                    <Text style={styles.timeDisplay}>{formatDateTime(editEndedAt)}</Text>
                    <View style={styles.timeOffsetRow}>
                      {[-30, -10, 10, 30].map(offset => (
                        <TouchableOpacity key={offset} style={styles.offsetButton} onPress={() => handleEndOffsetTime(offset)}>
                          <Text style={styles.offsetButtonText}>{offset > 0 ? '+' : ''}{offset}분</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <View style={styles.timeInputRow}>
                      <TextInput
                        style={styles.timeInput}
                        value={editEndHour}
                        onChangeText={text => {
                          const filtered = text.replace(/[^0-9]/g, '');
                          setEditEndHour(filtered);
                          if (filtered !== '') updateTimedEndTime(filtered, editEndMin);
                        }}
                        keyboardType="number-pad"
                        maxLength={2}
                      />
                      <Text style={styles.timeSeparator}>:</Text>
                      <TextInput
                        style={styles.timeInput}
                        value={editEndMin}
                        onChangeText={text => {
                          const filtered = text.replace(/[^0-9]/g, '');
                          setEditEndMin(filtered);
                          if (filtered !== '') updateTimedEndTime(editEndHour, filtered);
                        }}
                        keyboardType="number-pad"
                        maxLength={2}
                      />
                    </View>
                  </View>
                )}

                {/* 2. Values edit section (Dynamic based on LogType) */}
                {editingLog.type === 'formula' && (
                  <View style={styles.modalSection}>
                    <Text style={styles.modalSectionTitle}>🍼 수유 상세 내용</Text>
                    
                    {/* Feeding Type Selector */}
                    <View style={styles.modalTabContainer}>
                      {(['formula', 'breast', 'mixed'] as FeedingType[]).map((type) => {
                        const isSelected = editFeedingType === type;
                        return (
                          <TouchableOpacity
                            key={type}
                            style={[styles.modalTabButton, isSelected && styles.modalTabButtonActive]}
                            onPress={() => setEditFeedingType(type)}
                          >
                            <Text style={[styles.modalTabButtonText, isSelected && styles.modalTabButtonTextActive]}>
                              {type === 'formula' ? '분유' : type === 'breast' ? '모유' : '혼합'}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    {editFeedingType === 'mixed' ? (
                      /* Mixed amounts */
                      <View style={styles.modalMixedContainer}>
                        <View style={styles.modalMixedRow}>
                          <View style={styles.modalMixedCol}>
                            <Text style={styles.mixedInputLabel}>분유량 (ml)</Text>
                            <TextInput
                              style={styles.mixedInput}
                              value={editFormulaAmount}
                              onChangeText={val => setEditFormulaAmount(val.replace(/[^0-9]/g, ''))}
                              keyboardType="number-pad"
                              maxLength={3}
                            />
                          </View>
                          <Text style={styles.mixedPlus}>+</Text>
                          <View style={styles.modalMixedCol}>
                            <Text style={styles.mixedInputLabel}>모유량 (ml)</Text>
                            <TextInput
                              style={styles.mixedInput}
                              value={editBreastAmount}
                              onChangeText={val => setEditBreastAmount(val.replace(/[^0-9]/g, ''))}
                              keyboardType="number-pad"
                              maxLength={3}
                            />
                          </View>
                        </View>
                        <Text style={styles.modalMixedSumText}>
                          총 합계: {(parseInt(editFormulaAmount) || 0) + (parseInt(editBreastAmount) || 0)} ml
                        </Text>
                      </View>
                    ) : (
                      /* Single slider */
                      <View style={styles.modalSliderContainer}>
                        <BottleSlider
                          value={editAmount}
                          onChange={setEditAmount}
                        />
                      </View>
                    )}

                    {/* Temperature Picker (Only for Formula or Mixed) */}
                    {editFeedingType !== 'breast' && (
                      <View style={{ marginTop: 12 }}>
                        <Text style={styles.mixedInputLabel}>온도</Text>
                        <View style={styles.modalTempContainer}>
                          {(['warm', 'room', 'cold'] as MilkTemperature[]).map((t) => {
                            const isSelected = editTemperature === t;
                            return (
                              <TouchableOpacity
                                key={t}
                                style={[styles.modalTempButton, isSelected && styles.modalTempButtonActive]}
                                onPress={() => setEditTemperature(t)}
                              >
                                <Text style={[styles.modalTempButtonText, isSelected && styles.modalTempButtonTextActive]}>
                                  {t === 'warm' ? '따뜻' : t === 'room' ? '실온' : '차갑게'}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      </View>
                    )}
                  </View>
                )}

                {editingLog.type === 'stool' && (
                  <View style={styles.modalSection}>
                    <Text style={styles.modalSectionTitle}>💩 대변 상세 내용</Text>
                    
                    {/* Color Swatch Selector */}
                    <Text style={styles.modalSubLabel}>대변 색상</Text>
                    <View style={styles.modalColorsGrid}>
                      {(Object.keys(poopColorGuides) as StoolColor[]).map((c) => {
                        const isSelected = editStoolColor === c;
                        return (
                          <TouchableOpacity
                            key={c}
                            style={[styles.modalColorItem, isSelected && styles.modalColorItemActive]}
                            onPress={() => setEditStoolColor(c)}
                          >
                            <View style={[styles.modalColorDot, { backgroundColor: COLORS.stool[c] }]} />
                            <Text style={styles.modalColorLabel}>{poopColorGuides[c]}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    {/* Consistency picker */}
                    <Text style={[styles.modalSubLabel, { marginTop: 10 }]}>대변 형태</Text>
                    <View style={styles.modalSelectorRow}>
                      {(['soft', 'watery', 'hard'] as StoolConsistency[]).map((cons) => {
                        const isSelected = editStoolConsistency === cons;
                        return (
                          <TouchableOpacity
                            key={cons}
                            style={[styles.modalSelectorBtn, isSelected && styles.modalSelectorBtnActive]}
                            onPress={() => setEditStoolConsistency(cons)}
                          >
                            <Text style={[styles.modalSelectorBtnText, isSelected && styles.modalSelectorBtnTextActive]}>
                              {cons === 'soft' ? '보통' : cons === 'watery' ? '묽음' : '단단'}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    {/* Amount picker */}
                    <Text style={[styles.modalSubLabel, { marginTop: 10 }]}>대변 양</Text>
                    <View style={styles.modalSelectorRow}>
                      {(['small', 'medium', 'large'] as StoolAmount[]).map((amt) => {
                        const isSelected = editStoolAmount === amt;
                        return (
                          <TouchableOpacity
                            key={amt}
                            style={[styles.modalSelectorBtn, isSelected && styles.modalSelectorBtnActive]}
                            onPress={() => setEditStoolAmount(amt)}
                          >
                            <Text style={[styles.modalSelectorBtnText, isSelected && styles.modalSelectorBtnTextActive]}>
                              {amt === 'small' ? '적음' : amt === 'medium' ? '보통' : '많음'}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                )}

                {editingLog.type === 'bath' && (
                  <View style={styles.modalSection}>
                    <Text style={styles.modalSectionTitle}>🛁 목욕 상세 내용</Text>
                    <View style={styles.modalSelectorRow}>
                      {(['full', 'quick'] as BathType[]).map(type => {
                        const isSelected = editBathType === type;
                        return (
                          <TouchableOpacity key={type} style={[styles.modalSelectorBtn, isSelected && styles.modalSelectorBtnActive]} onPress={() => setEditBathType(type)}>
                            <Text style={[styles.modalSelectorBtnText, isSelected && styles.modalSelectorBtnTextActive]}>{type === 'full' ? '목욕' : '간단 씻기'}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                    <Text style={[styles.modalSubLabel, { marginTop: 14 }]}>소요 시간</Text>
                    <View style={styles.modalSelectorRow}>
                      {[5, 10, 15, 20].map(duration => {
                        const isSelected = editBathDuration === duration;
                        return (
                          <TouchableOpacity key={duration} style={[styles.modalSelectorBtn, isSelected && styles.modalSelectorBtnActive]} onPress={() => setEditBathDuration(duration)}>
                            <Text style={[styles.modalSelectorBtnText, isSelected && styles.modalSelectorBtnTextActive]}>{duration}분</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                )}

                {editingLog.type === 'weight' && (
                  <View style={styles.modalSection}>
                    <Text style={styles.modalSectionTitle}>⚖️ 체중</Text>
                    <TextInput style={styles.modalNotesInput} value={editWeight} onChangeText={value => setEditWeight(value.replace(/[^0-9.,]/g, ''))} keyboardType="decimal-pad" placeholder="예: 5.4kg" />
                  </View>
                )}

                {editingLog.type === 'temperature' && (
                  <View style={styles.modalSection}>
                    <Text style={styles.modalSectionTitle}>🌡️ 체온</Text>
                    <TextInput style={styles.modalNotesInput} value={editBodyTemp} onChangeText={value => setEditBodyTemp(value.replace(/[^0-9.,]/g, ''))} keyboardType="decimal-pad" placeholder="예: 36.8" />
                  </View>
                )}

                {editingLog.type === 'babyFood' && (
                  <View style={styles.modalSection}>
                    <Text style={styles.modalSectionTitle}>🥣 이유식</Text>
                    <Text style={styles.modalSubLabel}>메뉴</Text>
                    <TextInput style={[styles.modalNotesInput, { minHeight: 0, marginBottom: 12 }]} value={editFoodMenu} onChangeText={setEditFoodMenu} placeholder="예: 소고기 애호박 죽" placeholderTextColor={COLORS.textMuted} />
                    <Text style={styles.modalSubLabel}>먹은 양 (선택)</Text>
                    <TextInput style={[styles.modalNotesInput, { minHeight: 0, marginBottom: 8 }]} value={editFoodAmount} onChangeText={value => setEditFoodAmount(value.replace(/[^0-9.,]/g, ''))} keyboardType="decimal-pad" placeholder="예: 50" placeholderTextColor={COLORS.textMuted} />
                    <View style={[styles.modalSelectorRow, { justifyContent: 'flex-start', gap: 8 }]}>
                      {(['g', 'ml'] as BabyFoodUnit[]).map(option => {
                        const isSelected = editFoodUnit === option;
                        return (
                          <TouchableOpacity key={option} style={[styles.modalSelectorBtn, isSelected && styles.modalSelectorBtnActive]} onPress={() => setEditFoodUnit(option)} accessibilityRole="button" accessibilityLabel={option === 'g' ? '그램' : '밀리리터'} accessibilityState={{ selected: isSelected }}>
                            <Text style={[styles.modalSelectorBtnText, isSelected && styles.modalSelectorBtnTextActive]}>{option}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                    <Text style={[styles.modalSubLabel, { marginTop: 6 }]}>반응 (선택)</Text>
                    <View style={styles.modalSelectorRow}>
                      {(['good', 'normal', 'refused'] as BabyFoodReaction[]).map(option => {
                        const isSelected = editFoodReaction === option;
                        return (
                          <TouchableOpacity key={option} style={[styles.modalSelectorBtn, isSelected && styles.modalSelectorBtnActive]} onPress={() => setEditFoodReaction(isSelected ? undefined : option)}>
                            <Text style={[styles.modalSelectorBtnText, isSelected && styles.modalSelectorBtnTextActive]}>{BABY_FOOD_REACTION_LABEL[option]}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                    <TouchableOpacity
                      style={[styles.modalSelectorBtn, { flex: 0, flexBasis: 'auto', marginTop: 6 }, editFoodAllergy && styles.modalSelectorBtnActive, editFoodAllergy && { borderColor: COLORS.danger, backgroundColor: '#FFF1F1' }]}
                      onPress={() => setEditFoodAllergy(!editFoodAllergy)}
                      accessibilityRole="switch"
                      accessibilityState={{ checked: editFoodAllergy }}
                    >
                      <Text style={[styles.modalSelectorBtnText, editFoodAllergy && { color: COLORS.danger }]}>⚠️ 알레르기 반응이 의심돼요</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* 3. Notes edit section */}
                <View style={styles.modalSection}>
                  <Text style={styles.modalSectionTitle}>📝 메모 수정</Text>
                  <TextInput
                    style={styles.modalNotesInput}
                    placeholder="특이사항 메모를 입력해주세요."
                    placeholderTextColor={COLORS.textMuted}
                    value={editNotes}
                    onChangeText={setEditNotes}
                    multiline
                  />
                </View>
              </KeyboardAwareScrollView>

              {/* Action buttons */}
              <View style={styles.modalFooter}>
                <TouchableOpacity 
                  style={[styles.modalButton, styles.modalCancelBtn]} 
                  onPress={() => setEditingLog(null)}
                >
                  <Text style={styles.modalCancelBtnText}>취소</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={[styles.modalButton, styles.modalSaveBtn]} 
                  onPress={handleSaveEdit}
                  disabled={isSavingEdit}
                >
                  <Text style={styles.modalSaveBtnText}>{isSavingEdit ? '저장 중...' : '수정 완료'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  contentContainer: {
    padding: 20,
    paddingBottom: 40,
  },
  babyCard: {
    backgroundColor: COLORS.card,
    borderRadius: 24,
    padding: 20,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  babyCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  babyName: {
    flexShrink: 1,
    marginRight: 8,
    fontSize: 24,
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
    fontSize: 14,
  },
  babyInfo: {
    fontSize: 14,
    color: COLORS.textMuted,
    marginBottom: 3,
  },
  currentWeight: {
    fontSize: 16,
    color: COLORS.text,
    fontWeight: 'bold',
    marginBottom: 5,
  },
  babyBirthDate: {
    fontSize: 13,
    color: COLORS.textMuted,
    marginBottom: 12,
  },
  babyQuote: {
    fontSize: 13,
    color: COLORS.primary,
    fontWeight: '600',
    fontStyle: 'italic',
  },
  editIndicator: {
    fontSize: 12,
    color: COLORS.textMuted,
    textAlign: 'right',
    marginTop: 4,
    fontWeight: '600',
  },
  summaryContainer: {
    marginBottom: 20,
  },
  summaryCard: {
    backgroundColor: COLORS.lightPink,
    borderRadius: 20,
    padding: 16,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.02,
    shadowRadius: 5,
    elevation: 1,
  },
  summaryTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textMuted,
    marginBottom: 4,
  },
  summaryValue: {
    fontSize: 22,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  summaryUnit: {
    fontSize: 14,
    fontWeight: 'normal',
    color: COLORS.textMuted,
  },
  progressBarBg: {
    height: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
    borderRadius: 4,
    marginTop: 10,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: COLORS.primary,
    borderRadius: 4,
  },
  doubleCardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10,
  },
  halfCard: {
    flex: 1,
    marginBottom: 0,
  },
  sectionHeader: {
    fontSize: 17,
    fontWeight: 'bold',
    color: COLORS.text,
    marginTop: 15,
    marginBottom: 12,
  },
  quickActionsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  quickButton: {
    flexBasis: '47%',
    flexGrow: 1,
    borderRadius: 18,
    paddingVertical: 16,
    paddingHorizontal: 2,
    minHeight: 76,
    flexDirection: 'row',
    // 큰 글씨에서 한 줄에 안 들어가면 글자를 아이콘 아래로 내립니다.
    flexWrap: 'wrap',
    alignContent: 'center',
    columnGap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  quickButtonIcon: {
    fontSize: 24,
    marginBottom: 4,
  },
  quickButtonText: {
    color: '#30343B',
    fontWeight: 'bold',
    fontSize: 14,
  },
  timedQuickButton: {
    flexBasis: '100%',
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  // 넓은 배치(태블릿 가로) 전용 스타일입니다. 위의 휴대폰 스타일 위에 덮어씁니다.
  wideContainer: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: COLORS.background,
  },
  wideColumn: {
    backgroundColor: 'transparent',
  },
  // 세로 태블릿은 한 칸이라 가운데에 두고 지나치게 늘어나지 않게 폭을 제한합니다.
  tallColumnContent: {
    width: '100%',
    maxWidth: 820,
    alignSelf: 'center',
  },
  wideColumnContent: {
    padding: 16,
    gap: 16,
  },
  sectionHeaderWide: {
    marginTop: 0,
  },
  diaryMoreButtonWide: {
    marginTop: 0,
  },
  quickActionsContainerWide: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  // 칸이 좁아도 글자가 줄바꿈되지 않도록 아이콘을 위에, 글자를 아래에 놓습니다.
  quickButtonWide: {
    flexBasis: '48%',
    minHeight: 96,
    flexDirection: 'column',
    flexWrap: 'nowrap',
    gap: 2,
    paddingVertical: 12,
  },
  quickButtonIconWide: {
    fontSize: 34,
  },
  quickButtonTextWide: {
    fontSize: 17,
  },
  timedQuickButtonWide: {
    minHeight: 80,
  },
  timedQuickInfo: { flex: 1, minWidth: 0, marginRight: 10 },
  timedQuickTitle: { color: COLORS.text, fontWeight: 'bold', fontSize: 15 },
  timedQuickSub: { color: COLORS.textMuted, fontSize: 11, marginTop: 3 },
  timedQuickAction: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9 },
  timedQuickActionText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 12 },
  emptyContainer: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    padding: 30,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyIcon: {
    fontSize: 40,
    marginBottom: 10,
  },
  timelineLimitText: { marginTop: 12, textAlign: 'center', color: COLORS.textMuted, fontSize: 11, lineHeight: 17 },
  emptyText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 4,
  },
  emptySubText: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  timelineContainer: {
    paddingLeft: 10,
  },
  dayGroup: {
    marginBottom: 20,
  },
  dayHeader: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.textMuted,
    marginBottom: 10,
    backgroundColor: COLORS.background,
    alignSelf: 'flex-start',
    paddingRight: 10,
  },
  timelineItem: {
    flexDirection: 'row',
    marginBottom: 12,
    position: 'relative',
  },
  timelineLeft: {
    width: 66,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 12,
  },
  logTime: {
    fontSize: 10,
    color: COLORS.textMuted,
    fontWeight: '600',
    textAlign: 'center',
  },
  logDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2.5,
    borderColor: COLORS.card,
    marginTop: 6,
    zIndex: 2,
  },
  timelineLine: {
    position: 'absolute',
    top: 24,
    bottom: -16,
    width: 2,
    backgroundColor: COLORS.border,
    zIndex: 1,
  },
  logCard: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  logContent: {
    flex: 1,
  },
  logDescTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  logHighlight: {
    fontWeight: '900',
    color: COLORS.primary,
  },
  logDescSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  logNotes: {
    fontSize: 12,
    color: '#666666',
    marginTop: 6,
    fontStyle: 'italic',
  },
  logActionButtons: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionButton: {
    padding: 10,
    marginLeft: 4,
  },
  actionButtonText: {
    fontSize: 16,
    color: '#D1CFC7',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalContent: {
    backgroundColor: COLORS.card,
    borderRadius: 24,
    width: '100%',
    maxHeight: '92%',
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingBottom: 10,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  modalCloseButton: {
    padding: 6,
  },
  modalCloseText: {
    fontSize: 18,
    color: COLORS.textMuted,
    fontWeight: 'bold',
  },
  // 내용 높이만큼만 차지하다가 카드가 줄어들면 함께 줄어듭니다.
  modalScrollContainer: { flex: 0, flexShrink: 1 },
  // 가로 태블릿은 화면 높이가 낮아 수정 창 내용이 넘칩니다. 웹은 flex: 0의 기본 높이를 0으로 풀어 본문이 접히므로 기본 높이를 내용 크기로 못 박습니다.
  modalScrollContainerWide: { flexBasis: 'auto' },
  // 가로 태블릿에서 수정 창이 화면 끝까지 늘어나지 않게 폭을 제한합니다.
  modalContentWide: { maxWidth: 720, alignSelf: 'center' },
  modalScrollView: {
    marginBottom: 12,
  },
  modalSection: {
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingBottom: 16,
  },
  modalSectionTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 8,
  },
  timeDisplay: {
    fontSize: 15,
    fontWeight: 'bold',
    color: COLORS.primary,
    textAlign: 'center',
    marginVertical: 4,
  },
  timeOffsetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: 8,
  },
  offsetButton: {
    flex: 0.23,
    backgroundColor: COLORS.lightPink,
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.primary + '15',
  },
  offsetButtonText: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: 'bold',
  },
  timeInputRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  timeInput: {
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 8,
    width: 60,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.text,
    backgroundColor: COLORS.background,
  },
  timeSeparator: {
    fontSize: 18,
    fontWeight: 'bold',
    color: COLORS.textMuted,
    marginHorizontal: 8,
  },
  modalTabContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.04)',
    borderRadius: 12,
    padding: 4,
    marginBottom: 12,
  },
  modalTabButton: {
    flex: 0.33,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 8,
  },
  modalTabButtonActive: {
    backgroundColor: COLORS.card,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  modalTabButtonText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.textMuted,
  },
  modalTabButtonTextActive: {
    color: COLORS.text,
  },
  modalSliderContainer: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  modalMixedContainer: {
    backgroundColor: COLORS.background,
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalMixedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  modalMixedCol: {
    flex: 0.44,
  },
  mixedInputLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
    marginBottom: 6,
    textAlign: 'center',
  },
  mixedInput: {
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 8,
    fontSize: 15,
    fontWeight: 'bold',
    color: COLORS.primary,
    backgroundColor: COLORS.card,
    textAlign: 'center',
  },
  mixedPlus: {
    fontSize: 20,
    fontWeight: 'bold',
    color: COLORS.textMuted,
    marginTop: 15,
  },
  modalMixedSumText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.primary,
    marginTop: 12,
  },
  modalTempContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  modalTempButton: {
    flex: 0.31,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    alignItems: 'center',
    backgroundColor: COLORS.card,
  },
  modalTempButtonActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.lightPink,
  },
  modalTempButtonText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: COLORS.textMuted,
  },
  modalTempButtonTextActive: {
    color: COLORS.primary,
  },
  modalSubLabel: {
    fontSize: 12,
    fontWeight: 'bold',
    color: COLORS.textMuted,
    marginBottom: 6,
  },
  modalColorsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
  modalColorItem: {
    width: '31%',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 8,
    backgroundColor: COLORS.card,
  },
  modalColorItemActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.lightPink,
  },
  modalColorDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    marginRight: 6,
    borderWidth: 0.5,
    borderColor: 'rgba(0,0,0,0.1)',
  },
  modalColorLabel: {
    fontSize: 11,
    color: COLORS.text,
    fontWeight: '600',
  },
  modalSelectorRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  modalSelectorBtn: {
    flex: 0.31,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    alignItems: 'center',
    backgroundColor: COLORS.card,
  },
  modalSelectorBtnActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.lightPink,
  },
  modalSelectorBtnText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: COLORS.textMuted,
  },
  modalSelectorBtnTextActive: {
    color: COLORS.primary,
  },
  modalNotesInput: {
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 10,
    fontSize: 13,
    color: COLORS.text,
    backgroundColor: COLORS.background,
    minHeight: 60,
    textAlignVertical: 'top',
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 14,
  },
  modalButton: {
    flex: 0.485,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelBtn: {
    backgroundColor: 'rgba(0,0,0,0.05)',
  },
  modalCancelBtnText: {
    color: COLORS.text,
    fontWeight: 'bold',
    fontSize: 14,
  },
  modalSaveBtn: {
    backgroundColor: COLORS.primary,
  },
  modalSaveBtnText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 14,
  },
  nextFeedingCard: {
    backgroundColor: '#F3EFE8',
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.primary + '35',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  nextFeedingTitle: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: 'bold',
  },
  nextFeedingSub: {
    color: COLORS.textMuted,
    fontSize: 11,
    marginTop: 5,
  },
  // 글자를 크게 쓰면 왼쪽 설명이 줄바꿈되고 오른쪽 시각은 카드 안에 남습니다.
  nextFeedingLeft: {
    flex: 1,
    minWidth: 0,
    marginRight: 10,
  },
  nextFeedingRight: {
    flexShrink: 0,
    maxWidth: '60%',
    alignItems: 'flex-end',
  },
  nextFeedingTime: {
    color: COLORS.primary,
    fontSize: 22,
    fontWeight: 'bold',
  },
  nextFeedingRemaining: {
    color: '#62825E',
    fontSize: 11,
    fontWeight: 'bold',
    marginTop: 2,
  },
  overdueText: {
    color: '#D95D5D',
  },
  diaryHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  diaryHeaderTitle: {
    flex: 1,
  },
  diaryMoreButton: {
    paddingHorizontal: 4,
    paddingVertical: 8,
    marginTop: 15,
    marginBottom: 12,
  },
  diaryMoreText: {
    color: COLORS.primary,
    fontWeight: 'bold',
    fontSize: 13,
  },
  diaryCard: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  diaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 8,
  },
  diaryRowText: {
    flex: 1,
    color: COLORS.text,
    fontSize: 15,
    lineHeight: 22,
  },
  diaryCommentCount: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  diaryEmpty: {
    color: COLORS.textMuted,
    fontSize: 13,
    paddingVertical: 6,
  },
  diaryWriteButton: {
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: COLORS.lightPink,
    borderWidth: 1,
    borderColor: COLORS.primary + '55',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    paddingHorizontal: 12,
  },
  diaryWriteText: {
    color: COLORS.primary,
    fontWeight: 'bold',
    fontSize: 14,
  },
  nextTimeModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'center',
    padding: 24,
  },
  nextTimeModalCard: {
    backgroundColor: COLORS.card,
    borderRadius: 22,
    padding: 22,
  },
  nextTimeModalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  nextTimeModalDesc: {
    color: COLORS.textMuted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 8,
  },
  nextTimeInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 22,
  },
  nextTimeInput: {
    width: 82,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    borderRadius: 14,
    paddingVertical: 12,
    textAlign: 'center',
    fontSize: 24,
    fontWeight: 'bold',
    color: COLORS.primary,
  },
  nextTimeColon: {
    fontSize: 26,
    fontWeight: 'bold',
    color: COLORS.text,
    marginHorizontal: 12,
  },
  nextTimeAutoButton: {
    alignItems: 'center',
    paddingVertical: 11,
    marginBottom: 16,
  },
  nextTimeAutoText: {
    color: COLORS.textMuted,
    fontSize: 13,
    textDecorationLine: 'underline',
  },
});
