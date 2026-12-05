import { useCallback, useState } from "react";
import {
  createProject,
  historyPush,
  historyUndo,
  historyRedo,
  type History,
  type Kind,
  type Project,
} from "../../core/project";

export function useProjectHistory(kind: Kind) {
  const [history, setHistory] = useState<History<Project>>(() => ({
    past: [],
    present: createProject(kind),
    future: [],
  }));
  const push = useCallback(
    (project: Project) => setHistory((state) => historyPush(state, project)),
    [],
  );
  const undo = () => setHistory(historyUndo);
  const redo = () => setHistory(historyRedo);
  const reset = (project: Project) =>
    setHistory({ past: [], present: project, future: [] });
  return { history, push, undo, redo, reset };
}
