import OrderIntake from "./OrderIntake.jsx";
import { ownerId, selectPair } from "./orderLinks.js";
import { Balance } from "./OrderCheckout.jsx";
import { useEffect, useMemo, useState } from "react";
import api, { errorMessage } from "../api.js";
import Modal from "../components/Modal.jsx";
import { Alert, Empty, Loading } from "../components/PageState.jsx";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { appendReceiptLines, previewReceipt } from "../receiptReader.js";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const labels = { pending: "Pending", in_progress: "In progress", completed: "Completed", cancelled: "Cancelled" };
const paymentMethods = ["Pending", "Cash", "Credit / Debit Card", "Zelle", "Cash App", "Check", "Other"];
const TRAVEL_RATE_PER_MILE = 2.5;

function calculateTravelFee(distanceMilesOneWay, ratePerMile = TRAVEL_RATE_PER_MILE) {
  const amount = Number(distanceMilesOneWay || 0) * 2 * Number(ratePerMile || 0);
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}
const blank = {
  customer: "", vehicle: "", status: "pending",
  services: [{ description: "", quantity: 1, price: 0, cost: 0, laborHours: 0, laborReference: "", laborSourceUrl: "" }],
  dtcCodes: [{ code: "", description: "", status: "active" }],
  oilChange: { performed: false, mileage: 0, serviceDate: new Date().toISOString().slice(0, 10), intervalMiles: 3000, intervalMonths: 3, notes: "" },
  labor: 0, travelDistanceMilesOneWay: 0, travelRatePerMile: TRAVEL_RATE_PER_MILE, taxRate: 0, paymentMethod: "Pending", notes: "",
};

