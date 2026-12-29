
import React, { useCallback, useMemo, useState } from 'react';
import { AppState, View, StyleSheet, Text } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { localDateKey, parseDate } from '../utils/schedule';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TopPanel } from '../components/ui/TopPanel';
import { TableGrid } from '../components/ui/TableGrid';
import { useMenu } from '../context/MenuContext';

import { useOperations } from '../context/OperationsContext';
import { getTableRows } from '../utils/articles';
import { tablePeriods, tableCells, planSummary } from '../utils/table';

export const TableScreen: React.FC = () => {
  const { openMenu } = useMenu();

  const [error, setError] = useState('');
  const { preferences, savePreferences, activePlanId, articles, operations, schedules } = useOperations();
  const { viewType, startDate } = preferences;
  const [today, setToday] = useState(() => localDateKey(new Date()));
  const selectedDate = useMemo(() => parseDate(startDate ?? today) ?? new Date(), [startDate, today]);

  useFocusEffect(useCallback(() => {
    if (startDate) return;

    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(timer);
      const now = new Date();
      setToday(localDateKey(now));
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = setTimeout(refresh, midnight.getTime() - now.getTime());
    };
    refresh();
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => {
      clearTimeout(timer);
      listener.remove();
    };
  }, [startDate]));

  // Факт / План
  const [isFact, setIsFact] = useState(true);

  const showAdjustments = isFact && operations.some(op => op.type === 'adjustment');
  const rows = useMemo(() => getTableRows(articles, showAdjustments), [articles, showAdjustments]);
  const columns = useMemo(() => tablePeriods(selectedDate, viewType), [selectedDate, viewType]);
  const cells = useMemo(() => tableCells(rows, columns, operations, activePlanId, isFact, schedules),
    [rows, columns, operations, activePlanId, isFact, schedules]);

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={['top']}
    >
      <View style={styles.container}>

        <TopPanel
          selectedDate={selectedDate}
          isFact={isFact}
          viewType={viewType}
          forecast={planSummary(rows, cells[0])}
          onMenuPress={openMenu}
          onDateChange={date => setError(savePreferences({ startDate: localDateKey(date) }) ?? '')}
          onViewChange={value => setError(savePreferences({ viewType: value }) ?? '')}
          onIsFactChange={setIsFact}
        />

        {!!error && <Text accessibilityRole="alert" style={{ color: '#BD4E4E', padding: 8 }}>{error}</Text>}
        <TableGrid
          rows={rows}
          columns={columns}
          cells={cells}
          viewType={viewType}
          isFact={isFact}
        />

      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },

  container: {
    flex: 1,
  },
});
