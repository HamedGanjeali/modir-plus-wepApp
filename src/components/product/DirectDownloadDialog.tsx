import { useEffect, useId, useRef } from 'react';
import type { DirectDownloadPackage } from '../../data/products';

interface DirectDownloadDialogProps {
  productName: string;
  browserName: string;
  accentTone: 'primary' | 'emerald';
  pkg: DirectDownloadPackage;
  onClose: () => void;
}

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

function toPersianDigit(num: number): string {
  return String(num)
    .split('')
    .map((d) => PERSIAN_DIGITS[Number(d)] ?? d)
    .join('');
}

export function DirectDownloadDialog({
  productName,
  browserName,
  accentTone,
  pkg,
  onClose,
}: DirectDownloadDialogProps) {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const isPrimary = accentTone === 'primary';

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/85 p-4 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="card-surface max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-border bg-card p-5 shadow-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div className="min-w-0">
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                isPrimary ? 'bg-primary/10 text-primary' : 'bg-success/10 text-success'
              }`}
            >
              نصب مستقیم
            </span>
            <h3 id={titleId} className="mt-2 text-lg font-extrabold text-foreground sm:text-xl">
              راهنمای نصب مستقیم {productName}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              بسته <span dir="ltr">{browserName}</span>
            </p>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="بستن راهنمای نصب مستقیم"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-background text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>

        <p id={descId} className="mt-4 rounded-2xl border border-border bg-muted/35 p-4 text-xs leading-[1.85] text-muted-foreground text-pretty">
          {pkg.isAvailable && pkg.fileUrl
            ? `فایل بسته نسخه ${pkg.version} را دریافت کنید و پیش از نصب، مراحل زیر را به ترتیب انجام دهید.`
            : 'بسته نصب مستقیم در حال آماده‌سازی است و به‌زودی از همین پنجره قابل دریافت می‌شود. مراحل نصب دستی از قبل در ادامه آمده است.'}
        </p>

        <ol className="mt-5 space-y-2.5">
          {pkg.steps.map((step, index) => (
            <li key={step} className="flex items-start gap-2.5 text-xs leading-[1.85] text-muted-foreground">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-muted text-[11px] font-bold text-foreground tabular-nums">
                {toPersianDigit(index + 1)}
              </span>
              <span className="text-pretty">{step}</span>
            </li>
          ))}
        </ol>

        <div className="mt-6 flex flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
          {pkg.isAvailable && pkg.fileUrl ? (
            <a
              href={pkg.fileUrl}
              download={pkg.fileName}
              className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                isPrimary ? 'bg-primary' : 'bg-success'
              }`}
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span>دریافت فایل بسته</span>
            </a>
          ) : (
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="inline-flex cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-border bg-muted px-5 py-2.5 text-sm font-semibold text-muted-foreground opacity-70"
            >
              <span>دریافت فایل بسته (به‌زودی)</span>
            </button>
          )}

          <p className="text-xs text-muted-foreground">
            نسخه <span className="font-semibold text-foreground tabular-nums">{pkg.version}</span>
            {pkg.fileSizeLabel ? (
              <>
                {' '}
                • حجم <span className="font-semibold text-foreground tabular-nums">{pkg.fileSizeLabel}</span>
              </>
            ) : null}
          </p>
        </div>
      </div>
    </div>
  );
}
