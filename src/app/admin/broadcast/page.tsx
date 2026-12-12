import { redirect } from "next/navigation";

/** Broadcast became Notices (12-DEC-2026); old links still work. */
export default function BroadcastMoved() {
  redirect("/admin/notices");
}
