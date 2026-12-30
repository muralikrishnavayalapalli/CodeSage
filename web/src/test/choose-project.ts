import { fireEvent, screen } from "@testing-library/react";

/** Chooses a project in the chat the way a person does it: open the list, then click the row. */
export function chooseProject(name: string): void {
  fireEvent.click(screen.getByTestId("repository-select"));
  fireEvent.click(screen.getByTitle(name));
}
