import { setTimeout as delay } from "node:timers/promises";
import { Errors, Pinecone, type IndexModel, type PineconeRecord } from "@pinecone-database/pinecone";
import { z } from "zod";
import { digest, maxTokens, type CountTokens } from "../documents/chunk";

export const embeddingModel = "multilingual-e5-large";
export const dimension = 1024;
export const inferenceBatchLimit = 96;
export const indexingVersion = "vectors-1";
export const embeddingConfig = "e5-1024-nfc-provider-prefix-1";
export const vectorPrefix = "reg-";
export const developmentNamespace = "indonesia-export-regulations-dev";
export const productionNamespace = "indonesia-export-regulations-prod";

const slug = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;
const envSchema = z.object({
  PINECONE_API_KEY: z.string().trim().min(1),
  PINECONE_INDEX_NAME: z.string().min(1).max(45).regex(slug),
  PINECONE_NAMESPACE: z.string().min(1).max(63).regex(slug),
  PINECONE_EMBEDDING_MODEL: z.literal(embeddingModel).default(embeddingModel),
  PINECONE_PLAN: z.literal("starter"),
  PINECONE_MONTHLY_TOKEN_LIMIT: z.coerce.number().int().min(1).max(5_000_000).default(4_000_000),
  PINECONE_MONTHLY_VECTOR_LIMIT: z.coerce.number().int().min(1).max(100_000).default(50_000),
  PINECONE_MONTHLY_SEARCH_LIMIT: z.coerce.number().int().min(1).max(100_000).default(25_000),
});

export type VectorConfig = ReturnType<typeof vectorConfig>;

export class VectorFailure extends Error {
  constructor(readonly code: string) { super(code); }
}

export function vectorConfig(env: Record<string, string | undefined> = process.env) {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) throw new VectorFailure(`pinecone_config_invalid: ${parsed.error.issues.map((issue) => issue.path.join(".")).join(", ")}`);
  const values = parsed.data;
  return {
    apiKey: values.PINECONE_API_KEY, index: values.PINECONE_INDEX_NAME, namespace: values.PINECONE_NAMESPACE,
    model: values.PINECONE_EMBEDDING_MODEL,
    monthlyTokens: values.PINECONE_MONTHLY_TOKEN_LIMIT, monthlyVectors: values.PINECONE_MONTHLY_VECTOR_LIMIT,
    monthlySearches: values.PINECONE_MONTHLY_SEARCH_LIMIT,
  };
}

export function embeddingInput(stored: string, kind: "query" | "passage", count: CountTokens) {
  if (kind === "passage" && !stored.startsWith("passage: ")) throw new VectorFailure("missing_passage_context");
  // Pinecone applies the E5 prefix through input_type. Include it in the local budget.
  const text = (kind === "passage" ? stored.slice("passage: ".length) : stored).trim().normalize("NFC");
  const tokens = count(`${kind}: ${text}`);
  if (!text || !Number.isInteger(tokens) || tokens < 1 || tokens > maxTokens) throw new VectorFailure("embedding_input_outside_limit");
  return { text, tokens, hash: digest(`${embeddingModel}\n${embeddingConfig}\n${kind}\n${text}`) };
}

export function validVector(values: unknown): values is number[] {
  return Array.isArray(values) && values.length === dimension && values.every(Number.isFinite) && values.some((value) => value !== 0);
}

export function validateIndex(index: IndexModel, expected: string) {
  if (index.name !== expected) throw new VectorFailure("pinecone_index_name_mismatch");
  if (!index.status.ready) throw new VectorFailure("pinecone_index_not_ready");
  const fields = index.schema?.fields ?? {};
  const vector = fields._values;
  if (!vector || !("type" in vector) || vector.type !== "dense_vector" ||
    vector.dimension !== dimension || vector.metric !== "cosine" ||
    Object.values(fields).some((field) => "type" in field && (field.type === "semantic_text" || (field.type === "string" && (field.embed || field.sparseEmbed))))) {
    throw new VectorFailure("pinecone_index_requires_explicit_dense_cosine_1024");
  }
  if (index.deployment?.deploymentType !== "managed" || index.deployment.cloud !== "aws" || index.deployment.region !== "us-east-1" ||
    (index.readCapacity && "mode" in index.readCapacity && index.readCapacity.mode !== "OnDemand")) {
    throw new VectorFailure("pinecone_index_outside_starter_configuration");
  }
}

