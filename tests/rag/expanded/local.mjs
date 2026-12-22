import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";

// Never accept a connection string. Own a fresh private cluster for one run.
export async function isolated(run) {
  const { Client } = createRequire(import.meta.url)("pg");
  const dir = mkdtempSync("/tmp/rag-");
  const data = dir + "/data";
  const exec = (name, ...args) =>
    execFileSync(process.env.PGBIN + "/" + name, args, { stdio: "pipe", env: { PATH: process.env.PATH, LC_ALL: "C" } });
  const client = new Client({ host: dir, port: 5432, user: "offline", database: "postgres", ssl: false });
  let running = false;
  try {
    exec("initdb", "-D", data, "-U", "offline", "-A", "trust", "-E", "UTF8", "--no-locale", "--no-sync");
    exec("pg_ctl", "-D", data, "-l", dir + "/log", "-o", "-F -k " + dir + " -c listen_addresses=''", "-w", "start");
    running = true;
    await client.connect();
    assert.equal((await client.query("show listen_addresses")).rows[0].listen_addresses, "");
    const migration = (name) => readFileSync("supabase/migrations/" + name + ".sql", "utf8");
    const vector = migration("20261202130000_regulation_extraction_worker").match(
      /alter table public.regulation_chunks add column search_vector[^;]+;/,
    )[0];
    const search = migration("20261202170000_regulation_hybrid").match(
      /create function public.search_regulation_chunks[\s\S]+?\$\$;/,
    )[0];
    await client.query(`
 create table regulation_documents(id uuid primary key,regulation_type text,regulation_number text,regulation_year int,title text,subject text,category text);
 create table regulation_document_versions(id uuid primary key,active_extraction_id uuid,active_chunker_version text);
 create table regulation_chunks(id uuid primary key,document_id uuid,document_version_id uuid,extraction_id uuid,chunker_version text,article text,hs_codes text[],original_text text,cleaned_text text,section_heading text);
 create table regulation_vector_publications(document_id uuid,chunk_ids uuid[],index_key text,namespace text,embedding_model text);
 create view regulation_embedding_queue as select * from regulation_chunks;
 ${vector}
 ${search}`);
    await run(client);
  } finally {
    await client.end();
    if (running) exec("pg_ctl", "-D", data, "-m", "fast", "-w", "stop");
    rmSync(dir, { recursive: true, force: true });
  }
}
