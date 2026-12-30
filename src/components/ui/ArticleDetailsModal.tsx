import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ConfirmModal } from './ConfirmModal';
import { useRouter } from 'expo-router';
import { useOperations } from '../../context/OperationsContext';
import { articleLabels } from '../../utils/articles';
import { formatKopecks } from '../../utils/money';
import { colors } from '../../theme/tokens';

interface Props {
  articleId: string;
  onClose: () => void;
}

export function ArticleDetailsModal({ articleId, onClose }: Props) {
  const router = useRouter();
  const { getArticle, deleteArticle } = useOperations();
  const article = getArticle(articleId);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');

  const edit = () => {
    onClose();
    router.push({ pathname: '/add-category', params: { articleId } });
  };

  const remove = () => {
    const problem = deleteArticle(articleId);
    if (!problem) return onClose();
    setConfirming(false);
    setError(problem);
  };



  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.panel}>
          <ScrollView>
            <Text style={styles.title}>
              {article ? articleLabels[article.type] : 'Статья не найдена'}
            </Text>
            {article && <Text style={styles.name}>{article.name}</Text>}
            {article && 'initialKopecks' in article && (
              <>
                <Text style={styles.info}>
                  {article.type === 'credit' ? 'Начальная задолженность' : 'Начальная сумма'}
                  {'\n'}{formatKopecks(article.initialKopecks).replace('.', ',')} ₽
                </Text>
                {article.type === 'deposit' && article.rate !== undefined && (
                  <Text style={styles.info}>Ставка {article.rate}%</Text>
                )}
                {article.type === 'credit' && article.date && (
                  <Text style={styles.info}>Дата получения {article.date}</Text>
                )}
              </>
            )}
            {error !== '' && <Text style={styles.danger}>{error}</Text>}
          </ScrollView>
          {article && (
            <Pressable style={[styles.button, styles.primary]} onPress={edit}>
              <Text style={styles.light}>Редактировать</Text>
            </Pressable>
          )}
          {article && (
            <Pressable style={styles.button} onPress={() => setConfirming(true)}>
              <Text style={styles.danger}>Удалить</Text>
            </Pressable>
          )}
          <Pressable style={styles.button} onPress={onClose}>
            <Text style={styles.close}>Закрыть</Text>
          </Pressable>
        </View>
      </View>
      <ConfirmModal visible={confirming} title="Удалить статью?"
        message={article?.name ?? 'Статья не найдена'} confirmText="Удалить" destructive
        onConfirm={remove} onCancel={() => setConfirming(false)} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center' },
  panel: { width: '90%', maxWidth: 350, maxHeight: '85%', padding: 20, backgroundColor: '#FFFFFF', borderRadius: 20, gap: 12 },
  title: { fontSize: 18, fontWeight: '600', textAlign: 'center', paddingBottom: 12, borderBottomWidth: 1, borderColor: '#D9D9D9' },
  name: { fontSize: 20, fontWeight: '600', marginVertical: 12 },
  info: { fontSize: 16, marginBottom: 12 },
  button: { minHeight: 48, borderRadius: 16, backgroundColor: '#E5F0ED', alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: colors.primary },
  light: { fontSize: 18, color: colors.textOnPrimary },
  close: { fontSize: 18, color: colors.primary },
  danger: { fontSize: 16, color: '#BD4E4E' },
});
