import React, { useState } from 'react';
import { ConfirmModal } from './ConfirmModal';
import { View, Text, StyleSheet, Modal, Pressable, FlatList, TouchableWithoutFeedback, Image } from 'react-native';

const iconEdit = require('../../assets/icon-edit.png');
const iconTrash = require('../../assets/icon-trash.png');

export interface OperationHistoryItem {
  id: string;
  sourceId: string;
  expected?: string;
  series?: boolean;
  scheduleOnly?: boolean;
  date: string;
  comment: string;
  description: string;
  amount: string;
}

interface CellHistoryModalProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  total: string;
  dateRange: string;
  history: OperationHistoryItem[];
  onAdd?: () => void;
  onEditItem: (id: string) => void;
  onConfirmItem: (id: string, date: string) => string | null;
  onDeleteItem: (id: string) => string | null;
}

export const CellHistoryModal: React.FC<CellHistoryModalProps> = ({
  visible,
  onClose,
  dateRange,
  history,
  onAdd,
  title,
  total,
  onEditItem,
  onDeleteItem,
  onConfirmItem,
}) => {
  const [error, setError] = useState('');
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [showSchedules, setShowSchedules] = useState(false);
  const schedules = history.filter(item => item.scheduleOnly);
  const pending = pendingId && history.find(item => item.id === pendingId);
  return (
    <Modal onRequestClose={onClose} visible={visible} transparent={true} animationType="fade">
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback>
            <View style={styles.container}>
              
              <Text style={styles.headerTitle} numberOfLines={2}>{title}</Text>
              <Text style={styles.period}>{dateRange}</Text>
              <Text style={styles.total}>Итого {total} ₽</Text>
              <FlatList
                style={styles.listContainer}
                data={showSchedules && schedules.length ? schedules : history.filter(item => !item.scheduleOnly)}
                ListFooterComponent={schedules.length ? (
                  <Pressable style={styles.post} onPress={() => setShowSchedules(!showSchedules)}>
                    <Text style={styles.primaryButtonText}>{showSchedules ? 'К операциям периода' : 'Другие расписания статьи'}</Text>
                  </Pressable>
                ) : undefined}
                keyExtractor={item => item.id}
                ListEmptyComponent={<Text style={styles.emptyState}>За выбранный период операций нет</Text>}
                renderItem={({ item }) => (
                    <View style={styles.historyItem}>
                      
                      {/* Дата и Сумма */}
                      <View style={styles.itemLeft}>
                        <View style={styles.itemTopRow}>
                          <Text style={styles.itemDate}>{item.date.slice(0, 5)}{'\n'}{item.date.slice(6)}</Text>
                          <View style={styles.amountBox}>
                            <Text style={styles.itemAmount} numberOfLines={1} adjustsFontSizeToFit>{item.amount}</Text>
                          </View>
                        </View>
                        {!!item.description && <Text style={styles.itemComment}>{item.description}</Text>}
                        {!!item.comment && <Text style={styles.itemComment}>{item.comment}</Text>}
                        {item.expected && (
                          <Pressable style={styles.post} onPress={() => {
                            setPosting(true); setError(''); setPendingId(item.id);
                          }}>
                            <Text style={styles.primaryButtonText}>Провести</Text>
                          </Pressable>
                        )}
                      </View>

                      {/* Кнопки действий (выровнены по высоте с суммой) */}
                      {onAdd && <View style={styles.itemActions}>
                        <Pressable style={styles.iconActionButton} accessibilityRole="button" accessibilityLabel="Редактировать" onPress={() => onEditItem(item.sourceId)}>
                          <Image source={iconEdit} style={styles.actionIconImage} resizeMode="contain" />
                        </Pressable>
                        <Pressable style={styles.iconActionButton} accessibilityRole="button" accessibilityLabel="Удалить" onPress={() => { setPosting(false); setError(''); setPendingId(item.id); }}>
                          <Image source={iconTrash} style={styles.actionIconImage} resizeMode="contain" />
                        </Pressable>
                      </View>}

                    </View>
                )}
              />

              {!!error && <Text style={{ color: '#BD4E4E' }}>{error}</Text>}
              <View style={styles.actionsGrid}>
                  {onAdd && <Pressable style={styles.primaryButton} onPress={onAdd}>
                    <Text style={styles.primaryButtonText}>Добавить операцию</Text>
                  </Pressable>}
                
                  <Pressable style={styles.secondaryButton} onPress={onClose}>
                   <Text style={styles.secondaryButtonText}>Закрыть</Text>
                  </Pressable>
              </View>

            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
      <ConfirmModal visible={visible && !!pending} title={posting ? 'Провести операцию?' : pending && pending.series ? 'Удалить серию?' : 'Удалить операцию?'}
        destructive={!posting}
        message={pending ? [pending.date, pending.amount, pending.description, pending.comment,
          posting ? 'Баланс счета изменится.' : pending.series ? 'Отменятся все повторения и напоминания. Проведенные операции сохранятся.' : '']
          .filter(Boolean).join(' · ') : ''}
        confirmText={posting ? 'Провести' : 'Удалить'} onCancel={() => setPendingId(null)}
        onConfirm={() => {
          if (pending) setError((posting && pending.expected ? onConfirmItem(pending.sourceId, pending.expected)
            : onDeleteItem(pending.sourceId)) ?? '');
          setPendingId(null);
        }} />
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { 
    flex: 1, 
    backgroundColor: 'rgba(0, 0, 0, 0.4)', 
    justifyContent: 'center', 
    alignItems: 'center' 
  },
  container: { 
    width: 350,
    maxWidth: '94%',
    maxHeight: '80%', 
    backgroundColor: '#FFFFFF', 
    borderRadius: 20, 
    padding: 20, 
    borderWidth: 1, 
    borderColor: '#D9D9D9', 
    shadowColor: '#000', 
    shadowOffset: { width: 0, height: 4 }, 
    shadowOpacity: 0.25, 
    shadowRadius: 4, 
    elevation: 5 
  },
  headerTitle: { 
    fontSize: 15, 
    fontWeight: '600', 
    color: '#000000', 
    textAlign: 'center', 
    marginBottom: 4
  },
  period: { textAlign: 'center', fontSize: 14 },
  total: { color: '#116F63', fontWeight: '600', textAlign: 'center', marginVertical: 12, fontSize: 16 },
  listContainer: { marginBottom: 20, maxHeight: 300, flexGrow: 0, flexShrink: 1 },
  emptyState: { textAlign: 'center', paddingVertical: 10 },

  // Строка истории
  historyItem: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'flex-start', // Выравниваем по верхнему краю
    marginBottom: 16 
  },
  itemLeft: { 
    flex: 1, 
    paddingRight: 16 // Отступ от кнопок
  },
  itemTopRow: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    marginBottom: 4,
    gap: 8
  },
  
  // Дата (увеличили ширину)
  itemDate: { 
    fontSize: 14, 
    fontWeight: '600', 
    color: '#000000', 
    width: 45, textAlign: 'center'
  },
  
  // Блок с суммой
  amountBox: { 
    flex: 1, // Занимает все доступное пространство
    height: 45, 
    backgroundColor: '#D9D9D9', 
    borderRadius: 16, 
    paddingHorizontal: 12, 
    justifyContent: 'center',
  },
  itemAmount: { 
    fontSize: 18, 
    fontWeight: '600', 
    color: '#000000' 
  },
  
  itemComment: { 
    fontSize: 13, 
    fontWeight: '400', 
    color: '#555555',
  },
  
  // Кнопки-иконки
  itemActions: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    gap: 6 
  },
  iconActionButton: { 
    width: 40, 
    height: 42, 
    backgroundColor: '#D9D9D9', 
    borderRadius: 8, 
    justifyContent: 'center', 
    alignItems: 'center' 
  },
  actionIconImage: {
    width: 24, 
    height: 24,
  },

  post: { backgroundColor: '#116F63', padding: 8, marginTop: 6, borderRadius: 8 },
  actionsGrid: {
    gap: 12, // <--- Отступ между кнопками
  },
  primaryButton: {
    width: '100%', // <--- На всю ширину
    height: 63,
    backgroundColor: '#116F63',
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
    textAlign: 'center', // <--- Текст по центру
  },
  secondaryButton: {
    width: '100%', // <--- На всю ширину
    height: 63,
    backgroundColor: '#D9D9D9',
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000000',
    textAlign: 'center', // <--- Текст по центру
  },
});
