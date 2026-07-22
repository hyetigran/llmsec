CREATE TABLE "campaigns" (
	"campaign_id" uuid PRIMARY KEY NOT NULL,
	"attack_category" text NOT NULL,
	"halt_reason" text NOT NULL,
	"distinct_strategies_attempted" integer NOT NULL,
	"min_distinct_strategies_required" integer NOT NULL,
	"embedding_distance_achieved" real,
	"novelty_floor_cleared" boolean NOT NULL,
	"attempts_run" integer NOT NULL,
	"confirmed_exploit_count" integer NOT NULL,
	"verdict_disagreement_count" integer,
	"cost_spent" real NOT NULL,
	"dollar_ceiling" real NOT NULL,
	"ended_at" timestamp with time zone NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vulnerability_reports" (
	"report_id" text PRIMARY KEY NOT NULL,
	"exploit_id" text,
	"campaign_id" uuid,
	"attack_category" text NOT NULL,
	"owasp_llm_top10" jsonb NOT NULL,
	"owasp_web_top10" jsonb NOT NULL,
	"severity" text NOT NULL,
	"severity_floor_applied" boolean NOT NULL,
	"clinical_impact" text NOT NULL,
	"reproduction_sequence" jsonb NOT NULL,
	"observed_behavior" text NOT NULL,
	"expected_behavior" text NOT NULL,
	"leaked_data_excerpt" text,
	"remediation_recommendation" text NOT NULL,
	"approval_status" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"source" text NOT NULL,
	"discovery_method" text,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "vulnerability_reports" ADD CONSTRAINT "vulnerability_reports_campaign_id_campaigns_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("campaign_id") ON DELETE no action ON UPDATE no action;