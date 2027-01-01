CREATE TABLE IF NOT EXISTS "champion_images" (
  "season_year" text PRIMARY KEY NOT NULL,
  "mime_type" text NOT NULL,
  "image_data" text NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
