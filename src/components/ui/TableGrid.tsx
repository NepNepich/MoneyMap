import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { CellHistoryModal } from './CellHistoryModal';
import { EditOperationModal } from './EditOperationModal';
import { AddOperationModal } from './AddOperationModal';
import { LoanModal } from './LoanModal';
import { DepositModal } from './DepositModal';
import { parseAmountToKopeyks, formatKopecks } from '../../utils/money';

import {
  articles,
  useOperations,
  toIsoDate,
} from '../../context/OperationsContext';

import type {
  Operation,
} from '../../context/OperationsContext';



interface TableGridProps {
  startDate: Date;
  viewType?: 'Неделя' | 'Месяц' | 'Квартал' | 'Год';
  isFact?: boolean;
  planName: string;
}


export const TableGrid: React.FC<TableGridProps> = ({
   startDate,
   viewType = 'Месяц',
   isFact = true,
   planName,
  }) => {
  
  const {
    operations,
    addOperation,
    updateOperation,
    deleteOperation,
  } = useOperations();

  
  const isCurrentPeriod = (
    periodStart: Date,
    periodEnd: Date
  ): boolean => {
    const today = new Date();

    const currentDate = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate()
    );

    const start = new Date(
      periodStart.getFullYear(),
      periodStart.getMonth(),
      periodStart.getDate()
    );

    const end = new Date(
      periodEnd.getFullYear(),
      periodEnd.getMonth(),
      periodEnd.getDate()
    );

    return currentDate >= start && currentDate <= end;
  };


  // Состояния для модальных окон
  const [isHistoryVisible, setIsHistoryVisible] = useState(false);
  const [isEditVisible, setIsEditVisible] = useState(false);
  const [isAddVisible, setIsAddVisible] = useState(false);
  const [isLoanVisible, setIsLoanVisible] = useState(false);
  const [isDepositVisible, setIsDepositVisible] = useState(false);
  
  // Данные выбранной ячейки
  const [selectedCell, setSelectedCell] = useState<{ 
    articleId: string; 
    articleName: string; 
    startDate: Date; 
    endDate: Date; 
    label: string 
  } | null>(null);
  
  const [editingOperation, setEditingOperation] = useState<Operation | null>(null);

  const fixedColWidth = 120;
  const dataColWidth = 100;

  // Генерация колонок
  const columns: { label: string; start: Date; end: Date }[] = [];
  
  if (viewType === 'Неделя') {
    const months = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
    for (let i = 0; i < 12; i++) {
      const start = new Date(startDate);
      start.setDate(startDate.getDate() + i * 7);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      columns.push({ 
        label: `${start.getDate()} ${months[start.getMonth()]}\n${end.getDate()} ${months[end.getMonth()]}`, 
        start, 
        end 
      });
    }
  } else if (viewType === 'Месяц') {
    const months = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
    for (let i = 0; i < 12; i++) {
      const mIndex = (startDate.getMonth() + i) % 12;
      const y = startDate.getFullYear() + Math.floor((startDate.getMonth() + i) / 12);
      const start = new Date(y, mIndex, 1);
      const end = new Date(y, mIndex + 1, 0);
      columns.push({ label: `${months[mIndex]}\n${y}`, start, end });
    }
  } else if (viewType === 'Квартал') {
    const quarters = ['I кв', 'II кв', 'III кв', 'IV кв'];
    const currentQuarter = Math.floor(startDate.getMonth() / 3);
    for (let i = 0; i < 12; i++) {
      const qIndex = (currentQuarter + i) % 4;
      const y = startDate.getFullYear() + Math.floor((currentQuarter + i) / 4);
      const start = new Date(y, qIndex * 3, 1);
      const end = new Date(y, (qIndex + 1) * 3, 0);
      columns.push({ label: `${quarters[qIndex]}\n${y}`, start, end });
    }
  } else {
    for (let i = 0; i < 12; i++) {
      const y = startDate.getFullYear() + i;
      columns.push({ 
        label: `${y}`, 
        start: new Date(y, 0, 1), 
        end: new Date(y, 11, 31) 
      });
    }
  }

  // Вычисление суммы в ячейке
  const getCellSum = (articleId: string, colStart: Date, colEnd: Date, showFact: boolean) => {
    const relevantOps = operations.filter(op => {
      const opDate = new Date(op.date);
      return (
        (op.planName ?? 'Основной план') === planName &&
        op.articleId === articleId &&
        op.isFact === showFact &&
        opDate >= colStart &&
        opDate <= colEnd
      );
    });
    
    if (relevantOps.length === 0) return '—';
    
    let totalKopecks = 0;

    for (const operation of relevantOps) {
      const kopecks = parseAmountToKopeyks(operation.amount);

      if (kopecks === null) {
        return 'Ошибка суммы';
      }

      totalKopecks += kopecks;

      if (!Number.isSafeInteger(totalKopecks)) {
        return 'Сумма слишком велика';
      }
    }

    return formatKopecks(totalKopecks).replace('.', ',');
  };

  // Цвет текста в зависимости от типа и значения
  const getValueColor = (val: string, isPlan: boolean, isBalanceRow: boolean) => {
    if (val === '—') return '#000000';
    if (isBalanceRow) {
      const num = parseFloat(val.replace(/[^\d.-]/g, ''));
      return num < 0 ? '#BD4E4E' : '#16805B'; // Красный если минус, иначе зеленый
    }
    if (isPlan) return '#848080';
    return '#2D871F';
  };

  // Обработчик клика по ячейке
  const handleCellPress = (articleId: string, articleName: string, start: Date, end: Date, label: string) => {
    if (articleName === 'Взятие займа' || articleName === 'Баланс') {
      setIsLoanVisible(true);
      return;
    }
    if (articleName === 'Депозиты') {
      setIsDepositVisible(true);
      return;
    }
    
    setSelectedCell({ articleId, articleName, startDate: start, endDate: end, label });
    setIsHistoryVisible(true);
  };

  // Фильтрация и сортировка истории
  const historyForCell = selectedCell 
    ? operations
        .filter(op => {
          const opDate = new Date(op.date);
          return (
            (op.planName ?? 'Основной план') === planName &&
            op.articleId === selectedCell.articleId &&
            op.isFact === isFact &&
            opDate >= selectedCell.startDate &&
            opDate <= selectedCell.endDate
          );
        })
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    : [];



