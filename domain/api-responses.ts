/**
 * 앱용 JSON API(docs/api-v2.md)의 응답 타입과 API 층의 거절 사유 (B2-01, R1).
 *
 * 앱(mobile/)과 쿠팡 확장이 이 파일을 `import type`으로 가져간다. TypeScript는 타입만 가져와도
 * 이 파일이 import하는 파일을 따라가 검사하므로, 이 파일은 domain/ 안의 파일만 import한다
 * (db/, data/, server-only, Next 없음. domain/purity.test.ts가 지킨다. docs/stack-v2.md F.9 R1).
 *
 * 앱이 응답을 나누는 법 (docs/api-v2.md 2.2): HTTP 상태가 아니라 본문으로 나눈다.
 * 본문이 JSON이고 `ok === false`이며 `reason`이 그 엔드포인트의 거절 사유 목록 안에 있으면 거절이다.
 * 그 밖의 모든 경우(500, 네트워크 실패, JSON이 아님, 모르는 reason)는 예상 못 한 오류다.
 */

import type { AccountStatus, ApplicationError } from "./account.ts";
import type {
  ApplyAssistantActionsResult,
  CreateAssistantProposalResult,
} from "./assistant-action.ts";
import type { AssistantLogConsentView } from "./assistant-log.ts";
import type { ExtensionAutoCartView } from "./auto-cart-consent.ts";
import type { BodyConsentView } from "./body-consent.ts";
import type { BodyProfileReadView, WeightRecordView } from "./body-profile.ts";
import type {
  SaveBodyProfileResult,
  SaveWeightRecordResult,
} from "./body-profile-input.ts";
import type {
  ApplyBodyRecommendationResult,
  BodyRecommendationResult,
} from "./body-recommendation.ts";
import type { SaveCarbFatStandardResult } from "./carb-fat-standard.ts";
import type {
  BodyAiConsentRequired,
  ClarificationStarted,
  ConversationApplyRejection,
  ConversationListView,
  ConversationMessageResult,
  ConversationReadResult,
} from "./conversation.ts";
import type {
  RememberCoupangProductNameResult,
  RemoveCoupangProductResult,
  SaveCoupangProductResult,
} from "./coupang-product.ts";
import type { HidePreview } from "./daily-combos.ts";
import type { DislikedCheckResult } from "./disliked-check.ts";
import type { SaveDislikedIngredientsResult } from "./disliked-ingredients.ts";
import type { SaveHealthRecordsResult } from "./health-records-input.ts";
import type {
  ChangeIngredientUnitResult,
  DeleteIngredientResult,
  IngredientDeletePreview,
  IngredientDetailView,
  IngredientManageListView,
  UnitChangePreview,
} from "./ingredient-manage.ts";
import type { LeftoverTargetsResult, PlaceLeftoverResult } from "./leftover.ts";
import type {
  ClearMealRatingResult,
  SaveMealRatingResult,
} from "./meal-rating.ts";
import type { PhotoNutritionResult } from "./photo-nutrition.ts";
import type {
  ConfirmWeekPlanResult,
  RegenerateWeekPlanResult,
  ReleaseMealOutResult,
  SaveMealOutResult,
  SaveMealSwapResult,
} from "./plan-change.ts";
import type { SaveRatingRemindersResult } from "./rating-reminder.ts";
import type {
  AddRecipeResult,
  SetRecipeActiveResult,
  UpdateRecipeResult,
} from "./recipe-input.ts";
import type { EstimateRecipeNutritionResult } from "./recipe-nutrition.ts";
import type {
  RecipeEditView,
  RecipeFormIngredient,
  RecipeListView,
} from "./recipe-pool-view.ts";
import type {
  PurgeRecipeResult,
  RecipeTrashView,
  SetRecipeHiddenResult,
} from "./recipe-trash.ts";
import type {
  ForgetRememberedMealResult,
  RememberedMeal,
} from "./remembered-meal.ts";
import type { SettingsView } from "./settings.ts";
import type { SaveSettingsResult } from "./settings-input.ts";
import type { SaveShoppingCheckResult } from "./shopping-check.ts";
import type { ShoppingListView } from "./shopping-list-view.ts";
import type {
  CreateStapleIngredientResult,
  SetStapleIngredientResult,
  StapleSettingsView,
} from "./staple-settings.ts";
import type { WeekPlanView } from "./week-plan-view.ts";
// 예상 못 한 오류(HTTP 500)의 본문은 v1 서버 액션의 값과 같은 UnexpectedFailure다.
import type { UnexpectedFailure } from "./write-result.ts";

