import { EditorWorkspace } from "@/app/member/editing/[id]/workspace";

/** The owner's own editing: the editors' workspace, without the parts that wait for the studio. */
export default function Page() { return <EditorWorkspace own />; }
