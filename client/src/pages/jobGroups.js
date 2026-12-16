export const jobKey = line => line.jobId || "original";
export const lineAmount = item => Number(item.quantity || 0) * Number(item.price || 0);

export function newLine(jobId, jobName = "", lineType = "labor") {
  return { jobId, jobName, lineType, description: "", quantity: 1, price: 0, cost: 0 };
}

export function jobGroups(lines) {
  const groups = new Map();
  lines.forEach((line, index) => {
    const id = jobKey(line);
    if (!groups.has(id)) groups.set(id, { id, name: line.jobName || "", items: [], labor: 0, parts: 0, total: 0 });
    const group = groups.get(id);
    const amount = lineAmount(line);
    group.items.push({ line, index });
    group[line.lineType === "labor" ? "labor" : "parts"] += amount;
    group.total += amount;
  });
  return [...groups.values()];
}

export function addReceipt(lines, id, imports) {
  const target = lines.find(line => jobKey(line) === id);
  if (!target || !imports.length) return lines;
  const additions = imports.map(line => ({ ...line, jobName: target.jobName || "", jobId: id, lineType: "part" }));
  const keep = lines.filter(line => jobKey(line) !== id || line.description.trim() || Number(line.price) || Number(line.cost));
  return [...keep, ...additions];
}