/**
 * API 층이 data/ 함수를 부르기 전에 거절하는 사유 (docs/api-v2.md 2.3). HTTP 상태는 4xx다.
 * - invalid_input: 주소의 값이 모양이 틀림(예: 주 "abc"), 또는 본문이 JSON 객체가 아님. data/의 invalid_input과 같은 이름이다
 * - unsupported_media_type: 쓰기 요청인데 Content-Type이 application/json이 아님
 * - payload_too_large: 본문이 16 KB를 넘음
 * - unknown_endpoint: API 문서에 없는 주소
 * - ai_disabled: AI를 부르는 주소인데 그 사용자의 AI가 꺼짐 (403, B3-13)
 * - ai_consent_required: AI가 켜졌지만 지금 유효한 AI 첫 사용 동의가 없음 (403, B3-13)
 * - ai_reconsent_required: 사진 판독(B3-70)인데 사진이 든 AI 동의 문구(2026-12-11)의 동의가 없음 — 옛 버전에만 동의함
 *   (403, 묶음 바 B3-71, docs/api-v3.md 15.2). 다른 AI 주소는 이 사유로 거절하지 않는다
 * - too_many_attempts: 요청 한도를 넘음 (429). v2 AI 잠금 풀기에서 쓰던 이름을 확장 연결 코드 한도(B3-18)에 다시 썼다.
 *   그 주소는 라-4(B3-53)로 없어졌고, 앱은 로그인 한도(429)를 이 이름으로 본다(api-v3 2장)
 * - unauthenticated: 세션이 없음·망가짐·끝남 (401, v3 B3-02, docs/api-v3.md 2장). 전환 전 모드에서는 쓰지 않는다
 * - application_incomplete: Apple·Google로 들어왔지만 신청서를 아직 안 냄 (403, B3-03)
 * - pending_approval: 신청자(승인 대기) (403, B3-03 3번)
 * - not_admin: 관리자 주소(`/api/admin/*`)를 심바가 아닌 승인된 계정이 부름 (403, B3-12)
 * - password_change_required: 임시 비밀번호로 들어와 아직 새 비밀번호를 안 정함 (403, B3-19). 내 상태(`GET /api/me`)와 비밀번호 바꾸기만 된다
 * - no_password_login: Apple·Google로만 들어온 계정(비밀번호 없음)에 임시 비밀번호를 만들려 함 (400, B3-19)
 * - auto_cart_disabled: 자동 담기가 꺼진 사용자가 쿠팡 위험 안내 동의를 보냄 (403, B3-50). PC 확장 연결 코드(B3-18)에도 썼으나
 *   그 주소는 라-4(B3-53)로 없어졌다. 확장 연결 코드의 pairing_code_invalid(400)도 같이 뺐다(api-v3 10.2)
 * - body_consent_required: ① 몸 정보 저장 동의가 없음·거둠·다시 동의 전인데 몸 정보·몸무게·건강 앱 저장 주소나 ② 동의를 부름
 *   (403, B3-40, docs/api-v3.md 8.6). 읽기 주소는 거절하지 않고 빈 값이다

 */
export const API_LAYER_REJECTION_REASONS = [
  "invalid_input",
  "unsupported_media_type",
  "payload_too_large",
  "unknown_endpoint",
  "too_many_attempts",
  "unauthenticated",
  "application_incomplete",
  "pending_approval",
  "not_admin",
  "ai_disabled",
  "ai_consent_required",
  "ai_reconsent_required",
  "password_change_required",
  "no_password_login",
  "auto_cart_disabled",
  "body_consent_required",
] as const;

export type ApiLayerRejectionReason =
  (typeof API_LAYER_REJECTION_REASONS)[number];

/** API 층의 거절 본문. */
export type ApiLayerRejection = {
  ok: false;
  reason: ApiLayerRejectionReason;
};

/** `GET /api/today`의 성공 본문 (docs/api-v2.md 3장). */
export type TodaySuccess = {
  ok: true;
  /** 서버의 오늘 (한국 날짜, YYYY-MM-DD). */
  today: string;
  /** 오늘이 속한 주의 월요일. */
  weekStart: string;
};

export type TodayResponse = TodaySuccess | UnexpectedFailure;

/** `GET /api/week-to-show`의 성공 본문 (docs/api-v2.md 3장). */
export type WeekToShowSuccess = {
  ok: true;
  /** 서버의 오늘 (한국 날짜). */
  today: string;
  /** 보여줄 주의 월요일 (v1 resolveWeekToShow의 결과). */
  weekStart: string;
  /** 골라져 있을 날짜 (v1 resolveDayToShow의 결과). 항상 weekStart의 주 안이다. */
  day: string;
};

export type WeekToShowResponse = WeekToShowSuccess | UnexpectedFailure;

/** 읽기 API의 성공 본문 (docs/api-v2.md 2.2). view의 타입은 v1 data/ 읽기 함수의 반환 타입 그대로다. */
export type ViewSuccess<View> = {
  ok: true;
  view: View;
};

/** 주소의 값(주, 칸 날짜, 끼니, id)이 모양이 틀려 거절됨 (400). */
export type InvalidPathRejection = ApiLayerRejection & {
  reason: "invalid_input";
};

/** 쓰기 요청(POST, PUT)이 API 층에서 거절됨: 주소 값이나 본문 모양(400), Content-Type(415), 크기(413). */
export type WriteRequestRejection = ApiLayerRejection & {
  reason: "invalid_input" | "unsupported_media_type" | "payload_too_large";
};

/**
 * `GET /api/weeks/{weekStart}/plan`의 성공 본문 (B2-02, docs/api-v2.md 4.1).
 * view는 웹 식단 화면이 쓰는 v1 getWeekPlanView의 결과 그대로다. 식단이 없는 주는 view.plan이 null이다.
 */
export type WeekPlanSuccess = ViewSuccess<WeekPlanView>;

/** 주 값이 월요일 날짜가 아니면 400 invalid_input이다. */
export type WeekPlanResponse =
  | WeekPlanSuccess
  | InvalidPathRejection
  | UnexpectedFailure;

/** `POST /api/weeks/{weekStart}/plan/regenerate` (B2-03, 4.2). 성공·규칙 거절은 data/ 결과 그대로다. */
export type RegenerateWeekPlanResponse =
  | RegenerateWeekPlanResult
  | WriteRequestRejection
  | UnexpectedFailure;

/** `POST /api/weeks/{weekStart}/plan/confirm` (B2-03, 4.3). */
export type ConfirmWeekPlanResponse =
  | ConfirmWeekPlanResult
  | WriteRequestRejection
  | UnexpectedFailure;

/** `PUT /api/meals/{date}/{slot}/recipe` 교체 (B2-04, 4.4). 간식이 함께 바뀌면 snackChange에 들어 있다. */
export type SaveMealSwapResponse =
  | SaveMealSwapResult
  | WriteRequestRejection
  | UnexpectedFailure;

