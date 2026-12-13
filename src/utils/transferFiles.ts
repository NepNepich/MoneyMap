import type { ExportFile } from './dataExport';
import { checkSize, FileProblem } from './statement';

export async function pickStatement() {
  const file = await new Promise<File | null>(resolve => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv,text/csv';
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
  if (!file) return null;
  checkSize(file.size);
  if (!/\.csv$/i.test(file.name)) throw new FileProblem('Выберите файл CSV');
  return { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) };
}

export const canShare = typeof navigator !== 'undefined' && typeof navigator.canShare === 'function';

export async function saveExport(data: ExportFile, share = false) {
  const file = new File([data.bytes], data.name, { type: data.mime });
  if (share) {
    const request = { files: [file] };
    if (!canShare || !navigator.canShare(request)) throw new FileProblem('Отправка этого файла недоступна');
    try {
      await navigator.share(request);
      return 'Файл передан системному меню';
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return 'Отправка отменена';
      throw new FileProblem('Не удалось передать файл');
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const link = document.createElement('a');
    link.download = data.name;
    link.href = url;
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  return 'Файл передан браузеру для скачивания';
}
