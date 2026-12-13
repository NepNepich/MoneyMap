import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput, Image } from 'react-native';
import { CalendarModal } from './CalendarModal';
import { FormModal, styles } from './FormModal';
import { SelectModal } from './SelectModal';
import {
  localDateKey, displayDate, parseDate, weekdays, frequencies, units,
  type Frequency, type RecurrenceRule, type Ending, type RepeatUnit,
} from '../../utils/schedule';

const iconCalendar = require('../../assets/icon-calendar-green.png');
const iconChevronDown = require('../../assets/icon-chevron-down.png');
const modes = [...Object.keys(frequencies) as Frequency[], 'custom'] as const;
const endings = { never: 'Никогда', date: 'До даты', count: 'После N раз' };
const number = (text: string) => /^\d+$/.test(text) && Number.isSafeInteger(Number(text)) ? Number(text) : 0;

export interface RecurrenceModalProps {
  visible: boolean;
  value?: RecurrenceRule;
  startDate?: Date;
  onClose: () => void;
  onSave: (rule: RecurrenceRule) => void;
}

export const RecurrenceModal = (props: RecurrenceModalProps) =>
  props.visible ? <Recurrence {...props} /> : null;

function Recurrence({ value, startDate, onClose, onSave }: RecurrenceModalProps) {
  const prior = value?.custom ? value : undefined;
  const initial = parseDate(prior?.startDate) ?? startDate ?? new Date();
  const [start, setStart] = useState(initial);
  const [mode, setMode] = useState<Frequency | 'custom'>(prior ? 'custom' : value?.frequency ?? 'none');
  const [unit, setUnit] = useState<RepeatUnit>(value && value.frequency !== 'none' ? value.frequency : 'monthly');
  const [interval, setIntervalText] = useState(String(prior?.interval ?? 1));
  const [week, setWeek] = useState(prior?.frequency === 'weekly' ? prior.weekdays : [initial.getDay() || 7]);
  const [month, setMonth] = useState(prior?.frequency === 'monthly' ? prior.monthDays : [initial.getDate()]);
  const [ending, setEnding] = useState<Ending['kind']>(prior?.end.kind ?? 'never');
  const [endDate, setEndDate] = useState(prior?.end.kind === 'date' ? prior.end.endDate : '');
  const [count, setCount] = useState(prior?.end.kind === 'count' ? String(prior.end.occurrenceCount) : '1');
  const [picker, setPicker] = useState<'start' | 'end' | 'mode' | 'unit' | null>(null);
  const [error, setError] = useState('');
  const closePicker = () => { setPicker(null); setError(''); };

  const save = () => {
    if (mode !== 'custom') {
      onSave({ custom: false, frequency: mode, interval: 1 });
      onClose();
      return;
    }
    if (!number(interval)) return setError('Укажите целый интервал больше нуля');
    if (unit === 'weekly' && !week.length) return setError('Выберите дни недели');
    if (unit === 'monthly' && !month.length) return setError('Выберите дни месяца');

    let end: Ending = { kind: 'never' };
    if (ending === 'date') {
      if (!parseDate(endDate) || endDate < localDateKey(start)) {
        return setError('Выберите дату окончания не раньше начала');
      }
      end = { kind: 'date', endDate };
    } else if (ending === 'count') {
      if (!number(count)) return setError('Укажите целое число повторений больше нуля');
      end = { kind: 'count', occurrenceCount: number(count) };
    }
    const base = { custom: true as const, interval: number(interval), startDate: localDateKey(start), end };
    if (unit === 'weekly') onSave({ ...base, frequency: unit, weekdays: week });
    else if (unit === 'monthly') onSave({ ...base, frequency: unit, monthDays: month });
    else onSave({ ...base, frequency: unit });
    onClose();
  };

  const weekly = unit === 'weekly';
  const days = weekly ? week : month;
  const toggle = (day: number) => {
    const next = days.includes(day) ? days.filter(n => n !== day) : [...days, day].sort((a, b) => a - b);
    (weekly ? setWeek : setMonth)(next);
    setError('');
  };
  const modeLabel = (key: typeof modes[number]) => key === 'custom' ? 'Настроить самостоятельно' : frequencies[key];

  return (
    <FormModal title="Настроить регулярность" onClose={onClose} onSave={save} error={error}
      dialogs={<>
        <SelectModal visible={picker === 'mode'} title="Регулярность" items={modes} selectedKey={mode}
          getKey={key => key} getLabel={modeLabel} onSelect={setMode} onClose={closePicker} />
        <SelectModal visible={picker === 'unit'} title="Период" items={Object.keys(units) as RepeatUnit[]}
          selectedKey={unit} getKey={key => key} getLabel={key => units[key]} onSelect={setUnit} onClose={closePicker} />
        <CalendarModal visible={picker === 'start' || picker === 'end'}
          value={picker === 'start' ? start : parseDate(endDate) ?? start}
          minimumDate={picker === 'end' ? start : undefined} onClose={closePicker}
          onSave={date => picker === 'start' ? setStart(date) : setEndDate(localDateKey(date))} />
      </>}
    >
      <Pressable style={styles.inputPressable} onPress={() => setPicker('mode')}>
        <Text style={styles.inputText}>{modeLabel(mode)}</Text>
        <Image source={iconChevronDown} style={local.chevron} resizeMode="contain" />
      </Pressable>
      {(mode === 'monthly' || mode === 'yearly' || (mode === 'custom' && (unit === 'monthly' || unit === 'yearly'))) && (
        <Text style={styles.inputLabel}>Если выбранной даты нет в месяце, повторение пропускается.</Text>
      )}
      {mode === 'custom' && (
        <>
          <Text style={styles.inputLabel}>Дата начала</Text>
          <Pressable style={styles.inputPressable} onPress={() => setPicker('start')}>
            <Text style={styles.inputText}>{displayDate(localDateKey(start))}</Text>
            <Image source={iconCalendar} style={styles.icon} />
          </Pressable>
          <Text style={styles.inputLabel}>Повторять с интервалом</Text>
          <View style={local.row}>
            <View style={[styles.inputPressable, local.counter]}>
              <Pressable hitSlop={6} onPress={() => setIntervalText(String(Math.max(1, number(interval) - 1)))}>
                <Text style={local.sign}>−</Text>
              </Pressable>
              <TextInput style={local.value} keyboardType="number-pad" value={interval}
                accessibilityLabel="Интервал" onChangeText={setIntervalText} />
              <Pressable hitSlop={6} onPress={() => setIntervalText(String(Math.min(Number.MAX_SAFE_INTEGER, number(interval) + 1)))}>
                <Text style={local.sign}>+</Text>
              </Pressable>
            </View>
            <Pressable style={[styles.inputPressable, local.counter]} onPress={() => setPicker('unit')}>
              <Text style={styles.inputText}>{units[unit]}</Text>
              <Image source={iconChevronDown} style={local.chevron} resizeMode="contain" />
            </Pressable>
          </View>
          {(weekly || unit === 'monthly') && (
            <>
              <Text style={styles.inputLabel}>{weekly ? 'Дни недели' : 'Дни месяца'}</Text>
              <View style={local.grid}>
                {Array.from({ length: weekly ? 7 : 31 }, (_, i) => {
                  const active = days.includes(i + 1);
                  return (
                    <Pressable key={i} style={[local.day, active && local.active]}
                      accessibilityRole="checkbox" accessibilityState={{ checked: active }} onPress={() => toggle(i + 1)}>
                      <Text style={active ? styles.saveButtonText : styles.cancelButtonText}>{weekly ? weekdays[i] : i + 1}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}
          <Text style={styles.inputLabel}>Окончание повторения</Text>
          <View style={local.row}>
            {(Object.keys(endings) as Ending['kind'][]).map(kind => (
              <Pressable key={kind} style={ending === kind ? styles.saveButton : styles.cancelButton}
                onPress={() => { setEnding(kind); setError(''); }}>
                <Text style={ending === kind ? styles.saveButtonText : styles.cancelButtonText}>{endings[kind]}</Text>
              </Pressable>
            ))}
          </View>
          {ending === 'date' && (
            <Pressable style={styles.inputPressable} onPress={() => setPicker('end')}>
              <Text style={styles.inputText}>{displayDate(endDate) || 'Выберите дату окончания'}</Text>
              <Image source={iconCalendar} style={styles.icon} />
            </Pressable>
          )}
          {ending === 'count' && (
            <TextInput style={styles.input} value={count} onChangeText={setCount} keyboardType="number-pad"
              accessibilityLabel="Число повторений" placeholder="Число повторений" />
          )}
        </>
      )}
    </FormModal>
  );
}

const local = StyleSheet.create({
  chevron: { width: 12, height: 12 },
  row: { flexDirection: 'row', gap: 6, marginBottom: 12 },
  counter: { flex: 1, height: 42, marginBottom: 0 },
  value: { flex: 1, minWidth: 0, width: 0, textAlign: 'center', color: '#000000', fontSize: 14, paddingVertical: 0 },
  sign: { color: '#116F63', fontSize: 18 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 12 },
  day: { width: '13.28%', marginHorizontal: '0.5%', marginVertical: 2, height: 36,
    alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: '#E5F0ED' },
  active: { backgroundColor: '#116F63' },
});
