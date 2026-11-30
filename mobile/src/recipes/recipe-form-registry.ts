/**
 * 레시피 탭에 열려 있는 추가·수정 폼과 그 폼의 "고친 것 있음" 상태 (docs/design-v2.md 19.2).
 * 대화 시트가 레시피 초안을 열기 전에 저장하지 않은 입력이 있는지 본다 (말없이 덮으면 입력을 잃는다, decisions.md 91행).
 * 폼은 탭의 화면 쌓임에 있어 시트와 부모·자식이 아니라 이 작은 저장소로 알린다 (recipe-draft-request.ts와 같은 방식).
 */

/** 폼마다 하나: 열려 있으면 들어 있고, 값은 고친 것이 있는지 */
const forms = new Map<symbol, boolean>();

export function registerRecipeForm(form: symbol, dirty: boolean): void {
  forms.set(form, dirty);
}

export function unregisterRecipeForm(form: symbol): void {
  forms.delete(form);
}

export function hasOpenRecipeForm(): boolean {
  return forms.size > 0;
}

export function hasUnsavedRecipeForm(): boolean {
  return [...forms.values()].some((dirty) => dirty);
}