const handleAddOperation = (data: {
  amount: string;
  comment: string;
  isFact: boolean;
  date: string;
  articleName: string;
  regularity?: string;
}) => {
  if (!selectedCell) return;

  addOperation({
    articleId: selectedCell.articleId,
    date: toIsoDate(
      data.date,
      selectedCell.startDate.getFullYear()
    ),
    amount: data.amount,
    comment: data.comment,
    isFact: data.isFact,
    regularity: data.regularity,
    planName: planName,
  });

  setIsAddVisible(false);
};



  // Редактирование
  const handleEditClick = (opId: string) => {
    const op = operations.find(o => o.id === opId);
    if (op) {
      setEditingOperation(op);
      setIsEditVisible(true);
    }
  };

  // 8. Сохранение отредактированной операции
  
  const handleSaveEdit = (
    newAmount: string,
    newComment: string
  ) => {
    if (!editingOperation) return;

    updateOperation(editingOperation.id, {
      amount: newAmount,
      comment: newComment,
    });
  };


  // 9. Удаление операции

  const handleDeleteOperation = (opId: string) => {
    deleteOperation(opId);
  };


  return (
    <>
      <ScrollView showsVerticalScrollIndicator={false} style={styles.verticalScroll}>
        <View style={styles.tableRow}>
          
          <View style={[styles.fixedColumn, { width: fixedColWidth }]}>
            <View style={styles.headerCellName}><Text style={styles.headerText}>Статья</Text></View>
            {articles.map((article, index) => {
              let textColor = '#000000';
              if (article.type === 'header') textColor = '#2D871F';
              if (article.type === 'header_expense') textColor = '#BD4E4E';
              if (article.type === 'balance') textColor = '#16805B'; // Зеленый для баланса
              if (article.type === 'deposit') textColor = '#5B6AAD';
              
              const isEven = index % 2 === 0;
              
              return (
                <View key={article.id} style={[styles.cellName, { backgroundColor: isEven ? '#FFFFFF' : '#F3F9F3' }]}>
                  <Text style={[styles.cellNameText, { color: textColor }]} numberOfLines={2}>
                    {article.name}
                  </Text>
                </View>
              );
            })}
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={true} nestedScrollEnabled={true} style={styles.horizontalScroll}>
            <View>
              <View style={styles.headerRow}>
                {columns.map((col, index) => {
                  const isCurrent = isCurrentPeriod(col.start, col.end);
                  return (
                    <View 
                      key={index} 
                      style={[
                        styles.headerCellDate, 
                        { width: dataColWidth },
                        isCurrent && styles.currentColumnHeader // Выделение заголовка
                      ]}
                    >
                      <Text style={[styles.headerDateText, isCurrent && { color: '#16805B', fontWeight: '700' }]}>
                        {col.label}
                      </Text>
                    </View>
                  );
                })}
              </View>
              
              {articles.map((article, index) => {
                const isEven = index % 2 === 0;
                const isBalanceRow = article.type === 'balance';
                
                return (
                  <View key={article.id} style={styles.dataRow}>
                    {columns.map((col, colIndex) => {
                      const val = getCellSum(article.id, col.start, col.end, isFact);
                      const color = getValueColor(val, !isFact, isBalanceRow);
                      const isCurrent = isCurrentPeriod(col.start, col.end); // <--- ПРОВЕРКА

                      return (
                        <Pressable 
                          key={colIndex} 
                          style={[
                            styles.cellValue, 
                            { width: dataColWidth, backgroundColor: isEven ? '#FFFFFF' : '#F3F9F3' },
                            isCurrent && styles.currentColumnCell // <--- ДОБАВЛЯЕМ СТИЛЬ
                          ]}
                          onPress={() => handleCellPress(article.id, article.name, col.start, col.end, col.label)}
                        >
                          <Text style={[styles.cellValueText, { color }]}>{val}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                );
              })}
            </View>
          </ScrollView>
        </View>
      </ScrollView>

      {/* Модальные окна */}
      <CellHistoryModal
        visible={isHistoryVisible}
        onClose={() => setIsHistoryVisible(false)}
        dateRange={selectedCell?.label.replace('\n', ' - ') || ''}
        history={historyForCell.map(op => ({
          id: op.id,
          date: op.date.split('-').reverse().slice(0, 2).join('.'),
          comment: op.comment,
          amount: `${op.amount} ₽`
        }))}
        onAdd={() => setIsAddVisible(true)}
        onEdit={() => console.log('Редактировать')}
        onSave={() => console.log('Сохранить')}
        onEditItem={handleEditClick}
        onDeleteItem={handleDeleteOperation}
      />

      <EditOperationModal
        visible={isEditVisible}
        onClose={() => setIsEditVisible(false)}
        initialData={editingOperation ? { 
          amount: editingOperation.amount, 
          comment: editingOperation.comment, 
          date: editingOperation.date 
        } : null}
        articleName={selectedCell?.articleName || ''}
        onSave={handleSaveEdit}
      />

      {selectedCell && (
        <AddOperationModal
          visible={isAddVisible}
          onClose={() => setIsAddVisible(false)}
          articleName={selectedCell.articleName}
          initialIsFact={isFact}
          initialDate={`${selectedCell.startDate.getDate()}.${selectedCell.startDate.getMonth() + 1}.${selectedCell.startDate.getFullYear()}`}
          onSave={handleAddOperation}
        />
      )}

      <LoanModal 
        visible={isLoanVisible}
        onClose={() => setIsLoanVisible(false)}
        onSave={(data) => {
          console.log('Данные займа:', data);
          setIsLoanVisible(false);
        }}
      />

      <DepositModal 
        visible={isDepositVisible}
        onClose={() => setIsDepositVisible(false)}
        onSave={(data) => {
          console.log('Депозит:', data);
          setIsDepositVisible(false);
        }}
      />
    </>
  );
};

const styles = StyleSheet.create({
  verticalScroll: { flex: 1, backgroundColor: '#FFFFFF' },
  tableRow: { flexDirection: 'row' },
  fixedColumn: { borderRightWidth: 1, borderColor: '#B0B0B0' },
  headerCellName: { height: 50, justifyContent: 'center', alignItems: 'center', borderBottomWidth: 1, borderColor: '#B0B0B0' },
  cellName: { height: 40, justifyContent: 'center', paddingLeft: 8, borderBottomWidth: 1, borderColor: '#B0B0B0' },
  cellNameText: { fontSize: 16, fontWeight: '600' },
  horizontalScroll: { flex: 1 },
  headerRow: { flexDirection: 'row', height: 50, borderBottomWidth: 1, borderColor: '#B0B0B0' },
  headerCellDate: { justifyContent: 'center', alignItems: 'center', borderRightWidth: 1, borderColor: '#B0B0B0' },
  headerText: { fontSize: 20, fontWeight: '600', color: '#000000' },
  headerDateText: { fontSize: 14, fontWeight: '600', textAlign: 'center', color: '#000000', lineHeight: 18 },
  dataRow: { flexDirection: 'row' },
  cellValue: { height: 40, justifyContent: 'center', alignItems: 'center', borderRightWidth: 1, borderBottomWidth: 1, borderColor: '#B0B0B0' },
  cellValueText: { fontSize: 16, fontWeight: '600' },

  // Стили для выделения текущего периода
  currentColumnHeader: {
    backgroundColor: '#E8F5E9', // Светло-зеленый фон для заголовка
  },
  currentColumnCell: {
    backgroundColor: '#E8F5E9', // Светло-зеленый фон для ячеек
  },
});