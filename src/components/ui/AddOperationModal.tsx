
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  TouchableWithoutFeedback,
  TextInput,
  Image,
  ScrollView,
} from 'react-native';

import { CalendarModal } from './CalendarModal';
import { CustomRegularityModal } from './CustomRegularityModal';
import {
  parseAmountToKopeyks,
  formatKopecks,
} from '../../utils/money';

const iconCalendarSmall = require('../../assets/icon-calendar-green.png');
const iconChevronRight = require('../../assets/icon-chevron-right.png');
const iconChevronDown = require('../../assets/icon-chevron-down.png');

const REGULARITY_OPTIONS = [
  'Каждый месяц',
  'Каждую неделю',
  'Каждый день',
  'Настраиваемый',
];

interface AddOperationModalProps {
  visible: boolean;
  onClose: () => void;
  articleName: string;
  initialIsFact?: boolean;
  initialDate: string;

  articleOptions?: string[];
  allowArticleSelection?: boolean;

  onSave: (data: {
    amount: string;
    comment: string;
    isFact: boolean;
    date: string;
    regularity?: string;
    articleName: string;
  }) => void;
}

export const AddOperationModal: React.FC<AddOperationModalProps> = ({
  visible,
  onClose,
  articleName,
  initialDate,
  initialIsFact = true,
  articleOptions = [],
  allowArticleSelection = false,
  onSave,
}) => {
  const [isFact, setIsFact] = useState(initialIsFact);
  const [comment, setComment] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(initialDate);
  const [amountError, setAmountError] = useState('');

  const [isCalendarVisible, setIsCalendarVisible] = useState(false);

  const [regularity, setRegularity] = useState('Каждый месяц');
  const [isRegularityOpen, setIsRegularityOpen] = useState(false);
  const [isCustomRegularityVisible, setIsCustomRegularityVisible] =
    useState(false);

  // Выбор статьи
  const [selectedArticle, setSelectedArticle] = useState(articleName);
  const [isArticleOpen, setIsArticleOpen] = useState(false);
  const [articleError, setArticleError] = useState('');

  // Сброс формы при открытии
  useEffect(() => {
    if (visible) {
      setComment('');
      setAmount('');
      setAmountError('');
      setArticleError('');
      setDate(initialDate);
      setIsFact(initialIsFact);

      setRegularity('Каждый месяц');
      setIsRegularityOpen(false);

      setSelectedArticle(articleName);
      setIsArticleOpen(false);
    }
  }, [visible, initialDate, initialIsFact, articleName]);

  // Сохранение операции
  const handleSave = () => {
    const currentArticle = allowArticleSelection
      ? selectedArticle
      : articleName;

    if (!currentArticle.trim()) {
      setArticleError('Выберите статью');
      return;
    }

    const kopecks = parseAmountToKopeyks(amount);

    if (kopecks === null || kopecks <= 0) {
      setAmountError(
        'Введите сумму больше нуля, не более двух знаков после запятой'
      );
      return;
    }

    setAmountError('');
    setArticleError('');

    onSave({
      amount: formatKopecks(kopecks),
      comment,
      isFact,
      date,
      regularity,
      articleName: currentArticle,
    });

    onClose();
  };

  // Выбор регулярности
  const handleSelectRegularity = (option: string) => {
    if (option === 'Настраиваемый') {
      setIsCustomRegularityVisible(true);
    } else {
      setRegularity(option);
    }

    setIsRegularityOpen(false);
  };

  // Выбор статьи
  const handleSelectArticle = (article: string) => {
    setSelectedArticle(article);
    setIsArticleOpen(false);
    setArticleError('');
  };

  return (
    <>
      <Modal
        visible={visible}
        transparent={true}
        animationType="fade"
        onRequestClose={onClose}
      >
        <TouchableWithoutFeedback onPress={onClose}>
          <View style={styles.overlay}>
            <TouchableWithoutFeedback>
              <View style={styles.container}>
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  nestedScrollEnabled={true}
                  keyboardShouldPersistTaps="handled"
                >
                  {/* ЗАГОЛОВОК */}
                  <View style={styles.headerWithLine}>
                    <Text style={styles.title}>
                      Добавить операцию
                    </Text>
                  </View>

                  {/* ПЛАН И СТАТЬЯ */}
                  <View style={styles.infoRow}>
                    <View style={styles.infoColumnLeft}>
                      <Text style={styles.infoLabel}>План</Text>
                      <Text style={styles.infoLabel}>Статья</Text>
                    </View>

                    <View style={styles.infoColumnRight}>
                      <Text style={styles.infoValue}>
                        Основной
                      </Text>

                      {allowArticleSelection ? (
                        <Pressable
                          style={styles.articleSelector}
                          onPress={() =>
                            setIsArticleOpen(!isArticleOpen)
                          }
                        >
                          <Text style={styles.infoValue}>
                            {selectedArticle || 'Выберите статью'}
                          </Text>

                          <Image
                            source={iconChevronDown}
                            style={styles.chevronIcon}
                            resizeMode="contain"
                          />
                        </Pressable>
                      ) : (
                        <Text style={styles.infoValue}>
                          {articleName}
                        </Text>
                      )}
                    </View>
                  </View>

                  {/* ВЫПАДАЮЩИЙ СПИСОК СТАТЕЙ */}
                  {allowArticleSelection && isArticleOpen && (
                    <ScrollView
                      style={styles.articleDropdown}
                      nestedScrollEnabled={true}
                      keyboardShouldPersistTaps="handled"
                    >
                      {articleOptions.map((article) => (
                        <Pressable
                          key={article}
                          style={styles.dropdownItem}
                          onPress={() =>
                            handleSelectArticle(article)
                          }
                        >
                          <Text style={styles.dropdownText}>
                            {article}
                          </Text>
                        </Pressable>
                      ))}
                    </ScrollView>
                  )}

                  {articleError !== '' && (
                    <Text style={styles.errorText}>
                      {articleError}
                    </Text>
                  )}

                  {/* ТИП ОПЕРАЦИИ */}
                  <Text style={styles.inputLabel}>
                    Тип операции
                  </Text>

                  <View style={styles.toggleContainer}>
                    <Pressable
                      style={[
                        styles.toggleButton,
                        isFact && styles.toggleButtonActive,
                      ]}
                      onPress={() => setIsFact(true)}
                    >
                      <Text
                        style={[
                          styles.toggleText,
                          isFact && styles.toggleTextActive,
                        ]}
                      >
                        Фактическая
                      </Text>
                    </Pressable>

                    <Pressable
                      style={[
                        styles.toggleButton,
                        !isFact && styles.toggleButtonActive,
                      ]}
                      onPress={() => setIsFact(false)}
                    >
                      <Text
                        style={[
                          styles.toggleText,
                          !isFact && styles.toggleTextActive,
                        ]}
                      >
                        Плановая
                      </Text>
                    </Pressable>
                  </View>

                  {/* ДАТА */}
                  <Text style={styles.inputLabel}>
                    Дата операции
                  </Text>

                  <Pressable
                    style={styles.dateInput}
                    onPress={() => setIsCalendarVisible(true)}
                  >
                    <Text style={styles.dateText}>
                      {date}
                    </Text>

                    <Image
                      source={iconCalendarSmall}
                      style={styles.smallIcon}
                      resizeMode="contain"
                    />
                  </Pressable>

                  {/* КОММЕНТАРИЙ */}
                  <Text style={styles.inputLabel}>
                    Комментарий
                  </Text>

                  <TextInput
                    style={styles.input}
                    value={comment}
                    onChangeText={setComment}
                    placeholder="Введите комментарий"
                    placeholderTextColor="rgba(118, 112, 112, 0.5)"
                  />

                  {/* НАСТРОЙКИ ПЛАНОВОЙ ОПЕРАЦИИ */}
                  {!isFact && (
                    <>
                      <Text style={styles.inputLabel}>
                        Регулярность
                      </Text>

                      <Pressable
                        style={styles.dropdownInput}
                        onPress={() =>
                          setIsRegularityOpen(!isRegularityOpen)
                        }
                      >
                        <Text style={styles.inputText}>
                          {regularity}
                        </Text>

                        <Image
                          source={iconChevronDown}
                          style={styles.chevronIcon}
                          resizeMode="contain"
                        />
                      </Pressable>

                      {isRegularityOpen && (
                        <View style={styles.dropdownList}>
                          {REGULARITY_OPTIONS.map((option) => (
                            <Pressable
                              key={option}
                              style={styles.dropdownItem}
                              onPress={() =>
                                handleSelectRegularity(option)
                              }
                            >
                              <View style={styles.dropdownRow}>
                                <Text style={styles.dropdownText}>
                                  {option}
                                </Text>

                                {option === 'Настраиваемый' && (
                                  <Image
                                    source={iconChevronRight}
                                    style={styles.dropdownIconRight}
                                    resizeMode="contain"
                                  />
                                )}
                              </View>
                            </Pressable>
                          ))}
                        </View>
                      )}

                      <Text style={styles.inputLabel}>
                        Уведомления
                      </Text>

                      <Pressable style={styles.notificationBox}>
                        <Text style={styles.notificationText}>
                          Настроить уведомления
                        </Text>

                        <View style={styles.notificationRight}>
                          <Text style={styles.statusText}>
                            ВКЛ
                          </Text>

                          <Image
                            source={iconChevronRight}
                            style={styles.chevronIcon}
                            resizeMode="contain"
                          />
                        </View>
                      </Pressable>
                    </>
                  )}

                  {/* СУММА */}
                  <Text style={styles.inputLabel}>
                    Сумма, ₽
                  </Text>

                  <TextInput
                    style={styles.input}
                    value={amount}
                    onChangeText={(text) => {
                      setAmount(text);
                      setAmountError('');
                    }}
                    keyboardType="decimal-pad"
                    placeholder="Введите сумму"
                    placeholderTextColor="rgba(118, 112, 112, 0.5)"
                  />

                  {amountError !== '' && (
                    <Text style={styles.errorText}>
                      {amountError}
                    </Text>
                  )}

                  {/* КНОПКИ */}
                  <View style={styles.actions}>
                    <Pressable
                      style={styles.cancelButton}
                      onPress={onClose}
                    >
                      <Text style={styles.cancelButtonText}>
                        Отмена
                      </Text>
                    </Pressable>

                    <Pressable
                      style={styles.saveButton}
                      onPress={handleSave}
                    >
                      <Text style={styles.saveButtonText}>
                        Сохранить
                      </Text>
                    </Pressable>
                  </View>
                </ScrollView>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* КАЛЕНДАРЬ */}
      <CalendarModal
        visible={isCalendarVisible}
        onClose={() => setIsCalendarVisible(false)}
        onSave={(newDate) => {
          setDate(
            `${newDate.getDate()}.${newDate.getMonth() + 1}.${newDate.getFullYear()}`
          );
        }}
      />

      {/* НАСТРАИВАЕМАЯ РЕГУЛЯРНОСТЬ */}
      <CustomRegularityModal
        visible={isCustomRegularityVisible}
        onClose={() => setIsCustomRegularityVisible(false)}
        onSave={(start, int, period, end) => {
          setRegularity(
            `Настраиваемый (${int} ${period.toLowerCase()})`
          );
        }}
      />
    </>
  );
};

