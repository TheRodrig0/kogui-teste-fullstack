export const STRONG_PASSWORD_MESSAGE =
  'A senha deve ter no mínimo 8 caracteres, incluindo letra maiúscula, minúscula, número e caractere especial.'

export function validateStrongPassword(senha: string): string | null {
  if (new TextEncoder().encode(senha).length > 72) {
    return 'A senha deve ter no máximo 72 bytes.'
  }

  const hasUpper = /[A-Z]/.test(senha)
  const hasLower = /[a-z]/.test(senha)
  const hasDigit = /\d/.test(senha)
  const hasSpecial = /[^A-Za-z0-9\s]/.test(senha)

  if (senha.length < 8 || !hasUpper || !hasLower || !hasDigit || !hasSpecial) {
    return STRONG_PASSWORD_MESSAGE
  }

  return null
}
