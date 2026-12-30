import type { Metadata } from "next";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Contact",
  description: "Get in touch with the ScholarEase team.",
};

const contactDetails = [
  {
    icon: "✉",
    label: "Email",
    content: (
      <>
        <a href="mailto:support@scholarease.in">support@scholarease.in</a>
        <a href="mailto:info@scholarease.in">info@scholarease.in</a>
      </>
    ),
  },
  {
    icon: "☎",
    label: "Phone",
    content: (
      <>
        <span>+91 1800-XXX-XXXX (Toll Free)</span>
        <span>Mon-Fri: 9:00 AM - 6:00 PM IST</span>
      </>
    ),
  },
  {
    icon: "⌖",
    label: "Address",
    content: (
      <>
        <span>ScholarEase Pvt. Ltd.</span>
        <span>123 Education Hub,</span>
        <span>New Delhi - 110001, India</span>
      </>
    ),
  },
];

export default function ContactPage() {
  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <header className={styles.header}>
          <p className={styles.eyebrow}>We are here to help</p>
          <h1>Get in touch</h1>
          <p>Have questions? We&apos;re here to help!</p>
        </header>

        <div className={styles.grid}>
          <section className={styles.card} aria-labelledby="message-title">
            <span className={styles.cardIcon} aria-hidden="true">
              ✉
            </span>
            <h2 id="message-title">Send us a message</h2>
            <p>
              Reach out by email and our team will get back to you. For urgent
              scholarship deadline questions, include &quot;URGENT&quot; in
              your subject.
            </p>
            <a
              className={styles.emailButton}
              href="mailto:support@scholarease.in?subject=ScholarEase%20inquiry"
            >
              Email ScholarEase <span aria-hidden="true">→</span>
            </a>
            <p className={styles.clientNote}>
              This opens your default email app. No message form is available
              on the new site yet.
            </p>
          </section>

          <section className={styles.card} aria-labelledby="details-title">
            <span className={styles.cardIcon} aria-hidden="true">
              ♧
            </span>
            <h2 id="details-title">Contact details</h2>
            <dl className={styles.details}>
              {contactDetails.map(({ icon, label, content }) => (
                <div className={styles.detail} key={label}>
                  <span className={styles.detailIcon} aria-hidden="true">
                    {icon}
                  </span>
                  <div>
                    <dt>{label}</dt>
                    <dd>{content}</dd>
                  </div>
                </div>
              ))}
            </dl>
            <aside className={styles.response}>
              <h3>Quick response</h3>
              <p>We typically respond within 24 hours during business days.</p>
              <p>
                For urgent scholarship deadline queries, please mention
                &quot;URGENT&quot; in your subject line.
              </p>
            </aside>
          </section>
        </div>
      </div>
    </main>
  );
}
