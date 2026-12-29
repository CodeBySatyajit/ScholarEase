import type { Metadata } from "next";
import Link from "next/link";
import HomeHighlights from "./HomeHighlights";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Find Scholarships",
  description:
    "Discover scholarship opportunities for every stage of your education with ScholarEase.",
};

const destinations = [
  {
    number: "01",
    title: "Explore scholarships",
    description:
      "Browse real opportunities and filter them by education level, region, and more.",
    href: "/scholarships",
    external: false,
    linkText: "Browse scholarships",
  },
  {
    number: "02",
    title: "Read student stories",
    description:
      "See experiences shared by students in the ScholarEase community.",
    href: "/reviews",
    external: false,
    linkText: "View success stories",
  },
  {
    number: "03",
    title: "Get answers",
    description:
      "Find guidance on profiles, eligibility, applications, and deadlines.",
    href: "/faq",
    external: false,
    linkText: "Visit the FAQ",
  },
];

export default function HomePage() {
  return (
    <main className={styles.page}>
      <section className={styles.hero} aria-labelledby="hero-title">
        <div className={styles.heroContent}>
          <p className={styles.eyebrow}>ScholarEase · Student opportunities</p>
          <h1 id="hero-title">
            Find the support to
            <br />
            <span>keep moving forward.</span>
          </h1>
          <p className={styles.intro}>
            Discover scholarships from Class 1 to post-graduation. Find
            financial aid that fits your academic journey and goals.
          </p>
          <div className={styles.actions}>
            <Link className={styles.primaryButton} href="/scholarships">
              Explore scholarships <span aria-hidden="true">→</span>
            </Link>
            <Link className={styles.secondaryButton} href="/about">
              Learn about ScholarEase
            </Link>
            <Link className={styles.secondaryButton} href="/contact">
              Contact us
            </Link>
          </div>
          <p className={styles.note}>
            Listings and filters are available here. Sign-in, saved items, and
            personalized recommendations remain on the existing site.
          </p>
        </div>
        <aside className={styles.heroCard} aria-label="Scholarship search overview">
          <span className={styles.cardIcon} aria-hidden="true">
            SE
          </span>
          <p className={styles.cardEyebrow}>Your next opportunity</p>
          <h2>One place to start your scholarship search.</h2>
          <p>
            Explore opportunities, check eligibility details, and keep track
            of application deadlines.
          </p>
          <Link href="/scholarships">
            Start exploring <span aria-hidden="true">↗</span>
          </Link>
        </aside>
      </section>

      <section className={styles.destinations} aria-labelledby="destinations-title">
        <header className={styles.sectionHeader}>
          <p className={styles.eyebrow}>A clearer path forward</p>
          <h2 id="destinations-title">How ScholarEase can help</h2>
          <p>
            Start with the information you need, then take the next step toward
            an opportunity.
          </p>
        </header>
        <div className={styles.destinationGrid}>
          {destinations.map((destination) => (
            <article className={styles.destinationCard} key={destination.number}>
              <span className={styles.number}>{destination.number}</span>
              <h3>{destination.title}</h3>
              <p>{destination.description}</p>
              {destination.external ? (
                <a href={destination.href}>
                  {destination.linkText} <span aria-hidden="true">→</span>
                </a>
              ) : (
                <Link href={destination.href}>
                  {destination.linkText} <span aria-hidden="true">→</span>
                </Link>
              )}
            </article>
          ))}
        </div>
      </section>
      <HomeHighlights />
    </main>
  );
}
