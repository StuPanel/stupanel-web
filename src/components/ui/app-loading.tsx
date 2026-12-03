/** StuPanel's own loading screen (app, admin, member, client links) — not used on studio websites.
 *  `sp-shell` puts it in the studio's look from the first moment (no flash of the violet look before Teal Glass). */
export default function AppLoading() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F7F5FB] sp-shell">
      <div className="flex flex-col items-center gap-3">
        <div className="h-10 w-10 rounded-full border-4 border-[#DED4FB] border-t-[#7D5CEF] animate-spin" />
        <p className="text-sm text-[#6B6680]">Loading...</p>
      </div>
    </div>
  );
}
