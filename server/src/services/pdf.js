import PDFDocument from "pdfkit";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const logoPath = path.resolve(currentDirectory, "../assets/yeros-auto-logo.png");
const zelleQrPath = path.resolve(currentDirectory, "../assets/zelle-qr.jpeg");
const zelleRecipient = "yerosautoservicesllc@gmail.com";

function compactText(value, limit) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  return text.length > limit ? `${text.slice(0, limit - 3)}...` : text;
}

function formatDate(value, fallback = "-") {
  if (!value) return fallback;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString("en-US");
}

function drawZelleQr(doc, x, y, size) {
  doc.save().roundedRect(x, y, size, size, 3).fill("#ffffff");
  if (fs.existsSync(zelleQrPath)) doc.image(zelleQrPath, x + 6, y + 6, { fit: [size - 12, size - 12] });
  doc.restore().roundedRect(x, y, size, size, 3).lineWidth(0.7).strokeColor("#d7e0ea").stroke();
}

function paymentOption(doc, label, selected, x, y) {
  doc.rect(x, y, 9, 9).lineWidth(0.8).strokeColor("#64748b").stroke();
  if (selected) {
    doc.moveTo(x + 2, y + 4.5).lineTo(x + 4, y + 7).lineTo(x + 8, y + 2)
      .lineWidth(1.3).strokeColor("#1d4ed8").stroke();
  }
  doc.font(selected ? "Helvetica-Bold" : "Helvetica").fontSize(7.5).fillColor("#334155")
    .text(label, x + 14, y - 0.2, { lineBreak: false });
}

function addBusinessHeader(doc, title, number, date) {
  doc.rect(0, 0, 612, 110).fill("#0b1324");
  doc.rect(0, 106, 612, 4).fill("#1d4ed8");
  if (fs.existsSync(logoPath)) {
    doc.image(logoPath, 38, 17, { fit: [265, 54], align: "left", valign: "center" });
  } else {
    doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(20).text("YEROS AUTO SERVICES", 38, 25);
  }
  doc.font("Helvetica-Bold").fontSize(9).fillColor("#ffffff").text("MOBILE AUTO REPAIR", 39, 74);
  doc.font("Helvetica").fontSize(7.3).fillColor("#cbd5e1")
    .text("(239) 460-4992  |  yerosautoservicesllc@gmail.com", 39, 88, { lineBreak: false });
  doc.font("Helvetica-Bold").fontSize(22).fillColor("#ffffff").text(title, 388, 25, { width: 180, align: "right" });
  doc.font("Helvetica").fontSize(7.5).fillColor("#cbd5e1")
    .text(number || "-", 368, 58, { width: 200, align: "right" })
    .text(formatDate(date), 368, 72, { width: 200, align: "right" })
    .text("Lehigh Acres, FL", 368, 86, { width: 200, align: "right" });
}

export function invoiceJobs(services) {
  const byId = new Map();
  for (const item of services) {
    const id = item.jobId || "original";
    if (!byId.has(id)) byId.set(id, { name: item.jobName || "", parts: 0, labor: 0, rows: [] });
    const job = byId.get(id);
    const labor = item.lineType === "labor";
    const amount = Number(item.quantity || 0) * Number(item.price || 0);
    job[labor ? "labor" : "parts"] += amount;
    job.rows.push({ description: item.description, quantity: item.quantity, price: item.price, amount, labor });
  }
  return [...byId.values()];
}