/** `PUT /api/meals/{date}/{slot}/out` 외식·스킵 표시 (B2-05, 4.5). */
export type SaveMealOutResponse =
  | SaveMealOutResult
  | WriteRequestRejection
  | UnexpectedFailure;

/** `POST /api/recipes/disliked-check` 싫어하는 재료 검사 (v3 B3-28, api-v3 7.3). */
export type DislikedCheckResponse =
  | DislikedCheckResult
  | WriteRequestRejection
  | UnexpectedFailure;

/** `GET /api/meals/{date}/{slot}/leftover` 남은 끼니 넣을 칸 (v3 B3-26, api-v3 7.2). */
export type LeftoverTargetsResponse =
  | LeftoverTargetsResult
  | InvalidPathRejection
  | UnexpectedFailure;

/** `PUT /api/meals/{date}/{slot}/leftover` 남은 끼니 넣기·옮기기 (v3 B3-26, api-v3 7.2). */
export type PlaceLeftoverResponse =
  | PlaceLeftoverResult
  | WriteRequestRejection
  | UnexpectedFailure;

/** `DELETE /api/meals/{date}/{slot}/out` 해제 (B2-05, 4.6). 본문이 없어 API 층 거절은 주소 값(400)뿐이다. */
export type ReleaseMealOutResponse =
  | ReleaseMealOutResult
  | InvalidPathRejection
  | UnexpectedFailure;

/**
 * `GET /api/weeks/{weekStart}/shopping-list`의 성공 본문 (B2-06, 5.1).
 * view는 data/shopping-list.ts의 getShoppingListViewForApp 결과 그대로다 (g 단위 품목의 쿠팡 검색어에 무게가 붙는다, B2-25).
 * 확정된 식단이 없으면 view.list가 null이다.
 * autoCart (묶음 라 B3-49, api-v3 10.3): 확장 토큰으로 부르면 있고, state가 on이 아니면 품목의 coupangProduct.fillQuantity가 모두 null이다.
 * 앱(세션 쿠키)으로 불러도 있다(B3-54, api-v3 12.1). 앱에는 품목 값을 빼지 않는다. 칸을 생략할 수 있게 둔 것은 B3-54 전 서버의 응답 때문이다 —
 * 앱은 없음을 off처럼 다룬다(design-v3 54.2 "상태가 없음").
 */
export type ShoppingListSuccess = ViewSuccess<ShoppingListView> & {
  autoCart?: ExtensionAutoCartView;
};

export type ShoppingListResponse =
  | ShoppingListSuccess
  | InvalidPathRejection
  | UnexpectedFailure;

/** `PUT /api/weeks/{weekStart}/shopping-checks/{ingredientId}` "집에 있음" 체크 (B2-06, 5.2). */
export type SaveShoppingCheckResponse =
  | SaveShoppingCheckResult
  | WriteRequestRejection
  | UnexpectedFailure;

/**
 * `PUT /api/ingredients/{ingredientId}/coupang-product` 재료별 쿠팡 상품 저장 (B2-23, 5.5). 쿠팡 PC 확장과 앱 웹뷰 저장(F3-51)이 부른다.
 * 성공하면 맞춘 모양의 주소·1개의 양·상품 이름이 온다(B3-55, api-v3 12.2). 장보기 품목의 값(`ShoppingItemView.coupangProduct`)은 5.1로 읽는다.
 */
export type SaveCoupangProductResponse =
  | SaveCoupangProductResult
  | WriteRequestRejection
  | UnexpectedFailure;

/**
 * `POST /api/ingredients/{ingredientId}/coupang-product/name` 이름 없는 저장한 상품에 처음 담을 때 열린 이름을 기억 (B3-55 3번, A-1, api-v3 12.4).
 * 앱(세션 쿠키)만 부른다.
 */
export type RememberCoupangProductNameResponse =
  | RememberCoupangProductNameResult
  | WriteRequestRejection
  | UnexpectedFailure;

/** `DELETE /api/ingredients/{ingredientId}/coupang-product` 지우기 (B2-23 4번, 5.5). 본문이 없어 API 층 거절은 주소 값(400)뿐이다. */
export type RemoveCoupangProductResponse =
  | RemoveCoupangProductResult
  | InvalidPathRejection
  | UnexpectedFailure;

/** `GET /api/recipes`의 성공 본문 (B2-07, 5.3). view는 v1 getRecipeListView의 결과 그대로다. */
export type RecipeListSuccess = ViewSuccess<RecipeListView>;

export type RecipeListResponse = RecipeListSuccess | UnexpectedFailure;

/** `GET /api/ingredients`의 성공 본문 (B2-07, 5.3). view는 v1 getRecipeFormIngredients의 결과 그대로다. */
export type RecipeFormIngredientsSuccess = ViewSuccess<
  readonly RecipeFormIngredient[]
>;

export type RecipeFormIngredientsResponse =
  | RecipeFormIngredientsSuccess
  | UnexpectedFailure;

/**
 * `GET /api/recipes/{recipeId}` (B2-07, 5.3). 없는 레시피(숫자가 아닌 id 포함)는 200 not_found다.
 * v1 getRecipeEditView의 null을 이 거절로 바꾼 것이다.
 */
export type RecipeEditResponse =
  | ViewSuccess<RecipeEditView>
  | { ok: false; reason: "not_found" }
  | UnexpectedFailure;

/** `POST /api/recipes` (B2-07, 5.3). 항목별 오류는 invalid_input + errors·lineErrors·carbFatErrors(B2-10)로 온다. */
export type AddRecipeResponse =
  | AddRecipeResult
  | WriteRequestRejection
  | UnexpectedFailure;

/** `PUT /api/recipes/{recipeId}` (B2-07, 5.3). slot_locked, not_found를 포함한다. */
export type UpdateRecipeResponse =
  | UpdateRecipeResult
  | WriteRequestRejection
  | UnexpectedFailure;

