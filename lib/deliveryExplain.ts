import { extractDeliveryZip, parseDeliveryPolicy, quoteDelivery } from "./deliveryZones";

// Answers "why was this address charged this delivery fee (or refused)?".
// The quote comes from quoteDelivery, the same function checkout calls.
export type DeliveryStep = { key: string; title: string; state: "ok" | "problem" | "warning" | "info"; detail: string; fix?: string };
const money = (n: number) => "$" + n.toFixed(2);

export function explainDeliveryQuote(policyRaw: unknown, flatFeeRaw: unknown, address: string) {
  const quote = quoteDelivery(policyRaw, flatFeeRaw, "delivery", address);
  const policy = parseDeliveryPolicy(policyRaw);
  const flat = typeof flatFeeRaw === "number" && Number.isFinite(flatFeeRaw) && flatFeeRaw >= 0 ? Math.round(flatFeeRaw * 100) / 100 : 0;
  const steps: DeliveryStep[] = [];
  const settingsFix = "Open Delivery settings, review the ZIP areas and save again.";
  if (!policy) {
    steps.push({ key: "settings", title: "Delivery settings", state: "problem", detail: "The saved delivery settings are invalid, so online checkout refuses every delivery.", fix: settingsFix });
  } else {
    steps.push({ key: "settings", title: "Delivery settings", state: "ok", detail: policy.enabled ? "ZIP-area pricing is on with " + policy.zones.length + " area" + (policy.zones.length === 1 ? "" : "s") + "." : "ZIP-area pricing is off. Every delivery uses the flat fee." });
    steps.push({ key: "flat", title: "Flat delivery fee", state: flat === 0 ? "warning" : "ok", detail: flat === 0 ? "The flat delivery fee is $0.00, so deliveries charged the flat fee are free." : "The flat delivery fee is " + money(flat) + ".", fix: flat === 0 ? "If delivery should cost something, set the flat fee in Delivery settings." : undefined });
    if (policy.enabled) {
      const zip = extractDeliveryZip(address);
      if (!zip) steps.push({ key: "zip", title: "Address ZIP code", state: "problem", detail: "The address does not end in a five-digit ZIP code after the street and city, so checkout cannot price it.", fix: "Ask the customer to enter the full address ending in the ZIP code, for example \"12 Main St, Syracuse, NY 13212\"." });
      else {
        steps.push({ key: "zip", title: "Address ZIP code", state: "ok", detail: "Read ZIP " + zip + " from the address." });
        const zone = policy.zones.find((z) => z.zipCodes.includes(zip));
        if (zone) steps.push({ key: "zone", title: "Delivery area", state: "ok", detail: "ZIP " + zip + " is in the \"" + zone.name + "\" area, which charges " + money(zone.feeCents / 100) + "." });
        else if (policy.outside === "flat") steps.push({ key: "zone", title: "Delivery area", state: "info", detail: "ZIP " + zip + " is not in any delivery area. Addresses outside the areas are charged the flat fee (" + money(flat) + ").", fix: "If this ZIP should have its own price, add it to an area in Delivery settings." });
        else steps.push({ key: "zone", title: "Delivery area", state: "problem", detail: "ZIP " + zip + " is not in any delivery area, and the tenant refuses online delivery outside its areas.", fix: "Add the ZIP to an area, or switch \"outside areas\" to charge the flat fee." });
      }
    }
  }
  const summary = quote.allowed
    ? "Checkout charges " + money(quote.fee) + " delivery for this address" + (quote.area ? " (" + quote.area + " area)." : " (flat fee).")
    : "Checkout refuses delivery to this address: " + (quote.reason || "delivery is not available") + ".";
  return { quote, steps, summary, zip: extractDeliveryZip(address) };
}
