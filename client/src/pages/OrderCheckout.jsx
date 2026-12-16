import { useState } from "react";
import { Phone, Share2 } from "lucide-react";
import api from "../api.js";
import { paymentPreview, settlement } from "./settlement.js";
import "./OrderCheckout.css";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const money = cents => usd.format(cents / 100);

export function Balance({ order }) {
  const bill = settlement(order);
  return <small className="order-balance">{bill.label}{bill.collectible && " · " + money(bill.due) + " due"}</small>;
}

export default function OrderCheckout({ order, methods, onPayment, busy }) {
  const bill = settlement(order);
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("");
  const [pdf, setPdf] = useState(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const preview = paymentPreview(order, amount);
  const phone = String(order.customer?.phone || "").replace(/[^+0-9]/g, "");
  const shareable = typeof navigator !== "undefined" && navigator.share && navigator.canShare;

  async function shareInvoice() {
    setNotice("");
    setLoading(true);
    try {
      if (pdf) {
        await navigator.share({ files: [pdf], title: "Invoice " + order.orderNumber });
        setPdf(null);
        return;
      }
      const { data } = await api.get("/work-orders/" + order._id + "/invoice", { responseType: "blob" });
      const file = new File([data], "Invoice-" + order.orderNumber + ".pdf", { type: "application/pdf" });
      if (!navigator.canShare({ files: [file] })) {
        setNotice("This device cannot share PDFs. Use Download invoice instead.");
        return;
      }
      setPdf(file);
      setNotice("PDF ready. Choose the recipient in your device’s share menu.");
    } catch (error) {
      if (error.name !== "AbortError") setNotice("Could not share this PDF. Try Download invoice.");
    } finally {
      setLoading(false);
    }
  }

  return <section className="checkout-box" aria-label="Payment summary">
    <div className="checkout-figures">
      <div>Invoice total<strong>{money(bill.total)}</strong></div>
      <div>Paid to date<strong>{money(bill.paid)}</strong></div>
      <div>{bill.collectible ? "Balance due" : "Payment status"}<strong>{bill.collectible ? money(bill.due) : bill.label}</strong></div>
    </div>
    <div className="checkout-tools">
      {bill.collectible && <button className="button primary" disabled={busy} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Close payment" : "Record payment"}</button>}
      {/^[+]?\d{7,15}$/.test(phone) && <a className="button secondary" href={"tel:" + phone}><Phone size={16}/>Call customer</a>}
      {shareable && <button className="button secondary" disabled={loading || busy} onClick={shareInvoice}><Share2 size={16}/>{loading ? "Please wait…" : pdf ? "Choose recipient" : "Prepare PDF to share"}</button>}
    </div>
    {notice && <p role="status">{notice}</p>}
    {open && <form onSubmit={e => { e.preventDefault(); if (preview && method && !busy) onPayment(preview.paid, method); }}>
      <label>Payment received ($)<input required inputMode="decimal" placeholder="0.00" value={amount} onChange={e => setAmount(e.target.value)} /></label>
      <button type="button" className="button secondary" onClick={() => setAmount((bill.due / 100).toFixed(2))}>Full balance</button>
      <label>Payment method<select required value={method} onChange={e => setMethod(e.target.value)}>
        <option value="">Choose method</option>
        {methods.filter(m => m !== "Pending").map(m => <option key={m}>{m}</option>)}
      </select></label>
      <button className="button primary" disabled={!preview || !method || busy}>Review payment</button>
      <p role="status">{preview ? "Remaining after payment: " + usd.format(preview.remaining) : amount ? "Enter a positive amount up to " + money(bill.due) + " with at most two decimals." : "Record money already received. This does not charge the customer."}</p>
    </form>}
  </section>;
}
