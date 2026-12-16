CREATE TABLE "organizations"."profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"name" text,
	"email" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profiles_name_check" CHECK (length("organizations"."profiles"."name") between 1 and 200),
	CONSTRAINT "profiles_email_check" CHECK (length("organizations"."profiles"."email") between 1 and 320)
);
--> statement-breakpoint
ALTER TABLE "organizations"."role_permissions" DROP CONSTRAINT "role_permissions_permission_check";--> statement-breakpoint
ALTER TABLE "organizations"."tokens" DROP CONSTRAINT "tokens_scopes_check";--> statement-breakpoint
ALTER TABLE "organizations"."profiles" ADD CONSTRAINT "profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "organizations"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizations"."role_permissions" ADD CONSTRAINT "role_permissions_permission_check" CHECK ("organizations"."role_permissions"."permission" in ('items:read', 'items:save', 'items:mark', 'rules:read', 'rules:write', 'activity:read', 'presets:write', 'members:manage', 'tokens:create', 'tokens:manage', 'settings:write', 'feedback:configure'));--> statement-breakpoint
ALTER TABLE "organizations"."tokens" ADD CONSTRAINT "tokens_scopes_check" CHECK (cardinality("organizations"."tokens"."scopes") > 0 and "organizations"."tokens"."scopes" <@ array['items:read', 'items:save', 'items:mark', 'rules:read', 'rules:write', 'activity:read', 'presets:write', 'members:manage', 'settings:write', 'feedback:configure']::text[]);