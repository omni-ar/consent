import { fingerprintPath } from "../lib/fingerprint";

interface Props {
  hash: string;
  label: string;
  size?: number;
  className?: string | undefined;
}

/**
 * The hash fingerprint (DESIGN.md §7.3): the receipt's SHA-256 drawn bit for
 * bit as 256 diagonal strokes, with printer's registration marks at the
 * corners. Ink on paper, crisp at 1×.
 */
export function Fingerprint({ hash, label, size = 96, className }: Props) {
  return (
    <svg
      role="img"
      aria-label={label}
      width={size}
      height={size}
      viewBox="-2 -2 20 20"
      className={className}
    >
      <path
        d={fingerprintPath(hash)}
        fill="none"
        stroke="currentColor"
        strokeWidth={0.22}
        strokeLinecap="round"
      />
      <path
        d="M-1.6 -0.8h1.2M-0.8 -1.6v1.2M16.4 -0.8h1.2M16.8 -1.6v1.2M-1.6 16.8h1.2M-0.8 16.4v1.2M16.4 16.8h1.2M16.8 16.4v1.2"
        fill="none"
        stroke="currentColor"
        strokeWidth={0.14}
        opacity={0.6}
      />
    </svg>
  );
}
