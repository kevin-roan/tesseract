import { fireEvent, render, screen } from "@testing-library/react";
import type { AgentQuestion } from "@tesseract/protocol";
import { describe, expect, it, vi } from "vitest";
import { QuestionCard } from "./QuestionCard";

const question: AgentQuestion = {
  id: "q1",
  questions: [
    { question: "Which project?", header: "Project", multiSelect: false, options: [{ label: "Web apps", description: "Frontend work" }, { label: "Systems", description: "" }] },
    { question: "Which languages?", header: "Languages", multiSelect: true, options: [{ label: "Go", description: "" }, { label: "Rust", description: "" }] },
  ],
};
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;

describe("QuestionCard", () => {
  it("walks through the questions and submits every answer", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard question={question} agentName="Claude" busy={false} onAnswer={onAnswer} />);
    expect(screen.getByText("Frontend work")).toBeTruthy();
    expect(button("Next").disabled).toBe(true);
    fireEvent.click(screen.getByRole("radio", { name: "Web apps" }));
    fireEvent.click(button("Next"));

    expect(button("Submit").disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: "Go" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Type something else" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Zig" } });
    fireEvent.click(button("Submit"));
    expect(onAnswer).toHaveBeenCalledWith([["Web apps"], ["Go", "Zig"]]);
  });

  it("skips the questions", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard question={question} agentName="Claude" busy={false} onAnswer={onAnswer} />);
    fireEvent.click(button("Skip"));
    expect(onAnswer).toHaveBeenCalledWith(null);
  });
});
