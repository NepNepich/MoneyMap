
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Image,
  ScrollView,
  BackHandler,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { useAccounts, formatAccountBalance } from '../../context/AccountsContext';
import { useOperations } from '../../context/OperationsContext';
import { displayDate, localDateKey } from '../../utils/schedule';
import { articleBalance } from '../../utils/operationTotals';
import { IconButton } from './IconButton';
import { CalendarModal } from './CalendarModal';
import { ViewTypeModal } from './ViewTypeModal';
import { mainPlanId } from '../../utils/finance';
import type { planSummary } from '../../utils/table';
import { FormModal } from './FormModal';
import { ConfirmModal } from './ConfirmModal';
import { AddPlanModal } from './AddPlanModal';

const iconCalendar = require('../../assets/icon-calendar.png');
const iconLayers = require('../../assets/icon-layers.png');
const iconChevron = require('../../assets/icon-chevron.png');

interface TopPanelProps {
  selectedDate: Date;
  isFact: boolean;
  viewType: 'Неделя' | 'Месяц' | 'Квартал' | 'Год';
  forecast: ReturnType<typeof planSummary>;
  onMenuPress: () => void;
  onDateChange: (date: Date) => void;
  onViewChange: (
    viewType: 'Неделя' | 'Месяц' | 'Квартал' | 'Год'
  ) => void;
  onIsFactChange: (isFact: boolean) => void;
}


