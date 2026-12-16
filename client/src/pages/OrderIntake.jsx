import { useState } from "react";
import api, { errorMessage } from "../api.js";
import { findMatches, ownerId, phoneKey, vehicleName } from "./orderLinks.js";
import "./OrderIntake.css";

export default function OrderIntake({ customers, vehicles, form, onSelect, onAddCustomer, onAddVehicle, mode, setMode, busy, setBusy }) {
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [phone, setPhone] = useState("");
  const [vin, setVin] = useState("");
  const customer = customers.find(c => c._id === form.customer);
  const garage = vehicles.filter(v => ownerId(v) === form.customer);
  const matches = findMatches(customers, vehicles, query);
  const duplicates = phoneKey(phone) && customers.filter(c => phoneKey(c.phone) === phoneKey(phone));
  const sameVin = vin.trim() && vehicles.find(v => v.vin?.toUpperCase() === vin.trim().toUpperCase());

  function show(next) {
    setError("");
    setPhone(next === "customer" && /^[+()0-9 .-]+$/.test(query) ? query.trim() : "");
    setVin("");
    setMode(next);
  }
  function choose(id, vehicleId) {
    setQuery("");
    show("");
    onSelect(id, vehicleId);
  }
  async function save(event) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(Array.from(new FormData(event.currentTarget), ([key, value]) => [key, value.trim()]));
    const person = mode === "customer";
    if (person && (!fields.name || !phoneKey(fields.phone))) return setError("Enter a name and phone number.");
    if (!person && (!customer || !fields.make || !fields.model || sameVin)) return setError("Check the owner, make, model and VIN.");
    setBusy(true);
    setError("");
    try {
      if (person) {
        const { data } = await api.post("/customers", fields);
        onAddCustomer(data);
        show("vehicle");
      } else {
        const { data } = await api.post("/vehicles", { ...fields, customer: customer._id, year: Number(fields.year), mileage: Number(fields.mileage || 0) });
        onAddVehicle(data);
        show("");
      }
      setQuery("");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return <section className="order-intake" aria-label="Customer and vehicle">
    {!mode ? <fieldset className="intake-selection" disabled={busy}>
      <div className="intake-search">
        <label>Find customer or vehicle<input type="search" onKeyDown={e => { if (e.key === "Enter" && matches.length === 1) { e.preventDefault(); choose(matches[0].customer._id, matches[0].vehicle?._id); } }} value={query} onChange={e => setQuery(e.target.value)} placeholder="Name, phone, email, plate or VIN" /></label>
        <button type="button" className="button secondary" onClick={() => show("customer")}>+ New customer</button>
      </div>
      {query.trim() && <div className="intake-results">
        {matches.map(({customer:c, vehicle:v}) => <button type="button" key={v ? "v"+v._id : "c"+c._id} onClick={() => choose(c._id, v?._id)}>
          <strong>{c.name}</strong> · {c.phone}{v && " · " + vehicleName(v)}
        </button>)}
        {!matches.length && <p>No match. Check the spelling or add a customer.</p>}
      </div>}
      <div className="intake-fields">
        <label>Customer<select required form="repair-order" value={form.customer} onChange={e => choose(e.target.value)}>
          <option value="">Select customer</option>
          {customers.map(c => <option key={c._id} value={c._id}>{c.name} · {c.phone}</option>)}
        </select></label>
        <label>Vehicle<select required form="repair-order" disabled={!customer} value={form.vehicle} onChange={e => choose(form.customer, e.target.value)}>
          <option value="">Select vehicle</option>
          {garage.map(v => <option key={v._id} value={v._id}>{vehicleName(v)}</option>)}
        </select></label>
      </div>
      {customer && <div className="intake-actions">
        <button type="button" className="text-button" onClick={() => show("vehicle")}>+ Add vehicle for {customer.name}</button>
        {!garage.length && <span>No vehicles on file yet.</span>}
      </div>}
    </fieldset> : <form key={mode} onSubmit={save}>
      <strong>{mode === "customer" ? "New customer" : "New vehicle for " + customer.name}</strong>
      <p>Saved records stay on file even if you cancel the work order.</p>
      <fieldset disabled={busy} className="intake-fields">
        {mode === "customer" ? <>
          <label>Full name<input name="name" autoComplete="name" required autoFocus defaultValue={/[a-z]/i.test(query) && !query.includes("@") ? query : ""}/></label>
          <label>Phone<input name="phone" type="tel" autoComplete="tel" required value={phone} onChange={e => setPhone(e.target.value)}/></label>
          {duplicates?.length > 0 && <div className="intake-warning">This phone is already on file.
            {duplicates.map(c => <button className="text-button" type="button" key={c._id} onClick={() => choose(c._id)}>Use {c.name}</button>)}
          </div>}
          <label>Email (optional)<input name="email" type="email" defaultValue={query.includes("@") ? query.trim() : ""} autoComplete="email"/></label>
          <label>Address (optional)<input name="address" autoComplete="street-address"/></label>
        </> : <>
          <label>Year<input name="year" type="number" min="1900" max="2100" required autoFocus/></label>
          <label>Make<input name="make" required placeholder="Toyota"/></label>
          <label>Model<input name="model" required placeholder="Camry"/></label>
          <label>Plate (optional)<input name="plate"/></label>
          <label>Mileage (optional)<input name="mileage" type="number" min="0"/></label>
          <label>VIN (optional)<input name="vin" value={vin} onChange={e => setVin(e.target.value)}/></label>
          {sameVin && <div className="intake-warning">VIN already on file. {ownerId(sameVin) === form.customer ?
            <button type="button" className="text-button" onClick={() => choose(form.customer, sameVin._id)}>Use {vehicleName(sameVin)}</button> :
            "Check the registered owner before continuing."}</div>}
        </>}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="intake-actions">
        <button type="button" className="button secondary" disabled={busy} onClick={() => show("")}>Back to order</button>
        <button className="button primary" disabled={busy || Boolean(sameVin)}>{busy ? "Saving…" : mode === "customer" ? "Save customer & add vehicle" : "Save & select vehicle"}</button>
      </div>
    </form>}
  </section>;
}
