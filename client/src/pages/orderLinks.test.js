import test from "node:test";
import assert from "node:assert/strict";
import { selectPair, phoneKey, findMatches } from "./orderLinks.js";
const people = [{_id:"a",name:"José",phone:"(239) 555-0100"},{_id:"b",name:"Joe"}];
const cars = [{_id:"1",customer:{_id:"a"},plate:"ABC 123",mileage:41},{_id:"2",customer:"b",vin:"DEMO1234"},{_id:"3",customer:"b"}];
test("only select a unique car of the specified owner", () => {
  assert.equal(selectPair(people,cars).customer,"");
  assert.equal(selectPair(people,cars,"a").mileage,41);
  assert.equal(selectPair(people,cars,"b").vehicle,"");
  assert.equal(selectPair(people,cars,"b","1").vehicle,"");
  assert.equal(selectPair(people,cars,"b","2").vehicle,"2");
});
test("match phone formatting, names, plates and VINs", () => {
  assert.equal(phoneKey("+1 239-555-0100"),phoneKey(people[0].phone));
  for (const text of ["JOSE","2395550100","abc-123"]) assert.equal(findMatches(people,cars,text)[0].customer._id,"a");
  assert.equal(findMatches(people,cars,"demo1234")[0].vehicle._id,"2");
});