export const TopPanel: React.FC<TopPanelProps> = ({
  selectedDate,
  isFact,
  viewType,
  forecast,
  onMenuPress,
  onDateChange,
  onViewChange,
  onIsFactChange,
}) => {
  const { totalBalanceKopecks } = useAccounts();
  const { articles, operations, plans, activePlanId, getPlan, selectPlan, savePlan, deletePlan } = useOperations();
  const active = getPlan(activePlanId);
  const [dialog, setDialog] = useState<'list' | 'manage' | 'create' | 'rename' | 'delete' | null>(null);
  const [error, setError] = useState('');
  const close = () => setDialog(null);
  const [anchor, setAnchor] = useState({ top: 0, left: 0, width: 0 });
  useEffect(() => {
    if (dialog !== 'list') return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      setDialog(null);
      return true;
    });
    return () => back.remove();
  }, [dialog]);
  const summary = (type: 'credit' | 'deposit') => {
    const total = articleBalance(type, articles, operations, activePlanId, isFact);
    return typeof total === 'number' ? formatAccountBalance(total) : total;
  };

  const [isCalendarVisible, setIsCalendarVisible] =
    useState(false);

  const [isViewTypeVisible, setIsViewTypeVisible] =
    useState(false);

  const cards = isFact ? [
    ['Баланс', formatAccountBalance(totalBalanceKopecks)],
    ['Накопления', summary('deposit')],
    ['Задолженность', summary('credit')],
  ] : [
    ['Доходы', forecast.income + ' ₽'],
    ['Расходы', forecast.expense + ' ₽'],
    ['Разница', forecast.difference + ' ₽'],
  ];

  return (
    <>
      <LinearGradient
        colors={['#2BB673', '#116F63']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={styles.container}
      >
        {/* ЗАГОЛОВОК */}
        <View style={styles.header}>
          <Text style={styles.title}>Таблица</Text>
          <IconButton onPress={onMenuPress} />
        </View>

        {/* ПЕРВЫЙ РЯД */}
        <View style={styles.filtersRow}>
          {/* КАЛЕНДАРЬ */}
          <Pressable
            style={styles.buttonWideLeft}
            onPress={() => setIsCalendarVisible(true)}
          >
            <View style={styles.buttonContent}>
              <Image
                source={iconCalendar}
                style={styles.icon}
                resizeMode="contain"
              />

              <Text style={styles.filterText} numberOfLines={1} adjustsFontSizeToFit>
                {displayDate(localDateKey(selectedDate))}
              </Text>
            </View>

            <Image
              source={iconChevron}
              style={styles.chevronIcon}
              resizeMode="contain"
            />
          </Pressable>

          {/* ВИД ТАБЛИЦЫ */}
          <Pressable
            style={styles.buttonNarrowRight}
            onPress={() => setIsViewTypeVisible(true)}
          >
            <Text style={styles.filterText} numberOfLines={1} adjustsFontSizeToFit>{viewType}</Text>

            <Image
              source={iconChevron}
              style={styles.chevronIcon}
              resizeMode="contain"
            />
          </Pressable>
        </View>

        {/* ВТОРОЙ РЯД */}
        <View
          style={styles.filtersRow}
          onLayout={({ nativeEvent: { layout } }) => {
            setAnchor({ top: layout.y + layout.height, left: layout.x, width: layout.width });
          }}
        >
          <View style={styles.planWrapper}>

            {/* КНОПКА ВЫБРАННОГО ПЛАНА */}
            <Pressable
              style={[
                styles.buttonWideLeft,
                { width: '100%' },
                dialog === 'list' && styles.buttonWideActive,
              ]}
              accessibilityRole="button"
              accessibilityState={{ expanded: dialog === 'list' }}
              accessibilityHint="Удерживайте для управления выбранным планом"
              onLongPress={active ? () => setDialog('manage') : undefined}
              onPress={() => { setError(''); setDialog(dialog === 'list' ? null : 'list'); }}
            >
              <View style={styles.buttonContent}>
                <Image
                  source={iconLayers}
                  style={styles.icon}
                  resizeMode="contain"
                />

                <Text
                  style={styles.filterText}
                  numberOfLines={1}
                >
                  {active?.name ?? 'Выберите план'}
                </Text>
              </View>

              <Image
                source={iconChevron}
                style={[
                  styles.chevronIcon,
                  dialog === 'list' && {
                    transform: [{ rotate: '180deg' }],
                  },
                ]}
                resizeMode="contain"
              />
            </Pressable>

          </View>

          {/* ПЕРЕКЛЮЧАТЕЛЬ ФАКТ / ПЛАН */}
          <Pressable
            style={styles.buttonNarrowRight}
            onPress={() => onIsFactChange(!isFact)}
          >
            <Text style={styles.filterText}>
              {isFact ? 'Факт' : 'План'}
            </Text>
          </Pressable>
        </View>

        {/* КАРТОЧКИ */}
        <View style={styles.cardsRow}>
          {cards.map(([label, amount]) => (
            <View key={label} style={styles.card}>
              <Text style={styles.cardLabel} numberOfLines={1} adjustsFontSizeToFit>{label}</Text>
              <Text style={styles.cardValue} numberOfLines={1} adjustsFontSizeToFit>{amount}</Text>
            </View>
          ))}
        </View>
      </LinearGradient>

      {/* КАЛЕНДАРЬ */}
      <CalendarModal
        value={selectedDate}
        visible={isCalendarVisible}
        onClose={() => setIsCalendarVisible(false)}
        onSave={(date) => {
          onDateChange(date);
        }}
      />

      {/* ВЫБОР ВИДА ТАБЛИЦЫ */}
      <ViewTypeModal
        visible={isViewTypeVisible}
        onClose={() => setIsViewTypeVisible(false)}
        currentValue={viewType}
        onSelect={onViewChange}
      />

      {/* Список поверх таблицы, чтобы вся его высота принимала нажатия. */}
      {dialog === 'list' && (
        <View style={styles.planOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Закрыть список планов" />
          <View pointerEvents="box-none" style={[styles.planBounds, anchor]}>
            <View style={styles.dropdownContainer}>
              <ScrollView style={styles.plansScroll} showsVerticalScrollIndicator={false}>
                {plans.map(plan => (
                  <Pressable
                    key={plan.id}
                    style={styles.planItem}
                    onPress={() => {
                      const problem = selectPlan(plan.id);
                      if (problem) {
                        setError(problem);
                        return;
                      }
                      onIsFactChange(false);
                      close();
                    }}
                  >
                    <Text style={styles.planItemText} numberOfLines={1}>{plan.name}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              {!!error && <Text accessibilityRole="alert" style={styles.planError}>{error}</Text>}
              <View style={styles.divider} />
              <Pressable style={styles.createPlanButton} onPress={() => setDialog('create')}>
                <Text style={styles.createPlanText}>Создать план</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
      {dialog === 'manage' && active && (
        <FormModal title={active.name} onClose={close} cancelText="Закрыть">
          <Pressable style={styles.createPlanButton} onPress={() => setDialog('rename')}>
            <Text style={styles.createPlanText}>Переименовать</Text>
          </Pressable>
          {active.id !== mainPlanId && (
            <Pressable style={styles.createPlanButton} onPress={() => setDialog('delete')}>
              <Text style={[styles.createPlanText, { color: '#BD4E4E' }]}>Удалить план</Text>
            </Pressable>
          )}
        </FormModal>
      )}
      <AddPlanModal visible={dialog === 'create' || dialog === 'rename'} onClose={close}
        initialName={dialog === 'rename' ? active?.name : undefined}
        onSave={name => {
          const problem = savePlan(name, dialog === 'rename' ? activePlanId : undefined);
          if (!problem && dialog === 'create') onIsFactChange(false);
          return problem;
        }}
      />
      <ConfirmModal visible={dialog === 'delete'} title="Удалить план?" destructive
        message={`Удалить «${active?.name}» и выбрать основной план? Удалить можно только пустой план. Счета и фактические операции сохранятся.`}
        confirmText="Удалить" onCancel={close}
        onConfirm={() => {
          const problem = deletePlan(activePlanId);
          if (problem) { setError(problem); setDialog('list'); }
          else close();
        }}
      />
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 20,
    paddingTop: 40,
    paddingBottom: 20,
    zIndex: 10,
  },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },

  title: {
    fontSize: 40,
    fontWeight: '600',
    color: '#FFFFFF',
  },

  filtersRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 10,
  },

  buttonWideLeft: {
    width: '65%',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 16,
    height: 71,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },

  buttonWideActive: {
    backgroundColor: '#4A9A7E',
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },

  buttonNarrowRight: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 16,
    height: 71,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },

  buttonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },

  icon: {
    width: 24,
    height: 24,
  },

  filterText: {
    flexShrink: 1,
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
  },

  chevronIcon: {
    width: 24,
    height: 24,
  },

  planWrapper: {
    width: '65%',
    position: 'relative',
    zIndex: 100,
  },

  planOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 100,
  },

  planBounds: {
    position: 'absolute',
    bottom: 0,
  },

  planError: {
    color: '#FFFFFF',
    paddingVertical: 6,
  },

  dropdownContainer: {
    position: 'absolute',
    width: '65%',
    maxHeight: '100%',
    backgroundColor: '#4A9A7E',
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    padding: 12,
    paddingTop: 8,
    zIndex: 999,
    elevation: 10,
  },

  plansScroll: {
    maxHeight: 280,
    flexShrink: 1,
  },

  planItem: {
    width: '100%',
    height: 60,
    backgroundColor: '#E5F0ED',
    borderRadius: 16,
    justifyContent: 'center',
    paddingHorizontal: 16,
    marginBottom: 8,
  },

  planItemText: {
    fontSize: 20,
    fontWeight: '500',
    color: '#116F63',
  },

  divider: {
    height: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.15)',
    width: '100%',
    marginVertical: 8,
  },

  createPlanButton: {
    width: '100%',
    height: 54,
    backgroundColor: '#E5F0ED',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },

  createPlanText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#116F63',
  },

  cardsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
    gap: 8,
  },

  card: {
    flex: 1,
    backgroundColor: '#E5F0ED',
    borderRadius: 16,
    padding: 12,
    borderWidth: 2,
    borderColor: '#D9D9D9',
  },

  cardLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#116F63',
    marginBottom: 4,
  },

  cardValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#000000',
  },
});
