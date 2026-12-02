package tech.habitflow.smscapture

import java.util.Locale

data class ParsedFinancialAlert(
  val amount: Double,
  val type: String, // "expense" | "income"
  val merchant: String,
  val dedupKey: String
)

/**
 * Lightweight on-device parser for Indian bank SMS and UPI app notifications.
 * Filters out OTPs/promos and extracts amount, transaction type, and merchant.
 */
object FinancialAlertParser {
  private val OTP_PATTERN = Regex("\\b(otp|one time password|verification code|cvv|pin is)\\b", RegexOption.IGNORE_CASE)
  private val AMOUNT_PATTERN = Regex(
    "(?:₹|rs\\.?|inr)\\s*([0-9][0-9,]*(?:\\.[0-9]{1,2})?)",
    RegexOption.IGNORE_CASE
  )
  private val FALLBACK_AMOUNT_PATTERN = Regex(
    "(?:debited|credited|paid|spent|sent|received)\\s+(?:by|for|of|with)?\\s*(?:₹|rs\\.?|inr)?\\s*([0-9][0-9,]*(?:\\.[0-9]{1,2})?)",
    RegexOption.IGNORE_CASE
  )
  private val CREDIT_PATTERN = Regex(
    "\\b(credited|received|deposited|refund|cashback|reversal|credited to)\\b",
    RegexOption.IGNORE_CASE
  )
  private val DEBIT_PATTERN = Regex(
    "\\b(debited|spent|paid|sent|withdrawn|purchase|charged|autopay|upi)\\b",
    RegexOption.IGNORE_CASE
  )
  private val MERCHANT_PATTERN = Regex(
    "(?:at|to|from|towards|via|info[:\\s]+)\\s+([A-Za-z0-9][A-Za-z0-9 &._-]{1,36})",
    RegexOption.IGNORE_CASE
  )

  fun parse(title: String, body: String): ParsedFinancialAlert? {
    val combined = "$title $body".trim()
    if (combined.isEmpty() || OTP_PATTERN.containsMatchIn(combined)) {
      return null
    }

    val amountMatch = AMOUNT_PATTERN.find(combined) ?: FALLBACK_AMOUNT_PATTERN.find(combined) ?: return null
    val rawAmount = amountMatch.groupValues[1].replace(",", "")
    val amount = rawAmount.toDoubleOrNull() ?: return null
    if (amount <= 0.0 || amount > 10_000_000.0) {
      return null
    }

    val isCredit = CREDIT_PATTERN.containsMatchIn(combined) && !DEBIT_PATTERN.containsMatchIn(title)
    val type = if (isCredit) "income" else "expense"

    val rawMerchant = MERCHANT_PATTERN.find(combined)?.groupValues?.getOrNull(1)
      ?.replace(Regex("\\s+"), " ")
      ?.trim()
      ?.trimEnd('.', ',', '-', ':')
      ?.takeIf { it.length >= 2 && !it.equals("your", ignoreCase = true) && !it.equals("a/c", ignoreCase = true) }
      ?: cleanFallbackTitle(title)

    val merchant = if (rawMerchant.isNotEmpty()) rawMerchant else "UPI Transaction"
    val normalizedMerchant = merchant.lowercase(Locale.ROOT).replace(Regex("[^a-z0-9]"), "").take(16)
    val roundedAmount = String.format(Locale.US, "%.2f", amount)
    val dedupKey = "${type}_${roundedAmount}_$normalizedMerchant"

    return ParsedFinancialAlert(
      amount = amount,
      type = type,
      merchant = merchant,
      dedupKey = dedupKey
    )
  }

  private fun cleanFallbackTitle(title: String): String {
    val trimmed = title.trim()
    if (trimmed.isEmpty()) return ""
    return trimmed.take(32)
  }
}
