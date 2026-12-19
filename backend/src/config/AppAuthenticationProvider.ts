import { Application, AuthenticationProvider, Request } from 'framework';

/** Demo auth: cookie accessToken → claims. Replace with real JWT validation. */
export class AppAuthenticationProvider extends AuthenticationProvider {
    authenticate(_request: Request): void {
        const token = Application.cookies.get('accessToken');
        if (!token) {
            return;
        }

        Application.user.jwt.setClaims({
            id: token,
            roles: ['USER'],
        });
    }
}
