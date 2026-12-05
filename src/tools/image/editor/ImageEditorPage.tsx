import Editor from "../../../editor/Editor";
import type { ToolPageProps } from "../../ToolPageProps";

export default function ImageEditorPage(props: ToolPageProps) {
  return <Editor {...props} kind="image" />;
}
