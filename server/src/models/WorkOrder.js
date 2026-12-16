import mongoose from "mongoose";

const serviceSchema = new mongoose.Schema(
  {
    jobId: { type: String, trim: true },
    jobName: { type: String, trim: true, maxlength: 100 },
    lineType: { type: String, enum: ["labor", "part"] },
    description: { type: String, required: true, trim: true },
    quantity: { type: Number, min: 0, default: 1 },
    price: { type: Number, min: 0, default: 0 },
    cost: { type: Number, min: 0, default: 0 },
    laborHours: { type: Number, min: 0, default: 0 },
    laborReference: { type: String, trim: true, default: "" },
    laborSourceUrl: { type: String, trim: true, default: "" },
  },
  { _id: false },
);

const dtcSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, trim: true, uppercase: true },
    description: { type: String, trim: true },
    status: { type: String, enum: ["active", "pending", "history"], default: "active" },
  },
  { _id: false },
);

const workOrderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, unique: true, index: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: "Customer", required: true },
    vehicle: { type: mongoose.Schema.Types.ObjectId, ref: "Vehicle", required: true },
    status: {
      type: String,
      enum: ["pending", "in_progress", "completed", "cancelled"],
      default: "pending",
    },
    services: { type: [serviceSchema], default: [] },
    partsUsed: {
      type: [{
        part: { type: mongoose.Schema.Types.ObjectId, ref: "Part", required: true },
        name: { type: String, required: true, trim: true },
        sku: { type: String, trim: true },
        quantity: { type: Number, min: 0.01, default: 1 },
        cost: { type: Number, min: 0, default: 0 },
        salePrice: { type: Number, min: 0, default: 0 },
      }],
      default: [],
    },
    workflowStage: {
      type: String,
      enum: ["scheduled", "check_in", "diagnosing", "waiting_approval", "waiting_parts", "ready_to_start", "working", "quality_check", "ready_pickup", "delivered"],
      default: "check_in",
      index: true,
    },
    estimatedMinutes: { type: Number, min: 0, default: 60 },
    promisedAt: Date,
    startedAt: Date,
    qualityCheckedAt: Date,
    dtcCodes: { type: [dtcSchema], default: [] },
    labor: { type: Number, min: 0, default: 0 },
    travelDistanceMilesOneWay: { type: Number, min: 0, default: 0 },
    travelRatePerMile: { type: Number, min: 0, default: 2.5 },
    taxRate: { type: Number, min: 0, max: 100, default: 0 },
    paymentMethod: { type: String, trim: true, default: "Pending" },
    notes: { type: String, trim: true },
    oilChange: {
      performed: { type: Boolean, default: false },
      mileage: { type: Number, min: 0, default: 0 },
      serviceDate: Date,
      intervalMiles: { type: Number, min: 0, default: 3000 },
      intervalMonths: { type: Number, min: 0, default: 3 },
      notes: { type: String, trim: true },
    },
    openedAt: { type: Date, default: Date.now },
    completedAt: Date,
    sourceEstimate: { type: mongoose.Schema.Types.ObjectId, ref: "Estimate" },
    sourceInspection: { type: mongoose.Schema.Types.ObjectId, ref: "Inspection" },
    assignedTechnician: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    amountPaid: { type: Number, min: 0, default: 0, validate: { validator(value) { return Number(value || 0) <= Number(this.total || 0) + 0.01; }, message: "Amount paid cannot exceed the invoice total" } },
    paymentStatus: { type: String, enum: ["unpaid", "partial", "paid", "refunded"], default: "unpaid" },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  },
);

workOrderSchema.virtual("subtotal").get(function subtotal() {
  const services = Array.isArray(this.services) ? this.services : [];
  return services.reduce(
    (sum, item) => sum + Number(item?.quantity || 0) * Number(item?.price || 0),
    0,
  ) + Number(this.labor || 0) + Number(this.travelFee || 0);
});

workOrderSchema.virtual("travelRoundTripMiles").get(function travelRoundTripMiles() {
  return Number(this.travelDistanceMilesOneWay || 0) * 2;
});

workOrderSchema.virtual("travelFee").get(function travelFee() {
  const amount = Number(this.travelDistanceMilesOneWay || 0) * 2 * Number(this.travelRatePerMile ?? 2.5);
  return Math.round((amount + Number.EPSILON) * 100) / 100;
});

workOrderSchema.virtual("total").get(function total() {
  return this.subtotal * (1 + Number(this.taxRate || 0) / 100);
});

workOrderSchema.virtual("partsCost").get(function partsCost() {
  const services = Array.isArray(this.services) ? this.services : [];
  return services.reduce(
    (sum, item) => sum + Number(item?.quantity || 0) * Number(item?.cost || 0),
    0,
  );
});

workOrderSchema.virtual("grossProfit").get(function grossProfit() {
  return this.subtotal - this.partsCost;
});

workOrderSchema.pre("validate", async function updatePaymentStatus() {
  if (this.paymentStatus === "refunded") return;
  const amountPaid = Math.max(0, Number(this.amountPaid || 0));
  const total = Math.round((Number(this.total || 0) + Number.EPSILON) * 100) / 100;
  this.paymentStatus = amountPaid <= 0 ? "unpaid" : amountPaid + 0.005 >= total ? "paid" : "partial";
});

workOrderSchema.virtual("balanceDue").get(function balanceDue() {
  return Math.max(0, Math.round((Number(this.total || 0) - Number(this.amountPaid || 0) + Number.EPSILON) * 100) / 100);
});

workOrderSchema.pre("validate", async function assignOrderNumber(next) {
  if (this.orderNumber) return next();
  const latest = await this.constructor.findOne({}, { orderNumber: 1 }).sort({ createdAt: -1 });
  const previous = Number(latest?.orderNumber?.replace(/\D/g, "")) || 0;
  this.orderNumber = `WO-${String(previous + 1).padStart(5, "0")}`;
  next();
});

workOrderSchema.index({ status: 1, openedAt: 1 });
workOrderSchema.index({ workflowStage: 1, promisedAt: 1 });
workOrderSchema.index({ customer: 1, completedAt: -1 });
workOrderSchema.index({ vehicle: 1, completedAt: -1 });
workOrderSchema.index({ completedAt: -1 });
workOrderSchema.index({ createdAt: -1 });
workOrderSchema.index({ orderNumber: 1, status: 1 });
export default mongoose.model("WorkOrder", workOrderSchema);