/** `PUT /api/recipes/{recipeId}/active` (B2-07, 5.3). 휴지통의 레시피는 in_trash (v3 B3-21). */
export type SetRecipeActiveResponse =
  | SetRecipeActiveResult
  | WriteRequestRejection
  | UnexpectedFailure;

/** `PUT /api/recipes/{recipeId}/hidden` 본문 `{ hidden: boolean }`: 숨기기(화면 "삭제")·되살리기 (v3 B3-21, api-v3 6장). */
export type SetRecipeHiddenResponse =
  | SetRecipeHiddenResult
  | WriteRequestRejection
  | UnexpectedFailure;

/** `GET /api/recipes/trash`의 성공 본문 (v3 B3-21, api-v3 6장): 휴지통. */
export type RecipeTrashSuccess = ViewSuccess<RecipeTrashView>;

export type RecipeTrashResponse = RecipeTrashSuccess | UnexpectedFailure;

/** `DELETE /api/recipes/{recipeId}`: 휴지통의 완전 삭제 (v3 B3-22, api-v3 6.2). not_found, not_in_trash, recipe_in_use. */
export type PurgeRecipeResponse = PurgeRecipeResult | UnexpectedFailure;

/** `GET /api/recipes/{recipeId}/hide-preview`: 숨기기 전후의 기준 조합 수 (v3 B3-22 4번, api-v3 6.2). 없는 레시피는 200 not_found. */
export type HidePreviewResponse =
  | ViewSuccess<HidePreview>
  | { ok: false; reason: "not_found" }
  | UnexpectedFailure;

/** `GET /api/ingredients/manage`: 재료 관리 목록 (v3 묶음 바 B3-67·B3-68, api-v3 13.2). */
export type IngredientManageListResponse =
  | ViewSuccess<IngredientManageListView>
  | UnexpectedFailure;

/** `GET /api/ingredients/{ingredientId}`: 재료 화면 (api-v3 13.2). 없는(다른 사람의) 재료는 200 not_found, 숫자가 아닌 id는 400 invalid_input. */
export type IngredientDetailResponse =
  | ViewSuccess<IngredientDetailView>
  | { ok: false; reason: "not_found" }
  | InvalidPathRejection
  | UnexpectedFailure;

/** `GET /api/ingredients/{ingredientId}/delete-preview`: 재료 지우기 미리 보기 (B3-67 2번, api-v3 13.3). */
export type IngredientDeletePreviewResponse =
  | ViewSuccess<IngredientDeletePreview>
  | { ok: false; reason: "not_found" }
  | InvalidPathRejection
  | UnexpectedFailure;

/** `DELETE /api/ingredients/{ingredientId}`: 재료 지우기 (B3-67, api-v3 13.3). not_found, only_ingredient. */
export type DeleteIngredientResponse =
  | DeleteIngredientResult
  | InvalidPathRejection
  | UnexpectedFailure;

/** `GET /api/ingredients/{ingredientId}/unit-preview?unit=ml`: 단위 바꾸기 미리 보기 (B3-68 2번, api-v3 13.4). */
export type UnitChangePreviewResponse =
  | ViewSuccess<UnitChangePreview>
  | { ok: false; reason: "invalid_input" | "not_found" }
  | InvalidPathRejection
  | UnexpectedFailure;

/** `PUT /api/ingredients/{ingredientId}/unit` 본문 `{ unit: "ml" | null }`: 단위 바꾸기 (B3-68, api-v3 13.4). */
export type ChangeIngredientUnitResponse =
  | ChangeIngredientUnitResult
  | WriteRequestRejection
  | UnexpectedFailure;

/**
 * `GET /api/settings`의 성공 본문 (B2-08, 5.4). view는 v1 네 항목에 싫어하는 재료 문장(B2-12)과 탄수·지방 기준(B2-10)을 더한 값이다
 * (data/settings.ts의 getSettingsView).
 */
export type SettingsSuccess = ViewSuccess<SettingsView>;

export type SettingsResponse = SettingsSuccess | UnexpectedFailure;

/** `PUT /api/settings` (B2-08, 5.4). 항목별 오류는 invalid_input + errors로 온다. */
export type SaveSettingsResponse =
  | SaveSettingsResult
  | WriteRequestRejection
  | UnexpectedFailure;

/** `GET /api/staples`의 성공 본문 (B2-08, 5.4). view는 v1 getStapleSettingsView의 결과 그대로다. */
export type StapleSettingsSuccess = ViewSuccess<StapleSettingsView>;

export type StapleSettingsResponse = StapleSettingsSuccess | UnexpectedFailure;

/** `POST /api/staples` 본문 `{ name, category }`: 새 재료 만들기 (v3 B3-29, api-v3 6.4). invalid_input(errors)·name_taken. */
export type CreateStapleIngredientResponse =
  | CreateStapleIngredientResult
  | WriteRequestRejection
  | UnexpectedFailure;

/** `PUT /api/staples/{ingredientId}` (B2-08, 5.4). 해제할 수 없는 기본 품목은 not_removable이다. */
export type SetStapleIngredientResponse =
  | SetStapleIngredientResult
  | WriteRequestRejection
  | UnexpectedFailure;

/** `PUT /api/settings/disliked-ingredients` 싫어하는 재료 문장 (B2-12, 5.4). */
export type SaveDislikedIngredientsResponse =
  | SaveDislikedIngredientsResult
  | WriteRequestRejection
  | UnexpectedFailure;

/** `PUT /api/settings/nutrition-extra` 하루 탄수·지방 기준 (B2-10, 5.4). */
export type SaveCarbFatStandardResponse =
  | SaveCarbFatStandardResult
  | WriteRequestRejection
  | UnexpectedFailure;

