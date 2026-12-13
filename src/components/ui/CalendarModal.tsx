import React, { useState } from 'react';
import { View, Text, StyleSheet, Modal, Pressable, TouchableWithoutFeedback, ScrollView } from 'react-native';

import { weekdays } from '../../utils/schedule';

export interface CalendarModalProps {
  value?: Date | null;
  minimumDate?: Date;
  maximumDate?: Date;
  visible: boolean;
  onClose: () => void;
  onSave: (date: Date) => void;
}

const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];

export const CalendarModal = (props: CalendarModalProps) =>
  props.visible ? <Calendar {...props} /> : null;

function dayStart(date?: Date | null) {
  if (!date || !Number.isFinite(date.getTime())) return undefined;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function Calendar({ value, minimumDate, maximumDate, onClose, onSave }: CalendarModalProps) {
  const today = new Date();
  const min = dayStart(minimumDate);
  const max = dayStart(maximumDate);
  const initial = dayStart(value) ?? new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const [selectedDate, setSelectedDate] = useState(
    min && initial < min ? min : max && initial > max ? max : initial
  );
  const [viewDate, setViewDate] = useState(selectedDate);
  const allowed = (date: Date) => (!min || date >= min) && (!max || date <= max);
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();

  const canGoBack = !min || new Date(year, month, 0) >= min;
  const canGoForward = !max || new Date(year, month + 1, 1) <= max;

  // Логика перелистывания
  const handlePrevMonth = () => {
    setViewDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setViewDate(new Date(year, month + 1, 1));
  };

  // Генерация сетки
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayOfMonth = new Date(year, month, 1).getDay();
  const startOffset = firstDayOfMonth === 0 ? 6 : firstDayOfMonth - 1; // Пн = 0
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  const days = [];

  // Дни прошлого месяца
  for (let i = startOffset - 1; i >= 0; i--) {
    days.push({ day: daysInPrevMonth - i, isCurrentMonth: false });
  }

  // Дни текущего месяца
  for (let i = 1; i <= daysInMonth; i++) {
    days.push({ day: i, isCurrentMonth: true });
  }

  // Дни следующего месяца
  const totalCells = days.length > 35 ? 42 : 35;
  const nextMonthDaysNeeded = totalCells - days.length;
  for (let i = 1; i <= nextMonthDaysNeeded; i++) {
    days.push({ day: i, isCurrentMonth: false });
  }

  const handleSave = () => {
    if (!allowed(selectedDate)) return;
    onSave(selectedDate);
    onClose();
  };

  return (
    <Modal visible onRequestClose={onClose} transparent={true} animationType="fade">
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback>
            <View style={styles.container}>
              <ScrollView showsVerticalScrollIndicator={false}>

                {/* Шапка с перелистыванием */}
                <View style={styles.header}>
                  <Pressable disabled={!canGoBack} onPress={handlePrevMonth} hitSlop={10} style={styles.arrowButton}>
                    <Text style={styles.arrowText}>{'<'}</Text>
                  </Pressable>

                  <Text style={styles.title}>
                    {MONTHS[month]} {year}
                  </Text>

                  <Pressable disabled={!canGoForward} onPress={handleNextMonth} hitSlop={10} style={styles.arrowButton}>
                    <Text style={styles.arrowText}>{'>'}</Text>
                  </Pressable>
                </View>

                <View style={styles.grid}>
                  {weekdays.map(label => <Text style={styles.weekday} key={label}>{label}</Text>)}
                </View>
                <View style={styles.grid}>
                  {days.map((item, index) => {
                    const isSelected = item.isCurrentMonth &&
                                       selectedDate?.getDate() === item.day &&
                                       selectedDate?.getMonth() === month &&
                                       selectedDate?.getFullYear() === year;

                    const isToday = item.isCurrentMonth && today.getDate() === item.day &&
                      today.getMonth() === month && today.getFullYear() === year;
                    const date = new Date(year, month, item.day);
                    const disabled = !item.isCurrentMonth || !allowed(date);

                    return (
                      <Pressable
                        key={index}
                        disabled={disabled}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSelected, disabled }}
                        onPress={() => setSelectedDate(date)}
                        style={[
                          styles.dayCell,
                          isSelected && styles.selectedDayCell,
                          isToday && styles.currentDayCell,
                          disabled && styles.disabledDayCell
                        ]}
                      >
                        <Text style={[
                          styles.dayText,
                          isSelected && styles.selectedDayText,
                          disabled && styles.disabledDayText
                        ]}>
                          {item.day}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.actions}>
                  <Pressable style={styles.cancelButton} onPress={onClose}>
                    <Text style={styles.cancelButtonText}>Отмена</Text>
                  </Pressable>
                  <Pressable disabled={!allowed(selectedDate)} style={styles.saveButton} onPress={handleSave}>
                    <Text style={styles.saveButtonText}>Сохранить</Text>
                  </Pressable>
                </View>

              </ScrollView>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    width: 320,
    maxWidth: '98%',
    maxHeight: '94%',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    marginTop: 8,
    paddingHorizontal: 8,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    color: '#000000',
  },
  arrowButton: {
    padding: 4,
  },
  arrowText: {
    fontSize: 24,
    color: '#116F63',
    fontWeight: '600',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: '100%',
  },
  weekday: { width: '14.28%', color: '#116F63', textAlign: 'center', fontWeight: '600' },
  dayCell: {
    width: '13.28%',
    height: 40,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: '0.5%',
    marginVertical: 4,
    borderWidth: 1,
    borderColor: '#116F63',
    backgroundColor: 'transparent',
  },
  selectedDayCell: {
    backgroundColor: '#116F63',
  },
  currentDayCell: {
    borderWidth: 2,
    borderColor: '#12A58B',
  },
  disabledDayCell: {
    backgroundColor: 'rgba(246, 248, 252, 0.3)',
    borderColor: 'rgba(17, 111, 99, 0.3)',
  },
  dayText: {
    fontSize: 20,
    fontWeight: '600',
    color: '#000000',
  },
  selectedDayText: {
    color: '#FFFFFF',
  },
  disabledDayText: {
    color: 'rgba(0, 0, 0, 0.3)',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 24,
    paddingHorizontal: 8,
  },
  cancelButton: {
    width: '48%',
    height: 39,
    backgroundColor: '#E5F0ED',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelButtonText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#116F63',
  },
  saveButton: {
    width: '48%',
    height: 39,
    backgroundColor: '#116F63',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#2D871F',
  },
  saveButtonText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#FFFFFF',
  },
});
