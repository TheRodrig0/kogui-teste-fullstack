import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http'
import { inject } from '@angular/core'
import { Router } from '@angular/router'
import { catchError, throwError } from 'rxjs'
import { environment } from '../../../environments/environment'
import { AuthService } from '../services/auth.service'

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService)
  const router = inject(Router)
  const token = auth.getToken()

  const isApiRequest = req.url.startsWith(environment.apiUrl)
  const isLoginRequest = req.url.includes('/auth/login')
  const authReq =
    token && isApiRequest ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req

  return next(authReq).pipe(
    catchError((err: unknown) => {
      if (
        err instanceof HttpErrorResponse &&
        err.status === 401 &&
        isApiRequest &&
        !isLoginRequest
      ) {
        auth.logout()
        void router.navigate(['/entrar'])
      }
      return throwError(() => err)
    }),
  )
}
