import {
    ExceptionController,
    ExceptionHandler,
    Request,
    RequestContext,
    RequestContextError,
    ResponseEntity,
} from 'framework';
import {
    BadRequestError,
    ForbiddenError,
    NotFoundError,
} from '../errors/HttpErrors.js';

function problem(
    status: number,
    code: string,
    title: string,
    detail: string
): ResponseEntity {
    return ResponseEntity.status(status)
        .setHeader('Content-Type', 'application/problem+json; charset=utf-8')
        .send(
            JSON.stringify({
                type: 'about:blank',
                title,
                status,
                detail,
                code,
                requestId: RequestContext.requestId(),
            })
        );
}

export class AppExceptionController extends ExceptionController {
    @ExceptionHandler(NotFoundError)
    handleNotFound(error: NotFoundError, _request: Request): ResponseEntity {
        return problem(404, 'NOT_FOUND', 'Not Found', error.message);
    }

    @ExceptionHandler(BadRequestError)
    handleBadRequest(error: BadRequestError, _request: Request): ResponseEntity {
        return problem(400, 'BAD_REQUEST', 'Bad Request', error.message);
    }

    @ExceptionHandler(ForbiddenError)
    handleForbidden(error: ForbiddenError, _request: Request): ResponseEntity {
        return problem(403, 'FORBIDDEN', 'Forbidden', error.message);
    }

    @ExceptionHandler(RequestContextError)
    handleContextError(
        error: RequestContextError,
        _request: Request
    ): ResponseEntity {
        return problem(500, 'CONTEXT_ERROR', 'Internal Server Error', error.message);
    }
}
