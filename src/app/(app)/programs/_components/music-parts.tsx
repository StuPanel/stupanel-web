"use client";

/**
 * One music part's song folders and hand-picked groups (Faisal 5-DEC-2026).
 * Tags: which songs the client is shown (an event, a kind of video, or the studio's own tag like "Cake cutting").
 * Groups: songs picked by hand under a name ("Studio's favourites"), shown to the client first.
 * Used by the studio (everything) and by a video editor (only what they added).
 */
import { useState } from "react";
import { Loader2, Plus, Star, Tag, X } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { notify } from "@/components/feedback";
import { partTagName, tagIdOf, ytThumb, type LibrarySong, type MusicTag, type PartGroup, type PartTag } from "@/lib/music";

export type TagSource = { events: MusicTag[]; videos: MusicTag[]; own: string[] };

const chip = "h-8 px-3 rounded-full text-[12.5px] font-semibold inline-flex items-center gap-1.5";
const sameTag = (a: PartTag, b: PartTag) => (a.event ?? "") === (b.event ?? "") && (a.video ?? "") === (b.video ?? "");

/** The part's folders as chips, with a picker to add more. */
export function PartTags({ tags, source, editable, onChange }: {
  tags: PartTag[]; source: TagSource; editable: boolean; onChange: (t: PartTag[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const add = (t: PartTag) => {
    if (tags.some(x => sameTag(x, t))) { setOpen(false); return; }
    if (tags.length >= 8) { notify("Up to 8 song folders for one part", { error: true }); return; }
    onChange([...tags, t]); setOpen(false); setTyped("");
  };
  const addTyped = () => {
    const id = tagIdOf(typed);
    if (!id) { notify("Write the tag in English letters, e.g. Cake cutting", { error: true }); return; }
    // A shared tag with that name is used as it is; anything else is the studio's own tag.
    const ev = source.events.find(e => [e.name, ...e.also].some(n => tagIdOf(n) === id));
    const vi = source.videos.find(v => [v.name, ...v.also].some(n => tagIdOf(n) === id));
    add(ev ? { event: ev.id } : vi ? { video: vi.id } : { event: id });
  };
  const ownLeft = source.own.filter(o => tagIdOf(o) && !tags.some(t => t.event === tagIdOf(o)));
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5 items-center">
        {tags.length === 0 && !editable && <span className="text-[12.5px] text-[#9893A8]">No song folders</span>}
        {tags.map(t => {
          const name = partTagName(t, source);
          return (
            <span key={`${t.event ?? ""}|${t.video ?? ""}`} className={cn(chip, "bg-[#E3F4EE] text-[#0A5C47]", editable && "pr-1.5")}>
              <Tag className="w-3 h-3" />{name}
              {editable && (
                <button type="button" aria-label={`Remove the ${name} folder`} onClick={() => onChange(tags.filter(x => !sameTag(x, t)))}
                  className="w-6 h-6 -my-1 rounded-full hover:bg-white/70 flex items-center justify-center"><X className="w-3 h-3" /></button>
              )}
            </span>
          );
        })}
        {editable && (
          <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}
            className={cn(chip, "border border-dashed border-[#9CCFC0] text-[#0A7259] bg-white hover:bg-[#F2FAF7]")}>
            <Plus className="w-3 h-3" />Song folder
          </button>
        )}
      </div>
      {open && editable && (
        <div className="rounded-[12px] bg-white border border-[#E3EEEA] p-2.5 space-y-2">
          <div className="flex gap-1.5">
            <input value={typed} onChange={e => setTyped(e.target.value)} maxLength={40} autoFocus
              onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing && typed.trim()) { e.preventDefault(); addTyped(); } }}
              placeholder="Type a folder, e.g. Cake cutting" aria-label="New song folder"
              className="flex-1 min-w-0 h-9 px-3 rounded-[10px] bg-[#F5F7F6] text-[13px] text-[#17151F] border border-transparent outline-none focus:bg-white focus:border-[#0B7F60]" />
            <button type="button" disabled={!typed.trim()} onClick={addTyped}
              className="h-9 px-3.5 rounded-full bg-[#0B7F60] text-white text-[12.5px] font-bold disabled:opacity-40">Add</button>
          </div>
          <TagChoices title="Your tags" items={ownLeft.map(o => ({ key: o, name: o, tag: { event: tagIdOf(o) } }))} onPick={add} />
          <TagChoices title="Events" items={source.events.filter(e => !e.more).map(e => ({ key: e.id, name: e.name, tag: { event: e.id } }))} onPick={add} />
          <TagChoices title="Kinds of video" items={source.videos.map(v => ({ key: v.id, name: v.name, tag: { video: v.id } }))} onPick={add} />
        </div>
      )}
    </div>
  );
}

