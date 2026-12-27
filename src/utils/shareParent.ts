export interface ParentShareLineItem {
  name: string;
  quantity?: number;
  price?: number;
  outcome?: string;
}

export function buildParentShareMessage(options: {
  items: ParentShareLineItem[];
  totalInr: number;
  storeUrl: string;
  studentOutcome?: string;
}): string {
  const { items, totalInr, storeUrl, studentOutcome } = options;
  const cleanItems = items.filter((i) => i && i.name);
  const itemSummary =
    cleanItems.length === 1
      ? cleanItems[0].name
      : cleanItems
          .map((i) => `• ${i.name}${i.quantity && i.quantity > 1 ? ` × ${i.quantity}` : ''}`)
          .join('\n');

  const learnLine =
    studentOutcome ||
    'Includes all pre-tested electronics parts, step-by-step wiring guide, microcontroller code, and a verified STEM certificate.';

  return [
    'Hi! I would like to build this hands-on STEM electronics project from CraftoLearn:',
    '',
    itemSummary,
    '',
    `What I will learn: ${learnLine}`,
    `Total Amount: ₹${Math.max(0, Math.round(totalInr)).toLocaleString('en-IN')}`,
    `Link: ${storeUrl}`,
  ].join('\n');
}

export function buildWhatsAppShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export async function triggerShareWithParent(options: {
  title: string;
  text: string;
  url: string;
}): Promise<'shared' | 'whatsapp'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: options.title,
        text: options.text,
        url: options.url,
      });
      return 'shared';
    } catch {
      // Fallback to WhatsApp link below
    }
  }

  if (typeof document !== 'undefined') {
    const link = document.createElement('a');
    link.href = buildWhatsAppShareUrl(options.text);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
  return 'whatsapp';
}
