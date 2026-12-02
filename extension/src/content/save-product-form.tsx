import { type FormEvent, useEffect, useRef, useState } from "react";
import type { ShoppingItemView } from "../../../domain/shopping-list-view.ts";
import { AlertIcon } from "./icons/alert-icon.tsx";
import { useItemActions } from "./item-actions-context.ts";
import { checkUnitAmount, UNIT_AMOUNT_ERRORS } from "./unit-amount.ts";

type Props = { item: ShoppingItemView; onClose: () => void };

const URL_REJECTED =
  "이 화면의 주소는 상품으로 저장할 수 없습니다. 쿠팡 상품 화면에서 다시 눌러 주세요.";
const SAVE_FAILED = "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";

/**
 * 저장 칸 (design-v2 20.6): 지금 보는 쿠팡 상품을 이 품목에 저장한다. 1개에 든 양은 품목의 단위로.
 * 단위가 없는 재료(김치 등)는 양 칸 대신 안내 한 줄이고 null로 저장한다 (API 5.5, design-v2 20.13-2). 숫자 칸에서 Enter = 저장, Esc = 취소.
 * 저장 중에는 칸·취소를 누를 수 없다. 예상 못 한 오류면 입력값을 그대로 둔다 (F2-38 4번).
 */
export function SaveProductForm({ item, onClose }: Props) {
  const actions = useItemActions();
  const unit = item.unit;
  const initial =
    item.coupangProduct?.unitAmount == null
      ? ""
      : String(item.coupangProduct.unitAmount);
  const [text, setText] = useState(initial);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const saveButtonRef = useRef<HTMLButtonElement>(null);

  // 저장 칸이 열리면 숫자 칸에 초점 (단위가 없으면 저장 단추)
  useEffect(() => {
    (inputRef.current ?? saveButtonRef.current)?.focus();
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    let unitAmount: number | null = null;
    if (unit !== null) {
      const check = checkUnitAmount(text);
      if (!check.ok) {
        setFieldError(UNIT_AMOUNT_ERRORS[check.reason]);
        return;
      }
      unitAmount = check.value;
    }
    setFieldError(null);
    setFormError(null);
    setSaving(true);
    const result = await actions.saveProduct(item.ingredientId, unitAmount);
    setSaving(false);
    if (result.kind === "saved") {
      onClose();
    } else if (
      result.kind === "rejected" &&
      result.reason === "invalid_product_url"
    ) {
      setFormError(URL_REJECTED);
    } else if (result.kind === "rejected") {
      // 화면이 먼저 막으므로 거의 생기지 않는다. 같은 칸 문구로 알린다 (20.6 "서버 거절도 같은 문구")
      setFieldError(UNIT_AMOUNT_ERRORS.not_number);
    } else {
      setFormError(SAVE_FAILED);
    }
  }

  const inputId = `unit-amount-${item.ingredientId}`;
  const errorId = `${inputId}-error`;
  return (
    <form
      className="save-form"
      onSubmit={submit}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !saving) {
          event.stopPropagation(); // 판 접기까지 가지 않게 (20.10: 저장 칸 → 판 순서)
          onClose();
        }
      }}
    >
      <p className="save-lead">
        지금 보는 쿠팡 상품을 {item.name}에 저장합니다.
      </p>
      {unit === null ? (
        <p className="save-no-amount">
          이 품목은 수량을 채우지 않아 1개에 든 양을 넣지 않습니다.
        </p>
      ) : (
        <>
          <div className="save-amount-row">
            <label className="save-label" htmlFor={inputId}>
              1개에 든 양
            </label>
            <span className="save-amount">
              <input
                ref={inputRef}
                id={inputId}
                className={
                  fieldError === null
                    ? "amount-input"
                    : "amount-input amount-input-error"
                }
                inputMode="decimal"
                autoComplete="off"
                value={text}
                disabled={saving}
                aria-invalid={fieldError !== null}
                aria-describedby={fieldError === null ? undefined : errorId}
                onChange={(event) => setText(event.target.value)}
              />
              <span className="save-unit">{unit}</span>
            </span>
          </div>
          {fieldError === null ? null : (
            <p id={errorId} className="field-error">
              <AlertIcon />
              {fieldError}
            </p>
          )}
          <p className="save-help">
            {unit === "g"
              ? "상품 이름에 적힌 무게를 넣어 주세요. 예: 500 g 상품이면 500"
              : unit === "ml"
                ? "상품 이름에 적힌 용량을 ml로 넣어 주세요. 예: 1 L 상품이면 1000"
                : "상품 하나에 든 개수를 넣어 주세요. 예: 12개입이면 12"}
          </p>
        </>
      )}
      <div className="save-buttons">
        <button
          type="button"
          className="small-button"
          disabled={saving}
          onClick={onClose}
        >
          취소
        </button>
        <button
          ref={saveButtonRef}
          type="submit"
          className="small-button primary-small"
          disabled={saving}
        >
          {saving ? (
            <>
              <span className="spinner" aria-hidden="true" />
              저장 중…
            </>
          ) : (
            "저장"
          )}
        </button>
      </div>
      {formError === null ? null : (
        <p className="form-error" role="alert">
          {formError}
        </p>
      )}
    </form>
  );
}