function drawInvoiceJobs(doc, jobs, options, generalLabor, travelFee, miles, rate) {
  const ink = "#122338";
  let y = 274;
  function cell(text, x, width, align = "right") {
    doc.text(String(text), x, y, { width, align, lineBreak: false });
  }
  function heading() {
    doc.roundedRect(44, y, 524, 21, 3).fill(ink);
    y += 6;
    doc.font("Helvetica-Bold").fontSize(8).fillColor("#ffffff");
    cell("DESCRIPTION", 52, 216, "left");
    cell("QTY", 270, 30);
    cell("UNIT", 302, 57);
    cell("LABOR", 361, 62);
    cell("PARTS", 425, 62);
    cell("TOTAL", 489, 70);
    y += 19;
  }
  function nextPage() {
    doc.font("Helvetica-Oblique").fontSize(9).fillColor("#526270").text("Continued on next page", 44, y + 8);
    doc.addPage();
    addBusinessHeader(doc, "INVOICE", options.number, options.date);
    y = 130;
    heading();
  }
  function title(job, number, continued) {
    doc.rect(44, y, 524, 18).fill("#e6f3ef");
    y += 4;
    doc.fillColor("#10554d").font("Helvetica-Bold").fontSize(8.5);
    const label = "Job " + number + "  /  " + (job.name || "Services and parts");
    doc.text(label + (continued ? " (cont.)" : ""), 52, y, { width: 303, height: 11, ellipsis: true });
    if (!continued) {
      cell(currency.format(job.labor), 361, 62);
      cell(currency.format(job.parts), 425, 62);
      cell(currency.format(job.labor + job.parts), 489, 70);
    }
    y += 16;
  }
  function row(item, job, number) {
    const text = String(item.description || "").replace(/\s+/g, " ").trim();
    doc.font("Helvetica").fontSize(8);
    const height = Math.min(100, Math.max(16, doc.heightOfString(text, { width: 212 }) + 6));
    if (y + height > 472) {
      nextPage();
      if (job) title(job, number, true);
    }
    doc.font("Helvetica").fontSize(8).fillColor(ink);
    doc.text(text, 52, y, { width: 212, height: height - 2, ellipsis: true });
    cell(item.quantity, 270, 30);
    cell(currency.format(item.price), 302, 57);
    if (!item.travel) cell(currency.format(item.amount), item.labor ? 361 : 425, 62);
    cell(currency.format(item.amount), 489, 70);
    y += height;
    doc.moveTo(44, y - 3).lineTo(568, y - 3).lineWidth(0.4).strokeColor("#dfe6ed").stroke();
  }
  heading();
  jobs.forEach((job, i) => {
    const firstHeight = doc.font("Helvetica").fontSize(8).heightOfString(String(job.rows[0].description || ""), { width: 212 });
    if (y + 20 + Math.min(100, Math.max(16, firstHeight + 6)) > 472) nextPage();
    title(job, i + 1, false);
    for (const item of job.rows) row(item, job, i + 1);
  });
  if (generalLabor) row({ description: "General labor", labor: true, quantity: 1, price: generalLabor, amount: generalLabor });
  if (travelFee) row({ description: "Mobile travel (round trip, miles)", travel: true, quantity: miles, price: rate, amount: travelFee });
}

