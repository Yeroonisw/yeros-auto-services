import test from "node:test";
import assert from "node:assert/strict";
import WorkOrder from "../src/models/WorkOrder.js";
import { invoiceJobs } from "../src/services/pdf.js";
import { newLine, jobGroups, addReceipt } from "../../client/src/pages/jobGroups.js";

test("group labor and parts consistently in editor, order and PDF", () => {
  const lines = [
    { ...newLine("a","Brakes"), description:"Installation", quantity:1.5, price:80 },
    { ...newLine("b","Oil change"), description:"Service", price:25 },
    { ...newLine("a","Brakes","part"), description:"Rotor", quantity:2, price:55, cost:24 },
  ];
  const order = new WorkOrder({services:lines, taxRate:5, amountPaid:25});
  const saved = new WorkOrder(order.toObject());
  assert.equal(saved.subtotal,255);
  assert.equal(saved.partsCost,48);
  assert.equal(saved.balanceDue,242.75);
  assert.deepEqual(jobGroups(saved.services).map(g=>g.total),[230,25]);
  assert.deepEqual(invoiceJobs(saved.services).map(g=>[g.name,g.labor,g.parts]),[["Brakes",120,110],["Oil change",25,0]]);
  assert.equal("cost" in invoiceJobs(saved.services)[0].rows[1], false);
});

test("existing work orders retain general labor and travel", () => {
  const order = new WorkOrder({labor:50,travelDistanceMilesOneWay:3,travelRatePerMile:2.5,services:[{description:"Filter",quantity:2,price:10}]});
  assert.equal(order.subtotal,85);
  assert.equal(invoiceJobs(order.services)[0].parts,20);
  assert.equal(invoiceJobs(order.services)[0].labor,0);
});
test("receipt parts are added only to the selected job", () => {
  const lines = [newLine("a","Brakes"),newLine("b","Oil change")];
  const result = addReceipt(lines,"b",[{description:"Filter",price:10,cost:3,quantity:1}]);
  assert.deepEqual(jobGroups(result).map(g=>[g.name,g.parts,g.labor]),[["Brakes",0,0],["Oil change",10,0]]);
  assert.equal(result[0],lines[0]);
});
