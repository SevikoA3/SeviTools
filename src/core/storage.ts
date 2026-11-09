import { createStore, get, set, del } from "idb-keyval";
import type { Project, Asset } from "./project";
const store = createStore("sevitools-local", "projects");
export interface SavedProject {
  project: Project;
  assets: Asset[];
}
export const saveProject = (project: Project, assets: Asset[]) =>
  set("last-project", { project, assets } satisfies SavedProject, store);
export const restoreProject = () => get<SavedProject>("last-project", store);
export const deleteProject = () => del("last-project", store);
