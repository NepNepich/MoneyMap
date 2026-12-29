import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { IconButton } from '../components/ui/IconButton';
import { ArticleDetailsModal } from '../components/ui/ArticleDetailsModal';
import { useMenu } from '../context/MenuContext';
import { useOperations } from '../context/OperationsContext';
import { articleLabels } from '../utils/articles';
import { colors } from '../theme/tokens';

export default function Articles() {
  const { articles } = useOperations();
  const { openMenu } = useMenu();
  const [selected, select] = useState<string>();
  return (
    <SafeAreaView style={styles.page}>
      <View style={styles.header}>
        <Text style={styles.title}>Статьи</Text>
        <IconButton onPress={openMenu} />
      </View>
      <Pressable accessibilityRole="button" style={styles.add} onPress={() => router.push('/add-category')}>
        <Text style={styles.addText}>Добавить статью</Text>
      </Pressable>
      <FlatList data={articles} keyExtractor={item => item.id}
        ListEmptyComponent={<Text>Статей пока нет</Text>}
        renderItem={({ item }) => (
          <Pressable accessibilityRole="button" style={styles.row} onPress={() => select(item.id)}>
            <Text style={styles.kind}>{articleLabels[item.type]}</Text>
            <Text style={styles.name}>{item.name}</Text>
          </Pressable>
        )}
      />
      {selected && <ArticleDetailsModal articleId={selected} onClose={() => select(undefined)} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 22, gap: 16 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16 },
  title: { fontSize: 30, fontWeight: '600' },
  add: { backgroundColor: colors.primary, padding: 16, borderRadius: 18 },
  addText: { color: colors.textOnPrimary, fontSize: 20, textAlign: 'center' },
  row: { backgroundColor: '#E4F0ED', borderRadius: 16, padding: 16, marginBottom: 10, gap: 4 },
  kind: { color: colors.primary, fontSize: 14 },
  name: { fontSize: 20, color: colors.text },
});
