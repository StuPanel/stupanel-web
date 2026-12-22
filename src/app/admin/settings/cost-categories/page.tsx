"use client";

/** Settings → Cost categories: the groups StuPanel's own costs are put in. */
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { CategoriesTab } from "../../costs/categories";
import { costApi, type Cat } from "../../costs/kit";
import { Msg, Page } from "../../_components/staff-kit";

export default function CostCategoriesPage() {
  const [cats, setCats] = useState<Cat[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { costApi<Cat[]>("/categories").then(setCats).catch(e => setError((e as Error).message)); }, []);
  return (
    <Page title="Cost categories" sub="The groups StuPanel's own costs are put in. Hiding one keeps its old costs.">
      <Msg error={error} />
      {cats ? <CategoriesTab cats={cats} onChanged={setCats} /> : !error && <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-slate-500" /></div>}
    </Page>
  );
}
