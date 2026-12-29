import type { Metadata } from "next";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Frequently Asked Questions",
  description: "Answers to common questions about using ScholarEase.",
};

const faqs = [
  {
    question: "How do I find scholarships that match my profile?",
    answer:
      "Simply create an account and complete your profile with details like education level, course, state, caste, and other relevant information. Our smart algorithm will recommend scholarships that best match your eligibility criteria.",
  },
  {
    question: "Is there any fee to use this platform?",
    answer:
      "No, ScholarEase is completely free to use. We do not charge any fees for browsing, searching, or saving scholarships. Our mission is to make education accessible to all.",
  },
  {
    question: "How often are scholarships updated?",
    answer:
      "We update our scholarship database regularly. New scholarships are added as soon as they are announced, and deadlines are updated in real-time to ensure you never miss an opportunity.",
  },
  {
    question: "Can I apply for multiple scholarships?",
    answer:
      "Yes, you can apply for as many scholarships as you are eligible for. There is no limit on the number of applications. We encourage you to apply to all relevant scholarships to maximize your chances.",
  },
  {
    question: "What documents do I need to apply for scholarships?",
    answer:
      "Common documents include mark sheets, income certificate, caste certificate (if applicable), Aadhar card, bank details, and passport-size photographs. Specific requirements vary by scholarship and are listed in each scholarship's details page.",
  },
  {
    question: "How will I know my scholarship is approved?",
    answer:
      "Scholarship providers typically send notifications via email or SMS. You should also check the official scholarship portal regularly for status updates. We recommend saving important scholarships to track their deadlines.",
  },
  {
    question: "What should I do if I miss the deadline?",
    answer:
      "Unfortunately, if you miss a scholarship deadline, you cannot apply for that cycle. However, many scholarships are offered annually. Save the scholarship and set reminders for the next application cycle.",
  },
  {
    question: "Can I edit my profile after registration?",
    answer:
      "Yes, you can edit your profile at any time from your dashboard. Keeping your profile updated ensures you receive the most accurate scholarship recommendations.",
  },
];

export default function FaqPage() {
  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <header className={styles.header}>
          <h1>Frequently Asked Questions</h1>
          <p>Find answers to common questions about scholarships</p>
        </header>

        <section className={styles.questions} aria-label="Frequently asked questions">
          {faqs.map(({ question, answer }) => (
            <details className={styles.item} key={question}>
              <summary className={styles.question}>{question}</summary>
              <div className={styles.answer}>
                <p>{answer}</p>
              </div>
            </details>
          ))}
        </section>
      </div>
    </main>
  );
}