function TagChoices({ title, items, onPick }: { title: string; items: { key: string; name: string; tag: PartTag }[]; onPick: (t: PartTag) => void }) {
  if (!items.length) return null;
  return (
    <div>
      <p className="text-[11.5px] font-semibold text-[#6B6680] mb-1">{title}</p>
      <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
        {items.map(i => (
          <button key={i.key} type="button" onClick={() => onPick(i.tag)}
            className="min-h-[32px] px-2.5 rounded-full bg-[#F5F7F6] hover:bg-[#E3F4EE] text-[12.5px] font-semibold text-[#33303F]">{i.name}</button>
        ))}
      </div>
    </div>
  );
}

/** Hand-picked groups of one part. `me`: an editor's name — they change only the groups they added. */
export function PartGroups({ groups, me, library, loadLibrary, onChange }: {
  groups: PartGroup[]; me?: string; library: LibrarySong[] | null; loadLibrary?: () => void; onChange: (g: PartGroup[]) => void;
}) {
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const mine = (g: PartGroup) => (me ? g.by === me : true);
  const newGroup = () => {
    const n = name.trim() || (me ? `${me}'s picks` : "Studio's favourites");
    if (groups.length >= 6) { notify("Up to 6 groups for one part", { error: true }); return; }
    if (groups.some(g => g.name.toLowerCase() === n.toLowerCase())) { notify(`${n} is already there`, { error: true }); return; }
    onChange([...groups, { id: `g${Date.now().toString(36)}`, name: n, songs: [], ...(me ? { by: me } : {}) }]);
    setName(""); setNaming(false);
  };
  return (
    <div className="space-y-2">
      {groups.map(g => (
        <GroupBox key={g.id} g={g} editable={mine(g)} library={library} loadLibrary={loadLibrary}
          onChange={next => onChange(groups.map(x => (x.id === g.id ? next : x)))}
          onRemove={() => onChange(groups.filter(x => x.id !== g.id))} />
      ))}
      {naming ? (
        <div className="flex gap-1.5">
          <input value={name} onChange={e => setName(e.target.value)} maxLength={50} autoFocus
            onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); newGroup(); } if (e.key === "Escape") setNaming(false); }}
            placeholder={me ? `${me}'s picks` : "Studio's favourites"} aria-label="Group name"
            className="flex-1 min-w-0 h-9 px-3 rounded-[10px] bg-white text-[13px] text-[#17151F] border border-[#E3EEEA] outline-none focus:border-[#0B7F60]" />
          <button type="button" onClick={newGroup} className="h-9 px-3.5 rounded-full bg-[#0B7F60] text-white text-[12.5px] font-bold">Make group</button>
          <button type="button" onClick={() => setNaming(false)} aria-label="Cancel" className="w-9 h-9 rounded-full bg-white text-[#6B6680] flex items-center justify-center"><X className="w-4 h-4" /></button>
        </div>
      ) : (
        <button type="button" onClick={() => setNaming(true)}
          className={cn(chip, "bg-[#FFF6E0] text-[#8A5A00] hover:bg-[#FCEFCC]")}><Star className="w-3.5 h-3.5" />Hand-pick songs</button>
      )}
    </div>
  );
}

