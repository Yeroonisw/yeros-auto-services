import OrderCheckout from "./OrderCheckout.jsx";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, CalendarDays, CarFront, Clock3, Download, Hash, Plus, Save, UserRound, X } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import api, { errorMessage } from "../api.js";
import { Alert, Loading } from "../components/PageState.jsx";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const labels = { pending: "Pending", in_progress: "In progress", completed: "Completed", cancelled: "Cancelled" };
const paymentMethods = ["Pending", "Cash", "Credit / Debit Card", "Zelle", "Cash App", "Check", "Other"];
const TRAVEL_RATE_PER_MILE = 2.5;

function calculateTravelFee(distanceMilesOneWay, ratePerMile = TRAVEL_RATE_PER_MILE) {
  const amount = Number(distanceMilesOneWay || 0) * 2 * Number(ratePerMile || 0);
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

function orderToForm(order) {
  return {
    customer: order.customer?._id || order.customer || "",
    vehicle: order.vehicle?._id || order.vehicle || "",
    status: order.status || "pending",
    services: order.services?.length ? order.services.map((item) => ({ ...item, description: item.description || "", quantity: item.quantity || 1, price: item.price || 0, cost: item.cost || 0, laborHours: item.laborHours || 0, laborReference: item.laborReference || "", laborSourceUrl: item.laborSourceUrl || "" })) : [{ description: "", quantity: 1, price: 0, cost: 0, laborHours: 0, laborReference: "", laborSourceUrl: "" }],
    dtcCodes: order.dtcCodes?.length ? order.dtcCodes.map(({ code, description, status }) => ({
      code: code || "",
      description: description || "",
      status: status || "active",
    })) : [{ code: "", description: "", status: "active" }],
    oilChange: {
      performed: Boolean(order.oilChange?.performed),
      mileage: order.oilChange?.mileage || order.vehicle?.mileage || 0,
      serviceDate: order.oilChange?.serviceDate ? order.oilChange.serviceDate.slice(0, 10) : new Date().toISOString().slice(0, 10),
      intervalMiles: order.oilChange?.intervalMiles || 3000,
      intervalMonths: order.oilChange?.intervalMonths || 3,
      notes: order.oilChange?.notes || "",
    },
    labor: order.labor || 0,
    travelDistanceMilesOneWay: order.travelDistanceMilesOneWay || 0,
    travelRatePerMile: order.travelRatePerMile ?? TRAVEL_RATE_PER_MILE,
    taxRate: order.taxRate || 0,
    paymentMethod: order.paymentMethod || "Pending",
    amountPaid: Number(order.amountPaid || 0),
    notes: order.notes || "",
  };
}

export default function WorkOrderDetail() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [order, setOrder] = useState(null);
  const [status, setStatus] = useState("");
  const [editOpen, setEditOpen] = useState(searchParams.get("edit") === "1");
  const [form, setForm] = useState(null);
  const [savingStatus, setSavingStatus] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);
  const [error, setError] = useState("");
  const [laborLookup, setLaborLookup] = useState({});
  const [timeEntries, setTimeEntries] = useState([]);

  async function loadOrder() {
    try {
      const [{ data }, { data: laborData }] = await Promise.all([
        api.get(`/work-orders/${id}`),
        api.get(`/work-orders/${id}/labor-time`),
      ]);
      setOrder(data);
      setStatus(data.status);
      setForm(orderToForm(data));
      setTimeEntries(laborData.entries || []);
    } catch (requestError) {
      setError(errorMessage(requestError));
    }
  }

  useEffect(() => { loadOrder(); }, [id]);

  useEffect(() => {
    if (searchParams.get("edit") === "1" && order) {
      setForm(orderToForm(order));
      setEditOpen(true);
    }
  }, [searchParams, order]);

  async function saveStatus() {
    if (!status || status === order.status) return;
    setSavingStatus(true);
    setError("");
    try {
      await api.put(`/work-orders/${id}`, { status });
      await loadOrder();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setSavingStatus(false);
    }
  }

  const subtotal = useMemo(() => {
    if (!form) return 0;
    return form.services.reduce((sum, item) => sum + Number(item.quantity || 0) * Number(item.price || 0), 0) + Number(form.labor || 0) + calculateTravelFee(form.travelDistanceMilesOneWay, form.travelRatePerMile);
  }, [form]);
  const partsCost = useMemo(() => {
    if (!form) return 0;
    return form.services.reduce((sum, item) => sum + Number(item.cost || 0), 0);
  }, [form]);
  const invoiceTotal = subtotal * (1 + Number(form?.taxRate || 0) / 100);

  function openEditor() {
    if (order) setForm(orderToForm(order));
    setEditOpen(true);
    setSearchParams({ edit: "1" });
  }

  function closeEditor() {
    if (order) setForm(orderToForm(order));
    setEditOpen(false);
    setSearchParams({});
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

  function updateDtc(index, field, value) {
    setForm({ ...form, dtcCodes: form.dtcCodes.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item) });
  }

  async function saveOrder(event) {
    event.preventDefault();
    const invoiceTotal = subtotal * (1 + Number(form.taxRate || 0) / 100);
    if (Number(form.amountPaid || 0) > invoiceTotal + 0.005) {
      setError("Amount paid cannot exceed the invoice total.");
      return;
    }
    setSavingOrder(true);
    setError("");
    try {
      await api.put(`/work-orders/${id}`, {
        ...form,
        oilChange: { ...form.oilChange, serviceDate: form.oilChange.serviceDate || null },
        services: form.services.filter((item) => item.description.trim()),
        dtcCodes: form.dtcCodes.filter((item) => item.code.trim()),
      });
      setEditOpen(false);
      setSearchParams({});
      await loadOrder();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setSavingOrder(false);
    }
  }

  async function recordPayment(paid, paymentMethod) {
    const received = money.format(paid - Number(order.amountPaid || 0));
    if (!window.confirm("Record " + received + " via " + paymentMethod + " for " + order.orderNumber +
      "?\nTotal paid: " + money.format(paid) + " · Remaining: " + money.format(order.total - paid) +
      "\nThis updates the order’s payment method. No charge will be made.")) return;
    setSavingOrder(true);
    setError("");
    try {
      const { data: latest } = await api.get("/work-orders/" + id);
      if (["updatedAt", "amountPaid", "paymentStatus", "status", "total", "paymentMethod"].some(key => latest[key] !== order[key])) {
        setOrder(latest);
        setStatus(latest.status);
        setError("Order changed. Review the updated balance before recording payment.");
        return;
      }
      const { data } = await api.put("/work-orders/" + id, { amountPaid: paid, paymentMethod });
      setOrder(data);
      setStatus(data.status);
    } catch (requestError) {
      setError("Check the current balance before retrying. " + errorMessage(requestError));
    } finally {
      setSavingOrder(false);
    }
  }

  async function downloadInvoice() {
    try {
      const response = await api.get(`/work-orders/${id}/invoice`, { responseType: "blob" });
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

  if (!order && !error) return <div className="page"><Loading /></div>;

  return <div className="page order-detail-page">
    <Alert message={error} onClose={() => setError("")} />
    {order && <>
      <div className="detail-topbar">
        <Link className="back-link" to="/work-orders"><ArrowLeft size={17} /> Work orders</Link>
        <div className="detail-action-row">
          <button className="button primary" onClick={openEditor} disabled={savingOrder || editOpen || savingStatus}>Edit order</button>
          <button className="button primary" onClick={downloadInvoice} disabled={editOpen || savingOrder || savingStatus}><Download size={16} /> Download invoice</button>
        </div>
      </div>
      {!editOpen && <OrderCheckout key={[order._id, order.updatedAt, order.amountPaid, order.status].join(":")}
        order={order} methods={paymentMethods} onPayment={recordPayment}
        busy={savingOrder || savingStatus || status !== order.status} />}
      {editOpen && form && <section className="panel work-order-editor-panel">
        <div className="panel-heading">
          <div><h2>Edit work order</h2><p>Update services, prices, labor, diagnostics, oil change and notes.</p></div>
          <button className="icon-button" type="button" onClick={closeEditor} aria-label="Close editor"><X size={17} /></button>
        </div>
        <form className="form-grid" onSubmit={saveOrder}>
          <label>Status<select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>{Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label>Payment method<select value={form.paymentMethod} onChange={(event) => setForm({ ...form, paymentMethod: event.target.value })}>{paymentMethods.map((method) => <option key={method} value={method}>{method}</option>)}</select></label>
          <label>Amount paid to date ($)<input type="number" min="0" step="0.01" value={form.amountPaid} onChange={(event) => setForm({ ...form, amountPaid: Number(event.target.value) })} /></label>
          <div className="span-2 service-editor">
            <div className="service-heading">
              <strong>Services and parts</strong>
              <button type="button" className="text-button" onClick={() => setForm({ ...form, services: [...form.services, { description: "", quantity: 1, price: 0, cost: 0, laborHours: 0, laborReference: "", laborSourceUrl: "" }] })}><Plus size={13} /> Add line</button>
            </div>
            <div className="service-row service-labels"><span>Description</span><span>Qty</span><span>Sale price</span><span>Part cost</span><span /></div>
            {form.services.map((item, index) => <div className="service-row" key={index}>
              <input aria-label="Description" placeholder="Description" value={item.description} onChange={(event) => updateService(index, "description", event.target.value)} onBlur={() => lookupLaborTime(index)} />
              <input aria-label="Quantity" type="number" min="0" step="0.1" value={item.quantity} onChange={(event) => updateService(index, "quantity", Number(event.target.value))} />
              <input aria-label="Price" type="number" min="0" step="0.01" value={item.price} onChange={(event) => updateService(index, "price", Number(event.target.value))} />
              <input aria-label="Internal part cost" type="number" min="0" step="0.01" value={item.cost || 0} onChange={(event) => updateService(index, "cost", Number(event.target.value))} />
              <button type="button" className="remove-line" onClick={() => setForm({ ...form, services: form.services.filter((_, itemIndex) => itemIndex !== index) })} disabled={form.services.length === 1}>x</button>
              <div style={{ gridColumn: "1 / -1", display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                <button type="button" className="text-button" onClick={() => lookupLaborTime(index)} disabled={!form.vehicle || !item.description.trim() || laborLookup[index]?.loading}>{laborLookup[index]?.loading ? "Searching manual..." : "Find labor time in manual"}</button>
                {item.laborHours > 0 && <span>{Number(item.laborHours).toFixed(1)} h · {item.laborReference} {item.laborSourceUrl && <a href={item.laborSourceUrl} target="_blank" rel="noreferrer">Source</a>}</span>}
                {laborLookup[index]?.message && <small>{laborLookup[index].message}</small>}
                {laborLookup[index]?.matches?.length > 1 && laborLookup[index].matches.map((match, matchIndex) => <button type="button" className="text-button" key={matchIndex} onClick={() => selectLaborTime(index, laborLookup[index], match)}>{match.operation} · {match.hours} h</button>)}
              </div>
            </div>)}
          </div>
          <div className="span-2 service-editor">
            <div className="service-heading">
              <strong>Diagnostic trouble codes</strong>
              <button type="button" className="text-button" onClick={() => setForm({ ...form, dtcCodes: [...form.dtcCodes, { code: "", description: "", status: "active" }] })}><Plus size={13} /> Add DTC</button>
            </div>
            {form.dtcCodes.map((item, index) => <div className="dtc-row" key={index}>
              <input aria-label="DTC code" placeholder="P0300" value={item.code} onChange={(event) => updateDtc(index, "code", event.target.value.toUpperCase())} />
              <input aria-label="DTC description" placeholder="Description or diagnostic note" value={item.description} onChange={(event) => updateDtc(index, "description", event.target.value)} />
              <select aria-label="DTC status" value={item.status} onChange={(event) => updateDtc(index, "status", event.target.value)}><option value="active">Active</option><option value="pending">Pending</option><option value="history">History</option></select>
              <button type="button" className="remove-line" onClick={() => setForm({ ...form, dtcCodes: form.dtcCodes.filter((_, itemIndex) => itemIndex !== index) })} disabled={form.dtcCodes.length === 1}>x</button>
            </div>)}
          </div>
          <div className="span-2 service-editor">
            <div className="service-heading"><strong>Oil change</strong><span>Updates the vehicle reminder when saved.</span></div>
            <label className="checkbox-line"><input type="checkbox" checked={form.oilChange.performed} onChange={(event) => setForm({ ...form, oilChange: { ...form.oilChange, performed: event.target.checked } })} /> Mark this work order as an oil change</label>
            {form.oilChange.performed && <div className="oil-change-grid">
              <label>Service date<input type="date" value={form.oilChange.serviceDate} onChange={(event) => setForm({ ...form, oilChange: { ...form.oilChange, serviceDate: event.target.value } })} /></label>
              <label>Current mileage<input type="number" min="0" value={form.oilChange.mileage} onChange={(event) => setForm({ ...form, oilChange: { ...form.oilChange, mileage: Number(event.target.value) } })} /></label>
              <label>Next interval miles<input type="number" min="0" value={form.oilChange.intervalMiles} onChange={(event) => setForm({ ...form, oilChange: { ...form.oilChange, intervalMiles: Number(event.target.value) } })} /></label>
              <label>Next interval months<input type="number" min="0" value={form.oilChange.intervalMonths} onChange={(event) => setForm({ ...form, oilChange: { ...form.oilChange, intervalMonths: Number(event.target.value) } })} /></label>
              <label className="span-2">Oil/filter notes<input value={form.oilChange.notes} onChange={(event) => setForm({ ...form, oilChange: { ...form.oilChange, notes: event.target.value } })} placeholder="5W-20, filter number, brand..." /></label>
            </div>}
          </div>
          <div className="span-2 service-editor">
            <div className="service-heading"><strong>Mobile travel</strong><span>Round-trip charge at {money.format(form.travelRatePerMile)} per mile.</span></div>
            <label>One-way road miles from shop<input type="number" min="0" step="0.1" value={form.travelDistanceMilesOneWay} onChange={(event) => setForm({ ...form, travelDistanceMilesOneWay: Number(event.target.value) })} /></label>
            <p className="detail-empty">Round trip: {(Number(form.travelDistanceMilesOneWay || 0) * 2).toLocaleString()} mi · Travel charge: {money.format(calculateTravelFee(form.travelDistanceMilesOneWay, form.travelRatePerMile))}</p>
          </div>
          <label>Labor<input type="number" min="0" step="0.01" value={form.labor} onChange={(event) => setForm({ ...form, labor: Number(event.target.value) })} /></label>
          <label>Tax rate (%)<input type="number" min="0" max="100" step="0.01" value={form.taxRate} onChange={(event) => setForm({ ...form, taxRate: Number(event.target.value) })} /></label>
          <label className="span-2">Notes<textarea rows="4" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} /></label>
          <div className="order-total span-2"><span>Invoice total</span><strong>{money.format(invoiceTotal)}</strong></div>
          <div className="profit-preview span-2"><span>Paid: <strong>{money.format(form.amountPaid || 0)}</strong></span><span>Balance due: <strong>{money.format(Math.max(0, invoiceTotal - Number(form.amountPaid || 0)))}</strong></span></div>
          <div className="profit-preview span-2"><span>Parts cost: <strong>{money.format(partsCost)}</strong></span><span>Gross profit before overhead: <strong>{money.format(subtotal - partsCost)}</strong></span></div>
          <div className="form-actions span-2"><button type="button" className="button secondary" onClick={closeEditor}>Cancel</button><button className="button primary" disabled={savingOrder}><Save size={16} /> {savingOrder ? "Saving..." : "Save changes"}</button></div>
        </form>
      </section>}
      <section className="detail-hero">
        <div>
          <p className="eyebrow">Work order</p>
          <h1>{order.orderNumber}</h1>
          <p>{order.customer?.name} - {order.vehicle?.year} {order.vehicle?.make} {order.vehicle?.model}</p>
        </div>
        <div className="detail-status-editor">
          <span className={`status large ${order.status}`}>{labels[order.status]}</span>
          <label>
            <span>Change status</span>
            <select value={status} onChange={(event) => setStatus(event.target.value)} disabled={savingStatus || savingOrder || editOpen}>
              {Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <button className="button primary" onClick={saveStatus} disabled={savingStatus || savingOrder || editOpen || status === order.status}>
            {savingStatus ? "Saving..." : "Save status"}
          </button>
        </div>
      </section>
      <section className="detail-summary-grid">
        <article><UserRound /><span>Customer</span><strong>{order.customer && <Link to={"/customers/" + order.customer._id}>{order.customer.name}</Link>}</strong><small>{order.customer?.phone}<br />{order.customer?.email}{order.customer?.address && <><br />{order.customer.address}</>}</small></article>
        <article><CarFront /><span>Vehicle</span><strong>{order.vehicle && <Link to={"/vehicles/" + order.vehicle._id}>{order.vehicle.year} {order.vehicle.make} {order.vehicle.model}</Link>}</strong><small>{order.vehicle?.plate || "No plate"} - {Number(order.vehicle?.mileage || 0).toLocaleString()} mi</small></article>
        <article><Hash /><span>VIN</span><strong>{order.vehicle?.vin || "Not recorded"}</strong><small>{order.vehicle?.color || "Color not recorded"}</small></article>
        <article><CalendarDays /><span>Opened</span><strong>{new Date(order.openedAt).toLocaleDateString()}</strong><small>{order.completedAt ? `Completed ${new Date(order.completedAt).toLocaleDateString()}` : "Not completed"}</small></article>
      </section>
      <div className="detail-columns">
        <section className="panel detail-section">
          <div className="panel-heading"><h2>Services and parts</h2><p>Complete breakdown of this repair.</p></div>
          <div className="detail-lines">
            <div className="detail-line heading"><span>Description</span><span>Qty</span><span>Price</span><span>Amount</span></div>
            {order.services.length ? order.services.map((service, index) => <div className="detail-line" key={index}>
              <strong>{service.description}{service.laborHours > 0 && <small className="table-note">{Number(service.laborHours).toFixed(1)} h · {service.laborReference} {service.laborSourceUrl && <a href={service.laborSourceUrl} target="_blank" rel="noreferrer">Manual</a>}</small>}</strong><span>{service.quantity}</span><span>{money.format(service.price)}</span><span>{money.format(service.quantity * service.price)}</span>
            </div>) : <p className="detail-empty">No service lines recorded.</p>}
            {order.labor > 0 && <div className="detail-line labor"><strong>Labor</strong><span /><span /><span>{money.format(order.labor)}</span></div>}
            {Number(order.travelDistanceMilesOneWay || 0) > 0 && <div className="detail-line labor"><strong>Mobile travel (round trip)</strong><span>{(Number(order.travelDistanceMilesOneWay) * 2).toLocaleString()} mi</span><span>{money.format(order.travelRatePerMile ?? TRAVEL_RATE_PER_MILE)}/mi</span><span>{money.format(order.travelFee ?? calculateTravelFee(order.travelDistanceMilesOneWay, order.travelRatePerMile))}</span></div>}
          </div>
          <div className="detail-totals">
            <div><span>Subtotal</span><strong>{money.format(order.subtotal)}</strong></div>
            <div><span>Tax ({order.taxRate}%)</span><strong>{money.format(order.total - order.subtotal)}</strong></div>
            <div className="grand-total"><span>Total</span><strong>{money.format(order.total)}</strong></div>
            <div><span>Paid</span><strong>{money.format(order.amountPaid || 0)}</strong></div>
            <div className="grand-total"><span>Balance due</span><strong>{money.format(order.balanceDue ?? Math.max(0, order.total - Number(order.amountPaid || 0)))}</strong></div>
          </div>
        </section>
        <aside className="detail-side">
          <section className="panel detail-section">
            <div className="panel-heading"><h2>Repair time</h2><p>Manual estimate compared with mechanic timers.</p></div>
            <div className="finance-breakdown">
              <div><span>Manual estimate</span><strong>{order.services.reduce((sum, service) => sum + Number(service.laborHours || 0), 0).toFixed(1)} h</strong></div>
              <div><span>Tracked time</span><strong>{(timeEntries.reduce((sum, entry) => sum + Number(entry.minutes || 0) + (!entry.clockOut ? Math.max(0, Math.round((Date.now() - new Date(entry.clockIn)) / 60000)) : 0), 0) / 60).toFixed(1)} h</strong></div>
            </div>
            <div className="time-list">{timeEntries.length ? timeEntries.map((entry) => <div key={entry._id}><span className={entry.clockOut ? "complete" : "live"}><Clock3 size={15} /></span><div><strong>{entry.technician?.name || "Mechanic"}</strong><small>{new Date(entry.clockIn).toLocaleString()}</small></div><b>{entry.clockOut ? `${entry.minutes} min` : "Running"}</b></div>) : <p className="detail-empty">No tracked time yet. Start a timer from Mechanics & time.</p>}</div>
          </section>
          {order.oilChange?.performed && <section className="panel detail-section">
            <div className="panel-heading"><h2>Oil change tracking</h2><p>This order updated the vehicle service reminder.</p></div>
            <div className="finance-breakdown">
              <div><span>Service mileage</span><strong>{Number(order.oilChange.mileage || 0).toLocaleString()} mi</strong></div>
              <div><span>Next due</span><strong>{Number((order.oilChange.mileage || 0) + (order.oilChange.intervalMiles || 0)).toLocaleString()} mi</strong></div>
              <div><span>Interval</span><strong>{Number(order.oilChange.intervalMiles || 0).toLocaleString()} mi / {order.oilChange.intervalMonths || 0} mo</strong></div>
            </div>
            {order.oilChange.notes && <p className="detail-notes">{order.oilChange.notes}</p>}
          </section>}
          <section className="panel internal-finance">
            <div className="panel-heading"><h2>Internal profitability</h2><p>Not shown on the customer invoice.</p></div>
            <div className="finance-breakdown">
              <div><span>Sales before tax</span><strong>{money.format(order.subtotal)}</strong></div>
              <div><span>Parts cost</span><strong>{money.format(order.partsCost || 0)}</strong></div>
              <div className="profit-row"><span>Gross profit</span><strong>{money.format(order.grossProfit ?? order.subtotal)}</strong></div>
            </div>
            <small className="internal-note">Gross profit does not include payroll, rent or other overhead expenses.</small>
          </section>
          <section className="panel detail-section">
            <div className="panel-heading"><h2>DTC codes</h2><p>Diagnostic codes recorded for this repair.</p></div>
            <div className="dtc-detail-list">
              {order.dtcCodes?.length ? order.dtcCodes.map((dtc, index) => <article key={index}><strong>{dtc.code}</strong><span>{dtc.description || "No description"}</span><small>{dtc.status}</small></article>) : <p className="detail-empty">No DTC codes recorded.</p>}
            </div>
          </section>
          <section className="panel detail-section">
            <div className="panel-heading"><h2>Notes</h2></div>
            <p className="detail-notes">{order.notes || "No notes recorded for this work order."}</p>
          </section>
          <section className="panel detail-section">
            <div className="panel-heading"><h2>Payment method</h2><p>Printed on the customer invoice.</p></div>
            <div className="finance-breakdown">
              <div><span>Payment method</span><strong>{order.paymentMethod || "Pending"}</strong></div>
              <div><span>Payment status</span><strong>{({ unpaid: "Balance due", partial: "Partially paid", paid: "Paid", refunded: "Refunded" })[order.paymentStatus] || "Balance due"}</strong></div>
              <div><span>Paid</span><strong>{money.format(order.amountPaid || 0)}</strong></div>
              <div className="profit-row"><span>Balance due</span><strong>{money.format(order.balanceDue ?? Math.max(0, order.total - Number(order.amountPaid || 0)))}</strong></div>
            </div>
          </section>
          {order.sourceEstimate && <section className="source-estimate">Created from estimate <strong>{order.sourceEstimate.estimateNumber}</strong></section>}
        </aside>
      </div>
    </>}
  </div>;
}
