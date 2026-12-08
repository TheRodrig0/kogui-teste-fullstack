import { HttpErrorResponse } from '@angular/common/http'

interface ApiValidationDetail {
  msg?: string
}

interface ApiErrorBody {
  message?: string
  details?: ApiValidationDetail[] | string
}

export function extractApiError(err: unknown, fallback: string): string {
  if (!(err instanceof HttpErrorResponse)) {
    return fallback
  }

  const body = err.error as ApiErrorBody | null | undefined
  if (!body || typeof body !== 'object') {
    return fallback
  }

  const baseMessage =
    typeof body.message === 'string' && body.message.trim() ? body.message : fallback

  if (Array.isArray(body.details) && body.details.length > 0) {
    const firstMsg = body.details[0]?.msg
    if (typeof firstMsg === 'string' && firstMsg.trim()) {
      return `${baseMessage} (${firstMsg})`
    }
  }

  return baseMessage
}
