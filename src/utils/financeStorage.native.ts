import { File, Paths } from 'expo-file-system';
import type { FinanceStorage } from './finance';

const snapshot = () => new File(Paths.document, 'moneymap.finance.v1.json');
const backup = () => new File(Paths.document, 'moneymap.finance.v1.bak');

export const financeStorage: FinanceStorage = {
  read() {
    const file = snapshot();
    if (!file.exists && backup().exists) backup().moveSync(file);
    return file.exists ? file.textSync() : null;
  },
  write(value) {
    const file = snapshot();
    const pending = new File(Paths.document, 'moneymap.finance.v1.tmp');
    pending.writeSync(value);
    if (file.exists) file.moveSync(backup(), { overwrite: true });
    try {
      pending.moveSync(snapshot());
    } catch (error) {
      if (backup().exists) backup().moveSync(snapshot(), { overwrite: true });
      throw error;
    }
  },
};
