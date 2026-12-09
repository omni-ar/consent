import { hash32, seeded } from "../lib/seed";
import styles from "./StageStamps.module.css";

export interface StampView {
  stage: string;
  label: string;
  done: boolean;
  /** "20 Nov · Day 1", or "Not yet". */
  detail: string;
}

interface Props {
  title: string;
  requestId: string;
  stamps: StampView[];
}

/**
 * The request's stages as rubber stamps (DESIGN.md §7.4). Each completed
 * stage presses in with a spring, in order, and leaves slightly imperfect ink:
 * an SVG turbulence filter seeded from the request and stage, so the ink and
 * tilt are the same on every render. Pending stages are a dashed outline.
 * Pure CSS motion; reduced motion shows the stamps at rest.
 */
export function StageStamps({ title, requestId, stamps }: Props) {
  let pressed = 0;
  return (
    <section className={styles.stages} aria-labelledby="stages-title">
      <h2 id="stages-title" className={styles.title}>
        {title}
      </h2>

      <svg className={styles.defs} aria-hidden="true" focusable="false">
        {stamps.map((s) => {
          const seed = hash32(`${requestId}:${s.stage}`) % 997;
          return (
            <filter
              key={s.stage}
              id={`ink-${s.stage}`}
              x="-6%"
              y="-10%"
              width="112%"
              height="120%"
            >
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.9"
                numOctaves={2}
                seed={seed}
                result="grain"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="grain"
                scale={1.6}
                xChannelSelector="R"
                yChannelSelector="G"
                result="rough"
              />
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.32"
                numOctaves={1}
                seed={seed + 7}
                result="blot"
              />
              <feColorMatrix
                in="blot"
                type="matrix"
                values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -4 0 0 0 3.2"
                result="coverage"
              />
              <feComposite in="rough" in2="coverage" operator="in" />
            </filter>
          );
        })}
      </svg>

      <ol className={styles.list}>
        {stamps.map((s, i) => {
          const tilt = seeded(`${requestId}:${s.stage}:tilt`, -4, 4).toFixed(2);
          const delay = s.done ? 200 + pressed++ * 160 : 0;
          return (
            <li
              key={s.stage}
              className={styles.slot}
              data-done={s.done || undefined}
            >
              <span className={styles.step}>{i + 1}</span>
              <span
                className={styles.stamp}
                style={
                  {
                    "--tilt": `${tilt}deg`,
                    "--delay": `${delay}ms`,
                    filter: s.done ? `url(#ink-${s.stage})` : undefined,
                  } as React.CSSProperties
                }
              >
                <span className={styles.label}>{s.label}</span>
                <span className={styles.detail}>{s.detail}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
