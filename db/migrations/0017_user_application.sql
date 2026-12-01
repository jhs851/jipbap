-- B3-03 신청서: 만 14세 확인·가입 동의(문구 버전, 시각)를 user에 더하고, 신청서를 낸 사람은 이 값이 반드시 있게 한다. 상태는 앞으로만 간다(승인을 거두는 길 없음, B3-03 6번).
ALTER TABLE "user" ADD COLUMN "age14_confirmed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "terms_agreed_version" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "terms_agreed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_application_check" CHECK ("user"."status" = 'incomplete' or ("user"."applied_at" is not null and "user"."age14_confirmed_at" is not null and "user"."terms_agreed_version" is not null and "user"."terms_agreed_at" is not null));--> statement-breakpoint
CREATE FUNCTION "user_status_forward_only"() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF array_position(ARRAY['incomplete', 'pending', 'approved'], NEW.status) < array_position(ARRAY['incomplete', 'pending', 'approved'], OLD.status) THEN
    RAISE EXCEPTION 'user.status는 되돌릴 수 없습니다 (% -> %)', OLD.status, NEW.status;
  END IF;
  RETURN NEW;
END
$$;--> statement-breakpoint
CREATE TRIGGER "user_status_forward_only" BEFORE UPDATE OF "status" ON "user" FOR EACH ROW EXECUTE FUNCTION "user_status_forward_only"();
