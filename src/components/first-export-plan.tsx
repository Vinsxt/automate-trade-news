"use client";

import { ArrowRight, ClipboardList, Copy } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { blankPlan, coffeeBudget, coffeeNextStep, coffeeSources, planSchema, type CoffeePlan } from "@/lib/export-plan/coffee";
import { destinationWithArticle } from "@/lib/trade/coffee-comparison";
import { FreightQuoteReview } from "./freight-quote-review";
import { BuyerOfferReview } from "./buyer-offer-review";
import { ShipmentReadiness } from "./shipment-readiness";

const storageKey = "trade:first-export-plan:090111:v1";
const rupiah = new Intl.NumberFormat("en-ID", { maximumFractionDigits: 2 });
const field = "field-control mt-1 block w-full";
const sourceStyle = "font-semibold text-brand-strong underline underline-offset-4";

const guidance = {
  destination: ["Choose a destination", "Pick a market from the green coffee data to make your plan specific."],
  resize: ["Adjust the shipment size", "Confirm what you can supply on time. Consider a smaller shipment or supplying an established exporter."],
  capacity: ["Confirm your available stock", "Ask your supplier what quantity and grade they can commit to, and by when."],
  shipment: ["Decide what you plan to send", "A sample and a commercial order can follow different procedures. Confirm the filing route for your shipment."],
  buyer: ["Identify a prospective buyer", "Complete the buyer brief with your coffee specifications and use it to start a conversation through InaExport."],
  quantity: ["Confirm the planned shipment weight", "Agree on net weight with your buyer and check it against the stock you can supply."],
  requirements: ["Confirm the shipment requirements", "Check the Indonesian export and destination import rules for this shipment with the relevant authorities and your importer."],
  quote: ["Get a quote and confirm payment terms", "Ask for itemized charges. Agree with your buyer on who pays each cost and when payment will arrive."],
  review: ["Review the costs and cash needed", "Compare these estimates with your cash available. Confirm the quote and buyer terms before committing."],
} as const;

type Destination = { id: string; name: string; value: string | null };

function Source({ href, children }: { href: string; children: ReactNode }) {
  return <a className={sourceStyle} href={href} target="_blank" rel="noreferrer">{children}<span className="sr-only"> (opens in a new tab)</span></a>;
}

