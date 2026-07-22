CREATE TABLE "campaign_runs" (
	"workflow_run_id" text PRIMARY KEY NOT NULL,
	"attack_category" text NOT NULL,
	"status" text NOT NULL,
	"launched_by_user_id" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"error_message" text,
	"campaign_id" uuid
);
--> statement-breakpoint
ALTER TABLE "campaign_runs" ADD CONSTRAINT "campaign_runs_campaign_id_campaigns_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("campaign_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "campaign_runs_single_flight" ON "campaign_runs" USING btree ("status") WHERE "campaign_runs"."status" = 'running';