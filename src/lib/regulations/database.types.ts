// Regulation tables from the Supabase CLI's local public-schema type output.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type RegulationDatabase = {
  public: {
    Tables: {
      regulation_chunk_embeddings: {
        Row: {
          indexing_version: string;
          input_hash: string | null;
          metadata_hash: string | null;
          revision_key: string | null;
          last_error: string | null;
          chunk_id: string;
          embedding_model: string;
          index_key: string;
          indexed_at: string | null;
          namespace: string;
          status: string;
          updated_at: string;
          vector_id: string;
        };
        ComputedFields: never;
        Insert: {
          indexing_version?: string;
          input_hash?: string | null;
          metadata_hash?: string | null;
          revision_key?: string | null;
          last_error?: string | null;
          chunk_id: string;
          embedding_model: string;
          index_key: string;
          indexed_at?: string | null;
          namespace: string;
          status?: string;
          updated_at?: string;
          vector_id: string;
        };
        Update: {
          indexing_version?: string;
          input_hash?: string | null;
          metadata_hash?: string | null;
          revision_key?: string | null;
          last_error?: string | null;
          chunk_id?: string;
          embedding_model?: string;
          index_key?: string;
          indexed_at?: string | null;
          namespace?: string;
          status?: string;
          updated_at?: string;
          vector_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "regulation_chunk_embeddings_chunk_id_fkey";
            columns: ["chunk_id"];
            isOneToOne: false;
            referencedRelation: "regulation_chunks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "regulation_chunk_embeddings_chunk_id_fkey";
            columns: ["chunk_id"];
            isOneToOne: false;
            referencedRelation: "regulation_embedding_queue";
            referencedColumns: ["id"];
          },
        ];
      };
      regulation_chunks: {
        Row: {
          annex: string | null;
          article: string | null;
          chapter: string | null;
          chunker_version: string;
          cleaned_text: string | null;
          content_sha256: string;
          document_id: string;
          document_version_id: string;
          embedding_text: string | null;
          extraction_id: string;
          hs_codes: string[];
          hs_edition: string | null;
          hs_verified_on: string | null;
          id: string;
          keywords: string[];
          legal_validity: string | null;
          locator: Json | null;
          normalized_sha256: string | null;
          original_text: string;
          page_end: number | null;
          page_start: number | null;
          paragraph: string | null;
          search_vector: unknown;
          section_heading: string | null;
          sequence_no: number;
          token_count: number | null;
          valid_from: string | null;
          valid_through: string | null;
          validity_verified_on: string | null;
        };
        ComputedFields: never;
        Insert: {
          annex?: string | null;
          article?: string | null;
          chapter?: string | null;
          chunker_version: string;
          cleaned_text?: string | null;
          content_sha256: string;
          document_id: string;
          document_version_id: string;
          embedding_text?: string | null;
          extraction_id: string;
          hs_codes?: string[];
          hs_edition?: string | null;
          hs_verified_on?: string | null;
          id?: string;
          keywords?: string[];
          legal_validity?: string | null;
          locator?: Json | null;
          normalized_sha256?: string | null;
          original_text: string;
          page_end?: number | null;
          page_start?: number | null;
          paragraph?: string | null;
          search_vector?: never;
          section_heading?: string | null;
          sequence_no: number;
          token_count?: number | null;
          valid_from?: string | null;
          valid_through?: string | null;
          validity_verified_on?: string | null;
        };
        Update: {
          annex?: string | null;
          article?: string | null;
          chapter?: string | null;
          chunker_version?: string;
          cleaned_text?: string | null;
          content_sha256?: string;
          document_id?: string;
          document_version_id?: string;
          embedding_text?: string | null;
          extraction_id?: string;
          hs_codes?: string[];
          hs_edition?: string | null;
          hs_verified_on?: string | null;
          id?: string;
          keywords?: string[];
          legal_validity?: string | null;
          locator?: Json | null;
          normalized_sha256?: string | null;
          original_text?: string;
          page_end?: number | null;
          page_start?: number | null;
          paragraph?: string | null;
          search_vector?: never;
          section_heading?: string | null;
          sequence_no?: number;
          token_count?: number | null;
          valid_from?: string | null;
          valid_through?: string | null;
          validity_verified_on?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "regulation_chunks_document_id_document_version_id_extracti_fkey";
            columns: ["document_id", "document_version_id", "extraction_id"];
            isOneToOne: false;
            referencedRelation: "regulation_extractions";
            referencedColumns: ["document_id", "document_version_id", "id"];
          },
        ];
      };
      regulation_document_versions: {
        Row: {
          active_chunker_version: string | null;
          active_extraction_id: string | null;
          byte_size: number;
          content_sha256: string;
          document_id: string;
          downloaded_at: string;
          extraction_quality: Json | null;
          extraction_status: string;
          id: string;
          indexing_status: string;
          mime_type: string;
          processing_status: string;
          source_reference_id: string;
          source_updated_at: string | null;
          storage_path: string;
        };
        ComputedFields: never;
        Insert: {
          active_chunker_version?: string | null;
          active_extraction_id?: string | null;
          byte_size: number;
          content_sha256: string;
          document_id: string;
          downloaded_at?: string;
          extraction_quality?: Json | null;
          extraction_status?: string;
          id?: string;
          indexing_status?: string;
          mime_type: string;
          processing_status?: string;
          source_reference_id: string;
          source_updated_at?: string | null;
          storage_path?: never;
        };
        Update: {
          active_chunker_version?: string | null;
          active_extraction_id?: string | null;
          byte_size?: number;
          content_sha256?: string;
          document_id?: string;
          downloaded_at?: string;
          extraction_quality?: Json | null;
          extraction_status?: string;
          id?: string;
          indexing_status?: string;
          mime_type?: string;
          processing_status?: string;
          source_reference_id?: string;
          source_updated_at?: string | null;
          storage_path?: never;
        };
        Relationships: [
          {
            foreignKeyName: "regulation_document_versions_document_id_fkey";
            columns: ["document_id"];
            isOneToOne: false;
            referencedRelation: "regulation_documents";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "regulation_document_versions_document_id_id_active_extract_fkey";
            columns: ["document_id", "id", "active_extraction_id"];
            isOneToOne: false;
            referencedRelation: "regulation_extractions";
            referencedColumns: ["document_id", "document_version_id", "id"];
          },
          {
            foreignKeyName: "regulation_document_versions_document_id_source_reference__fkey";
            columns: ["document_id", "source_reference_id"];
            isOneToOne: false;
            referencedRelation: "regulation_source_references";
            referencedColumns: ["document_id", "id"];
          },
        ];
      };
      regulation_documents: {
        Row: {
          category: string;
          effective_on: string | null;
          enacted_on: string | null;
          expires_on: string | null;
          first_discovered_at: string;
          id: string;
          identity_key: string;
          issuing_authority: string | null;
          jurisdiction: string | null;
          last_checked_at: string;
          official_legal_status: string | null;
          official_pdf_url: string | null;
          official_url: string | null;
          promulgated_on: string | null;
          raw_metadata: NonNullable<Json>;
          regulation_number: string | null;
          regulation_type: string | null;
          regulation_year: number | null;
          status_verified_on: string | null;
          subject: string | null;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          category: string;
          effective_on?: string | null;
          enacted_on?: string | null;
          expires_on?: string | null;
          first_discovered_at?: string;
          id?: string;
          identity_key: string;
          issuing_authority?: string | null;
          jurisdiction?: string | null;
          last_checked_at?: string;
          official_legal_status?: string | null;
          official_pdf_url?: string | null;
          official_url?: string | null;
          promulgated_on?: string | null;
          raw_metadata?: NonNullable<Json>;
          regulation_number?: string | null;
          regulation_type?: string | null;
          regulation_year?: number | null;
          status_verified_on?: string | null;
          subject?: string | null;
          title: string;
        };
        Update: {
          category?: string;
          effective_on?: string | null;
          enacted_on?: string | null;
          expires_on?: string | null;
          first_discovered_at?: string;
          id?: string;
          identity_key?: string;
          issuing_authority?: string | null;
          jurisdiction?: string | null;
          last_checked_at?: string;
          official_legal_status?: string | null;
          official_pdf_url?: string | null;
          official_url?: string | null;
          promulgated_on?: string | null;
          raw_metadata?: NonNullable<Json>;
          regulation_number?: string | null;
          regulation_type?: string | null;
          regulation_year?: number | null;
          status_verified_on?: string | null;
          subject?: string | null;
          title?: string;
        };
        Relationships: [];
      };
      regulation_download_receipts: {
        Row: {
          checked_at: string;
          confirmed_run_id: string | null;
          document_id: string;
          last_error: string | null;
          pending_receipt: Json | null;
          source_reference_id: string;
          source_url: string;
          state: string;
          stored_receipt: Json | null;
          version_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          checked_at?: string;
          confirmed_run_id?: string | null;
          document_id: string;
          last_error?: string | null;
          pending_receipt?: Json | null;
          source_reference_id: string;
          source_url: string;
          state?: string;
          stored_receipt?: Json | null;
          version_id?: string | null;
        };
        Update: {
          checked_at?: string;
          confirmed_run_id?: string | null;
          document_id?: string;
          last_error?: string | null;
          pending_receipt?: Json | null;
          source_reference_id?: string;
          source_url?: string;
          state?: string;
          stored_receipt?: Json | null;
          version_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "regulation_download_receipts_confirmed_run_id_fkey";
            columns: ["confirmed_run_id"];
            isOneToOne: false;
            referencedRelation: "regulation_ingestion_runs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "regulation_download_receipts_document_id_source_reference__fkey";
            columns: ["document_id", "source_reference_id"];
            isOneToOne: false;
            referencedRelation: "regulation_source_references";
            referencedColumns: ["document_id", "id"];
          },
          {
            foreignKeyName: "regulation_download_receipts_document_id_version_id_fkey";
            columns: ["document_id", "version_id"];
            isOneToOne: false;
            referencedRelation: "regulation_document_versions";
            referencedColumns: ["document_id", "id"];
          },
          {
            foreignKeyName: "regulation_download_receipts_document_id_version_id_fkey";
            columns: ["document_id", "version_id"];
            isOneToOne: false;
            referencedRelation: "regulation_extraction_queue";
            referencedColumns: ["document_id", "id"];
          },
        ];
      };
      regulation_extractions: {
        Row: {
          cleaned_text: string | null;
          content_sha256: string;
          document_id: string;
          document_version_id: string;
          extracted_at: string;
          extracted_text: string | null;
          extraction_method: string;
          id: string;
          parser_version: string;
          storage_path: string | null;
        };
        ComputedFields: never;
        Insert: {
          cleaned_text?: string | null;
          content_sha256: string;
          document_id: string;
          document_version_id: string;
          extracted_at?: string;
          extracted_text?: string | null;
          extraction_method: string;
          id?: string;
          parser_version: string;
          storage_path?: never;
        };
        Update: {
          cleaned_text?: string | null;
          content_sha256?: string;
          document_id?: string;
          document_version_id?: string;
          extracted_at?: string;
          extracted_text?: string | null;
          extraction_method?: string;
          id?: string;
          parser_version?: string;
          storage_path?: never;
        };
        Relationships: [
          {
            foreignKeyName: "regulation_extractions_document_id_document_version_id_fkey";
            columns: ["document_id", "document_version_id"];
            isOneToOne: false;
            referencedRelation: "regulation_document_versions";
            referencedColumns: ["document_id", "id"];
          },
          {
            foreignKeyName: "regulation_extractions_document_id_document_version_id_fkey";
            columns: ["document_id", "document_version_id"];
            isOneToOne: false;
            referencedRelation: "regulation_extraction_queue";
            referencedColumns: ["document_id", "id"];
          },
        ];
      };
      regulation_ingestion_runs: {
        Row: {
          checkpoint_revision: number;
          completed_at: string | null;
          crawl_checkpoint: Json | null;
          documents_discovered: number;
          documents_downloaded: number;
          documents_failed: number;
          documents_indexed: number;
          documents_skipped: number;
          documents_updated: number;
          error_summaries: NonNullable<Json>;
          id: string;
          source_id: string;
          started_at: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          checkpoint_revision?: number;
          completed_at?: string | null;
          crawl_checkpoint?: Json | null;
          documents_discovered?: number;
          documents_downloaded?: number;
          documents_failed?: number;
          documents_indexed?: number;
          documents_skipped?: number;
          documents_updated?: number;
          error_summaries?: NonNullable<Json>;
          id?: string;
          source_id: string;
          started_at?: string;
          status?: string;
        };
        Update: {
          checkpoint_revision?: number;
          completed_at?: string | null;
          crawl_checkpoint?: Json | null;
          documents_discovered?: number;
          documents_downloaded?: number;
          documents_failed?: number;
          documents_indexed?: number;
          documents_skipped?: number;
          documents_updated?: number;
          error_summaries?: NonNullable<Json>;
          id?: string;
          source_id?: string;
          started_at?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "regulation_ingestion_runs_source_id_fkey";
            columns: ["source_id"];
            isOneToOne: false;
            referencedRelation: "regulation_sources";
            referencedColumns: ["id"];
          },
        ];
      };
      regulation_processing_failures: {
        Row: {
          document_id: string | null;
          document_version_id: string | null;
          error_code: string;
          failure_key: string;
          id: string;
          needs_manual_review: boolean;
          recorded_at: string;
          resolved_at: string | null;
          retry_after: string | null;
          run_id: string | null;
          stage: string;
          summary: string;
        };
        ComputedFields: never;
        Insert: {
          document_id?: string | null;
          document_version_id?: string | null;
          error_code: string;
          failure_key: string;
          id?: string;
          needs_manual_review?: boolean;
          recorded_at?: string;
          resolved_at?: string | null;
          retry_after?: string | null;
          run_id?: string | null;
          stage: string;
          summary: string;
        };
        Update: {
          document_id?: string | null;
          document_version_id?: string | null;
          error_code?: string;
          failure_key?: string;
          id?: string;
          needs_manual_review?: boolean;
          recorded_at?: string;
          resolved_at?: string | null;
          retry_after?: string | null;
          run_id?: string | null;
          stage?: string;
          summary?: string;
        };
        Relationships: [
          {
            foreignKeyName: "regulation_processing_failure_document_id_document_version_fkey";
            columns: ["document_id", "document_version_id"];
            isOneToOne: false;
            referencedRelation: "regulation_document_versions";
            referencedColumns: ["document_id", "id"];
          },
          {
            foreignKeyName: "regulation_processing_failure_document_id_document_version_fkey";
            columns: ["document_id", "document_version_id"];
            isOneToOne: false;
            referencedRelation: "regulation_extraction_queue";
            referencedColumns: ["document_id", "id"];
          },
          {
            foreignKeyName: "regulation_processing_failures_document_id_fkey";
            columns: ["document_id"];
            isOneToOne: false;
            referencedRelation: "regulation_documents";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "regulation_processing_failures_run_id_fkey";
            columns: ["run_id"];
            isOneToOne: false;
            referencedRelation: "regulation_ingestion_runs";
            referencedColumns: ["id"];
          },
        ];
      };
      regulation_relationships: {
        Row: {
          affected_provisions: string | null;
          effective_on: string | null;
          evidence_locator: string;
          evidence_url: string;
          id: string;
          relationship_type: string;
          source_document_id: string;
          target_document_id: string | null;
          target_identifier: string;
          verification_status: string;
          verified_on: string | null;
        };
        ComputedFields: never;
        Insert: {
          affected_provisions?: string | null;
          effective_on?: string | null;
          evidence_locator: string;
          evidence_url: string;
          id?: string;
          relationship_type: string;
          source_document_id: string;
          target_document_id?: string | null;
          target_identifier: string;
          verification_status?: string;
          verified_on?: string | null;
        };
        Update: {
          affected_provisions?: string | null;
          effective_on?: string | null;
          evidence_locator?: string;
          evidence_url?: string;
          id?: string;
          relationship_type?: string;
          source_document_id?: string;
          target_document_id?: string | null;
          target_identifier?: string;
          verification_status?: string;
          verified_on?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "regulation_relationships_source_document_id_fkey";
            columns: ["source_document_id"];
            isOneToOne: false;
            referencedRelation: "regulation_documents";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "regulation_relationships_target_document_id_target_identif_fkey";
            columns: ["target_document_id", "target_identifier"];
            isOneToOne: false;
            referencedRelation: "regulation_documents";
            referencedColumns: ["id", "identity_key"];
          },
        ];
      };
      regulation_source_references: {
        Row: {
          document_id: string;
          external_id: string | null;
          first_discovered_at: string;
          id: string;
          last_checked_at: string;
          official_pdf_url: string | null;
          official_url: string;
          raw_metadata: NonNullable<Json>;
          production_reviewed_extraction_id: string | null;
          source_id: string;
        };
        ComputedFields: never;
        Insert: {
          document_id: string;
          external_id?: string | null;
          first_discovered_at?: string;
          id?: string;
          last_checked_at?: string;
          official_pdf_url?: string | null;
          production_reviewed_extraction_id?: string | null;
          official_url: string;
          raw_metadata?: NonNullable<Json>;
          source_id: string;
        };
        Update: {
          document_id?: string;
          external_id?: string | null;
          first_discovered_at?: string;
          id?: string;
          last_checked_at?: string;
          official_pdf_url?: string | null;
          production_reviewed_extraction_id?: string | null;
          official_url?: string;
          raw_metadata?: NonNullable<Json>;
          source_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "regulation_source_references_document_id_fkey";
            columns: ["document_id"];
            isOneToOne: false;
            referencedRelation: "regulation_documents";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "regulation_source_references_source_id_fkey";
            columns: ["source_id"];
            isOneToOne: false;
            referencedRelation: "regulation_sources";
            referencedColumns: ["id"];
          },
        ];
      };
      regulation_status_observations: {
        Row: {
          document_id: string;
          effective_on: string | null;
          enacted_on: string | null;
          expires_on: string | null;
          normalized_status: string;
          observed_at: string;
          promulgated_on: string | null;
          published_on: string | null;
          raw_fields: Json;
          relationships: Json;
          reported_status: string | null;
          source_reference_id: string;
          updated_on: string | null;
          verified_on: string | null;
        };
        Insert: {
          document_id: string;
          effective_on?: string | null;
          enacted_on?: string | null;
          expires_on?: string | null;
          normalized_status: string;
          observed_at: string;
          promulgated_on?: string | null;
          published_on?: string | null;
          raw_fields: Json;
          relationships: Json;
          reported_status?: string | null;
          source_reference_id: string;
          updated_on?: string | null;
          verified_on?: string | null;
        };
        Update: {
          document_id?: string;
          effective_on?: string | null;
          enacted_on?: string | null;
          expires_on?: string | null;
          normalized_status?: string;
          observed_at?: string;
          promulgated_on?: string | null;
          published_on?: string | null;
          raw_fields?: Json;
          relationships?: Json;
          reported_status?: string | null;
          source_reference_id?: string;
          updated_on?: string | null;
          verified_on?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "regulation_status_observation_document_id_source_reference_fkey";
            columns: ["document_id", "source_reference_id"];
            isOneToOne: false;
            referencedRelation: "regulation_source_references";
            referencedColumns: ["document_id", "id"];
          },
        ];
      };
      regulation_sources: {
        Row: {
          base_url: string;
          crawl_config: NonNullable<Json>;
          enabled: boolean;
          health: string;
          id: string;
          institution: string;
          last_attempted_crawl_at: string | null;
          last_successful_crawl_at: string | null;
          source_type: string;
        };
        ComputedFields: never;
        Insert: {
          base_url: string;
          crawl_config?: NonNullable<Json>;
          enabled?: boolean;
          health?: string;
          id: string;
          institution: string;
          last_attempted_crawl_at?: string | null;
          last_successful_crawl_at?: string | null;
          source_type: string;
        };
        Update: {
          base_url?: string;
          crawl_config?: NonNullable<Json>;
          enabled?: boolean;
          health?: string;
          id?: string;
          institution?: string;
          last_attempted_crawl_at?: string | null;
          last_successful_crawl_at?: string | null;
          source_type?: string;
        };
        Relationships: [];
      };
      regulation_vector_cache: {
        Row: {
          input_hash: string;
          embedding_model: string;
          embedding_config: string;
          vector_values: number[];
        };
        Insert: {
          input_hash: string;
          embedding_model: string;
          embedding_config: string;
          vector_values: number[];
        };
        Update: {
          input_hash?: string;
          embedding_model?: string;
          embedding_config?: string;
          vector_values?: number[];
        };
        Relationships: [];
      };
      regulation_vector_publications: {
        Row: {
          document_id: string;
          index_key: string;
          namespace: string;
          embedding_model: string;
          indexing_version: string;
          chunk_ids: string[];
          revisions: string[];
          published_at: string;
        };
        Insert: {
          document_id: string;
          index_key: string;
          namespace: string;
          embedding_model: string;
          indexing_version: string;
          chunk_ids: string[];
          revisions: string[];
          published_at?: string;
        };
        Update: {
          document_id?: string;
          index_key?: string;
          namespace?: string;
          embedding_model?: string;
          indexing_version?: string;
          chunk_ids?: string[];
          revisions?: string[];
          published_at?: string;
        };
        Relationships: [];
      };
      regulation_vector_usage: {
        Row: {
          month: string;
          model: string;
          estimated_tokens: number;
          actual_tokens: number;
          embedding_requests: number;
          upsert_requests: number;
          upsert_vectors: number;
          search_requests: number;
          read_units: number;
        };
        Insert: {
          month: string;
          model: string;
          estimated_tokens?: number;
          actual_tokens?: number;
          embedding_requests?: number;
          upsert_requests?: number;
          upsert_vectors?: number;
          search_requests?: number;
          read_units?: number;
        };
        Update: {
          month?: string;
          model?: string;
          estimated_tokens?: number;
          actual_tokens?: number;
          embedding_requests?: number;
          upsert_requests?: number;
          upsert_vectors?: number;
          search_requests?: number;
          read_units?: number;
        };
        Relationships: [];
      };
    };
    Views: {
      regulation_latest_status_observations: {
        Row: RegulationDatabase["public"]["Tables"]["regulation_status_observations"]["Row"];
        Relationships: RegulationDatabase["public"]["Tables"]["regulation_status_observations"]["Relationships"];
      };
      regulation_embedding_queue: {
        Row: RegulationDatabase["public"]["Tables"]["regulation_chunks"]["Row"];
        Relationships: RegulationDatabase["public"]["Tables"]["regulation_chunks"]["Relationships"];
      };
      regulation_extraction_queue: {
        Row: {
          byte_size: number;
          content_sha256: string;
          document_id: string;
          downloaded_at: string;
          extraction_status: string;
          id: string;
          indexing_status: string;
          mime_type: string;
          processing_status: string;
          source_reference_id: string;
          source_updated_at: string | null;
          storage_path: string;
        };
        ComputedFields: never;
        Insert: {
          byte_size?: number | null;
          content_sha256?: string | null;
          document_id?: string | null;
          downloaded_at?: string | null;
          extraction_status?: string | null;
          id?: string | null;
          indexing_status?: string | null;
          mime_type?: string | null;
          processing_status?: string | null;
          source_reference_id?: string | null;
          source_updated_at?: string | null;
          storage_path?: string | null;
        };
        Update: {
          byte_size?: number | null;
          content_sha256?: string | null;
          document_id?: string | null;
          downloaded_at?: string | null;
          extraction_status?: string | null;
          id?: string | null;
          indexing_status?: string | null;
          mime_type?: string | null;
          processing_status?: string | null;
          source_reference_id?: string | null;
          source_updated_at?: string | null;
          storage_path?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "regulation_document_versions_document_id_fkey";
            columns: ["document_id"];
            isOneToOne: false;
            referencedRelation: "regulation_documents";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "regulation_document_versions_document_id_source_reference__fkey";
            columns: ["document_id", "source_reference_id"];
            isOneToOne: false;
            referencedRelation: "regulation_source_references";
            referencedColumns: ["document_id", "id"];
          },
        ];
      };
    };
    Functions: {
      read_regulation_answer: { Args: { key: string }; Returns: string | null };
      reserve_regulation_answer: { Args: { cap: number }; Returns: boolean };
      finish_regulation_answer: {
        Args: { key: string; selected: string | null; prompt_tokens: number; completion_tokens: number }; Returns: undefined;
      };
      admit_regulation_search: { Args: Record<never, never>; Returns: boolean };
      reserve_regulation_search_usage: {
        Args: { tokens: number; searches: number; billed_tokens: number; billed_reads: number }; Returns: boolean;
      };
      search_regulation_chunks: {
        Args: { terms: string[]; law_type: string | null; law_number: string | null; law_year: number | null;
          article_no: string | null; hs_code: string | null; category_filter: string | null; year_filter: number | null;
          historical: boolean; candidate_limit: number; index_name: string; namespace_name: string;
          related_docs?: string[]; linked_articles?: string[] };
        Returns: { chunk_id: string; keyword_score: number; exact_law: boolean }[];
      };
      save_regulation_vector_checkpoints: {
        Args: { entries: Json };
        Returns: RegulationDatabase["public"]["Tables"]["regulation_chunk_embeddings"]["Row"][];
      };
      publish_regulation_vectors: {
        Args: { doc: string; destination: string; space: string; model_key: string; config_key: string; expected: string[] };
        Returns: boolean;
      };
      reserve_regulation_vector_usage: {
        Args: { billing_month: string; model_key: string; tokens: number; vectors: number; searches: number;
          token_cap: number; vector_cap: number; search_cap: number; billed_tokens?: number; billed_reads?: number };
        Returns: boolean;
      };
      finish_regulation_extraction: {
        Args: {
          version_id: string;
          method: string;
          parser: string;
          chunker: string;
          source_text: string;
          clean_text: string;
          quality_report: Json;
          chunks: Json;
          force_reprocess?: boolean;
        };
        Returns: string;
      };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
