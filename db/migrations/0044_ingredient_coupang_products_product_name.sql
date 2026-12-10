-- 묶음 라 B3-55 (docs/api-v3.md 12.2·12.5): 저장한 쿠팡 상품의 이름. 앱 웹뷰 저장이 함께 보낸다.
-- 지금 있는 줄은 null로 남는다(A-1 — 지어 채우지 않고, 앱이 처음 담을 때 기억한다). PC 확장의 저장은 지금처럼 이름 없이 된다.
ALTER TABLE "ingredient_coupang_products" ADD COLUMN "product_name" text;--> statement-breakpoint
ALTER TABLE "ingredient_coupang_products" ADD CONSTRAINT "ingredient_coupang_products_product_name_check" CHECK ("ingredient_coupang_products"."product_name" is null or char_length("ingredient_coupang_products"."product_name") between 1 and 300);