function GroupBox({ g, editable, library, loadLibrary, onChange, onRemove }: {
  g: PartGroup; editable: boolean; library: LibrarySong[] | null; loadLibrary?: () => void;
  onChange: (g: PartGroup) => void; onRemove: () => void;
}) {
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [lib, setLib] = useState(false);
  const [q, setQ] = useState("");
  const addSong = (s: { youtubeId: string; title: string; channel?: string }) => {
    if (g.songs.some(x => x.youtubeId === s.youtubeId)) { notify("Already in this group", { error: true }); return; }
    if (g.songs.length >= 30) { notify("Up to 30 songs in a group", { error: true }); return; }
    onChange({ ...g, songs: [...g.songs, { youtubeId: s.youtubeId, title: s.title, ...(s.channel ? { channel: s.channel } : {}) }] });
  };
  async function byLink() {
    if (!link.trim()) return;
    setBusy(true);
    try {
      const r = await apiFetch(`${API}/music/lookup?url=${encodeURIComponent(link.trim())}`);
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { notify((Array.isArray(d.message) ? d.message[0] : d.message) || "That link didn't work", { error: true }); return; }
      addSong(d); setLink("");
    } finally { setBusy(false); }
  }
  const query = q.trim().toLowerCase();
  return (
    <div className="rounded-[12px] bg-[#FFFBF0] border border-[#F3E3BC] p-2.5 space-y-2">
      <p className="flex items-center gap-2 text-[13px] font-bold text-[#5C3D00]">
        <Star className="w-3.5 h-3.5 fill-current" /><span className="flex-1 min-w-0 truncate">{g.name}</span>
        <span className="text-[11.5px] font-semibold text-[#8A6A2E]">{g.songs.length} song{g.songs.length === 1 ? "" : "s"}{g.by ? ` · ${g.by}` : ""}</span>
        {editable && <button type="button" aria-label={`Remove the group ${g.name}`} onClick={onRemove} className="w-8 h-8 -my-1 rounded-full hover:bg-white flex items-center justify-center text-[#8A6A2E]"><X className="w-4 h-4" /></button>}
      </p>
      {g.songs.length > 0 && (
        <ul className="space-y-1.5">
          {g.songs.map(x => (
            <li key={x.youtubeId} className="flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={ytThumb(x.youtubeId)} alt="" className="w-12 h-8 rounded-[6px] object-cover flex-shrink-0 bg-[#EEEBF4]" loading="lazy" />
              <span className="flex-1 min-w-0 text-[13px] text-[#17151F] truncate">{x.title}</span>
              {editable && <button type="button" aria-label={`Take ${x.title} out`} onClick={() => onChange({ ...g, songs: g.songs.filter(y => y.youtubeId !== x.youtubeId) })}
                className="w-8 h-8 rounded-full hover:bg-white flex items-center justify-center text-[#C2304F] flex-shrink-0"><X className="w-4 h-4" /></button>}
            </li>
          ))}
        </ul>
      )}
      {editable && (
        <>
          <div className="flex gap-1.5">
            <input value={link} onChange={e => setLink(e.target.value)} onKeyDown={e => { if (e.key === "Enter") byLink(); }}
              placeholder="Paste a YouTube link" aria-label={`Add a song to ${g.name}`}
              className="flex-1 min-w-0 h-9 px-3 rounded-[10px] bg-white text-[13px] text-[#17151F] border border-[#F3E3BC] outline-none focus:border-[#0B7F60]" />
            <button type="button" onClick={byLink} disabled={busy || !link.trim()} aria-label="Add song"
              className="w-9 h-9 rounded-full bg-[#0B7F60] text-white flex items-center justify-center disabled:opacity-40 flex-shrink-0">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            </button>
          </div>
          {loadLibrary && (
            <button type="button" onClick={() => { setLib(v => !v); if (!library) loadLibrary(); }} className="text-[12.5px] font-semibold text-[#0A7259]">
              {lib ? "Hide my library" : "Pick from my library"}
            </button>
          )}
          {lib && (
            <div className="space-y-1.5">
              {(library?.length ?? 0) > 6 && <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search your library" aria-label="Search your library"
                className="w-full h-9 px-3 rounded-[10px] bg-white text-[13px] border border-[#F3E3BC] outline-none focus:border-[#0B7F60]" />}
              <ul className="max-h-56 overflow-y-auto rounded-[10px] bg-white divide-y divide-[#F1EFF6]">
                {library === null && <li className="p-2.5 text-[12.5px] text-[#6B6680]">Loading…</li>}
                {library?.length === 0 && <li className="p-2.5 text-[12.5px] text-[#6B6680]">Your library is empty.</li>}
                {library?.filter(x => !query || x.title.toLowerCase().includes(query) || x.tags.some(t => t.toLowerCase().includes(query))).slice(0, 80).map(x => {
                  const has = g.songs.some(y => y.youtubeId === x.youtubeId);
                  return (
                    <li key={x.id} className="flex items-center gap-2 p-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={x.thumb} alt="" className="w-10 h-7 rounded-[5px] object-cover flex-shrink-0" loading="lazy" />
                      <span className="flex-1 min-w-0 text-[12.5px] text-[#17151F] truncate">{x.title}</span>
                      <button type="button" disabled={has} onClick={() => addSong(x)}
                        className="h-8 px-3 rounded-full bg-[#E3F4EE] text-[#0A5C47] text-[12px] font-semibold disabled:opacity-50 flex-shrink-0">{has ? "Added" : "Add"}</button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
