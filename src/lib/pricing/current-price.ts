import "server-only";

import { createSupabaseReader } from "../supabase/reader";
import { jakartaPricingMonth } from "./month";
import { readStoredProPrice } from "./price-records";

// The pricing month is the immutable record key for a future order quote.
export async function readCurrentProPrice() {
  return readStoredProPrice(createSupabaseReader(), jakartaPricingMonth());
}
