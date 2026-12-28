import React from "react";
import { Site } from "./Site";
import { draftNotice, isDraft, updated, type LegalPage } from "../legal/content";
export default function Legal({ page, path }: { page: LegalPage; path: "/privacy" | "/terms" }) {
  return (
    <Site page={path}>
      <section className="lead">
        <h1>{page.title}</h1>
        <p>{page.intro}</p>
        <p>Updated {updated}</p>
        {isDraft && <p role="note"><strong>{draftNotice}</strong></p>}
      </section>
      <section className="prose">
        {page.sections.map((section) => (
          <React.Fragment key={section.title}>
            <h2>{section.title}</h2>
            {section.text?.map((line) => <p key={line}>{line}</p>)}
            {section.list && <ul>{section.list.map((line) => <li key={line}>{line}</li>)}</ul>}
          </React.Fragment>
        ))}
      </section>
    </Site>
  );
}
