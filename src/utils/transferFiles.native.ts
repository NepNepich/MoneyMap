import { File, Directory } from 'expo-file-system';
import type { ExportFile } from './dataExport';
import { checkSize, FileProblem } from './statement';

export async function pickStatement() {
  const picked = await File.pickFileAsync({ mimeTypes: '*/*' });
  if (picked.canceled) return null;
  const file = picked.result;
  checkSize(file.size);
  // Некоторые Android-провайдеры возвращают только числовой идентификатор документа.
  const base = decodeURIComponent(file.name).split('/').pop() ?? '';
  const opaque = file.uri.startsWith('content:') && !base.includes('.');
  const name = opaque && ['text/csv','text/plain','application/vnd.ms-excel'].includes(file.type)
    ? 'Выписка-' + base + '.csv' : base;
  if (!/\.csv$/i.test(name)) throw new FileProblem('Выберите файл CSV');
  return { name, bytes: await file.bytes() };
}

export const canShare = false;

export async function saveExport(data: ExportFile, share = false) {
  if (share) throw new FileProblem('Системная отправка недоступна');
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch (error) {
    if (error instanceof Error && /cancel/i.test(error.message)) return 'Сохранение отменено';
    throw new FileProblem('Папка не выбрана или нет доступа для записи');
  }
  const file = folder.createFile(data.name, data.mime);
  try {
    await file.write(data.bytes);
  } catch {
    try { file.delete(); } catch { throw new FileProblem('Ошибка записи. Проверьте неполный файл в выбранной папке'); }
    throw new FileProblem('Не удалось записать файл. Проверьте место и права доступа');
  }
  return 'Файл сохранен в выбранной папке';
}
