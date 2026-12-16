export const ownerId = v => v.customer?._id || v.customer;
export const vehicleName = v => [v.year, v.make, v.model, v.plate || v.vin?.slice(-6)].filter(Boolean).join(" ");
const normalize = value => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
export const phoneKey = value => String(value ?? "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");

export function selectPair(customers, vehicles, customerId, vehicleId) {
  const customer = customers.find(c => c._id === customerId);
  const options = customer ? vehicles.filter(v => ownerId(v) === customerId) : [];
  const vehicle = vehicleId ? options.find(v => v._id === vehicleId) : options.length === 1 ? options[0] : null;
  return { customer: customer?._id || "", vehicle: vehicle?._id || "", mileage: vehicle?.mileage ?? 0 };
}

export function findMatches(customers, vehicles, input) {
  const key = normalize(input);
  if (!key) return [];
  const people = new Map(customers.map(c => [c._id, c]));
  const results = [];
  for (const c of customers) {
    if ([c.name, c.phone, c.email].some(value => normalize(value).includes(key))) results.push({ customer: c });
  }
  for (const v of vehicles) {
    const customer = people.get(ownerId(v));
    if (customer && [v.plate, v.vin, vehicleName(v)].some(value => normalize(value).includes(key))) {
      results.push({ customer, vehicle: v });
    }
  }
  return results.slice(0, 8);
}