/** `PUT /api/settings/rating-reminders` 평가 요청 알림의 켜짐과 시각 (B2-35, 5.4). 읽기는 SettingsView.ratingReminders. */
export type SaveRatingRemindersResponse =
  | SaveRatingRemindersResult
  | WriteRequestRejection
  | UnexpectedFailure;

/** `PUT /api/meals/{date}/{slot}/rating` 평가 저장 (B2-13, 4.7). */
export type SaveMealRatingResponse =
  | SaveMealRatingResult
  | WriteRequestRejection
  | UnexpectedFailure;

/** `DELETE /api/meals/{date}/{slot}/rating` 평가 지우기 (B2-13, 4.7). 본문이 없어 API 층 거절은 주소 값(400)뿐이다. */
export type ClearMealRatingResponse =
  | ClearMealRatingResult
  | InvalidPathRejection
  | UnexpectedFailure;

/**
 * `POST /api/assistant/proposals` 문장 → 할 일 목록 (B2-19, 10.7).
 * 저장하지 않는다. AI가 꺼졌거나 동의가 없으면 403(AiAccessRejection), 본문 모양이 틀리면 400 invalid_input (AI를 부르지 않는다).
 */
export type AssistantProposalResponse =
  | CreateAssistantProposalResult
  | AiAccessRejection
  | WriteRequestRejection
  | UnexpectedFailure;

/**
 * `POST /api/assistant/proposals/apply` 할 일 목록 적용 (B2-21, 10.9).
 * AI를 부르지 않는다. 거절은 200 `rejected`(아무것도 저장 안 함), 본문 모양이 틀리면 400 invalid_input.
 */
export type ApplyAssistantProposalResponse =
  | Exclude<ApplyAssistantActionsResult, { reason: "invalid_input" }>
  | AiAccessRejection
  | WriteRequestRejection
  | UnexpectedFailure;

/** AI를 부르는 API의 AI 입구 거절 (403, B3-13): AI 꺼짐, AI 동의 없음. */
export type AiAccessRejection = ApiLayerRejection & {
  reason: "ai_disabled" | "ai_consent_required";
};

/** 사진 판독 주소의 AI 입구 거절 (403, B3-70·B3-71): AI 꺼짐, AI 동의 없음, 사진이 든 문구로 다시 동의가 필요함. */
export type PhotoAiAccessRejection = ApiLayerRejection & {
  reason: "ai_disabled" | "ai_consent_required" | "ai_reconsent_required";
};

/**
 * `POST /api/ingredients/nutrition-photo` 사진으로 영양 채우기 (묶음 바 B3-70, docs/api-v3.md 15.3).
 * 200: 결과(domain/photo-nutrition.ts PhotoNutritionResult — 읽음·일부만 읽음·unreadable·photo_unsupported·ai_failed).
 * 403: AI 입구 거절. 400 invalid_input(본문 모양)·415·413(본문 4.3 MB 넘음).
 */
export type NutritionPhotoResponse =
  | PhotoNutritionResult
  | PhotoAiAccessRejection
  | WriteRequestRejection
  | UnexpectedFailure;

/** `POST /api/me/ai-consent` (B3-13). 받는 버전이 아니면 400 invalid_input. */
export type AgreeToAiConsentResponse =
  | { ok: true }
  | WriteRequestRejection
  | UnexpectedFailure;

/** `DELETE /api/me/ai-consent` (B3-13). */
export type WithdrawAiConsentResponse = { ok: true } | UnexpectedFailure;

/** ① 몸 정보 저장 동의가 없음·거둠·다시 동의 전 (403, B3-40, api-v3 8.6). 앱은 ① 동의 시트를 보인다. */
export type BodyConsentRejection = ApiLayerRejection & {
  reason: "body_consent_required";
};

/** `POST /api/me/body-storage-consent` ① 동의 (B3-40). 받는 버전이 아니면 400 invalid_input. */
export type AgreeToBodyStorageConsentResponse =
  | { ok: true }
  | WriteRequestRejection
  | UnexpectedFailure;

/** `DELETE /api/me/body-storage-consent` ① 거두기 (B3-40). 몸 정보·몸무게 기록을 지우고 ②도 거둔다. */
export type WithdrawBodyStorageConsentResponse =
  | { ok: true }
  | UnexpectedFailure;

/**
 * `POST /api/me/body-ai-consent` ② 동의 (B3-40). ①이 유효하지 않으면 403 body_consent_required,
 * AI 꺼짐·AI 동의 없음이면 403 ai_disabled·ai_consent_required, 받는 버전이 아니면 400 invalid_input.
 */
export type AgreeToBodyAiConsentResponse =
  | { ok: true }
  | BodyConsentRejection
  | AiAccessRejection
  | WriteRequestRejection
  | UnexpectedFailure;

/** `DELETE /api/me/body-ai-consent` ② 거두기 (B3-40). 몸 정보는 그대로다. */
export type WithdrawBodyAiConsentResponse = { ok: true } | UnexpectedFailure;

/** `POST /api/recipes/nutrition-estimate` 재료로 계산 (B2-27, 5.3). */
export type EstimateRecipeNutritionResponse =
  | EstimateRecipeNutritionResult
  | WriteRequestRejection
  | UnexpectedFailure;

/** `GET /api/weeks/{weekStart}/remembered-meals` 기억해 둔 일정 (B2-31, 4.8). 날짜순, 같은 날은 점심·간식·저녁. */
export type RememberedMealsSuccess = ViewSuccess<readonly RememberedMeal[]>;

export type RememberedMealsResponse =
  | RememberedMealsSuccess
  | InvalidPathRejection
  | UnexpectedFailure;

/**
 * `GET /api/remembered-meals` 오늘이 든 주부터 뒤의 기억을 주마다 (B-7, 4.8). 기억이 없는 주는 없다.
 * 앱은 "다른 주에도 기억해 둔 일정이 있습니다" 줄(화면 명세(v2) 22.5)에 쓴다.
 */
