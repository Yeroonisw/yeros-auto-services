import { jobGroups, jobKey, lineAmount, newLine } from "./jobGroups.js";
import "./RepairJobs.css";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
function Totals({ job }) {
  return <div className="job-sums">
    <span>Parts {money.format(job.parts)}</span><span>Labor {money.format(job.labor)}</span>
    <strong>Job subtotal {money.format(job.total)}</strong>
  </div>;
}

export function RepairDetails({ services }) {
  return jobGroups(services).map((job, number) => <section key={job.id} className="job-detail">
    <h3>{number + 1}. {job.name || "Services and parts"}</h3>
    {job.items.map(({ line, index }) => <div key={index} className="job-summary-line">
      <div><small>{line.lineType === "labor" ? "Labor" : line.lineType === "part" ? "Part" : "Service / part"}</small>
        <strong>{line.description}</strong>
        {line.laborHours > 0 && <small>{line.laborHours} h · {line.laborReference} {line.laborSourceUrl && <a href={line.laborSourceUrl} target="_blank" rel="noreferrer">Manual</a>}</small>}
      </div>
      <span>{line.quantity} × {money.format(line.price)}</span><b>{money.format(lineAmount(line))}</b>
    </div>)}
    <Totals job={job} />
  </section>);
}

export default function RepairJobs({ form, setForm, updateService, laborLookup, setLaborLookup, lookupLaborTime, selectLaborTime, importReceipt, readingReceipt }) {
  const groups = jobGroups(form.services);
  const waiting = readingReceipt || Object.values(laborLookup).some(entry => entry.loading);
  function replace(services) {
    setLaborLookup({});
    setForm(current => ({ ...current, services }));
  }
  function changeType(index, type) {
    const old = form.services[index];
    if (type === "labor" && old.cost && !window.confirm("Switching to labor will clear the internal part cost. Continue?")) return;
    replace(form.services.map((item, i) => i === index ? {
      ...item, lineType: type, cost: type === "labor" ? 0 : item.cost,
      laborHours: 0, laborReference: "", laborSourceUrl: "",
    } : item));
  }
  function remove(index) {
    const old = form.services[index];
    if ((old.description || old.price || old.cost) && !window.confirm("Remove this line from the order?")) return;
    replace(form.services.filter((_, i) => i !== index));
  }
  return <div className="span-2 repair-jobs">
    {groups.map((job, number) => <section className="repair-job" key={job.id}>
      <label className="job-title">Job {number + 1}
        <input placeholder="e.g. Front brakes" value={job.name} maxLength={100}
          onChange={e => setForm({ ...form, services: form.services.map(item => jobKey(item) === job.id ? { ...item, jobName: e.target.value } : item) })} />
      </label>
      {job.items.map(({ line, index }) => {
        const labor = line.lineType === "labor";
        const lookup = laborLookup[index];
        return <div className="repair-job-line" key={index}>
          <div className="job-item-top">
            <label>Type<select value={line.lineType || "legacy"} onChange={e => changeType(index, e.target.value)}>
              {!line.lineType && <option value="legacy">Service / part</option>}
              <option value="labor">Labor</option><option value="part">Part</option>
            </select></label>
            <label>{labor ? "Labor performed" : "Description"}
              <input required pattern=".*\S.*" placeholder={labor ? "e.g. Replace brake pads" : "Part name or number"} value={line.description}
                onChange={e => updateService(index, "description", e.target.value)} />
            </label>
            <button type="button" aria-label={"Remove line " + (index + 1)} disabled={waiting || form.services.length === 1} onClick={() => remove(index)}>×</button>
          </div>
          <div className={labor ? "job-prices job-labor-prices" : "job-prices"}>
            <label>{labor ? "Hours / qty" : "Qty"}<input type="number" min="0" step="any" required value={line.quantity} onChange={e => updateService(index, "quantity", e.target.value)} /></label>
            <label>{labor ? "Rate / flat fee" : "Unit price"}<input type="number" min="0" step="0.01" required value={line.price} onChange={e => updateService(index, "price", e.target.value)} /></label>
            {!labor && <label>Unit cost (private)<input type="number" min="0" step="0.01" value={line.cost ?? 0} onChange={e => updateService(index, "cost", e.target.value)} /></label>}
            <strong><small>Line total</small>{money.format(lineAmount(line))}</strong>
          </div>
          {line.lineType !== "part" && <div className="job-manual">
            {labor && <small>For a flat fee, leave quantity at 1.</small>}
            <button type="button" className="text-button" disabled={!form.vehicle || !line.description.trim() || waiting} onClick={() => lookupLaborTime(index)}>{lookup?.loading ? "Searching…" : "Find labor time"}</button>
            {line.laborHours > 0 && <span>{line.laborHours} h · {line.laborReference} {line.laborSourceUrl && <a href={line.laborSourceUrl} target="_blank" rel="noreferrer">Source</a>}</span>}
            {lookup?.message && <small>{lookup.message}</small>}
            {lookup?.matches?.length > 1 && lookup.matches.map((match,i) => <button key={i} className="text-button" type="button" onClick={() => selectLaborTime(index,lookup,match)}>{match.operation} · {match.hours} h</button>)}
          </div>}
        </div>;
      })}
      <div className="job-buttons">
        <button type="button" disabled={waiting} onClick={() => replace([...form.services,newLine(job.id,job.name,"labor")])}>+ Labor</button>
        <button type="button" disabled={waiting} onClick={() => replace([...form.services,newLine(job.id,job.name,"part")])}>+ Part</button>
        {importReceipt && <label className="file-action">{readingReceipt ? "Reading…" : "Import parts receipt"}<input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" onChange={e => importReceipt(e, job.id)} disabled={waiting}/></label>}
      </div>
      <Totals job={job}/>
    </section>)}
    <button type="button" className="button secondary" disabled={waiting} onClick={() => replace([...form.services, newLine(crypto.randomUUID())])}>+ Add another job</button>
  </div>;
}
