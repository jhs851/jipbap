-- v2 재료별 쿠팡 상품 (B2-23, v2 Q20 B). 표를 더한다. 데이터는 바꾸지 않는다.
CREATE TABLE "ingredient_coupang_products" (
	"ingredient_id" integer PRIMARY KEY NOT NULL,
	"url" text NOT NULL,
	"unit_amount" numeric(7, 2),
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ingredient_coupang_products_url_check" CHECK ("ingredient_coupang_products"."url" like 'https://www.coupang.com/vp/products/%' and char_length("ingredient_coupang_products"."url") <= 2048),
	CONSTRAINT "ingredient_coupang_products_unit_amount_check" CHECK ("ingredient_coupang_products"."unit_amount" is null or "ingredient_coupang_products"."unit_amount" > 0)
);
--> statement-breakpoint
ALTER TABLE "ingredient_coupang_products" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ingredient_coupang_products" ADD CONSTRAINT "ingredient_coupang_products_ingredient_id_ingredients_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredients"("id") ON DELETE cascade ON UPDATE no action;