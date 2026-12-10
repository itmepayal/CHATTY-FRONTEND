export function validatePositiveWholeCoins(raw: string | number): {
  valid: boolean;
  value: number | null;
  error?: string;
} {
  const str = String(raw ?? "").trim();
  if (!str) {
    return { valid: false, value: null, error: "Coin amount is required." };
  }
  if (!/^\d+$/.test(str)) {
    return {
      valid: false,
      value: null,
      error: "Must be a positive whole integer (no decimals, signs, or letters).",
    };
  }
  const num = Number(str);
  if (!Number.isSafeInteger(num) || num <= 0) {
    return {
      valid: false,
      value: null,
      error: "Coin amount must be greater than zero.",
    };
  }
  return { valid: true, value: num };
}

export interface GiftFormInput {
  name: string;
  slug: string;
  category: string;
  coinPrice: string | number;
  image: string;
  icon: string;
  description: string;
  rarity?: string;
  isPremium?: boolean;
  isAnimated?: boolean;
}

export function validateGiftForm(
  form: GiftFormInput,
  isEdit = false,
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!form.name.trim()) errors.name = "Gift name is required.";
  if (!isEdit && !form.slug.trim()) errors.slug = "Slug identifier is required.";
  if (!form.category.trim()) errors.category = "Category is required.";
  if (!form.image.trim()) errors.image = "Image URL or asset path is required.";

  const coins = validatePositiveWholeCoins(form.coinPrice);
  if (!coins.valid) errors.coinPrice = coins.error || "Invalid coin price.";
  return errors;
}

export function validateWalletCreditForm(form: {
  userId: string;
  amount: string | number;
  reason?: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const uid = form.userId.trim();
  if (!uid) {
    errors.userId = "Recipient User ID is required.";
  } else if (!/^[0-9a-fA-F]{24}$/.test(uid)) {
    errors.userId = "Must be a valid 24-character MongoDB ObjectId.";
  }

  const coins = validatePositiveWholeCoins(form.amount);
  if (!coins.valid) errors.amount = coins.error || "Invalid coin amount.";
  if (!String(form.reason || "").trim() || String(form.reason || "").trim().length < 5) {
    errors.reason = "Enter an audit reason (at least 5 characters).";
  }
  return errors;
}
