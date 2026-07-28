import fs from "node:fs";
import path from "node:path";

export function fillPrompt(
  template: string,
  vars: { transcript: string; templateSection?: string }
): string {
  const section = vars.templateSection ?? "";
  return template
    .replace(/\{\{TRANSCRIPT\}\}/g, vars.transcript)
    .replace(/\{\{TEMPLATE\}\}/g, section);
}

export function loadPromptTemplate(promptsDir: string, language: "cs" | "en"): string {
  const file = language === "cs" ? "summarize.cs.md" : "summarize.en.md";
  return fs.readFileSync(path.join(promptsDir, file), "utf8");
}
