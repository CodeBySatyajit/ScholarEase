import styles from "./page.module.css";

export default function ScholarshipsLoading() {
  return (
    <main className={styles.page} aria-busy="true">
      <p role="status">Loading scholarships...</p>
    </main>
  );
}
