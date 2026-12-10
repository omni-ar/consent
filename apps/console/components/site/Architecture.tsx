import styles from "./Architecture.module.css";

/**
 * The landing page's one scroll-driven moment (DESIGN.md §2, §8): the
 * architecture draws itself as you scroll. A packet of personal data travels
 * browser → data plane → handlers, then heads for our control plane and
 * bounces off the account boundary; only a small metadata dot crosses.
 * Without scroll-driven animation support, or with reduced motion, the
 * finished drawing shows at once. The text alternative says it all in words.
 */
export function Architecture() {
  return (
    <figure className={styles.figure}>
      <svg
        className={styles.svg}
        viewBox="0 0 960 360"
        role="img"
        aria-labelledby="arch-title arch-desc"
      >
        <title id="arch-title">Where your data goes</title>
        <desc id="arch-desc">
          A citizen’s browser talks to the data plane inside your AWS account.
          The data plane sends signed webhooks to your own handlers. Personal
          data stops at your account’s boundary; only metadata such as counts
          and deadlines crosses to the Consent control plane.
        </desc>

        {/* The customer's account: the boundary personal data never crosses. */}
        <rect
          className={styles.boundary}
          x="210"
          y="20"
          width="520"
          height="320"
          rx="6"
        />
        <text className={styles.label} x="230" y="48">
          Your AWS account
        </text>

        <g className={styles.node}>
          <rect x="20" y="140" width="150" height="70" rx="4" />
          <text x="95" y="172">
            Citizen’s
          </text>
          <text x="95" y="192">
            browser
          </text>
        </g>
        <g className={styles.node}>
          <rect x="280" y="140" width="170" height="70" rx="4" />
          <text x="365" y="172">
            Consent
          </text>
          <text x="365" y="192">
            data plane
          </text>
        </g>
        <g className={styles.node}>
          <rect x="530" y="140" width="160" height="70" rx="4" />
          <text x="610" y="172">
            Your
          </text>
          <text x="610" y="192">
            handlers
          </text>
        </g>
        <g className={`${styles.node} ${styles.ours}`}>
          <rect x="780" y="140" width="160" height="70" rx="4" />
          <text x="860" y="172">
            Consent
          </text>
          <text x="860" y="192">
            control plane
          </text>
        </g>

        <path className={`${styles.wire} ${styles.w1}`} d="M170 175 H280" />
        <path className={`${styles.wire} ${styles.w2}`} d="M450 175 H530" />
        <path
          className={`${styles.wire} ${styles.meta} ${styles.w3}`}
          d="M450 230 C 560 300, 700 300, 780 205"
        />
        <text className={styles.small} x="600" y="322">
          counts, deadlines, health only
        </text>

        {/* Personal data: travels inside, bounces off the boundary. */}
        <circle className={styles.packet} r="9" />
        {/* Metadata: the only thing that crosses. */}
        <circle className={styles.dot} r="4" />
      </svg>
      <figcaption className={styles.caption}>
        Personal data stays inside your account. Only counts, deadlines and
        health reach us.
      </figcaption>
    </figure>
  );
}
