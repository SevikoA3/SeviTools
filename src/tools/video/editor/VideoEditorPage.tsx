import Editor from "../../../editor/Editor";
import type { ToolPageProps } from "../../ToolPageProps";

export default function VideoEditorPage(props: ToolPageProps) {
  return <Editor {...props} kind="video" />;
}
