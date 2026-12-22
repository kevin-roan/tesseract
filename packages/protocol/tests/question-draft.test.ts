import { describe, expect, test } from "bun:test";
import { emptyQuestionDrafts, questionAnswers, questionTabLabel, toggleQuestionOption, toggleQuestionOther, type AgentQuestion } from "../src";

const question: AgentQuestion = {
  id: "q",
  questions: [
    { question: "Which project?", header: "Project", multiSelect: false, options: [{ label: "Web", description: "" }, { label: "Systems", description: "" }] },
    { question: "Which languages?", header: "", multiSelect: true, options: [{ label: "Go", description: "" }, { label: "Rust", description: "" }] },
  ],
};
const [single, multi] = question.questions as [AgentQuestion["questions"][number], AgentQuestion["questions"][number]];

describe("question drafts", () => {
  test("answers stay null until every question has one", () => {
    const [project, languages] = emptyQuestionDrafts(question) as [ReturnType<typeof emptyQuestionDrafts>[number], ReturnType<typeof emptyQuestionDrafts>[number]];
    const web = toggleQuestionOption(single, project, "Web");
    expect(questionAnswers([web, languages])).toBeNull();
    const both = toggleQuestionOption(multi, toggleQuestionOption(multi, languages, "Go"), "Rust");
    expect(questionAnswers([web, both])).toEqual([["Web"], ["Go", "Rust"]]);
    expect(questionAnswers([web, toggleQuestionOption(multi, both, "Go")])).toEqual([["Web"], ["Rust"]]);
  });

  test("own text replaces a single choice and joins multiple ones", () => {
    const [project, languages] = emptyQuestionDrafts(question) as [ReturnType<typeof emptyQuestionDrafts>[number], ReturnType<typeof emptyQuestionDrafts>[number]];
    const own = { ...toggleQuestionOther(single, toggleQuestionOption(single, project, "Web")), other: " Games " };
    const mixed = { ...toggleQuestionOther(multi, toggleQuestionOption(multi, languages, "Go")), other: "Zig" };
    expect(questionAnswers([own, mixed])).toEqual([["Games"], ["Go", "Zig"]]);
    expect(questionAnswers([{ ...own, other: "  " }, mixed])).toBeNull();
    expect(questionAnswers([toggleQuestionOption(single, own, "Systems"), mixed])).toEqual([["Systems"], ["Go", "Zig"]]);
  });

  test("tabs fall back to the question's number", () => {
    expect(question.questions.map(questionTabLabel)).toEqual(["Project", "2"]);
  });
});
