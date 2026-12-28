import Image from "next/image";
import styles from "./page.module.css";

const features = [
  {
    icon: "🔍",
    title: "Smart Search",
    description:
      "Advanced filtering and AI-powered recommendations to help you find scholarships that match your profile perfectly.",
  },
  {
    icon: "📚",
    title: "Comprehensive Database",
    description:
      "Access to thousands of scholarships from government, private organizations, and educational institutions.",
  },
  {
    icon: "🔔",
    title: "Real-time Updates",
    description:
      "Stay informed about new scholarships and deadlines with our notification system.",
  },
  {
    icon: "💡",
    title: "Expert Guidance",
    description:
      "Helpful resources, tips, and support to guide you through the application process.",
  },
  {
    icon: "✅",
    title: "Application Tracking",
    description:
      "Keep track of your scholarship applications in one convenient dashboard.",
  },
  {
    icon: "🤝",
    title: "Community Support",
    description:
      "Connect with other students, share experiences, and learn from success stories.",
  },
];

const impactStats = [
  { number: "10,000+", label: "Active Students" },
  { number: "5,000+", label: "Scholarships Listed" },
  { number: "₹50 Cr+", label: "Scholarships Worth" },
  { number: "95%", label: "User Satisfaction" },
];

const coreValues = [
  {
    icon: "🎓",
    title: "Education First",
    description:
      "We prioritize educational excellence and believe in the transformative power of learning.",
  },
  {
    icon: "🤲",
    title: "Inclusivity",
    description:
      "Every student deserves equal access to opportunities, regardless of their background.",
  },
  {
    icon: "🔒",
    title: "Transparency",
    description:
      "We maintain complete transparency in our processes and scholarship information.",
  },
  {
    icon: "💪",
    title: "Empowerment",
    description:
      "We empower students to take control of their educational journey and future.",
  },
];

const legacySiteUrl =
  process.env.NEXT_PUBLIC_LEGACY_SITE_URL ??
  (process.env.NODE_ENV === "development" ? "http://localhost:3000" : "");

export default function AboutPage() {
  return (
    <main className={styles.page}>
      <header className={styles.hero}>
        <h1>About ScholarEase</h1>
        <p>
          Empowering students to discover and access scholarships for a brighter
          future
        </p>
      </header>

      <section className={styles.contentGrid} aria-label="Our mission and vision">
        <article className={styles.card}>
          <span className={styles.icon} aria-hidden="true">
            🎯
          </span>
          <h2>Our Mission</h2>
          <p>
            At ScholarEase, we believe that financial constraints should never
            be a barrier to education. Our mission is to democratize access to
            educational funding by connecting deserving students with
            scholarships that match their unique profiles, aspirations, and
            needs.
          </p>
          <p>
            We strive to make the scholarship search process simple,
            transparent, and accessible to all students, regardless of their
            background or location.
          </p>
        </article>

        <article className={styles.card}>
          <span className={styles.icon} aria-hidden="true">
            🌟
          </span>
          <h2>Our Vision</h2>
          <p>
            We envision a world where every talented student has the
            opportunity to pursue their educational dreams without financial
            burden. Through technology and innovation, we aim to create the most
            comprehensive and user-friendly scholarship platform in India.
          </p>
          <p>
            Our goal is to bridge the gap between scholarship providers and
            students, ensuring that no opportunity goes unnoticed and no
            deserving student is left behind.
          </p>
        </article>
      </section>

      <section className={styles.section} aria-labelledby="what-we-do-title">
        <h2 id="what-we-do-title" className={styles.sectionTitle}>
          What We Do
        </h2>
        <div className={styles.featuresGrid}>
          {features.map((feature) => (
            <article className={styles.featureCard} key={feature.title}>
              <span className={styles.icon} aria-hidden="true">
                {feature.icon}
              </span>
              <h3>{feature.title}</h3>
              <p>{feature.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className={styles.impact} aria-labelledby="impact-title">
        <h2 id="impact-title" className={styles.sectionTitle}>
          Our Impact
        </h2>
        <div className={styles.statsGrid}>
          {impactStats.map((stat) => (
            <article className={styles.statCard} key={stat.label}>
              <p className={styles.statNumber}>{stat.number}</p>
              <p className={styles.statLabel}>{stat.label}</p>
            </article>
          ))}
        </div>
      </section>

      <section className={styles.section} aria-labelledby="values-title">
        <h2 id="values-title" className={styles.sectionTitle}>
          Our Core Values
        </h2>
        <div className={styles.valuesGrid}>
          {coreValues.map((value) => (
            <article className={styles.valueCard} key={value.title}>
              <span className={styles.icon} aria-hidden="true">
                {value.icon}
              </span>
              <h3>{value.title}</h3>
              <p>{value.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className={styles.section} aria-labelledby="developer-title">
        <h2 id="developer-title" className={styles.sectionTitle}>
          Meet the Developer
        </h2>
        <p className={styles.sectionIntro}>
          The mind behind ScholarEase - committed to making education
          accessible for all
        </p>
        <article className={styles.developerCard}>
          <Image
            className={styles.developerImage}
            src="/Assets/developer.jpg"
            alt="Satyajit Gaikwad"
            width={250}
            height={250}
          />
          <div className={styles.developerInfo}>
            <h3>Satyajit Gaikwad</h3>
            <p className={styles.role}>Full Stack Developer & Creator</p>
            <p>
              Passionate about democratizing education and empowering students
              through technology. Satyajit single-handedly designed and
              developed ScholarEase from concept to completion, creating a
              comprehensive platform to help students discover and access
              scholarship opportunities.
            </p>
            <p>
              With expertise in full-stack web development, Satyajit built every
              aspect of this platform - from the intuitive user interface to the
              robust backend systems - ensuring a seamless experience for
              students seeking educational funding.
            </p>
            <nav className={styles.socialLinks} aria-label="Developer social links">
              <a
                href="https://www.linkedin.com/in/satyajit-gaikwad-092381372/"
                target="_blank"
                rel="noopener noreferrer"
              >
                LinkedIn
              </a>
              <a
                href="https://github.com/CodeBySatyajit"
                target="_blank"
                rel="noopener noreferrer"
              >
                GitHub
              </a>
              <a
                href="https://www.instagram.com/itz_satyajit._07/"
                target="_blank"
                rel="noopener noreferrer"
              >
                Instagram
              </a>
            </nav>
          </div>
        </article>
      </section>

      <section className={styles.partners} aria-labelledby="partners-title">
        <h2 id="partners-title" className={styles.sectionTitle}>
          Our Partners &amp; Supporters
        </h2>
        <p>
          We collaborate with leading educational institutions, NGOs, and
          organizations committed to student welfare
        </p>
        <div className={styles.partnersNote}>
          <p>🤝 Working with 100+ scholarship providers across India</p>
          <p>🏛️ Partnered with government initiatives and private foundations</p>
          <p>🎓 Recognized by educational institutions nationwide</p>
        </div>
      </section>

      <section className={styles.callToAction} aria-labelledby="cta-title">
        <h2 id="cta-title">Ready to Find Your Perfect Scholarship?</h2>
        <p>
          Join thousands of students who have discovered opportunities through
          ScholarEase
        </p>
        <div className={styles.ctaButtons}>
          <a className={styles.primaryButton} href={`${legacySiteUrl}/signup`}>
            Get Started
          </a>
          <a
            className={styles.secondaryButton}
            href={`${legacySiteUrl}/scholarships`}
          >
            Browse Scholarships
          </a>
        </div>
      </section>
    </main>
  );
}