// СТИЛИ
const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  container: {
    width: 320,
    maxHeight: '90%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#D9D9D9',
  },

  headerWithLine: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 0, 0, 0.15)',
    paddingBottom: 12,
    marginBottom: 16,
    width: '100%',
  },

  title: {
    fontSize: 18,
    fontWeight: '600',
    color: '#000000',
  },

  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginBottom: 16,
  },

  infoColumnLeft: {
    gap: 8,
  },

  infoColumnRight: {
    alignItems: 'flex-end',
    gap: 8,
  },

  infoLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: 'rgba(0, 0, 0, 0.3)',
  },

  infoValue: {
    fontSize: 14,
    fontWeight: '500',
    color: '#000000',
  },

  // Выбор статьи
  articleSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  articleDropdown: {
    backgroundColor: '#E5F0ED',
    borderWidth: 1,
    borderColor: '#116F63',
    borderRadius: 8,
    marginBottom: 16,
    maxHeight: 160,
  },

  errorText: {
    color: '#BD4E4E',
    marginBottom: 12,
    fontSize: 12,
  },

  inputLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#000000',
    marginBottom: 8,
  },

  toggleContainer: {
    flexDirection: 'row',
    backgroundColor: '#E5F0ED',
    borderRadius: 8,
    padding: 4,
    marginBottom: 16,
  },

  toggleButton: {
    flex: 1,
    height: 60,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
  },

  toggleButtonActive: {
    backgroundColor: '#116F63',
  },

  toggleText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#116F63',
  },

  toggleTextActive: {
    color: '#FFFFFF',
  },

  dateInput: {
    width: 145,
    height: 31,
    backgroundColor: '#E5F0ED',
    borderWidth: 1,
    borderColor: '#116F63',
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    marginBottom: 16,
  },

  dateText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#000000',
  },

  smallIcon: {
    width: 16,
    height: 16,
  },

  input: {
    width: '100%',
    height: 31,
    backgroundColor: '#E5F0ED',
    borderWidth: 1,
    borderColor: '#116F63',
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 13,
    fontWeight: '500',
    marginBottom: 16,
    color: '#000000',
  },

  dropdownInput: {
    width: '100%',
    height: 31,
    backgroundColor: '#E5F0ED',
    borderWidth: 1,
    borderColor: '#116F63',
    borderRadius: 8,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },

  inputText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#000000',
  },

  dropdownList: {
    backgroundColor: '#E5F0ED',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#116F63',
    marginBottom: 16,
    overflow: 'hidden',
  },

  dropdownItem: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.05)',
  },

  dropdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  dropdownText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#000000',
  },

  dropdownIconRight: {
    width: 12,
    height: 12,
  },

  notificationBox: {
    width: '100%',
    height: 39,
    backgroundColor: '#E5F0ED',
    borderRadius: 8,
    paddingHorizontal: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },

  notificationText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#000000',
  },

  notificationRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },

  statusText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#16805B',
  },

  chevronIcon: {
    width: 12,
    height: 12,
  },

  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
    gap: 10,
  },

  cancelButton: {
    flex: 1,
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
    flex: 1,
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
