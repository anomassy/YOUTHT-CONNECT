import { cn } from '@/lib/utils';

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true"
      className={cn('shrink-0', className)}
      fill="none"
    >
      <rect width="48" height="48" rx="14" fill="#12233f" />
      <circle cx="24" cy="24" r="17" stroke="#d9b15a" strokeWidth="1.5" />
      <path d="M22 9h4v11h8v4h-8v15h-4V24h-8v-4h8V9Z" fill="#fff" />
      <path d="M12 41h24" stroke="#d9b15a" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