function Amount({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="block text-sm font-medium">{label}
    <input className={`${field} bg-none px-3`} type="number" inputMode="decimal" min="0" max="1000000000000" step="0.01"
      placeholder="Not sure yet" value={value} onChange={event => onChange(event.target.value)} />
  </label>;
}

export function FirstExportPlan({ destinations, selected, period, scenario }: {
  destinations: Destination[]; selected?: string; period?: string;
  scenario?: Pick<CoffeePlan, "shipment" | "buyer">;
}) {
  const [plan, setPlan] = useState<CoffeePlan | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const checks = useRef<HTMLDetailsElement>(null);
  const drafts = useRef<HTMLDetailsElement>(null);
  const budgetPanel = useRef<HTMLDetailsElement>(null);
  const isOpen = plan !== null;
  useEffect(() => {
    if (isOpen) heading.current?.focus();
  }, [isOpen]);

  function save(next: CoffeePlan) {
    setPlan(next);
    setCopyStatus("");
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  }

  function start() {
    let saved: CoffeePlan | undefined;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) saved = planSchema.safeParse(JSON.parse(raw)).data;
    } catch {
      setSaveFailed(true);
    }
    if (saved && (!saved.destination || destinations.some(item => item.id === saved.destination)) &&
        (!selected || selected === saved.destination)) {
      setPlan(saved);
    } else {
      setPlan({ ...blankPlan, ...scenario, destination: selected ?? "" });
    }
  }

  const selectedMarket = scenario && destinations.find(item => item.id === selected);
  if (!plan) return <section id="first-export-plan" className="surface scroll-mt-6 flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6" aria-labelledby="plan-title">
    <div className="flex items-start gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-light text-brand-strong"><ClipboardList size={19} aria-hidden="true" /></span>
      <div className="space-y-1">
        <h2 id="plan-title" className="section-title">First Export Plan</h2>
        <p className="text-sm text-secondary">{selectedMarket
          ? `Continue planning your shipment to ${destinationWithArticle(selectedMarket.id, selectedMarket.name)}.`
          : "Pick a destination and find your next step."}</p>
      </div>
    </div>
    <button className="action-primary inline-flex items-center gap-2" type="button" onClick={start}>
      Create an export plan <ArrowRight size={16} aria-hidden="true" />
    </button>
  </section>;

  const destination = destinations.find(item => item.id === plan.destination);
  const step = coffeeNextStep(plan);
  const [title, description] = guidance[step];
  const budget = coffeeBudget(plan);
  const shipmentKey = JSON.stringify([plan.destination, plan.shipment, plan.size]);
  const shipment = plan.shipment === "sample" ? "Sample" : plan.shipment === "order" ? "Commercial order" : "[Sample or commercial order]";
  const buyerBrief = `Indonesian green coffee | ${destination?.name ?? "[Destination]"}
Shipment: ${shipment}
Origin and grade: [Region, variety and processing method]${plan.grade ? ` · ${plan.grade}` : " · [Grade]"}
Available quantity: ${plan.capacity ? `${plan.capacity} kg` : "[Confirm kg]"}
Proposed shipment: ${plan.size ? `${plan.size} kg net` : "[Confirm net weight]"}
Lead time: [Confirm date or lead time]
Could you share your specifications, preferred quantity, and import documentation requirements?`;
  const quote = `Please quote shipment of Indonesian green coffee to ${destination?.name ?? "[Destination]"}.
Shipment: ${shipment}
Pickup: [City or port in Indonesia]
Delivery: [City, port or postal code]
Net weight: ${plan.size ? `${plan.size} kg` : "[Confirm kg]"}
Packing: [Package count, dimensions and gross weight]
Ready date: [Date]
Agreed trade term and named place: [Confirm with buyer]
Please itemize the charges and exclusions, and confirm transit time, customs handling and any inspection or documentation fees.`;

  function update<K extends keyof CoffeePlan>(key: K, value: CoffeePlan[K]) {
    const reset = key === "destination" || key === "shipment" || key === "size";
    save({
      ...plan!,
      ...(reset ? { checks: false, revenue: "", costs: "", earlyCosts: "", advance: "", freight: undefined, cashAvailable: undefined } : {}),
      ...(reset || key === "revenue" || key === "advance" || key === "buyer" && value !== "yes"
        ? { buyerTerms: undefined } : {}),
      ...(key === "destination" ? { buyer: "" as const } : {}),
      [key]: value,
    });
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopyStatus("Draft copied.");
    } catch {
      setCopyStatus("Copy is unavailable. You can select and copy the draft below.");
    }
  }

  return <section id="first-export-plan" className="surface scroll-mt-6 space-y-5 p-5 sm:p-6" aria-labelledby="plan-title">
    <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 id="plan-title" ref={heading} tabIndex={-1} className="section-title scroll-mt-6">First Export Plan</h2>
      <p className="text-xs text-secondary">{saveFailed ? "Device storage is unavailable." : "Draft stays in this browser."}</p>
    </header>
    <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
      <fieldset id="export-plan-shipment" tabIndex={-1} className="min-w-0 scroll-mt-6 space-y-3">
        <legend className="mb-2 font-semibold">Your shipment</legend>
        <label className="block text-sm font-medium">Destination
          <select className={field} value={plan.destination} onChange={e => update("destination", e.target.value)}>
            <option value="">Choose a destination</option>
            {destinations.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        {destination && <p className="text-xs text-secondary">
          {destination.value && period ? <>{destination.value} in BPS shipments · {period}. </> : "No reported BPS value for this selection. "}
          Use shipment history to shortlist markets and confirm buyer interest separately.
        </p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-medium">Shipment type
            <select className={field} value={plan.shipment} onChange={e => update("shipment", e.target.value as CoffeePlan["shipment"])}>
              <option value="">Not sure yet</option><option value="sample">Sample</option><option value="order">Commercial order</option>
            </select>
          </label>
          <label className="block text-sm font-medium">Prospective buyer
            <select className={field} value={plan.buyer} onChange={e => update("buyer", e.target.value as CoffeePlan["buyer"])}>
              <option value="">Not sure yet</option><option value="no">Still looking</option><option value="yes">I have a prospect</option>
            </select>
          </label>
          <Amount label="Available to supply (kg)" value={plan.capacity} onChange={value => update("capacity", value)} />
          <Amount label="Planned shipment (kg)" value={plan.size} onChange={value => update("size", value)} />
          <label className="block text-sm font-medium">Planned coffee grade
            <input className={`${field} bg-none px-3`} value={plan.grade ?? ""} maxLength={80}
              onChange={event => update("grade", event.target.value)} />
          </label>
        </div>
      </fieldset>
      <div className="self-start rounded-xl border border-line bg-brand-light p-4 sm:p-5">
        <div aria-live="polite" className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-strong">Next step</p>
          <h3 className="text-xl font-semibold text-ink">{title}</h3>
          <p className="text-sm text-secondary">{description}</p>
        </div>
        {step === "buyer" && <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <a className={sourceStyle} href="#export-plan-drafts" onClick={() => { if (drafts.current) drafts.current.open = true; }}>View buyer brief</a><Source href={coffeeSources.buyers}>Find buyers on InaExport</Source>
        </div>}
        {step === "requirements" && <a className={`${sourceStyle} mt-3 inline-block text-sm`} href="#export-plan-checks" onClick={() => { if (checks.current) checks.current.open = true; }}>See official checks</a>}
        {(step === "quote" || step === "review") && <a className={`${sourceStyle} mt-3 inline-block text-sm`} href={step === "quote" ? "#export-plan-drafts" : "#export-plan-budget"} onClick={() => {
          const panel = step === "quote" ? drafts.current : budgetPanel.current;
          if (panel) panel.open = true;
        }}>
          {step === "quote" ? "View freight quote request" : "Review the budget"}
        </a>}
      </div>
    </div>

    <details id="export-plan-checks" className="scroll-mt-6 border-t border-line pt-2" ref={checks}>
      <summary className="min-h-11 cursor-pointer py-2 font-semibold">Shipment requirements <span className="ml-2 text-xs font-normal text-secondary">{plan.checks ? "You marked as checked" : "Needs confirmation"}</span></summary>
      <ul className="space-y-3 pb-3 text-sm text-secondary">
        <li><strong className="text-ink">Product and destination.</strong> Check the tariff line for your exact coffee, applicable restrictions, and the destination’s import rules. <Source href={coffeeSources.sandbox}>InaExport Sandbox</Source></li>
        <li><strong className="text-ink">Indonesian documents.</strong> Ask which declaration and supporting documents apply, including the invoice, packing list and whether you need a coffee certificate of origin (Form ICO). <Source href={coffeeSources.customs}>Bea Cukai</Source>{" · "}<Source href={coffeeSources.coffee}>Kemendag coffee guidance</Source></li>
        <li><strong className="text-ink">Postal and courier parcels.</strong> If you are using a parcel service, ask the carrier or customs office which filing route applies. <Source href={coffeeSources.parcels}>Bea Cukai parcel FAQ</Source></li>
        <li><strong className="text-ink">Quarantine and inspection.</strong> Ask the importer and relevant authorities which certificates or import inspections apply to your shipment. <Source href={coffeeSources.quarantine}>Indonesian Quarantine Authority</Source>{plan.destination === "JP" && <>{" · "}<Source href={coffeeSources.japan}>Japan Plant Protection Station</Source></>}</li>
      </ul>
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" className="size-4 shrink-0 accent-[var(--brand-strong)]" checked={plan.checks} disabled={!plan.destination || !plan.shipment || Number(plan.size) <= 0}
          onChange={e => update("checks", e.target.checked)} />
        I checked these requirements for this shipment.
      </label>
      <p className="pb-3 text-xs text-secondary">This records your own check. Customs and the importing authorities determine clearance.</p>
    </details>

    <details id="export-plan-drafts" className="scroll-mt-6 border-t border-line pt-2" ref={drafts}>
      <summary className="min-h-11 cursor-pointer py-2 font-semibold">Buyer brief and freight quote</summary>
      <p className="mb-3 text-sm text-secondary">Fill in the bracketed details before sending either draft.</p>
      <div className="grid gap-4 pb-2 sm:grid-cols-2">
        {([["Buyer brief", buyerBrief], ["Freight quote request", quote]] as const).map(([label, text]) => <div key={label} className="space-y-2">
          <h3 className="text-sm font-semibold">{label}</h3>
          <textarea className="field-control block min-h-40 w-full resize-y bg-none px-3 py-2 text-sm" aria-label={label} readOnly value={text} />
          <button type="button" className="min-h-11 font-semibold text-sm text-brand-strong" aria-label={`Copy ${label.toLowerCase()}`} onClick={() => void copy(text)}>
            <Copy size={15} className="mr-2 inline" aria-hidden="true" />Copy draft
          </button>
        </div>)}
      </div>
      <p className="text-sm text-secondary" role="status">{copyStatus}</p>
      <p className="pb-2 text-xs text-secondary"><Source href={coffeeSources.packing}>Packing information</Source>{" · "}<Source href={coffeeSources.terms}>Delivery costs and responsibilities</Source></p>
    </details>

    <details id="export-plan-budget" className="scroll-mt-6 border-t border-line pt-2" ref={budgetPanel}>
      <summary className="min-h-11 cursor-pointer py-2 font-semibold">Shipment budget and profit estimate <span className="ml-2 text-xs font-normal text-secondary">Optional · IDR</span></summary>
      <p className="mb-3 text-sm text-secondary">Use your quote and agreed delivery and payment terms. Enter only documented costs your business must pay. Include an official charge only when it applies to this shipment and you’ve confirmed it with the relevant authority. Leave unknown amounts blank.</p>
      <FreightQuoteReview key={`freight:${shipmentKey}`}
        applied={plan.freight} hasManualCosts={Boolean(plan.costs.trim() || plan.earlyCosts.trim())}
        onApply={freight => save({ ...plan, freight })} />
      <BuyerOfferReview key={`offer:${shipmentKey}`}
        plan={plan} onApply={details => save({ ...plan, ...details, buyer: "yes" })} />
      {plan.freight && <p className="mb-3 text-sm text-secondary">
        Your budget includes the confirmed freight charges. Use the other-cost fields for amounts outside this quote.
      </p>}
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="sr-only">Estimated amounts in Indonesian rupiah</legend>
        <Amount label="Total buyer payment (IDR)" value={plan.revenue} onChange={value => update("revenue", value)} />
        <Amount label={plan.freight ? "Other documented costs you pay (IDR)" : "Total documented costs you pay (IDR)"} value={plan.costs} onChange={value => update("costs", value)} />
        <Amount label={plan.freight ? "Other costs due before the final payment (IDR)" : "Costs due before the final payment (IDR)"} value={plan.earlyCosts} onChange={value => update("earlyCosts", value)} />
        <Amount label="Buyer advance available before those costs (IDR)" value={plan.advance} onChange={value => update("advance", value)} />
      </fieldset>
      {budget.invalid && <p className="mt-3 text-sm text-ink" role="alert">Early costs and the advance must fit within their respective totals.</p>}
      <div className="mt-4 grid gap-3 sm:grid-cols-2" aria-live="polite">
        <section className="rounded-lg border border-line bg-brand-light p-4 sm:col-span-2" aria-labelledby="shipment-outcome-title">
          <h3 id="shipment-outcome-title" className="text-xs font-semibold uppercase tracking-wider text-brand-strong">Shipment outcome</h3>
          <p className="mt-2 text-sm font-semibold">{budget.balance !== null && budget.balance < 0 ? "Estimated loss" : "Estimated profit"}</p>
          <p className="mt-1 text-3xl font-bold tabular-nums text-ink">{budget.balance === null ? "Add buyer payment and costs" : `IDR ${rupiah.format(budget.balance)}`}</p>
          <p className="mt-2 text-xs text-secondary">Buyer payment minus documented costs. Before taxes, overhead, financing, and costs not listed.</p>
        </section>
        <dl className="text-sm sm:col-span-2">
          <div><dt className="text-secondary">Cash needed before final payment</dt><dd className="font-semibold">{budget.cash === null ? "Needs more information" : `IDR ${rupiah.format(budget.cash)}`}</dd></div>
        </dl>
      </div>
      <p className="mt-3 text-xs text-secondary">Do not include unofficial payments.</p>
      <details className="mt-3 text-xs text-secondary">
        <summary className="min-h-11 cursor-pointer py-2 font-medium">If someone requests an unofficial payment</summary>
        <p className="pb-2">Do not treat it as a normal shipment cost. For police conduct, use <Source href={coffeeSources.policeComplaints}>Dumas Polri</Source>. For a public-service complaint, contact the <Source href={coffeeSources.publicServiceComplaints}>Ombudsman</Source>.</p>
      </details>
      <p className="text-xs text-secondary"><Source href={coffeeSources.payment}>Trade payment and working capital guide</Source>{" · "}<Source href={coffeeSources.customs}>Bea Cukai export procedure</Source></p>
    </details>
    <ShipmentReadiness key={`readiness:${shipmentKey}`} plan={plan} onCashAvailable={value => update("cashAvailable", value)} />
  </section>;
}