function addInvoice(doc, record, options) {
  const navy = "#0b1324";
  const blue = "#1d4ed8";
  const muted = "#64748b";
  const line = "#d7e0ea";
  const services = Array.isArray(record.services) ? record.services : [];
  const jobs = invoiceJobs(services);
  const serviceTotal = jobs.reduce((sum, job) => sum + job.parts, 0);
  const laborTotal = jobs.reduce((sum, job) => sum + job.labor, Number(record.labor || 0));
  const travelMilesOneWay = Number(record.travelDistanceMilesOneWay || 0);
  const travelRatePerMile = Number(record.travelRatePerMile ?? 2.5);
  const travelRoundTripMiles = travelMilesOneWay * 2;
  const travelFee = Math.round((travelRoundTripMiles * travelRatePerMile + Number.EPSILON) * 100) / 100;
  const subtotal = Number(record.subtotal ?? serviceTotal + laborTotal + travelFee);
  const total = Number(record.total ?? subtotal);
  const tax = Math.max(0, total - subtotal);
  const amountPaid = Math.min(total, Math.max(0, Number(record.amountPaid || 0)));
  const balanceDue = Math.max(0, Math.round((total - amountPaid + Number.EPSILON) * 100) / 100);
  const paymentStatus = record.paymentStatus === "refunded" ? "REFUNDED" : balanceDue <= 0 && total > 0 ? "PAID" : amountPaid > 0 ? "PARTIAL" : "BALANCE DUE";
  const payment = String(record.paymentMethod || "").toLowerCase();

  addBusinessHeader(doc, "INVOICE", options.number, options.date);
  doc.font("Helvetica-Bold").fontSize(7).fillColor(muted).text("INVOICE #", 44, 126);
  doc.font("Helvetica-Bold").fontSize(10).fillColor(navy).text(options.number || "-", 44, 139);
  doc.font("Helvetica-Bold").fontSize(7).fillColor(muted).text("DATE", 230, 126);
  doc.font("Helvetica").fontSize(9).fillColor(navy).text(formatDate(options.date), 230, 139);
  doc.font("Helvetica-Bold").fontSize(7).fillColor(muted).text("DUE DATE", 360, 126);
  doc.font("Helvetica").fontSize(9).fillColor(navy).text(formatDate(record.promisedAt, "Due upon receipt"), 360, 139, { width: 125 });
  doc.roundedRect(500, 124, 68, 28, 4).fill(blue);
  doc.font("Helvetica-Bold").fontSize(7).fillColor("#ffffff").text(paymentStatus, 502, 134, { width: 64, align: "center", lineBreak: false });

  doc.roundedRect(44, 168, 250, 88, 5).lineWidth(0.7).strokeColor(line).stroke();
  doc.roundedRect(306, 168, 262, 88, 5).lineWidth(0.7).strokeColor(line).stroke();
  doc.font("Helvetica-Bold").fontSize(8).fillColor(blue).text("CUSTOMER INFORMATION", 56, 180);
  doc.font("Helvetica-Bold").fontSize(10).fillColor(navy).text(record.customer?.name || "-", 56, 197, { width: 225 });
  doc.font("Helvetica").fontSize(8).fillColor(muted).text(`Phone: ${record.customer?.phone || "-"}`, 56, 216);
  doc.text(`Email: ${record.customer?.email || "-"}`, 56, 232, { width: 225, lineBreak: false });
  doc.font("Helvetica").fontSize(7).fillColor(muted).text(`Address: ${compactText(record.customer?.address || "-", 42)}`, 56, 247, { width: 230, lineBreak: false });
  doc.font("Helvetica-Bold").fontSize(8).fillColor(blue).text("VEHICLE", 318, 180);
  doc.font("Helvetica-Bold").fontSize(10).fillColor(navy)
    .text(`${record.vehicle?.year || ""} ${record.vehicle?.make || ""} ${record.vehicle?.model || ""}`.trim() || "-", 318, 197, { width: 238 });
  doc.font("Helvetica").fontSize(7.5).fillColor(muted).text(`Engine: ${record.vehicle?.engine || "-"}`, 318, 216, { width: 115, lineBreak: false });
  doc.text(`Mileage: ${record.vehicle?.mileage ? Number(record.vehicle.mileage).toLocaleString() : "-"}`, 438, 216, { width: 118, lineBreak: false });
  doc.text(`VIN: ${record.vehicle?.vin || "-"}`, 318, 232, { width: 238, lineBreak: false });

  drawInvoiceJobs(doc, jobs, options, Number(record.labor || 0), travelFee, travelRoundTripMiles, travelRatePerMile);

  doc.font("Helvetica-Bold").fontSize(8).fillColor(navy).text("PAYMENT METHOD", 44, 492);
  paymentOption(doc, "Cash", payment.includes("cash") && !payment.includes("app"), 44, 511);
  paymentOption(doc, "Zelle", payment.includes("zelle"), 112, 511);
  paymentOption(doc, "Credit Card", payment.includes("credit") || payment.includes("card"), 174, 511);
  paymentOption(doc, "Cash App", payment.includes("cash app"), 44, 531);
  paymentOption(doc, "Other", Boolean(payment) && !["cash", "zelle", "credit", "card", "cash app", "pending"].some((item) => payment.includes(item)), 112, 531);
  drawZelleQr(doc, 236, 490, 76);
  doc.font("Helvetica-Bold").fontSize(7).fillColor("#6d28d9").text("ZELLE", 236, 570, { width: 76, align: "center" });
  doc.font("Helvetica").fontSize(5.8).fillColor(muted).text(zelleRecipient, 205, 581, { width: 138, align: "center", lineBreak: false });

  const summaryX = 360;
  const summaryValueX = 494;
  doc.font("Helvetica-Bold").fontSize(8).fillColor(navy).text("SUMMARY", summaryX, 492);
  const summaryRows = [
    ["Services & parts", serviceTotal],
    ["Labor", laborTotal],
    ...(travelFee > 0 ? [["Mobile travel", travelFee]] : []),
    ["Subtotal", subtotal],
    [`Tax (${Number(record.taxRate || 0)}%)`, tax],
    ["Amount paid", amountPaid],
    ["Balance due", balanceDue],
  ];
  summaryRows.forEach(([label, amount], index) => {
    const rowY = 504 + index * 10.5;
    doc.font(label === "Balance due" ? "Helvetica-Bold" : "Helvetica").fontSize(7.2).fillColor(label === "Balance due" ? navy : muted).text(label, summaryX, rowY, { width: 124, lineBreak: false });
    doc.font(label === "Balance due" ? "Helvetica-Bold" : "Helvetica").fontSize(7.2).fillColor(navy).text(currency.format(amount), summaryValueX, rowY, { width: 74, align: "right", lineBreak: false });
  });
  doc.roundedRect(summaryX, 579, 208, 34, 4).fill(blue);
  doc.font("Helvetica-Bold").fontSize(10).fillColor("#ffffff").text("INVOICE TOTAL", summaryX + 12, 591);
  doc.text(currency.format(total), summaryValueX, 591, { width: 62, align: "right" });

  doc.moveTo(44, 628).lineTo(568, 628).lineWidth(0.7).strokeColor(line).stroke();
  doc.font("Helvetica-Bold").fontSize(8).fillColor(navy).text("WARRANTY", 44, 642);
  doc.font("Helvetica").fontSize(7.5).fillColor(muted).text("Labor Warranty: ______ Days", 44, 658);
  doc.text("Parts Warranty: Manufacturer Warranty Only", 230, 658);

  const signatureY = 700;
  doc.moveTo(44, signatureY).lineTo(258, signatureY).strokeColor("#94a3b8").stroke();
  doc.moveTo(306, signatureY).lineTo(478, signatureY).strokeColor("#94a3b8").stroke();
  doc.moveTo(496, signatureY).lineTo(568, signatureY).strokeColor("#94a3b8").stroke();
  doc.font("Helvetica-Bold").fontSize(7).fillColor(navy).text("CUSTOMER SIGNATURE", 44, signatureY + 7);
  doc.text("TECHNICIAN", 306, signatureY + 7);
  doc.text("DATE", 496, signatureY + 7);

  doc.rect(0, 739, 612, 53).fill(navy);
  doc.font("Helvetica-Bold").fontSize(10).fillColor("#ffffff")
    .text("Thank you for choosing Yeros Auto Services!", 44, 752, { width: 524, align: "center" });
  doc.font("Helvetica-Oblique").fontSize(7.5).fillColor("#cbd5e1")
    .text('"Honest, Reliable & Professional Mobile Auto Repair."', 44, 769, { width: 524, align: "center" });
}

