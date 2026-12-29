import Image from "next/image";
import Link from "next/link";
import HomeHighlights from "./HomeHighlights";
import styles from "./page.module.css";

export default function HomePage() {
  return (
    <main>
      <section className={styles.hero} aria-labelledby="home-title">
        <div className={styles.heroCard}>
          <div className={styles.heroContent}>
            <p className={styles.badge}>
              <span aria-hidden="true">🎓</span>
              Trusted by 100,000+ Students
            </p>
            <p className={styles.eyebrow}>
              Empowering Students with the Right Scholarship at the Right Time
            </p>
            <h1 className={styles.heroTitle} id="home-title">
              Discover scholarships from Class 1 to Post-Graduation. Find the
              perfect financial aid that matches your academic journey and
              career goals.
            </h1>

            <div className={styles.actions}>
              <Link className={styles.primaryButton} href="/scholarships">
                Explore Scholarship <span aria-hidden="true">→</span>
              </Link>
              <Link
                className={styles.secondaryButton}
                href="#trending-scholarships"
              >
                Check Eligibility
              </Link>
            </div>

            <div className={styles.metrics} aria-label="ScholarEase impact">
              <div>
                <p className={styles.metricBlue}>500+</p>
                <p className={styles.metricLabel}>Scholarships</p>
              </div>
              <div>
                <p className={styles.metricPurple}>₹50Cr+</p>
                <p className={styles.metricLabel}>Disbursed</p>
              </div>
              <div>
                <p className={styles.metricGreen}>100K+</p>
                <p className={styles.metricLabel}>Students Helped</p>
              </div>
            </div>
          </div>

          <div className={styles.imageFrame}>
            <Image
              className={styles.heroImage}
              src="/Assets/main_img.jpg"
              alt="Graduates celebrating together"
              width={1000}
              height={1200}
              priority
            />
          </div>
        </div>
      </section>
      <HomeHighlights />
    </main>
  );
}
