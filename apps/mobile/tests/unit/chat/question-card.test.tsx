import { fireEvent, render, screen } from "@testing-library/react-native";
import type { AgentQuestion } from "@tesseract/protocol";

import QuestionCard from "@/features/chat/components/question-card";

const question: AgentQuestion = {
  id: "q1",
  questions: [
    { question: "Which project?", header: "Project", multiSelect: false, options: [{ label: "Web apps", description: "Frontend work" }, { label: "Systems", description: "" }] },
    { question: "Which languages?", header: "Languages", multiSelect: true, options: [{ label: "Go", description: "" }, { label: "Rust", description: "" }] },
  ],
};

describe("QuestionCard", () => {
  it("walks through the questions and submits every answer", async () => {
    const onAnswer = jest.fn();
    await render(<QuestionCard question={question} busy={false} error={null} onAnswer={onAnswer} />);
    expect(screen.getByText("Frontend work")).toBeOnTheScreen();
    expect(screen.getByTestId("question-next")).toBeDisabled();
    await fireEvent.press(screen.getByLabelText("Web apps"));
    await fireEvent.press(screen.getByTestId("question-next"));

    expect(screen.getByText("Which languages?")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Go"));
    await fireEvent.press(screen.getByLabelText("Type something else"));
    await fireEvent.changeText(screen.getByTestId("question-other"), "Zig");
    await fireEvent.press(screen.getByTestId("question-submit"));
    expect(onAnswer).toHaveBeenCalledWith([["Web apps"], ["Go", "Zig"]]);
  });

  it("skips the questions and shows a failed answer", async () => {
    const onAnswer = jest.fn();
    await render(<QuestionCard question={question} busy={false} error="Already answered" onAnswer={onAnswer} />);
    expect(screen.getByText("Already answered")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("question-skip"));
    expect(onAnswer).toHaveBeenCalledWith(null);
  });
});