export type UpcomingRememberedMealsSuccess = ViewSuccess<
  readonly { weekStart: string; meals: readonly RememberedMeal[] }[]
>;

export type UpcomingRememberedMealsResponse =
  | UpcomingRememberedMealsSuccess
  | UnexpectedFailure;

/** `DELETE /api/remembered-meals/{date}/{slot}` (B2-31, 4.8). */
export type ForgetRememberedMealResponse =
  | ForgetRememberedMealResult
  | InvalidPathRejection
  | UnexpectedFailure;

/** 로그인 수단 (v3, docs/api-v3.md 3.2). 이메일+비밀번호는 "email". */
export type LoginProvider = "email" | "apple" | "google";

/**
 * `GET /api/me`의 내 상태 (v3 B3-03 5번, docs/api-v3.md 3.2). 세션만 있으면 상태와 상관없이 온다.
 * AI 동의(aiConsent)는 B3-13, 관리자의 대기 신청 수(pendingApplicants)는 B3-12, 몸 정보 동의 둘(bodyConsent)은 B3-40이 더했다.
 */
export type MeView = {
  name: string;
  email: string;
  providers: LoginProvider[];
  status: AccountStatus;
  role: "user" | "admin";
  aiEnabled: boolean;
  /**
   * AI 첫 사용 동의 (B3-13). required: 지금 유효한 동의가 없음(처음·거둠·문구가 바뀜). AI 켜짐과 따로 온다.
   * version: 지금 서버가 보여 줄 문구 버전. 앱은 동의할 때 **자기가 보여 준 문구의 버전**을 보낸다(설계 7.1).
   */
  aiConsent: {
    required: boolean;
    version: string;
    /**
     * 그 사람이 거두지 않은 AI 동의 가운데 가장 새 문구 버전. 처음·거둔 뒤에는 null (묶음 바 B3-71, api-v3 15.2).
     * 앱은 이 값이 앱 문구 버전보다 옛것이면 사진을 보내기 전에 다시 동의를 묻는다(design-v3 60.7). 비교는 날짜 글자 순서다.
     * 서버(B3-71 1단계 뒤)는 늘 보낸다. 칸이 선택인 것은 그 전 서버의 응답과 앱의 시험용 가짜 값 때문이다.
     */
    agreedVersion?: string | null;
  };
  /**
   * 몸 정보 동의 둘 (B3-40, docs/api-v3.md 8.2). storage = ① 몸 정보 저장, ai = ② 몸 정보 AI 전송.
   * status: none(동의한 적 없음·거둠) · agreed(유효) · outdated(거두지 않았지만 문구가 바뀌어 다시 동의 전).
   * version: 앱이 보여 줄 지금 문구 버전. 첫 버전을 넣기 전(B3-47 전)에는 null이고 그동안 동의 주소는 invalid_input이다.
   * ② agreed여도 ①이 유효하고 AI 켜짐 + AI 동의가 있어야 AI로 보낸다(공통 사실 4). 옛 앱은 이 칸을 모르고 무시한다(8.7 나).
   */
  bodyConsent: BodyConsentView;
  /**
   * 말로 시키기 기록 동의 (묶음 바 B3-75, docs/api-v3.md 19.5). bodyConsent 한 칸과 같은 모양:
   * status none(동의한 적 없음·끔) · agreed · outdated, version은 앱이 보여 줄 지금 문구 버전(D3-38 전에는 null — 그동안 동의 주소는 invalid_input).
   * 서버는 늘 보낸다. 칸이 선택인 것은 앱의 시험용 가짜 `/api/me` 값과 빌드 8(이 칸을 모르고 무시, 8.7 나) 때문이다.
   */
  assistantLogConsent?: AssistantLogConsentView;
  autoCartEnabled: boolean;
  mustChangePassword: boolean;
  /** 승인 대기 신청 수. 관리자(심바)에게만 온다 (B3-12 7번, 265행 ③). 다른 계정은 칸이 없다. */
  pendingApplicants?: number;
};

export type MeSuccess = { ok: true; me: MeView };

export type MeResponse =
  | MeSuccess
  | (ApiLayerRejection & { reason: "unauthenticated" })
  | UnexpectedFailure;

/**
 * `POST /api/me/application` (v3 B3-03, docs/api-v3.md 3.2). Apple·Google로 들어온 사람이 신청서를 낸다.
 * - 성공: 승인 대기가 된다.
 * - application_invalid (400): 항목 오류. errors에 칸마다의 코드.
 * - already_applied (200): 이미 신청서를 냈다(대기·승인). 아무것도 바꾸지 않는다.
 */
export type SubmitApplicationResult =
  | { ok: true; status: "pending" }
  | { ok: false; reason: "application_invalid"; errors: ApplicationError[] }
  | { ok: false; reason: "already_applied" };

export type SubmitApplicationResponse =
  | SubmitApplicationResult
  | (ApiLayerRejection & {
      reason:
        | "unauthenticated"
        | "password_change_required"
        | "invalid_input"
        | "unsupported_media_type"
        | "payload_too_large";
    })
  | UnexpectedFailure;

/** 관리자 주소의 공통 거절 (B3-12, docs/api-v3.md 2장). 로그인 검사 순서(설계 1.7)에서 걸린 하나만 온다. */
export type AdminAccessRejection = ApiLayerRejection & {
  reason:
    | "unauthenticated"
    | "application_incomplete"
    | "pending_approval"
    | "password_change_required"
    | "not_admin";
};

/** 관리자 주소에서 없는 사용자 id, 또는 그 동작의 대상이 아닌 상태의 사용자 (200, v2 레시피 id와 같은 규칙). */
export type AdminNotFound = { ok: false; reason: "not_found" };

