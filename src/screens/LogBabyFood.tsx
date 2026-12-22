import React, { useMemo, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { COLORS } from '../theme/colors';
import { KeyboardAwareScrollView } from '../components/KeyboardAwareScrollView';
import { BabyFoodLog, BabyFoodReaction, BabyFoodUnit, BabyLogEntry } from '../types';
import {
  BABY_FOOD_COLOR,
  BABY_FOOD_REACTION_LABEL,
  parseBabyFoodInput,
  recentBabyFoodMenus,
} from '../utils/babyFood';

interface LogBabyFoodProps {
  logs: BabyLogEntry[];
  onAddLog: (log: Omit<BabyFoodLog, 'id'>) => Promise<unknown>;
  onNavigate: (screen: 'dashboard') => void;
}

const UNITS: BabyFoodUnit[] = ['g', 'ml'];
const REACTIONS: BabyFoodReaction[] = ['good', 'normal', 'refused'];

export const LogBabyFood: React.FC<LogBabyFoodProps> = ({ logs, onAddLog, onNavigate }) => {
  const [menu, setMenu] = useState('');
  const [amountText, setAmountText] = useState('');
  const [unit, setUnit] = useState<BabyFoodUnit>('g');
  const [reaction, setReaction] = useState<BabyFoodReaction | undefined>(undefined);
  const [allergy, setAllergy] = useState(false);
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  // 같은 순간에 두 번 눌러도 한 번만 저장하도록 상태보다 먼저 바뀌는 ref로 막습니다.
  const savingRef = useRef(false);

  const recentMenus = useMemo(() => recentBabyFoodMenus(logs), [logs]);

  const handleSave = async () => {
    if (savingRef.current) return;
    const parsed = parseBabyFoodInput({ menu, amountText, unit, reaction, allergy });
    if (!parsed.ok) {
      Alert.alert('이유식 확인', parsed.message);
      return;
    }
    savingRef.current = true;
    setIsSaving(true);
    try {
      const saved = await onAddLog({ type: 'babyFood', ...parsed.fields, timestamp: Date.now(), notes: notes.trim() || undefined });
      if (saved) onNavigate('dashboard');
      else Alert.alert('저장 실패', '이유식 기록을 저장하지 못했습니다.');
    } catch {
      Alert.alert('저장 실패', '이유식 기록을 저장하지 못했습니다.');
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  return (
    <KeyboardAwareScrollView
      containerStyle={styles.container}
      contentContainerStyle={styles.content}
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={() => onNavigate('dashboard')} style={styles.backButton} accessibilityRole="button" accessibilityLabel="뒤로"><Text style={styles.backText}>‹</Text></TouchableOpacity>
        <Text style={styles.title}>이유식 기록</Text><View style={styles.backButton} />
      </View>
      <View style={styles.card}>
        <Text style={styles.emoji}>🥣</Text>
        <Text style={styles.label}>메뉴</Text>
        <TextInput style={styles.menuInput} value={menu} onChangeText={setMenu} placeholder="예: 소고기 애호박 죽" placeholderTextColor={COLORS.textMuted} autoFocus />
        {recentMenus.length > 0 && (
          <View style={styles.chipRow}>
            {recentMenus.map(recent => (
              <TouchableOpacity key={recent} style={styles.chip} onPress={() => setMenu(recent)} accessibilityRole="button" accessibilityLabel={`최근 메뉴 ${recent}`}>
                <Text style={styles.chipText} numberOfLines={2}>{recent}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        <Text style={styles.label}>먹은 양 (선택)</Text>
        <View style={styles.inputRow}>
          <TextInput style={styles.amountInput} value={amountText} onChangeText={value => setAmountText(value.replace(/[^0-9.,]/g, ''))} placeholder="예: 50" placeholderTextColor={COLORS.textMuted} keyboardType="decimal-pad" />
          <View style={styles.unitRow}>
            {UNITS.map(option => {
              const selected = unit === option;
              return (
                <TouchableOpacity key={option} style={[styles.unitButton, selected && styles.selectedButton]} onPress={() => setUnit(option)} accessibilityRole="button" accessibilityLabel={option === 'g' ? '그램' : '밀리리터'} accessibilityState={{ selected }}>
                  <Text style={[styles.optionText, selected && styles.selectedText]}>{option}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <Text style={styles.label}>반응 (선택)</Text>
        <View style={styles.reactionRow}>
          {REACTIONS.map(option => {
            const selected = reaction === option;
            return (
              <TouchableOpacity key={option} style={[styles.reactionButton, selected && styles.selectedButton]} onPress={() => setReaction(selected ? undefined : option)} accessibilityRole="button" accessibilityState={{ selected }}>
                <Text style={[styles.optionText, selected && styles.selectedText]}>{BABY_FOOD_REACTION_LABEL[option]}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity style={[styles.allergyButton, allergy && styles.allergyButtonActive]} onPress={() => setAllergy(!allergy)} accessibilityRole="switch" accessibilityState={{ checked: allergy }}>
          <Text style={[styles.allergyText, allergy && styles.allergyTextActive]}>⚠️ 알레르기 반응이 의심돼요</Text>
        </TouchableOpacity>
        {allergy && <Text style={styles.allergyHint}>두드러기나 구토가 심하면 병원에 문의해 주세요.</Text>}

        <Text style={styles.label}>메모 (선택)</Text>
        <TextInput style={styles.notes} value={notes} onChangeText={setNotes} placeholder="새로 시도한 재료 등을 적어두세요." placeholderTextColor={COLORS.textMuted} multiline />
      </View>
      <TouchableOpacity style={[styles.saveButton, isSaving && styles.disabled]} onPress={handleSave} disabled={isSaving}>
        <Text style={styles.saveText}>{isSaving ? '저장 중...' : '이유식 기록 저장하기'}</Text>
      </TouchableOpacity>
    </KeyboardAwareScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 20, paddingBottom: 140 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  backButton: { width: 44, height: 44, justifyContent: 'center' },
  backText: { fontSize: 36, color: COLORS.text },
  title: { fontSize: 20, fontWeight: 'bold', color: COLORS.text },
  card: { backgroundColor: COLORS.card, borderRadius: 22, padding: 20, borderWidth: 1, borderColor: COLORS.border, marginBottom: 20 },
  emoji: { fontSize: 42, textAlign: 'center', marginBottom: 18 },
  label: { fontSize: 13, fontWeight: 'bold', color: COLORS.text, marginBottom: 8 },
  menuInput: { minHeight: 54, borderWidth: 1.5, borderColor: COLORS.border, borderRadius: 14, paddingHorizontal: 16, fontSize: 18, fontWeight: 'bold', color: COLORS.text, backgroundColor: COLORS.background, marginBottom: 12 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10 },
  chip: { maxWidth: '100%', paddingVertical: 8, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1.5, borderColor: BABY_FOOD_COLOR, backgroundColor: COLORS.background, marginRight: 8, marginBottom: 8 },
  chipText: { fontSize: 13, fontWeight: 'bold', color: COLORS.text },
  inputRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 22 },
  amountInput: { flex: 1, minWidth: 0, minHeight: 54, borderWidth: 1.5, borderColor: COLORS.border, borderRadius: 14, paddingHorizontal: 16, fontSize: 22, fontWeight: 'bold', color: COLORS.text, backgroundColor: COLORS.background },
  unitRow: { flexDirection: 'row', marginLeft: 10 },
  unitButton: { minWidth: 52, minHeight: 54, borderRadius: 14, borderWidth: 1.5, borderColor: COLORS.border, backgroundColor: COLORS.card, alignItems: 'center', justifyContent: 'center', marginLeft: 6 },
  reactionRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 22 },
  reactionButton: { flex: 0.32, minHeight: 48, paddingHorizontal: 4, borderRadius: 14, borderWidth: 1.5, borderColor: COLORS.border, backgroundColor: COLORS.card, alignItems: 'center', justifyContent: 'center' },
  selectedButton: { borderColor: BABY_FOOD_COLOR, backgroundColor: COLORS.lightMint },
  optionText: { fontSize: 13, fontWeight: 'bold', color: COLORS.textMuted, textAlign: 'center' },
  selectedText: { color: COLORS.text },
  allergyButton: { minHeight: 50, borderRadius: 14, borderWidth: 1.5, borderColor: COLORS.border, backgroundColor: COLORS.card, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  allergyButtonActive: { borderColor: COLORS.danger, backgroundColor: '#FFF1F1' },
  allergyText: { fontSize: 14, fontWeight: 'bold', color: COLORS.textMuted },
  allergyTextActive: { color: COLORS.danger },
  allergyHint: { color: COLORS.danger, fontSize: 13, fontWeight: 'bold', marginBottom: 14 },
  notes: { minHeight: 90, borderWidth: 1.5, borderColor: COLORS.border, borderRadius: 14, padding: 14, color: COLORS.text, backgroundColor: COLORS.background, textAlignVertical: 'top' },
  saveButton: { minHeight: 56, borderRadius: 18, backgroundColor: BABY_FOOD_COLOR, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.55 },
  saveText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
});
