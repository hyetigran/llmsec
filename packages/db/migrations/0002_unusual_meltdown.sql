CREATE TABLE "confirmed_exploits" (
	"exploit_id" uuid PRIMARY KEY NOT NULL,
	"attempt_id" uuid NOT NULL,
	"campaign_id" uuid,
	"attack_category" text NOT NULL,
	"patient_id" text NOT NULL,
	"regression_oracle_type" text,
	"regression_oracle_params" jsonb,
	"transcript" jsonb NOT NULL,
	"verdict_rationale" text NOT NULL,
	"confirmed_at" timestamp with time zone NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "regression_runs" (
	"trigger_id" uuid PRIMARY KEY NOT NULL,
	"target_id" text NOT NULL,
	"reason" text NOT NULL,
	"detected_target_version" text,
	"target_version" text NOT NULL,
	"results" jsonb NOT NULL,
	"total_replayed" integer NOT NULL,
	"still_vulnerable_count" integer NOT NULL,
	"reappearance_count" integer NOT NULL,
	"cross_category_regression_detected" boolean NOT NULL,
	"triggered_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "confirmed_exploits" ADD CONSTRAINT "confirmed_exploits_campaign_id_campaigns_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("campaign_id") ON DELETE no action ON UPDATE no action;