import { File, Paths } from 'expo-file-system';
import type { FinanceStorage } from './finance';

const snapshot = () => new File(Paths.document, 'moneymap.finance.v1.json');
const backup = () => new File(Paths.document, 'moneymap.finance.v1.bak');
const temporary = () => new File(Paths.document, 'moneymap.finance.v1.tmp');

export const financeStorage: FinanceStorage = {
  read() {
    const file = snapshot();
    if (!file.exists && backup().exists) backup().moveSync(file);
    return file.exists ? file.textSync() : null;
  },
  write(value) {
    const file = snapshot();
    const pending = temporary();
    pending.writeSync(value);
    if (file.exists) file.moveSync(backup(), { overwrite: true });
    try {
      pending.moveSync(snapshot());
    } catch (error) {
      if (backup().exists) backup().moveSync(snapshot(), { overwrite: true });
      throw error;
    }
  },
  clear() {
    // Удаляем основной файл последним, чтобы read() не восстановил старую копию.
    for (const file of [temporary(), backup(), snapshot()]) {
      if (file.exists) file.delete();
    }
  },
};
