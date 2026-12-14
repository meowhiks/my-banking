import {
    ExceptionController,
    ExceptionHandler,
    Request,
    ResponseEntity,
} from 'framework';
import { BadRequestError, NotFoundError } from '../errors/HttpErrors.js';

export class AppExceptionController extends ExceptionController {
    @ExceptionHandler(NotFoundError)
    handleNotFound(error: NotFoundError, _request: Request): ResponseEntity {
        return ResponseEntity.status(404).json({
            error: error.name,
            message: error.message,
        });
    }

    @ExceptionHandler(BadRequestError)
    handleBadRequest(error: BadRequestError, _request: Request): ResponseEntity {
        return ResponseEntity.status(400).json({
            error: error.name,
            message: error.message,
        });
    }
}
