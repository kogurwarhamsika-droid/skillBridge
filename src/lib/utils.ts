import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format } from 'date-fns';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function toDateKey(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export function safeExternalUrl(url: string | undefined): string {
  if (!url) return 'https://roadmap.sh';
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return 'https://roadmap.sh';
  } catch {
    return 'https://roadmap.sh';
  }
}

export function formatFirestoreTime(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return format((val as { toDate: () => Date }).toDate(), 'MMM d, yyyy');
  }
  if (val instanceof Date) return format(val, 'MMM d, yyyy');
  if (typeof val === 'string') {
    const d = new Date(val);
    if (!Number.isNaN(d.getTime())) return format(d, 'MMM d, yyyy');
  }
  return '';
}

export function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
