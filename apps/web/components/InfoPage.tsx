import type { ReactNode } from 'react';

export type InfoSection = {
  heading: string;
  paragraphs?: string[];
  items?: string[];
};

/**
 * Shared shell for the store's static info / legal pages (تماس با ما،
 * درباره ما، قوانین، بازگشت، حریم خصوصی، ارسال و پرداخت): one gold-ruled
 * title, an intro line and titled sections, so every page reads as part
 * of the same house. Content lives in each route's page.tsx.
 */
export default function InfoPage({
  title,
  intro,
  sections,
  children,
}: {
  title: string;
  intro?: string;
  sections: InfoSection[];
  children?: ReactNode;
}) {
  return (
    <div className="info-page">
      <h1 className="section-title">{title}</h1>
      {intro ? <p className="info-intro">{intro}</p> : null}
      {sections.map((section) => (
        <section className="info-section" key={section.heading}>
          <h2>{section.heading}</h2>
          {section.paragraphs?.map((paragraph) => (
            <p key={paragraph.slice(0, 24)}>{paragraph}</p>
          ))}
          {section.items ? (
            <ul>
              {section.items.map((item) => (
                <li key={item.slice(0, 24)}>{item}</li>
              ))}
            </ul>
          ) : null}
        </section>
      ))}
      {children}
    </div>
  );
}
