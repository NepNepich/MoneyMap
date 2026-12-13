import React, { useState } from 'react';
import { View, Text, Switch, Pressable, TextInput, Image } from 'react-native';
import { CalendarModal } from './CalendarModal';
import { TimePickerModal } from './TimePickerModal';
import { notificationAvailable } from '../../utils/localNotifications';
import { FormModal, styles } from './FormModal';
import { localDateKey, displayDate, displayTime, parseDate, validTime, type NotificationSettings } from '../../utils/schedule';

const iconCalendar = require('../../assets/icon-calendar-green.png');
const iconClock = require('../../assets/icon-clock.png');

export interface NotificationSettingsModalProps {
  visible: boolean;
  value?: NotificationSettings;
  onClose: () => void;
  onSave: (settings: NotificationSettings) => void;
}

export const NotificationSettingsModal = (props: NotificationSettingsModalProps) =>
  props.visible ? <Settings {...props} /> : null;

function Settings({ value, onSave, onClose }: NotificationSettingsModalProps) {
  const [enabled, setEnabled] = useState(value?.enabled ?? false);
  const [message, setMessage] = useState(value?.message ?? '');
  const [startDate, setStart] = useState(value?.startDate ?? null);
  const [endDate, setEnd] = useState(value?.endDate ?? null);
  const [time, setTime] = useState(value?.time ?? { hours: 9, minutes: 0 });
  const [picker, setPicker] = useState<'start' | 'end' | 'time' | null>(null);
  const [error, setError] = useState('');
  const closePicker = () => { setPicker(null); setError(''); };

  const save = () => {
    if (enabled && ((startDate && !parseDate(startDate)) || (endDate && !parseDate(endDate)))) {
      return setError('Проверьте даты уведомлений');
    }
    if (enabled && endDate && startDate && endDate < startDate) {
      return setError('Дата окончания раньше даты начала');
    }
    if (!validTime(time)) return setError('Выберите корректное время');
    onSave({ enabled, message, startDate, endDate, time });
    onClose();
  };

  return (
    <FormModal title="Настройка уведомлений" onClose={onClose} onSave={save} error={error}
      dialogs={<>
        <CalendarModal visible={picker === 'start' || picker === 'end'}
          value={parseDate(picker === 'start' ? startDate : endDate)}
          minimumDate={picker === 'end' ? parseDate(startDate) : undefined}
          onClose={closePicker}
          onSave={date => (picker === 'start' ? setStart : setEnd)(localDateKey(date))} />
        <TimePickerModal visible={picker === 'time'} value={time} onSave={setTime} onClose={closePicker} />
      </>}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <Text style={styles.inputLabel}>Уведомления</Text>
        <Switch accessibilityLabel="Уведомления" value={enabled} trackColor={{ true: '#116F63' }}
          onValueChange={next => { setEnabled(next); setError(''); }} />
      </View>
      {enabled && (
        <>
          <Text style={styles.inputLabel}>
            {notificationAvailable
              ? 'Напоминания действуют до перезапуска приложения. Для длинных серий открывайте приложение регулярно.'
              : 'В этой сборке системные уведомления недоступны. Настройки сохранятся только в памяти.'}
          </Text>
          <Text style={styles.inputLabel}>Текст уведомления</Text>
          <TextInput style={styles.input} value={message} onChangeText={setMessage} placeholder="Введите комментарий" />
          {(['start', 'end'] as const).map(target => {
            const date = target === 'start' ? startDate : endDate;
            return (
              <View key={target}>
                <Text style={styles.inputLabel}>{target === 'start' ? 'Дата начала' : 'Дата окончания'}</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Pressable style={[styles.inputPressable, { flex: 1 }]} onPress={() => setPicker(target)}>
                    <Text style={[styles.inputText, !date && styles.placeholder]}>{date ? displayDate(date) : 'Выберите дату'}</Text>
                    <Image source={iconCalendar} style={styles.icon} />
                  </Pressable>
                  {date && (
                    <Pressable hitSlop={6} accessibilityLabel="Очистить дату" onPress={() => {
                      (target === 'start' ? setStart : setEnd)(null);
                      setError('');
                    }}><Text style={styles.title}>×</Text></Pressable>
                  )}
                </View>
              </View>
            );
          })}
          <Text style={styles.inputLabel}>Время уведомления</Text>
          <Pressable style={styles.inputPressable} onPress={() => setPicker('time')}>
            <Text style={styles.inputText}>{displayTime(time)}</Text>
            <Image source={iconClock} style={styles.icon} />
          </Pressable>
        </>
      )}
    </FormModal>
  );
}