function transient(error: unknown) {
  return error instanceof Errors.PineconeConnectionError || error instanceof Errors.PineconeTimeoutError ||
    error instanceof Errors.PineconeMaxRetriesExceededError || error instanceof Errors.PineconeUnavailableError || error instanceof Errors.PineconeInternalServerError ||
    error instanceof Errors.PineconeUnmappedHttpError && /Status: (?:408|429|502|504)\./.test(error.message) ||
    error instanceof Error && ["PineconeRateLimitError", "TimeoutError", "AbortError"].includes(error.name);
}

export async function retryVector<T>(operation: () => Promise<T>, attempts = 3): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try { return await operation(); }
    catch (error) {
      if (error instanceof VectorFailure) throw error;
      if (!transient(error) || attempt >= attempts) {
        if (error instanceof Errors.PineconeAuthorizationError) throw new VectorFailure("pinecone_authentication_failed");
        if (error instanceof Errors.PineconePaymentRequiredError) throw new VectorFailure("pinecone_plan_restricted");
        throw new VectorFailure(transient(error) ? "pinecone_transient_failure" : "pinecone_request_rejected");
      }
      await delay(350 * 2 ** (attempt - 1) + Math.floor(Math.random() * 200));
    }
  }
}

export async function openPinecone(config: VectorConfig, create = false, fetchApi: typeof fetch = fetch) {
  const pc = new Pinecone({ apiKey: config.apiKey, maxRetries: 0,
    fetchApi: (input, init) => fetchApi(input, {
      ...init, signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(25_000)]) : AbortSignal.timeout(25_000),
    }),
  });
  const [model, existing] = await Promise.all([
    retryVector(() => pc.inference.getModel(config.model)),
    retryVector(async () => {
      try { return await pc.indexes.describe(config.index); }
      catch (error) {
        if (error instanceof Errors.PineconeNotFoundError) return null;
        throw error;
      }
    }),
  ]);
  if (model.model !== config.model || model.vectorType !== "dense" || model.defaultDimension !== dimension ||
      (model.supportedMetrics && !model.supportedMetrics.includes("cosine")) ||
      (model.supportedOn && !model.supportedOn.includes("standalone_inference"))) {
    throw new VectorFailure("pinecone_model_incompatible");
  }
  if (!existing && !create) throw new VectorFailure("pinecone_index_missing");
  const description = existing ?? await retryVector(() => pc.indexes.create({
    name: config.index, schema: { fields: { _values: { type: "dense_vector", dimension, metric: "cosine" } } },
    deployment: { deploymentType: "managed", cloud: "aws", region: "us-east-1" },
    deletionProtection: "enabled", waitUntilReady: true, timeout: 60_000,
  }), 1);
  validateIndex(description, config.index);
  const host = new URL(`https://${description.host}`);
  if (!host.hostname.endsWith(".pinecone.io") || host.username || host.password || host.port ||
      host.pathname !== "/" || host.search || host.hash) throw new VectorFailure("pinecone_index_host_invalid");
  const index = pc.index({ host: host.hostname, namespace: config.namespace });
  const maximum = Math.min(inferenceBatchLimit, model.maxBatchSize ?? inferenceBatchLimit);
  return {
    indexKey: `${config.index}@${host.hostname}`,
    async embed(inputs: string[], kind: "query" | "passage") {
      if (!inputs.length || inputs.length > maximum) throw new VectorFailure("pinecone_embedding_batch_size");
      const result = await pc.inference.embed({ model: config.model, inputs, parameters: { inputType: kind, truncate: "NONE" } });
      if (result.model !== config.model || result.data.length !== inputs.length ||
        result.data.some((item) => item.vectorType !== "dense" || !validVector(item.values))) throw new VectorFailure("pinecone_invalid_embedding_response");
      return { vectors: result.data.map((item) => item.vectorType === "dense" ? item.values : []), tokens: result.usage?.totalTokens };
    },
    upsert: (records: PineconeRecord[]) => index.upsert({ records }),
    query: index.query.bind(index),
    fetch: (ids: string[]) => index.fetch({ ids }),
    list: (token?: string) => index.listPaginated({ limit: 100, paginationToken: token }),
    stats: () => index.describeIndexStats(),
  };
}

export type VectorProvider = Awaited<ReturnType<typeof openPinecone>>;