function addStandardDocument(doc, record, options) {
  addBusinessHeader(doc, options.title, options.number, options.date);
  const services = Array.isArray(record.services) ? record.services : [];
  doc.font("Helvetica-Bold").fontSize(8).fillColor("#1d4ed8").text("CUSTOMER", 44, 138);
  doc.font("Helvetica-Bold").fontSize(11).fillColor("#0b1324").text(record.customer?.name || "-", 44, 155);
  doc.font("Helvetica").fontSize(8).fillColor("#64748b").text([record.customer?.phone, record.customer?.email].filter(Boolean).join(" | ") || "-", 44, 174, { width: 240 });
  doc.font("Helvetica-Bold").fontSize(8).fillColor("#1d4ed8").text("VEHICLE", 320, 138);
  doc.font("Helvetica-Bold").fontSize(11).fillColor("#0b1324").text(`${record.vehicle?.year || ""} ${record.vehicle?.make || ""} ${record.vehicle?.model || ""}`.trim() || "-", 320, 155, { width: 248 });
  doc.font("Helvetica").fontSize(8).fillColor("#64748b").text(`VIN: ${record.vehicle?.vin || "-"}`, 320, 174, { width: 248 });
  const tableY = 215;
  doc.rect(44, tableY, 524, 26).fill("#0b1324");
  doc.font("Helvetica-Bold").fontSize(8).fillColor("#ffffff").text("DESCRIPTION", 54, tableY + 9, { width: 340 });
  doc.text("QTY", 404, tableY + 9, { width: 45, align: "right" });
  doc.text("AMOUNT", 468, tableY + 9, { width: 90, align: "right" });
  let y = tableY + 34;
  services.forEach((item) => {
    const amount = Number(item.quantity || 0) * Number(item.price || 0);
    doc.font("Helvetica").fontSize(8.5).fillColor("#0b1324").text(compactText(item.description, 90), 54, y, { width: 340, lineBreak: false });
    doc.text(String(item.quantity ?? 1), 404, y, { width: 45, align: "right" });
    doc.text(currency.format(amount), 468, y, { width: 90, align: "right" });
    y += 24;
  });
  if (Number(record.labor || 0) > 0) {
    doc.font("Helvetica-Bold").text("Labor", 54, y, { width: 340 });
    doc.text(currency.format(record.labor), 468, y, { width: 90, align: "right" });
  }
  const subtotal = Number(record.subtotal || 0);
  const total = Number(record.total || subtotal);
  const totalsY = Math.max(480, y + 42);
  doc.font("Helvetica").fontSize(9).fillColor("#64748b").text("Subtotal", 390, totalsY, { width: 90, align: "right" });
  doc.fillColor("#0b1324").text(currency.format(subtotal), 490, totalsY, { width: 68, align: "right" });
  doc.fillColor("#64748b").text(`Tax (${record.taxRate || 0}%)`, 390, totalsY + 20, { width: 90, align: "right" });
  doc.fillColor("#0b1324").text(currency.format(total - subtotal), 490, totalsY + 20, { width: 68, align: "right" });
  doc.roundedRect(385, totalsY + 43, 183, 38, 4).fill("#1d4ed8");
  doc.font("Helvetica-Bold").fontSize(11).fillColor("#ffffff").text("TOTAL", 398, totalsY + 56);
  doc.text(currency.format(total), 480, totalsY + 56, { width: 75, align: "right" });
  doc.font("Helvetica").fontSize(7).fillColor("#64748b").text("Estimate valid for 30 days unless otherwise noted.", 44, 735, { width: 524, align: "center" });
}

export function streamDocument(res, record, options) {
  const doc = new PDFDocument({ size: "LETTER", margin: 0, bufferPages: true });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${options.filename}"`);
  doc.pipe(res);
  if (options.includeInvoiceDetails) addInvoice(doc, record, options);
  else addStandardDocument(doc, record, options);
  doc.end();
}
