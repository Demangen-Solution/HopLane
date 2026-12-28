import React from "react";
import { Link } from "expo-router";
import { View } from "react-native";
import { Text } from "../ui/text";
import Page from "../ui/Page";
import { ui } from "../ui/styles";
import { draftNotice, isDraft, updated, type LegalPage } from "./content";
/** The same words as the website page, inside the installed app. */
export default function LegalScreen({ page }: { page: LegalPage }) {
  return (
    <Page
      header={
        <>
          <Link href="/account" replace style={ui.link}>‹ Your account</Link>
          <Text accessibilityRole="header" style={ui.heading}>{page.title}</Text>
          <Text>Updated {updated}</Text>
        </>
      }
    >
      {isDraft && <Text style={ui.error}>{draftNotice}</Text>}
      <Text>{page.intro}</Text>
      {page.sections.map((section) => (
        <View key={section.title} style={ui.panel}>
          <Text accessibilityRole="header" style={ui.title}>{section.title}</Text>
          {section.text?.map((line) => <Text key={line}>{line}</Text>)}
          {section.list?.map((line) => <Text key={line}>• {line}</Text>)}
        </View>
      ))}
    </Page>
  );
}