/** 승인을 기다리는 신청자 한 명 (B3-12 1번). provider는 처음 들어온 로그인 수단. */
export type Applicant = {
  userId: string;
  name: string;
  email: string;
  provider: LoginProvider;
  /** 신청 시각 (ISO 8601). */
  appliedAt: string;
};

/** `GET /api/admin/applicants`: 승인 대기 신청자, 신청 시각 순 (B3-12 1번). */
export type ApplicantsSuccess = ViewSuccess<readonly Applicant[]>;

export type ApplicantsResponse =
  | ApplicantsSuccess
  | AdminAccessRejection
  | UnexpectedFailure;

/** `POST /api/admin/applicants/{userId}/approve`·`/reject` (B3-12 3~6번). 본문은 `{}`. */
export type DecideApplicantResult = { ok: true } | AdminNotFound;

export type DecideApplicantResponse =
  | DecideApplicantResult
  | AdminAccessRejection
  | WriteRequestRejection
  | UnexpectedFailure;

/** 승인된 사용자 한 명 (B3-12 1번, 승인 화면). */
export type ApprovedUser = {
  userId: string;
  name: string;
  /** 승인 시각 (ISO 8601). 마이그레이션 B가 승인한 심바 계정은 B 배포 시각이다. */
  approvedAt: string | null;
  aiEnabled: boolean;
  autoCartEnabled: boolean;
  /** 이메일+비밀번호로 로그인할 수 있는가 (임시 비밀번호 단추를 보일지, B3-19). */
  hasPassword: boolean;
  /** 부른 관리자 자신의 줄인가 (자기 줄은 AI 끄기 없음, D3-02 7번). 이름이 같은 사람이 있어도 정확하다. */
  isSelf: boolean;
  /** 이번 달(한국 1일 00:00부터) AI 호출 수와 대략 금액(달러) (B3-14 5번). 호출이 없으면 0. */
  aiThisMonth: { calls: number; approxUsd: number };
};

/** `GET /api/admin/users`: 승인된 사용자, 승인 시각 순. */
export type ApprovedUsersSuccess = ViewSuccess<readonly ApprovedUser[]>;

export type ApprovedUsersResponse =
  | ApprovedUsersSuccess
  | AdminAccessRejection
  | UnexpectedFailure;

/** `PUT /api/admin/users/{userId}/features` 본문: 바꿀 칸만 보낸다. 둘 다 없으면 400 invalid_input. */
export type SetUserFeaturesInput = {
  aiEnabled?: boolean;
  autoCartEnabled?: boolean;
};

/** 승인된 사용자가 아니면(없음·신청자) not_found. */
export type SetUserFeaturesResult = { ok: true } | AdminNotFound;

export type SetUserFeaturesResponse =
  | SetUserFeaturesResult
  | AdminAccessRejection
  | WriteRequestRejection
  | UnexpectedFailure;

/**
 * `POST /api/admin/users/{userId}/temporary-password` (B3-19). 본문은 `{}`.
 * temporaryPassword(12자)는 이 응답에 한 번만 실린다. 서버는 원문을 남기지 않는다. 그 사람의 모든 세션이 끝난다.
 * 승인된 사용자가 아니면 200 not_found. 비밀번호 없는 계정이면 400 no_password_login(API 층 거절).
 */
export type IssueTemporaryPasswordSuccess = {
  ok: true;
  temporaryPassword: string;
};

/** data 함수의 결과 (no_password_login은 주소가 400으로 바꾼다). */
export type IssueTemporaryPasswordResult =
  | IssueTemporaryPasswordSuccess
  | AdminNotFound
  | { ok: false; reason: "no_password_login" };

export type IssueTemporaryPasswordResponse =
  | IssueTemporaryPasswordSuccess
  | AdminNotFound
  | AdminAccessRejection
  | (ApiLayerRejection & { reason: "no_password_login" })
  | WriteRequestRejection
  | UnexpectedFailure;

/**
 * `POST /api/extension/auto-cart-consent` 쿠팡 위험 안내 동의 (묶음 라 B3-50, api-v3 10.4). 본문 `{ version }`.
 * 자동 담기가 꺼졌으면 403 auto_cart_disabled, 받는 버전이 아니면 400 invalid_input. 같은 버전을 다시 보내도 ok.
 */
export type AgreeToAutoCartConsentResponse =
  | { ok: true }
  | (ApiLayerRejection & { reason: "auto_cart_disabled" })
  | WriteRequestRejection
  | UnexpectedFailure;

/** `POST /api/me/apple-authorization` (B3-20): Apple refresh token을 저장했는가. 키가 없거나 교환이 실패하면 stored: false. */
export type AppleAuthorizationSuccess = { ok: true; stored: boolean };

export type AppleAuthorizationResponse =
  | AppleAuthorizationSuccess
  | (ApiLayerRejection & {
      reason: "unauthenticated" | "password_change_required";
    })
  | WriteRequestRejection
  | UnexpectedFailure;

/** `GET /api/conversations` (v3 B3-37, api-v3 8.5): 대화 기록 목록, 마지막으로 주고받은 때가 늦은 것부터. AI가 꺼진 사람도 부른다. */
export type ConversationListSuccess = ViewSuccess<ConversationListView>;

export type ConversationListResponse =
  | ConversationListSuccess
  | UnexpectedFailure;

/** `GET /api/conversations/{conversationId}` (v3 B3-37): 한 대화(읽기만). 없는·남의 번호는 200 not_found, 번호 모양이 틀리면 400 invalid_input. */
export type ConversationResponse =
  | ConversationReadResult
  | InvalidPathRejection
  | UnexpectedFailure;

