/** An id made here, in the form the API takes (also in an old browser without `crypto.randomUUID`). */
export const newUuid = () => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  const h = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)); h[12] = "4"; h[16] = "89ab"[Math.floor(Math.random() * 4)];
  return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].map(x => x.join("")).join("-");
};