export default function WorkOrders() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [orders, setOrders] = useState([]);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState("");
  const [busy, setBusy] = useState(false);
  const [customers, setCustomers] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blank);
  const [saving, setSaving] = useState(false);
  const [readingReceipt, setReadingReceipt] = useState(false);
  const [laborLookup, setLaborLookup] = useState({});
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");

  async function loadOrders() {
    setLoading(true);
    try {
      const { data } = await api.get("/work-orders", { params: { page, limit: 25, status: status || undefined, search: query || undefined } });
      setOrders(data.items); setPagination(data.pagination);
    } catch (requestError) { setError(errorMessage(requestError)); }
    finally { setLoading(false); }
  }
  async function loadReferences() {
    try {
      const [{ data: customerData }, { data: vehicleData }] = await Promise.all([api.get("/customers"), api.get("/vehicles")]);
      setCustomers(customerData); setVehicles(vehicleData); setReady(true);
    } catch (requestError) { setError(errorMessage(requestError)); }
  }
  useEffect(() => { loadReferences(); }, []);
  useEffect(() => { loadOrders(); }, [page, status, query]);
  useEffect(() => {
    if (searchParams.get("new") === "1" && ready && !modalOpen) open();
  }, [searchParams, ready]);

  const subtotal = useMemo(() => form.services.reduce((sum, item) => sum + Number(item.quantity || 0) * Number(item.price || 0), 0) + Number(form.labor || 0) + calculateTravelFee(form.travelDistanceMilesOneWay, form.travelRatePerMile), [form]);
  const partsCost = useMemo(() => form.services.reduce((sum, item) => sum + Number(item.quantity || 0) * Number(item.cost || 0), 0), [form]);

  function open(order = null) {
    setMode(""); setError(""); setLaborLookup({});
    setEditing(order);
    if (order) {
      setForm({
        customer: order.customer?._id || "", vehicle: order.vehicle?._id || "", status: order.status,
        services: order.services.length ? order.services.map((item) => ({ ...item, description: item.description || "", quantity: item.quantity || 1, price: item.price || 0, cost: item.cost || 0, laborHours: item.laborHours || 0, laborReference: item.laborReference || "", laborSourceUrl: item.laborSourceUrl || "" })) : [{ description: "", quantity: 1, price: 0, cost: 0, laborHours: 0, laborReference: "", laborSourceUrl: "" }],
        dtcCodes: order.dtcCodes?.length ? order.dtcCodes.map(({ code, description, status }) => ({ code, description, status })) : [{ code: "", description: "", status: "active" }],
        oilChange: {
          performed: Boolean(order.oilChange?.performed),
          mileage: order.oilChange?.mileage || order.vehicle?.mileage || 0,
          serviceDate: order.oilChange?.serviceDate ? order.oilChange.serviceDate.slice(0, 10) : new Date().toISOString().slice(0, 10),
          intervalMiles: order.oilChange?.intervalMiles || 3000,
          intervalMonths: order.oilChange?.intervalMonths || 3,
          notes: order.oilChange?.notes || "",
        },
        labor: order.labor || 0, travelDistanceMilesOneWay: order.travelDistanceMilesOneWay || 0, travelRatePerMile: order.travelRatePerMile ?? TRAVEL_RATE_PER_MILE, taxRate: order.taxRate || 0, paymentMethod: order.paymentMethod || "Pending", notes: order.notes || "",
      });
    } else {
      const pair = selectPair(customers, vehicles, searchParams.get("customer"), searchParams.get("vehicle"));
      if (pair.customer && searchParams.get("addVehicle") === "1") setMode("vehicle");
      setForm({
        ...blank,
        customer: pair.customer,
        vehicle: pair.vehicle,
        oilChange: { ...blank.oilChange, mileage: pair.mileage },
        services: [{ description: "", quantity: 1, price: 0, cost: 0 }],
        dtcCodes: [{ code: "", description: "", status: "active" }],
      });
    }
    setModalOpen(true);
  }

  function select(customer, vehicleId, people = customers, cars = vehicles) {
    const pair = selectPair(people, cars, customer, vehicleId);
    setLaborLookup({});
    setForm(old => ({ ...old, customer: pair.customer, vehicle: pair.vehicle,
      oilChange: { ...old.oilChange, mileage: pair.mileage } }));
  }

  function updateService(index, field, value) {
    setForm({ ...form, services: form.services.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value, ...(field === "description" ? { laborHours: 0, laborReference: "", laborSourceUrl: "" } : {}) } : item) });
  }

  async function lookupLaborTime(index) {
    const service = form.services[index];
    if (!form.vehicle || !service?.description?.trim()) return;
    setLaborLookup((current) => ({ ...current, [index]: { loading: true, matches: [], message: "" } }));
    try {
      const { data } = await api.get("/work-orders/labor-times", { params: { vehicleId: form.vehicle, service: service.description } });
      if (data.matches?.length === 1) {
        const match = data.matches[0];
        setForm((current) => ({ ...current, services: current.services.map((item, itemIndex) => itemIndex === index ? { ...item, laborHours: match.hours, laborReference: match.operation, laborSourceUrl: data.manualUrl } : item) }));
      }
      setLaborLookup((current) => ({ ...current, [index]: { loading: false, matches: data.matches || [], message: data.message || "", manualUrl: data.manualUrl || "" } }));
    } catch (requestError) {
      setLaborLookup((current) => ({ ...current, [index]: { loading: false, matches: [], message: errorMessage(requestError) } }));
    }
  }

  function selectLaborTime(index, result, match) {
    setForm((current) => ({ ...current, services: current.services.map((item, itemIndex) => itemIndex === index ? { ...item, laborHours: match.hours, laborReference: match.operation, laborSourceUrl: result.manualUrl } : item) }));
  }

  async function importReceipt(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setReadingReceipt(true); setError("");
    try {
      const receipt = await previewReceipt(file);
      setForm((current) => ({ ...current, services: appendReceiptLines(current.services, receipt.items, { includeCost: true }) }));
    } catch (requestError) { setError(errorMessage(requestError)); }
    finally { setReadingReceipt(false); }
  }

  function updateDtc(index, field, value) {
    setForm({ ...form, dtcCodes: form.dtcCodes.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item) });
  }

  async function downloadInvoice(order) {
    try {
      const response = await api.get(`/work-orders/${order._id}/invoice`, { responseType: "blob" });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Invoice-${order.orderNumber}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (requestError) {
      setError(errorMessage(requestError));
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (saving || busy || mode || !form.customer || !vehicles.some(v => v._id === form.vehicle && ownerId(v) === form.customer)) {
      setError("Select the customer and one of their vehicles.");
      return;
    }
    setSaving(true); setError("");
    try {
      const payload = {
        ...form,
        oilChange: { ...form.oilChange, serviceDate: form.oilChange.serviceDate || null },
        services: form.services.filter((item) => item.description.trim()),
        dtcCodes: form.dtcCodes.filter((item) => item.code.trim()),
      };
      if (editing) await api.put(`/work-orders/${editing._id}`, payload);
      else {
        const { data } = await api.post("/work-orders", payload);
        navigate("/work-orders/" + data._id, { replace: searchParams.get("new") === "1" });
        return;
      }
      setModalOpen(false); setSearchParams({}); await Promise.all([loadOrders(), loadReferences()]);
    } catch (requestError) { setError(errorMessage(requestError)); }
    finally { setSaving(false); }
  }

  async function remove(order) {
    if (!window.confirm(`Delete work order ${order.orderNumber}?`)) return;
    try { await api.delete(`/work-orders/${order._id}`); await loadOrders(); }
    catch (requestError) { setError(errorMessage(requestError)); }
  }

  return (
    <div className="page">
      <div className="page-heading">
        <div><p className="eyebrow">Service desk</p><h1>Work orders</h1><p>Create estimates, track repairs and close completed jobs.</p></div>
        <button className="button primary" onClick={() => open()} disabled={!ready}>+ New work order</button>
      </div>
      {!ready && error && <button className="button secondary" onClick={() => { setError(""); loadReferences(); }}>Reload customers and vehicles</button>}
      <Alert message={modalOpen ? "" : error} onClose={() => setError("")} />
      <form className="module-toolbar order-toolbar" onSubmit={(event) => { event.preventDefault(); setPage(1); setQuery(search.trim()); }}>
        <label><Search /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search order, service or notes" /></label>
        <select aria-label="Filter by status" value={status} onChange={(event) => { setPage(1); setStatus(event.target.value); }}><option value="">All statuses</option>{Object.entries(labels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select>
        <button className="button secondary">Search</button>
      </form>
      <section className="panel">
        {loading ? <Loading /> : orders.length ? <div className="table-wrap"><table>
          <thead><tr><th>Order</th><th>Customer / Vehicle</th><th>Status</th><th>Opened</th><th>Total</th><th className="actions">Actions</th></tr></thead>
          <tbody>{orders.map((order) => <tr key={order._id}>
            <td><button className="record-link" onClick={() => navigate(`/work-orders/${order._id}`)}>{order.orderNumber}</button></td>
            <td>{order.customer && <Link className="record-link" to={"/customers/" + order.customer._id}>{order.customer.name}</Link>}
              <small className="table-note">{order.vehicle && <Link to={"/vehicles/" + order.vehicle._id}>{order.vehicle.year} {order.vehicle.make} {order.vehicle.model} {order.vehicle.plate}</Link>}</small></td>
            <td><span className={`status ${order.status}`}>{labels[order.status]}</span></td>
            <td>{new Date(order.openedAt).toLocaleDateString()}</td><td><strong>{money.format(order.total || 0)}</strong><Balance order={order} /></td>
            <td className="actions"><button className="text-button view-button" onClick={() => navigate(`/work-orders/${order._id}`)}>View</button><button className="text-button" onClick={() => downloadInvoice(order)}>PDF</button><button className="text-button" disabled={!ready} onClick={() => open(order)}>Edit</button><button className="text-button danger" onClick={() => remove(order)}>Delete</button></td>
          </tr>)}</tbody>
        </table></div> : <Empty>No work orders match this view.</Empty>}
        {!loading && <div className="pagination"><span>{pagination.total} work orders · Page {pagination.page} of {pagination.pages}</span><div><button onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page <= 1} aria-label="Previous page"><ChevronLeft /></button><button onClick={() => setPage((value) => Math.min(pagination.pages, value + 1))} disabled={page >= pagination.pages} aria-label="Next page"><ChevronRight /></button></div></div>}
      </section>
      {modalOpen && <Modal title={editing ? `Edit ${editing.orderNumber}` : "New work order"} onClose={() => { if (!busy && !saving) { setModalOpen(false); setSearchParams({}); } }} wide>
        <Alert message={error} onClose={() => setError("")} />
        <OrderIntake customers={customers} vehicles={vehicles} form={form}
          mode={mode} setMode={setMode} busy={busy || saving} setBusy={setBusy} onSelect={select}
          onAddCustomer={c => { const list = [c, ...customers.filter(item => item._id !== c._id)]; setCustomers(list); select(c._id, null, list); }}
          onAddVehicle={v => { const list = [v, ...vehicles.filter(item => item._id !== v._id)]; setVehicles(list); select(form.customer, v._id, customers, list); }} />
        {!mode && <form id="repair-order" className="form-grid" onSubmit={submit}>
          <label className="span-2">Status<select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>{Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <div className="span-2 service-editor">
            <div className="service-heading">
              <strong>Services and parts</strong>
              <span className="line-actions">
                <label className={`text-button file-action ${readingReceipt ? "disabled" : ""}`}>{readingReceipt ? "Reading..." : "Import receipt"}<input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" onChange={importReceipt} disabled={readingReceipt} /></label>
                <button type="button" className="text-button" onClick={() => setForm({ ...form, services: [...form.services, { description: "", quantity: 1, price: 0, cost: 0, laborHours: 0, laborReference: "", laborSourceUrl: "" }] })}>+ Add line</button>
              </span>
            </div>
            <div className="service-row service-labels"><span>Description</span><span>Qty</span><span>Sale price</span><span>Part cost</span><span /></div>
            {form.services.map((item, index) => <div className="service-row" key={index}>
              <input aria-label="Description" placeholder="Description" value={item.description} onChange={(e) => updateService(index, "description", e.target.value)} onBlur={() => lookupLaborTime(index)} />
              <input aria-label="Quantity" type="number" min="0" step="0.1" value={item.quantity} onChange={(e) => updateService(index, "quantity", Number(e.target.value))} />
              <input aria-label="Price" type="number" min="0" step="0.01" value={item.price} onChange={(e) => updateService(index, "price", Number(e.target.value))} />
              <input aria-label="Internal part cost" type="number" min="0" step="0.01" value={item.cost || 0} onChange={(e) => updateService(index, "cost", Number(e.target.value))} />
              <button type="button" className="remove-line" onClick={() => setForm({ ...form, services: form.services.filter((_, i) => i !== index) })} disabled={form.services.length === 1}>x</button>
              <div style={{ gridColumn: "1 / -1", display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                <button type="button" className="text-button" onClick={() => lookupLaborTime(index)} disabled={!form.vehicle || !item.description.trim() || laborLookup[index]?.loading}>{laborLookup[index]?.loading ? "Searching manual..." : "Find labor time in manual"}</button>
                {item.laborHours > 0 && <span>{Number(item.laborHours).toFixed(1)} h · {item.laborReference} {item.laborSourceUrl && <a href={item.laborSourceUrl} target="_blank" rel="noreferrer">Source</a>}</span>}
                {laborLookup[index]?.message && <small>{laborLookup[index].message}</small>}
                {laborLookup[index]?.matches?.length > 1 && laborLookup[index].matches.map((match, matchIndex) => <button type="button" className="text-button" key={matchIndex} onClick={() => selectLaborTime(index, laborLookup[index], match)}>{match.operation} · {match.hours} h</button>)}
              </div>
            </div>)}
          </div>
          <div className="span-2 service-editor">
            <div className="service-heading"><strong>Diagnostic trouble codes (DTC)</strong><button type="button" className="text-button" onClick={() => setForm({ ...form, dtcCodes: [...form.dtcCodes, { code: "", description: "", status: "active" }] })}>+ Add DTC</button></div>
            {form.dtcCodes.map((item, index) => <div className="dtc-row" key={index}>
              <input aria-label="DTC code" placeholder="P0300" value={item.code} onChange={(e) => updateDtc(index, "code", e.target.value.toUpperCase())} />
              <input aria-label="DTC description" placeholder="Description or diagnostic note" value={item.description} onChange={(e) => updateDtc(index, "description", e.target.value)} />
              <select aria-label="DTC status" value={item.status} onChange={(e) => updateDtc(index, "status", e.target.value)}><option value="active">Active</option><option value="pending">Pending</option><option value="history">History</option></select>
              <button type="button" className="remove-line" onClick={() => setForm({ ...form, dtcCodes: form.dtcCodes.filter((_, i) => i !== index) })} disabled={form.dtcCodes.length === 1}>x</button>
            </div>)}
          </div>
          <div className="span-2 service-editor">
            <div className="service-heading"><strong>Oil change performed</strong><span>Updates vehicle mileage and next service</span></div>
            <label className="checkbox-line"><input type="checkbox" checked={form.oilChange.performed} onChange={(e) => setForm({ ...form, oilChange: { ...form.oilChange, performed: e.target.checked } })} /> Mark this work order as an oil change</label>
            {form.oilChange.performed && <div className="oil-change-grid">
              <label>Service date<input type="date" value={form.oilChange.serviceDate} onChange={(e) => setForm({ ...form, oilChange: { ...form.oilChange, serviceDate: e.target.value } })} /></label>
              <label>Current mileage<input type="number" min="0" value={form.oilChange.mileage} onChange={(e) => setForm({ ...form, oilChange: { ...form.oilChange, mileage: Number(e.target.value) } })} /></label>
              <label>Next interval miles<input type="number" min="0" value={form.oilChange.intervalMiles} onChange={(e) => setForm({ ...form, oilChange: { ...form.oilChange, intervalMiles: Number(e.target.value) } })} /></label>
              <label>Next interval months<input type="number" min="0" value={form.oilChange.intervalMonths} onChange={(e) => setForm({ ...form, oilChange: { ...form.oilChange, intervalMonths: Number(e.target.value) } })} /></label>
              <label className="span-2">Oil/filter notes<input value={form.oilChange.notes} onChange={(e) => setForm({ ...form, oilChange: { ...form.oilChange, notes: e.target.value } })} placeholder="5W-20, filter number, brand..." /></label>
            </div>}
          </div>
          <div className="span-2 service-editor">
            <div className="service-heading"><strong>Mobile travel</strong><span>Round-trip charge at {money.format(form.travelRatePerMile)} per mile.</span></div>
            <label>One-way road miles from shop<input type="number" min="0" step="0.1" value={form.travelDistanceMilesOneWay} onChange={(e) => setForm({ ...form, travelDistanceMilesOneWay: Number(e.target.value) })} /></label>
            <p className="detail-empty">Round trip: {(Number(form.travelDistanceMilesOneWay || 0) * 2).toLocaleString()} mi · Travel charge: {money.format(calculateTravelFee(form.travelDistanceMilesOneWay, form.travelRatePerMile))}</p>
          </div>
          <label>Labor<input type="number" min="0" step="0.01" value={form.labor} onChange={(e) => setForm({ ...form, labor: Number(e.target.value) })} /></label>
          <label>Tax rate (%)<input type="number" min="0" max="100" step="0.01" value={form.taxRate} onChange={(e) => setForm({ ...form, taxRate: Number(e.target.value) })} /></label>
          <label className="span-2">Payment method<select value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}>{paymentMethods.map((method) => <option key={method} value={method}>{method}</option>)}</select></label>
          <label className="span-2">Notes<textarea rows="3" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></label>
          <div className="order-total span-2"><span>Estimated total</span><strong>{money.format(subtotal * (1 + Number(form.taxRate || 0) / 100))}</strong></div>
          <div className="profit-preview span-2"><span>Parts cost: <strong>{money.format(partsCost)}</strong></span><span>Gross profit before overhead: <strong>{money.format(subtotal - partsCost)}</strong></span></div>
          <div className="form-actions span-2"><button type="button" className="button secondary" onClick={() => { setModalOpen(false); setSearchParams({}); }}>Cancel</button><button className="button primary" disabled={saving || !form.vehicle || !form.customer}>{saving ? "Saving..." : "Save work order"}</button></div>
        </form>}
      </Modal>}
    </div>
  );
}