/** `DELETE /api/conversations`·`DELETE /api/conversations/{conversationId}` (v3 B3-37): 지울 것이 없어도(남의 번호 포함) ok. */
export type DeleteConversationsResponse =
  | { ok: true }
  | InvalidPathRejection
  | UnexpectedFailure;

/**
 * `POST /api/assistant/proposals`에 features `"conversation"`을 실은 요청 (v3 B3-38, api-v3 8.5). AssistantProposalResponse에
 * 되묻기(`{ ok: true, clarification, conversation }`, 대화가 생김)가 더해진다. 싣지 않은 요청은 AssistantProposalResponse 그대로다.
 */
export type AssistantConversationStartResponse =
  | AssistantProposalResponse
  | ClarificationStarted
  /** features에 "body_info"를 실은 요청에서 AI가 몸 정보 도구를 불렀는데 ②가 없음 (v3 B3-44, api-v3 8.6). 200 */
  | BodyAiConsentRequired;

/**
 * `POST /api/conversations/{conversationId}/messages` 이어 말하기 (v3 B3-38, api-v3 8.5·8.6).
 * 200 `{ ok: true, proposal | clarification | recipeDraft, conversation }`, 거절 200 not_found·conversation_ended·conversation_turn_limit·
 * turn_in_progress, AI 실패 200 ai_failed·too_many_steps. AI 꺼짐·동의 없음은 403, 번호·본문·Idempotency-Key 모양이 틀리면 400 invalid_input.
 */
export type ConversationMessageResponse =
  | ConversationMessageResult
  | AiAccessRejection
  | WriteRequestRejection
  | UnexpectedFailure;

/** `POST /api/conversations/{conversationId}/end` 대화 그만두기 (v3 B3-38): 이미 끝났거나 없는·남의 번호여도 ok. */
export type EndConversationResponse =
  | { ok: true }
  | InvalidPathRejection
  | UnexpectedFailure;

/**
 * `POST /api/assistant/proposals/apply`에 conversationId를 실은 요청 (v3 B3-38). ApplyAssistantProposalResponse에
 * 200 conversation_ended(끝난 대화)·not_found(없는·남의 대화)가 더해진다. 둘 다 아무것도 저장하지 않는다.
 */
export type ApplyConversationProposalResponse =
  | ApplyAssistantProposalResponse
  | ConversationApplyRejection;

/** ① 없음·거둠·다시 동의 전에 몸 정보·몸무게 저장 주소를 부름 (403, v3 B3-40·41, api-v3 8.6). 앱은 ① 동의 시트를 연다. */
export type BodyConsentRequiredRejection = ApiLayerRejection & {
  reason: "body_consent_required";
};

/** `GET /api/body-profile` (v3 B3-41, api-v3 8.5): 몸 정보·지금 몸무게·오래된 몸무게. ① 없음·거둠이면 모두 null. */
export type BodyProfileSuccess = ViewSuccess<BodyProfileReadView>;

export type BodyProfileResponse = BodyProfileSuccess | UnexpectedFailure;

/** `PUT /api/body-profile` (v3 B3-41): 성공 `{ ok: true }`, 칸 오류 200 invalid_input + errors(`{ field, code }`). */
export type SaveBodyProfileResponse =
  | Exclude<SaveBodyProfileResult, { reason: "body_consent_required" }>
  | BodyConsentRequiredRejection
  | WriteRequestRejection
  | UnexpectedFailure;

/** `GET /api/weight-records` (v3 B3-41): 몸무게 기록 최신순. ① 없음·거둠이면 빈 목록. */
export type WeightRecordListSuccess = ViewSuccess<WeightRecordView[]>;

export type WeightRecordListResponse =
  | WeightRecordListSuccess
  | UnexpectedFailure;

/** `PUT /api/weight-records/{date}` (v3 B3-41): 날짜마다 한 줄(직접). 미래 날짜는 invalid_input의 date future_date. */
export type SaveWeightRecordResponse =
  | Exclude<SaveWeightRecordResult, { reason: "body_consent_required" }>
  | BodyConsentRequiredRejection
  | WriteRequestRejection
  | UnexpectedFailure;

/**
 * `POST /api/weight-records/health` (v3 B3-46, api-v3 8.5·8.15): 건강 앱 몸무게·체지방률 받기.
 * 성공 `{ ok: true, saved, unchanged, skipped }`, 400줄 넘음 200 too_many_rows, ① 없음 403, 본문 64 KB 넘음 413, `rows`가 배열이 아님 400.
 */
export type SaveHealthRecordsResponse =
  | Exclude<SaveHealthRecordsResult, { reason: "body_consent_required" }>
  | BodyConsentRequiredRejection
  | WriteRequestRejection
  | UnexpectedFailure;

/** `DELETE /api/weight-records/{date}` (v3 B3-41): 없는 날짜도 ok. 날짜 모양이 틀리면 400 invalid_input. */
export type DeleteWeightRecordResponse =
  | { ok: true }
  | InvalidPathRejection
  | UnexpectedFailure;

/**
 * `GET /api/body-profile/recommendation` (v3 B3-43, api-v3 8.13): 공식 추천·다시 계산. 아무것도 저장하지 않는다.
 * 추천을 내지 못하면 200 no_body_profile · no_current_weight · age_out_of_range(+ age).
 */
export type BodyRecommendationResponse =
  | BodyRecommendationResult
  | UnexpectedFailure;

/**
 * `POST /api/body-profile/recommendation/apply` (v3 B3-43, api-v3 8.13): 본문 `{ kcal, proteinG }`(JSON 정수, 아니면 400 invalid_input).
 * 다시 계산한 값과 같으면 하루 기준에 저장. 다르면 200 recommendation_changed(+ view), 저장 불가면 200 recommendation_out_of_range.
 */
export type ApplyBodyRecommendationResponse =
  | ApplyBodyRecommendationResult
  | WriteRequestRejection
  | UnexpectedFailure;
