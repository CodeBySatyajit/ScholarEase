import styles from "./page.module.css";

export default function AboutPage() {
  return (
    <main className={styles.page}>
      <section className={styles.hero} aria-labelledby="about-title">
        <p className={styles.eyebrow}>ScholarEase</p>
        <h1 id="about-title">About ScholarEase</h1>
        <p className={styles.subtitle}>
          Empowering students to discover and access scholarships for a brighter
          future.
        </p>
      </section>

      <section className={styles.mission} aria-labelledby="mission-title">
        <span className={styles.icon} aria-hidden="true">
          🎯
        </span>
        <h2 id="mission-title">Our Mission</h2>
        <p>
          We believe that financial constraints should never be a barrier to
          education. ScholarEase connects students with scholarship
          opportunities that fit their needs and aspirations.
        </p>
        <p>
          We aim to make the scholarship search process simple, transparent, and
          accessible to every student.
        </p>
      </section>
    </main>
  );
}
