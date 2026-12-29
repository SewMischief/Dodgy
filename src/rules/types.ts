// Shape of the rulebook JSON made by scripts/extract-rules.mjs from the official NXL PDFs.

export interface RuleBlock {
  /** 0 = the rule's own text, 1+ = sub-rules, lettered items and bullets. */
  depth: number;
  /** Sub-rule number such as 6.6.1.2, when the line has one. */
  num?: string;
  /** Number as printed in the PDF, when it was misprinted and has been corrected. */
  printed?: string;
  /** A table row from the PDF (columns separated by wide spaces). */
  table?: boolean;
  text: string;
}

export interface Rule {
  num: string;
  printed?: string;
  page: number;
  blocks: RuleBlock[];
}

export interface Section {
  num: string;
  title: string;
  page: number;
  intro?: RuleBlock[];
  rules: Rule[];
}

export interface Chapter {
  num: string;
  title: string;
  page: number;
  sections: Section[];
}

export interface Rulebook {
  id: string;
  title: string;
  subtitle: string;
  year: string;
  page: string;
  pdf: string;
  extracted: string;
  /** An added one whose own numbers couldn't be used: a chapter is a page, and a rule a paragraph on it. */
  byPage?: boolean;
  chapters: Chapter[];
}

/** One searchable entry: a numbered rule with its sub-rules, or a section's loose text. */
export interface RuleDoc {
  id: string;
  num: string;
  printed?: string;
  chapter: string;
  chapterTitle: string;
  section: string;
  sectionTitle: string;
  text: string;
  tags: string;
  topics: string[];
}
