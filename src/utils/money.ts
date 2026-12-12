export function parseAmountToKopeyks(raw: string): number | null {
    const value = raw.trim();

    if (
        !/^-?(?:\d+|\d{1,3}(?:[ \u00A0\u202F]\d{3})+)(?:[.,]\d{1,2})?$/.test(value)
    ) {
        return null;
    }

    const normalized = value
        .replace(/[ \u00A0\u202F]/g, '')
        .replace(',', '.');

    const negative = normalized.startsWith('-');

    const [rubles, fraction = ''] = (
        negative ? normalized.slice(1) : normalized
    ).split('.');

    const kopecks = 
        Number(rubles) * 100 + Number(fraction.padEnd(2, '0'));

    if (!Number.isSafeInteger(kopecks)) {
        return null;
    }

    return negative ? -kopecks : kopecks;
}

export function formatKopecks(kopecks: number): string {
    if (!Number.isSafeInteger(kopecks)) {
        throw new Error('Invalid kopecks');
    }

    const sign = kopecks < 0 ? '-' : '';
    const absolute = Math.abs(kopecks);

    return (
        sign + 
        Math.floor(absolute / 100) + 
        '.' + 
        String(absolute % 100).padStart(2, '0')
    );
}

