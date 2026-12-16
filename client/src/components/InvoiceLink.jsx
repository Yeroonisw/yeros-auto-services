import { useState } from "react";
import api, { errorMessage } from "../api.js";

export default function InvoiceLink({ order }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function download() {
    setBusy(true);
    setError("");
    try {
      const { data } = await api.get("/work-orders/" + order._id + "/invoice", { responseType: "blob" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(data);
      link.download = "Invoice-" + order.orderNumber + ".pdf";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }
  return <><button type="button" className="text-button" onClick={download} disabled={busy} aria-label={"Download invoice " + order.orderNumber}>{busy ? "Preparing…" : "Invoice PDF"}</button>{error && <small role="alert">{error}</small>}</>;
}
