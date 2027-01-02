"use client";

import styles from "./SearchLoading.module.css";

export default function SearchLoading({ count = 6 }: { count?: number }) {
  return (
    <div
      className={styles.grid}
      role="status"
      aria-live="polite"
      aria-label="Loading search results"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className={styles.skeletonCard} aria-hidden="true">
          <div className={styles.row}>
            <span className={styles.pill} />
            <span className={styles.smallPill} />
          </div>
          <span className={styles.titleLine} />
          <span className={styles.titleLineShort} />
          <span className={styles.metaLine} />
          <span className={styles.metaLine} />
          <span className={styles.buttonLine} />
        </div>
      ))}
    </div>
  );
}
